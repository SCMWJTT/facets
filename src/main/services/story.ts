// The Living Story Tree (0.10.0, Facets_0.10_Spec.md §3–4): the Story's base layer (intention, needs, stage, sources,
// map position), its General Perspective (headline, reader note, takeaway, what next, and its own titles and captions
// for its photos), pins for the writer, milestones, coverage, and identities for many photos at once or from a CSV.
// Every change goes through a Tx, so it is undoable like the rest of the library.
import type { Library, Tx } from '../db/library'
import { STAGES, type Identity, type NeedKind, type Stage, type StorySource } from '@shared/types'
import { assignNode, findOrCreatePath, readNodes, resolveKeywordPath } from './catalog'
import { addToPart, generalPerspectiveId, parseSources, readSeriesFull, takeOutOfPart, updatePart, updateSeries } from './series'
import { readIdentity, setPhotoEditorial } from './editorial/notes'
import { parseCsv } from './editorial/response'

const nowIso = (): string => new Date().toISOString()

function storyRow(lib: Library, partId: number): { id: number; series_id: number; parent_id: number | null; label: string } {
  const r = lib.db.prepare('SELECT id, series_id, parent_id, label FROM series_parts WHERE id = ? AND deleted = 0').get(partId) as { id: number; series_id: number; parent_id: number | null; label: string } | undefined
  if (!r) throw new Error('That Story no longer exists.')
  return r
}

/** The Story and every Story below it (ids). */
export function branchIds(lib: Library, partId: number): number[] {
  const out = [partId]
  const kids = lib.db.prepare('SELECT id FROM series_parts WHERE parent_id = ? AND deleted = 0 ORDER BY sort_order, part_no')
  for (let i = 0; i < out.length && out.length < 500; i++) for (const r of kids.all(out[i]) as { id: number }[]) out.push(r.id)
  return out
}

/** Every photo of the Story and its child Stories (each once, the Story's own first). */
export function storyPhotoIds(lib: Library, partId: number): number[] {
  const out: number[] = []
  const seen = new Set<number>()
  const st = lib.db.prepare('SELECT pm.photo_id FROM series_part_members pm JOIN photos p ON p.id = pm.photo_id AND p.retired = 0 WHERE pm.part_id = ? ORDER BY pm.sort_order, pm.id')
  for (const id of branchIds(lib, partId)) for (const r of st.all(id) as { photo_id: number }[]) if (!seen.has(r.photo_id)) { seen.add(r.photo_id); out.push(r.photo_id) }
  return out
}

// ---------------------------------------------------------------- base layer and the General Perspective

export interface StoryPatch {
  intention?: string
  stage?: Stage
  sources?: StorySource[]
  lat?: number | null
  lon?: number | null
  points?: string // the writer's points (stored as the Story's brief)
  headline?: string
  readerNote?: string
  takeaway?: string
  whatNext?: string
}

function perspectiveRow(tx: Tx, lib: Library, partId: number): number {
  const gen = generalPerspectiveId(lib)
  const r = lib.db.prepare('SELECT id FROM story_perspectives WHERE part_id = ? AND perspective_id = ?').get(partId, gen) as { id: number } | undefined
  return r ? r.id : tx.insert('story_perspectives', { part_id: partId, perspective_id: gen, headline: '', reader_note: '', takeaway: '', what_next: '', updated: nowIso() })
}

/** Change a Story's base layer and General Perspective fields. Returns how many fields changed. [test] */
export function updateStory(tx: Tx, lib: Library, partId: number, patch: StoryPatch): number {
  storyRow(lib, partId)
  let n = 0
  if (patch.intention !== undefined && tx.set('series_parts', partId, 'intention', patch.intention.trim())) n++
  if (patch.stage !== undefined) {
    if (!STAGES.includes(patch.stage)) throw new Error('Unknown stage.')
    if (tx.set('series_parts', partId, 'stage', patch.stage)) n++
  }
  if (patch.sources !== undefined) {
    const clean = parseSources(JSON.stringify(patch.sources))
    if (tx.set('series_parts', partId, 'sources', JSON.stringify(clean))) n++
  }
  if (patch.lat !== undefined || patch.lon !== undefined) {
    const lat = patch.lat ?? null
    const lon = patch.lon ?? null
    if ((lat === null) !== (lon === null)) throw new Error('A map position needs both latitude and longitude.')
    if (lat !== null && (Math.abs(lat) > 90 || Math.abs(lon!) > 180)) throw new Error('That is not a position on the map.')
    if (tx.set('series_parts', partId, 'lat', lat)) n++
    if (tx.set('series_parts', partId, 'lon', lon)) n++
  }
  if (patch.points !== undefined && tx.set('series_parts', partId, 'brief', patch.points)) n++
  const pf: [keyof StoryPatch, string][] = [['headline', 'headline'], ['readerNote', 'reader_note'], ['takeaway', 'takeaway'], ['whatNext', 'what_next']]
  if (pf.some(([k]) => patch[k] !== undefined)) {
    const row = perspectiveRow(tx, lib, partId)
    let changed = false
    for (const [k, col] of pf) if (patch[k] !== undefined && tx.set('story_perspectives', row, col, String(patch[k]).trim())) { n++; changed = true }
    if (changed) tx.set('story_perspectives', row, 'updated', nowIso())
  }
  tx.touchedTables.add('series')
  return n
}

/**
 * The Story's own title and caption for its photos (General Perspective; spec §4.3). An empty title and caption
 * remove the entry, so the photo's own text shows again. Photos must be in the Story or its child Stories. [test]
 */
export function setStoryPhotoTexts(tx: Tx, lib: Library, partId: number, rows: { photoId: number; title?: string; caption?: string }[]): number {
  storyRow(lib, partId)
  const inside = new Set(storyPhotoIds(lib, partId))
  const gen = generalPerspectiveId(lib)
  const get = lib.db.prepare('SELECT id, title, caption FROM story_perspective_photos WHERE part_id = ? AND perspective_id = ? AND photo_id = ?')
  let n = 0
  for (const r of rows) {
    if (!inside.has(r.photoId)) continue
    const cur = get.get(partId, gen, r.photoId) as { id: number; title: string; caption: string } | undefined
    const title = r.title !== undefined ? r.title.trim() : cur?.title ?? ''
    const caption = r.caption !== undefined ? r.caption.trim() : cur?.caption ?? ''
    if (!cur) {
      if (!title && !caption) continue
      tx.insert('story_perspective_photos', { part_id: partId, perspective_id: gen, photo_id: r.photoId, title, caption })
      n++
    } else if (!title && !caption) {
      tx.delete('story_perspective_photos', cur.id)
      n++
    } else {
      const a = tx.set('story_perspective_photos', cur.id, 'title', title)
      const b = tx.set('story_perspective_photos', cur.id, 'caption', caption)
      if (a || b) n++
    }
  }
  tx.touchedTables.add('series')
  return n
}

// ---------------------------------------------------------------- needs

const KINDS: NeedKind[] = ['imagery', 'context', 'detail', 'narrative']

export function addNeed(tx: Tx, lib: Library, partId: number, text: string, kind: NeedKind = 'imagery'): number {
  storyRow(lib, partId)
  const t = text.trim()
  if (!t) throw new Error('Write what the Story needs.')
  const n = (lib.db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS n FROM story_needs WHERE part_id = ?').get(partId) as { n: number }).n
  const id = tx.insert('story_needs', { part_id: partId, sort_order: n + 1, text: t, kind: KINDS.includes(kind) ? kind : 'imagery', met: 0, created: nowIso() })
  tx.touchedTables.add('series')
  return id
}

export function updateNeed(tx: Tx, lib: Library, needId: number, patch: { text?: string; kind?: NeedKind; met?: boolean }): void {
  const r = lib.db.prepare('SELECT id FROM story_needs WHERE id = ?').get(needId)
  if (!r) throw new Error('That need no longer exists.')
  if (patch.text !== undefined) {
    if (!patch.text.trim()) throw new Error('Write what the Story needs.')
    tx.set('story_needs', needId, 'text', patch.text.trim())
  }
  if (patch.kind !== undefined && KINDS.includes(patch.kind)) tx.set('story_needs', needId, 'kind', patch.kind)
  if (patch.met !== undefined) tx.set('story_needs', needId, 'met', patch.met ? 1 : 0)
  tx.touchedTables.add('series')
}

export function deleteNeed(tx: Tx, lib: Library, needId: number): void {
  if (lib.db.prepare('SELECT id FROM story_needs WHERE id = ?').get(needId)) tx.delete('story_needs', needId)
  tx.touchedTables.add('series')
}

// ---------------------------------------------------------------- pins (temporary, for the writer; never published)

/** Pin or unpin photos for one Story (spec §3.2). A pin belongs to one Story. Returns how many changed. [test] */
export function setPins(tx: Tx, lib: Library, partId: number, photoIds: number[], on: boolean): number {
  storyRow(lib, partId)
  const inside = new Set(storyPhotoIds(lib, partId))
  const get = lib.db.prepare('SELECT id FROM story_pins WHERE part_id = ? AND photo_id = ?')
  let n = 0
  for (const pid of photoIds) {
    if (!inside.has(pid)) continue
    const r = get.get(partId, pid) as { id: number } | undefined
    if (on && !r) { tx.insert('story_pins', { part_id: partId, photo_id: pid, note: '', created: nowIso() }); n++ }
    else if (!on && r) { tx.delete('story_pins', r.id); n++ }
  }
  tx.touchedTables.add('series')
  return n
}

export function setPinNote(tx: Tx, lib: Library, partId: number, photoId: number, note: string): void {
  let r = lib.db.prepare('SELECT id FROM story_pins WHERE part_id = ? AND photo_id = ?').get(partId, photoId) as { id: number } | undefined
  if (!r) {
    setPins(tx, lib, partId, [photoId], true)
    r = lib.db.prepare('SELECT id FROM story_pins WHERE part_id = ? AND photo_id = ?').get(partId, photoId) as { id: number } | undefined
    if (!r) throw new Error("Only a photo of this Story can be pinned.")
  }
  tx.set('story_pins', r.id, 'note', note.trim())
  tx.touchedTables.add('series')
}

/**
 * When a request closes (spec D11, D10 as agreed on 9 Dec 2026): make the pinned photos Key (one tick, on by
 * default) and clear the points and pins used (on by default). Returns what was done. [test]
 */
export function finishPinsAndPoints(tx: Tx, lib: Library, partIds: number[], opts: { makeKey: boolean; clear: boolean }): { keyed: number; cleared: number } {
  let keyed = 0
  let cleared = 0
  for (const partId of partIds) {
    const pins = lib.db.prepare('SELECT id, photo_id FROM story_pins WHERE part_id = ?').all(partId) as { id: number; photo_id: number }[]
    if (opts.makeKey && pins.length) {
      const get = lib.db.prepare('SELECT id, role FROM story_photo_roles WHERE story_id = ? AND photo_id = ?')
      for (const p of pins) {
        const r = get.get(partId, p.photo_id) as { id: number; role: string } | undefined
        if (!r) { tx.insert('story_photo_roles', { story_id: partId, photo_id: p.photo_id, role: 'key', feature_note: '' }); keyed++ }
        else if (tx.set('story_photo_roles', r.id, 'role', 'key')) keyed++
      }
    }
    if (opts.clear) {
      for (const p of pins) { tx.delete('story_pins', p.id); cleared++ }
      const b = (lib.db.prepare('SELECT brief FROM series_parts WHERE id = ?').get(partId) as { brief: string } | undefined)?.brief ?? ''
      if (b.trim()) { tx.set('series_parts', partId, 'brief', ''); cleared++ }
    }
  }
  tx.touchedTables.add('series')
  return { keyed, cleared }
}

// ---------------------------------------------------------------- milestones

interface StorySnap {
  name: string
  intention: string
  stage: string
  sources: StorySource[]
  lat: number | null
  lon: number | null
  summary: string
  writeup: string
  headline: string
  readerNote: string
  takeaway: string
  whatNext: string
  texts: Record<string, { title: string; caption: string }>
  members: number[]
  photos: number
  children: { id: number; name: string }[]
}
interface CollectionSnap {
  title: string
  origin: string
  summary: string
  narrative: string
  wanted: string
  stage: string
  sources: string
  members: number
  stories: { id: number; name: string; parent: number | null }[]
}

export function snapshot(lib: Library, kind: 'story' | 'collection', id: number): StorySnap | CollectionSnap {
  if (kind === 'collection') {
    const s = readSeriesFull(lib, [id])[0]
    if (!s) throw new Error('That Collection no longer exists.')
    return { title: s.title, origin: s.origin, summary: s.summary, narrative: s.narrative, wanted: s.wanted, stage: s.stage, sources: s.sources, members: s.members.length, stories: s.parts.map((p) => ({ id: p.id, name: p.name, parent: p.parentId })) }
  }
  const sid = storyRow(lib, id).series_id
  const s = readSeriesFull(lib, [sid])[0]
  const p = s.parts.find((x) => x.id === id)!
  return {
    name: p.name, intention: p.intention, stage: p.stage, sources: p.sources, lat: p.lat, lon: p.lon, summary: p.summary, writeup: p.writeup,
    headline: p.headline, readerNote: p.readerNote, takeaway: p.takeaway, whatNext: p.whatNext,
    texts: Object.fromEntries(Object.entries(p.texts)), members: p.members, photos: p.count,
    children: s.parts.filter((x) => x.parentId === id).map((x) => ({ id: x.id, name: x.name }))
  }
}

/** Mark a milestone (by hand, or automatically when a request closes or at each publish). [test] */
export function makeMilestone(tx: Tx, lib: Library, kind: 'story' | 'collection', id: number, m: { name?: string; note?: string; publicNote?: string; made?: 'manual' | 'request' | 'publish'; requestId?: string | null } = {}): number {
  const made = m.made ?? 'manual'
  const at = nowIso()
  const name = (m.name ?? '').trim() || (made === 'request' ? `After ${m.requestId ?? 'editorial request'}` : made === 'publish' ? 'Published' : `Milestone ${at.slice(0, 10)}`)
  const mid = tx.insert('milestones', { owner_kind: kind, owner_id: id, name, note: (m.note ?? '').trim(), public_note: (m.publicNote ?? '').trim(), made, request_id: m.requestId ?? null, at, data: JSON.stringify(snapshot(lib, kind, id)) })
  tx.touchedTables.add('series')
  return mid
}

export function listMilestones(lib: Library, kind: 'story' | 'collection', id: number): { id: number; ownerKind: string; ownerId: number; name: string; note: string; publicNote: string; made: string; requestId: string | null; at: string }[] {
  return (lib.db.prepare('SELECT id, owner_kind, owner_id, name, note, public_note, made, request_id, at FROM milestones WHERE owner_kind = ? AND owner_id = ? ORDER BY at DESC, id DESC').all(kind, id) as Record<string, unknown>[]).map((r) => ({
    id: r.id as number, ownerKind: r.owner_kind as string, ownerId: r.owner_id as number, name: r.name as string, note: r.note as string, publicNote: r.public_note as string,
    made: r.made as string, requestId: (r.request_id as string) ?? null, at: r.at as string
  }))
}

export function updateMilestone(tx: Tx, lib: Library, mid: number, patch: { name?: string; note?: string; publicNote?: string }): void {
  if (!lib.db.prepare('SELECT id FROM milestones WHERE id = ?').get(mid)) throw new Error('That milestone no longer exists.')
  if (patch.name !== undefined) tx.set('milestones', mid, 'name', patch.name.trim())
  if (patch.note !== undefined) tx.set('milestones', mid, 'note', patch.note.trim())
  if (patch.publicNote !== undefined) tx.set('milestones', mid, 'public_note', patch.publicNote.trim())
  tx.touchedTables.add('series')
}

function milestoneRow(lib: Library, mid: number): { owner_kind: 'story' | 'collection'; owner_id: number; data: string; name: string } {
  const r = lib.db.prepare('SELECT owner_kind, owner_id, data, name FROM milestones WHERE id = ?').get(mid) as { owner_kind: 'story' | 'collection'; owner_id: number; data: string; name: string } | undefined
  if (!r) throw new Error('That milestone no longer exists.')
  return r
}

/** Compare a milestone with now, in plain words ("+12 photos, narrative changed, 1 new child Story"). [test] */
export function compareMilestone(lib: Library, mid: number): string[] {
  const r = milestoneRow(lib, mid)
  const then = JSON.parse(r.data) as Record<string, unknown>
  const now = snapshot(lib, r.owner_kind, r.owner_id) as unknown as Record<string, unknown>
  const out: string[] = []
  const LABELS: Record<string, string> = { name: 'name', title: 'title', intention: 'intention', stage: 'stage', summary: 'summary', writeup: 'narrative', narrative: 'Scope narrative', headline: 'headline', readerNote: 'reader note', takeaway: 'takeaway', whatNext: 'what next', origin: 'origin', wanted: 'wanted', sources: 'sources' }
  if (r.owner_kind === 'story') {
    const a = new Set(then.members as number[]), b = new Set(now.members as number[])
    const plus = [...b].filter((x) => !a.has(x)).length, minus = [...a].filter((x) => !b.has(x)).length
    if (plus) out.push(`+${plus} photo${plus === 1 ? '' : 's'}`)
    if (minus) out.push(`−${minus} photo${minus === 1 ? '' : 's'}`)
    const ca = new Set((then.children as { id: number }[]).map((x) => x.id)), cb = (now.children as { id: number; name: string }[])
    const newKids = cb.filter((x) => !ca.has(x.id)).length, gone = [...ca].filter((x) => !cb.some((y) => y.id === x)).length
    if (newKids) out.push(`${newKids} new child Stor${newKids === 1 ? 'y' : 'ies'}`)
    if (gone) out.push(`${gone} child Stor${gone === 1 ? 'y' : 'ies'} gone`)
    const ta = then.texts as Record<string, { title: string; caption: string }>, tb = now.texts as Record<string, { title: string; caption: string }>
    const keys = new Set([...Object.keys(ta), ...Object.keys(tb)])
    const changed = [...keys].filter((k) => JSON.stringify(ta[k] ?? null) !== JSON.stringify(tb[k] ?? null)).length
    if (changed) out.push(`${changed} photo text${changed === 1 ? '' : 's'} changed`)
    if ((then.lat ?? null) !== (now.lat ?? null) || (then.lon ?? null) !== (now.lon ?? null)) out.push('map position changed')
  } else {
    const a = new Set((then.stories as { id: number }[]).map((x) => x.id)), b = (now.stories as { id: number }[])
    const nw = b.filter((x) => !a.has(x.id)).length, gone = [...a].filter((x) => !b.some((y) => y.id === x)).length
    if (nw) out.push(`${nw} new Stor${nw === 1 ? 'y' : 'ies'}`)
    if (gone) out.push(`${gone} Stor${gone === 1 ? 'y' : 'ies'} gone`)
    const d = (now.members as number) - (then.members as number)
    if (d) out.push(`${d > 0 ? '+' : '−'}${Math.abs(d)} photo${Math.abs(d) === 1 ? '' : 's'}`)
  }
  for (const [k, label] of Object.entries(LABELS)) if (k in then && JSON.stringify(then[k]) !== JSON.stringify(now[k])) out.push(`${label} changed`)
  return out.length ? out : ['No change since this milestone']
}

/**
 * Go back to a milestone (one undoable step): the Story's (or Collection's) own texts, base layer, image texts and
 * own photos return to what they were. Photos' own data and files are never changed; child Stories are not rebuilt
 * (Compare lists them). [test]
 */
export function goBackToMilestone(tx: Tx, lib: Library, mid: number): string[] {
  const r = milestoneRow(lib, mid)
  const changes = compareMilestone(lib, mid)
  if (r.owner_kind === 'collection') {
    const c = JSON.parse(r.data) as CollectionSnap
    if (!lib.db.prepare('SELECT id FROM series WHERE id = ? AND deleted = 0').get(r.owner_id)) throw new Error('That Collection no longer exists.')
    updateSeries(tx, lib, r.owner_id, { title: c.title, origin: c.origin, summary: c.summary, narrative: c.narrative, wanted: c.wanted, stage: c.stage as Stage, sources: c.sources })
    return changes
  }
  const s = JSON.parse(r.data) as StorySnap
  const row = storyRow(lib, r.owner_id)
  updatePart(tx, lib, row.series_id, row.id, { name: s.name, summary: s.summary, writeup: s.writeup })
  updateStory(tx, lib, row.id, { intention: s.intention, stage: s.stage as Stage, sources: s.sources, lat: s.lat, lon: s.lon, headline: s.headline, readerNote: s.readerNote, takeaway: s.takeaway, whatNext: s.whatNext })
  // Own photos: back to the milestone's list (photos still in the library).
  const exists = new Set((lib.db.prepare('SELECT id FROM photos WHERE retired = 0').all() as { id: number }[]).map((x) => x.id))
  const want = s.members.filter((x) => exists.has(x))
  const have = (lib.db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ?').all(row.id) as { photo_id: number }[]).map((x) => x.photo_id)
  const out = have.filter((x) => !want.includes(x))
  if (out.length) takeOutOfPart(tx, lib, row.series_id, row.id, out)
  const add = want.filter((x) => !have.includes(x))
  if (add.length) addToPart(tx, lib, row.series_id, row.id, add)
  // Image texts: exactly as they were.
  const gen = generalPerspectiveId(lib)
  const cur = lib.db.prepare('SELECT photo_id FROM story_perspective_photos WHERE part_id = ? AND perspective_id = ?').all(row.id, gen) as { photo_id: number }[]
  const rows = [...new Set([...cur.map((x) => x.photo_id), ...Object.keys(s.texts).map(Number)])].map((pid) => ({ photoId: pid, title: s.texts[pid]?.title ?? '', caption: s.texts[pid]?.caption ?? '' }))
  setStoryPhotoTexts(tx, lib, row.id, rows)
  return changes
}

/** Public update notes of a Story's milestones, newest first (published with the Story, standard 1.6). */
export function updateNotes(lib: Library, partId: number): { date: string; note: string }[] {
  return (lib.db.prepare("SELECT at, public_note FROM milestones WHERE owner_kind = 'story' AND owner_id = ? AND public_note <> '' ORDER BY at DESC, id DESC").all(partId) as { at: string; public_note: string }[]).map((r) => ({ date: r.at.slice(0, 10), note: r.public_note }))
}

// ---------------------------------------------------------------- coverage (worked out, never stored)

export interface Coverage {
  stories: number
  childStories: number
  photos: number
  inStories: number
  pool: number
  facets: string[]
  places: string[]
  from: string | null
  to: string | null
  lastGrown: string | null
  openNeeds: { story: string; text: string }[]
}

export function coverage(lib: Library, sid: number): Coverage {
  const s = readSeriesFull(lib, [sid])[0]
  if (!s) throw new Error('That Collection no longer exists.')
  const nodes = new Map(readNodes(lib).map((n) => [n.id, n]))
  const trees = new Map((lib.db.prepare('SELECT id, key, name, kind FROM trees').all() as { id: number; key: string; name: string; kind: string }[]).map((t) => [t.id, t]))
  const facetNames = new Set<string>()
  for (const id of [s.primaryNodeId, ...s.secondary, ...s.parts.flatMap((p) => [p.primaryNodeId, ...p.secondary])]) {
    const n = id !== null ? nodes.get(id) : undefined
    const t = n ? trees.get(n.treeId) : undefined
    if (t && t.kind === 'facet') facetNames.add(t.name)
  }
  const ids = s.members
  const places = new Set<string>()
  let from: string | null = null
  let to: string | null = null
  if (ids.length) {
    const r = lib.db.prepare(`SELECT MIN(captured) AS a, MAX(captured) AS b FROM photos WHERE id IN (${ids.join(',')})`).get() as { a: string | null; b: string | null }
    from = r.a?.slice(0, 10) ?? null
    to = r.b?.slice(0, 10) ?? null
    const placeTree = [...trees.values()].find((t) => t.key === 'place')
    if (placeTree) for (const x of lib.db.prepare(`SELECT DISTINCT n.label FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id WHERE n.tree_id = ? AND pn.photo_id IN (${ids.join(',')}) LIMIT 30`).all(placeTree.id) as { label: string }[]) places.add(x.label)
  }
  const grown = lib.db.prepare(`SELECT MAX(o.at) AS at FROM changes c JOIN operations o ON o.id = c.op_id WHERE c.tbl IN ('series_part_members', 'series_parts') AND o.undone = 0`).get() as { at: string | null } | undefined
  const inStories = s.memberParts.filter((x) => x.length).length
  return {
    stories: s.parts.filter((p) => p.parentId === null).length,
    childStories: s.parts.filter((p) => p.parentId !== null).length,
    photos: ids.length,
    inStories,
    pool: ids.length - inStories,
    facets: [...facetNames],
    places: [...places],
    from,
    to,
    lastGrown: grown?.at ?? null,
    openNeeds: s.parts.flatMap((p) => p.needs.filter((n) => !n.met).map((n) => ({ story: p.name, text: n.text })))
  }
}

// ---------------------------------------------------------------- identities for many photos (spec §3.3)

/** A Subject keyword for an identity: an existing keyword path is followed; otherwise it is made from the top of Subject. */
function identityKeyword(tx: Tx, lib: Library, path: string): number | null {
  const t = path.trim()
  if (!t) return null
  if (/^[^>›:]+:/.test(t)) return resolveKeywordPath(tx, lib, t)
  const labels = t.split(/\s*(?:>|›)\s*/).filter(Boolean)
  const first = labels[0]?.toLowerCase()
  const facetIds = (lib.db.prepare("SELECT id FROM trees WHERE kind = 'facet' AND archived = 0").all() as { id: number }[]).map((x) => x.id)
  const hit = facetIds.length && (lib.db.prepare(`SELECT 1 FROM nodes WHERE retired = 0 AND tree_id IN (${facetIds.join(',')}) AND label = ? COLLATE NOCASE LIMIT 1`).get(first))
  if (hit) return resolveKeywordPath(tx, lib, t)
  const subj = lib.db.prepare("SELECT id FROM trees WHERE key = 'subject'").get() as { id: number } | undefined
  if (!subj) throw new Error('The Subject Facet is missing from this library.')
  return findOrCreatePath(tx, lib, subj.id, labels)
}

export interface IdentityAdd { name: string; status?: Identity['status']; note?: string; keyword?: string }

const STATUS = new Set(['confirmed', 'probable', 'unknown'])

/**
 * Add one identity to many photos (photos that already have that name keep theirs, but a confirmed status wins
 * over a weaker one). With a keyword path, the keyword is assigned to the photos too. Returns how many photos
 * gained the entry. [test]
 */
export function addIdentityToAll(tx: Tx, lib: Library, photoIds: number[], a: IdentityAdd): { added: number; already: number } {
  const name = a.name.trim()
  if (!name) throw new Error('Give the name of what is in the photos.')
  const status = (STATUS.has(a.status ?? '') ? a.status : 'confirmed') as Identity['status']
  const node = a.keyword ? identityKeyword(tx, lib, a.keyword) : null
  let added = 0
  let already = 0
  for (const pid of [...new Set(photoIds)]) {
    const list = readIdentity(lib, pid)
    const i = list.findIndex((x) => x.name.toLowerCase() === name.toLowerCase())
    if (i >= 0) {
      already++
      const rank = { unknown: 0, probable: 1, confirmed: 2 }
      if (rank[status] > rank[list[i].status] || (node && !list[i].node)) {
        const next = list.map((x, j) => (j === i ? { ...x, status: rank[status] > rank[x.status] ? status : x.status, node: x.node ?? node } : x))
        setPhotoEditorial(tx, lib, [pid], { identity: next })
      }
    } else {
      setPhotoEditorial(tx, lib, [pid], { identity: [...list, { name, status, node, note: (a.note ?? '').trim(), box: null }] })
      added++
    }
  }
  if (node) assignNode(tx, lib, photoIds, node)
  return { added, already }
}

/** Remove an identity (by name) from many photos. Returns how many photos lost it. [test] */
export function removeIdentityFromAll(tx: Tx, lib: Library, photoIds: number[], name: string): number {
  let n = 0
  for (const pid of photoIds) {
    const list = readIdentity(lib, pid)
    const next = list.filter((x) => x.name.toLowerCase() !== name.trim().toLowerCase())
    if (next.length !== list.length) { setPhotoEditorial(tx, lib, [pid], { identity: next }); n++ }
  }
  return n
}

/** Story menu › Identify every photo… (spec §3.3). [test] */
export function identifyStory(tx: Tx, lib: Library, partId: number, withChildren: boolean, a: IdentityAdd): { added: number; already: number; photos: number } {
  storyRow(lib, partId)
  const ids = withChildren ? storyPhotoIds(lib, partId) : (lib.db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ?').all(partId) as { photo_id: number }[]).map((x) => x.photo_id)
  const r = addIdentityToAll(tx, lib, ids, a)
  return { ...r, photos: ids.length }
}

export interface IdentityImportReport { rows: number; added: number; already: number; notFound: string[]; bad: string[] }

/**
 * File › Import › Identities… (spec §3.3): a CSV with a header row and the columns ref, name, status, note, keyword.
 * `ref` is the raw name (single date, no extension; a doubled date or ".jpg" is tolerated). Adds, never removes. [test]
 */
export function importIdentitiesCsv(tx: Tx, lib: Library, text: string): IdentityImportReport {
  const rows = parseCsv(text)
  const rep: IdentityImportReport = { rows: rows.length, added: 0, already: 0, notFound: [], bad: [] }
  if (rows.length && !('ref' in rows[0] && 'name' in rows[0])) throw new Error('The file needs a header row with at least the columns ref and name (also status, note, keyword).')
  // A raw name with a doubled date ("20130821-20130821-GZ3A4713", from some Lightroom exports) matches its single-date
  // form, and the other way round: both sides are compared in the single-date form.
  const norm = (ref: string): string => {
    let t = ref.trim().replace(/\.(jpe?g|cr2|cr3|nef|arw|dng|tif+)$/i, '').toLowerCase()
    const m = /^(\d{8})-\1-(.+)$/.exec(t)
    if (m) t = `${m[1]}-${m[2]}`
    return t
  }
  const byRef = new Map<string, number>()
  for (const r of lib.db.prepare('SELECT id, raw_key, variant_no FROM photos WHERE retired = 0').all() as { id: number; raw_key: string; variant_no: number }[]) {
    const k = norm(r.raw_key)
    if (!byRef.has(k) || r.variant_no === 1) byRef.set(k, r.id)
    if (r.variant_no > 1) byRef.set(`${k}-v${r.variant_no}`, r.id)
  }
  rows.forEach((r, i) => {
    const line = i + 2
    if (!r.ref || !r.name) { rep.bad.push(`Line ${line}: needs a ref and a name`); return }
    const st = (r.status || 'confirmed').toLowerCase()
    if (!STATUS.has(st)) { rep.bad.push(`Line ${line}: status "${r.status}" is not confirmed, probable or unknown`); return }
    const pid = byRef.get(norm(r.ref))
    if (pid === undefined) { rep.notFound.push(r.ref); return }
    const x = addIdentityToAll(tx, lib, [pid], { name: r.name, status: st as Identity['status'], note: r.note, keyword: r.keyword })
    rep.added += x.added
    rep.already += x.already
  })
  return rep
}
