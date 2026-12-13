// 0.12: Image Objects (docs/Facets_0.12_IO_Build_1.md §1–§4). An IO is one editorial use of photos on one page: a lead
// image, an inset, a card, a poster, a grid, a sequence, an annotated detail or a small map. Stored in library row ids;
// every change goes through Tx, so it is one undoable step like any other edit.
import crypto from 'crypto'
import type { Library, Tx } from '../db/library'
import { copyChoices, readChoices, setChoice, startSites } from './objectsites'
import { clampBox, cleanMark, cleanOptions, cleanTextBox, ioType, type Box, type ImageObject, type IOData, type IOItem, type IOMark, type IOGroup, type IOOwnerKind, type IORef, type IOSlot, type IOType } from '@shared/io-types'

const nowIso = (): string => new Date().toISOString()

interface Row {
  id: number; io_id: string; type: string; owner_kind: string; series_id: number | null; part_id: number | null; site_id: number | null
  slot: string; ord: number; status: string; revision: number; data: string; created_at: string; updated_at: string
}

const EMPTY: IOData = { items: [], text: {}, destination: null, source: null, anchor: null, options: {} }

/** Tidy stored or incoming data: known shapes only, boxes inside the photo. */
export function cleanData(d: Partial<IOData> | null | undefined, type?: string): IOData {
  const box = (b: unknown): Box | undefined => (Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number') ? clampBox(b as Box) : undefined)
  const pt = (p: unknown): [number, number] | undefined => (Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number') ? [Math.max(0, Math.min(1, p[0])), Math.max(0, Math.min(1, p[1]))] : undefined)
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  const item = (i: IOItem): IOItem => {
    const o: IOItem = { photo: i.photo }
    const c = box(i.crop); if (c) o.crop = c
    const k = box(i.keep); if (k) o.keep = k
    if (Array.isArray(i.marks) && i.marks.length) {
      // 0.13: five shapes (IO Standard 0.2 §2.2), colour and label-on-photo; coordinates clamped to 0–1.
      const marks = i.marks.map(cleanMark).filter((m): m is IOMark => !!m)
      if (marks.length) o.marks = marks
    }
    for (const f of ['title', 'caption', 'alt', 'description'] as const) if (typeof i[f] === 'string' && i[f]!.trim()) o[f] = i[f]
    return o
  }
  const isItem = (i: unknown): i is IOItem => !!i && typeof (i as IOItem).photo === 'number'
  const items: IOItem[] = (Array.isArray(d?.items) ? d!.items : []).filter(isItem).map(item)
  const ref = (r: unknown): IORef | null => {
    const x = r as IORef | null
    if (x?.kind === 'story' && typeof x.seriesId === 'number' && typeof x.partId === 'number') return { kind: 'story', seriesId: x.seriesId, partId: x.partId }
    if (x?.kind === 'collection' && typeof x.seriesId === 'number') return { kind: 'collection', seriesId: x.seriesId }
    return null
  }
  const text: Record<string, string> = {}
  for (const [k, v] of Object.entries(d?.text ?? {})) if (typeof v === 'string') text[k] = v
  const options = cleanOptions(d?.options, type)
  const a = d?.anchor
  const anchor = a && typeof a.quote === 'string' ? { quote: a.quote, para: typeof a.para === 'number' ? a.para : 0, side: a.side === 'before' ? ('before' as const) : ('after' as const) } : null
  const out: IOData = { items, text, destination: ref(d?.destination), source: ref(d?.source), anchor, options }
  const tb = cleanTextBox(d?.textBox) // 0.14 (IO Standard 0.3)
  if (tb) out.textBox = tb
  // 0.15 (IO Standard 0.4): map types. A photo is used once per Map Group (later uses are dropped).
  if (type === 'map-group' || (!type && Array.isArray(d?.groups))) {
    const used = new Set(items.slice(0, 1).map((i) => i.photo))
    const groups: IOGroup[] = []
    for (const g of Array.isArray(d?.groups) ? d!.groups : []) {
      if (!g || !isItem(g.representative) || used.has(g.representative.photo)) continue
      used.add(g.representative.photo)
      const members: IOItem[] = []
      for (const m of Array.isArray(g.members) ? g.members : []) { if (!isItem(m) || used.has(m.photo)) continue; used.add(m.photo); members.push(item(m)) }
      groups.push({ representative: item(g.representative), members })
    }
    out.groups = groups
    const a = d?.mapAnchor
    out.mapAnchor = a && a.kind === 'photo' && typeof a.photo === 'number' ? { kind: 'photo', photo: a.photo } : { kind: 'story-position' }
    out.atlas = d?.atlas === true
  }
  if (d?.links && typeof d.links === 'object') {
    const l: NonNullable<IOData['links']> = {}
    if (typeof d.links.storyBar === 'number') l.storyBar = d.links.storyBar
    if (typeof d.links.mapGroup === 'number') l.mapGroup = d.links.mapGroup
    if (Object.keys(l).length) out.links = l
  }
  if (type === 'story-icon' && d?.showCount === true) out.showCount = true
  if (type === 'story-bar' && Array.isArray(d?.thumbs)) out.thumbs = [...new Set(d!.thumbs.filter((x) => typeof x === 'number'))]
  return out
}

const toIO = (r: Row, live: Map<string, number[]>, waiting: Map<string, number[]>, choices: Map<string, Record<number, 'publish' | 'hold' | 'remove'>> = new Map()): ImageObject => {
  let data: IOData = EMPTY
  try { data = cleanData(JSON.parse(r.data), r.type) } catch { /* keep empty */ }
  return {
    id: r.id, ioId: r.io_id, type: r.type as IOType, ownerKind: r.owner_kind as IOOwnerKind, seriesId: r.series_id, partId: r.part_id, siteId: r.site_id,
    slot: r.slot as IOSlot, order: r.ord, status: r.status === 'ready' ? 'ready' : r.status === 'kept' ? 'kept' : 'draft', revision: r.revision, created: r.created_at, updated: r.updated_at,
    siteChoice: choices.get(`io:${r.id}`) ?? {}, live: live.get(r.io_id) ?? [], waiting: waiting.get(r.io_id) ?? [], ...data
  }
}

/** Every IO whose owner still exists (a deleted Story's or Collection's IOs are left out). */
export function readImageObjects(lib: Library): ImageObject[] {
  const rows = lib.db.prepare(`
    SELECT io.* FROM image_objects io
    LEFT JOIN series s ON s.id = io.series_id
    LEFT JOIN series_parts sp ON sp.id = io.part_id
    LEFT JOIN sites st ON st.id = io.site_id
    WHERE (io.owner_kind = 'site' AND st.id IS NOT NULL)
       OR (io.owner_kind = 'collection' AND s.id IS NOT NULL AND COALESCE(s.deleted, 0) = 0)
       OR (io.owner_kind = 'story' AND sp.id IS NOT NULL AND COALESCE(sp.deleted, 0) = 0 AND COALESCE(s.deleted, 0) = 0)
    ORDER BY io.slot, io.ord, io.io_id`).all() as Row[]
  const live = new Map<string, number[]>()
  for (const r of lib.db.prepare("SELECT site_id AS s, public_id AS id FROM published_records WHERE kind = 'io'").all() as { s: number; id: string }[]) live.set(r.id, [...(live.get(r.id) ?? []), r.s])
  const waiting = new Map<string, number[]>()
  for (const r of lib.db.prepare("SELECT site_id AS s, item_key AS k FROM publish_orders WHERE job_id IS NULL AND status NOT IN ('cancelled','sent') AND item_key LIKE 'io:%'").all() as { s: number; k: string }[]) {
    const id = r.k.slice(3)
    waiting.set(id, [...(waiting.get(id) ?? []), r.s])
  }
  const choices = readChoices(lib)
  return rows.map((r) => toIO(r, live, waiting, choices))
}

export function readImageObject(lib: Library, id: number): ImageObject | null {
  return readImageObjects(lib).find((o) => o.id === id) ?? null
}

export interface IOCreate {
  type: IOType
  ownerKind: IOOwnerKind
  seriesId?: number | null
  partId?: number | null
  siteId?: number | null
  slot?: IOSlot
  photos?: number[]
}

/** Defaults when created (build spec §3): covers, headlines and links taken from the owner or the linked Story. */
/** The photos of a Story (own, in order) or a Collection (all its Stories'), without repeats. */
export function ownerPhotos(lib: Library, owner: IORef | null): number[] {
  if (!owner) return []
  const rows = owner.kind === 'story'
    ? lib.db.prepare('SELECT photo_id AS p FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id').all(owner.partId) as { p: number }[]
    : lib.db.prepare('SELECT m.photo_id AS p FROM series_part_members m JOIN series_parts sp ON sp.id = m.part_id WHERE sp.series_id = ? AND sp.deleted = 0 ORDER BY sp.sort_order, sp.id, m.sort_order, m.id').all(owner.seriesId) as { p: number }[]
  return [...new Set(rows.map((r) => r.p))]
}

function defaults(lib: Library, c: IOCreate): IOData {
  const d = ioType(c.type)!
  const data: IOData = { ...EMPTY, items: [], text: {}, options: Object.fromEntries(d.options.filter((o) => !o.style).map((o) => [o.key, String(o.default)])) }
  const coverOf = (ref: IORef | null): number | null => {
    if (!ref) return null
    if (ref.kind === 'story') {
      const r = lib.db.prepare('SELECT cover_photo_id AS c FROM series_parts WHERE id = ?').get(ref.partId) as { c: number | null } | undefined
      if (r?.c) return r.c
      const m = lib.db.prepare('SELECT photo_id AS p FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id LIMIT 1').get(ref.partId) as { p: number } | undefined
      return m?.p ?? null
    }
    const r = lib.db.prepare('SELECT cover_photo_id AS c FROM series WHERE id = ?').get(ref.seriesId) as { c: number | null } | undefined
    return r?.c ?? null
  }
  const nameOf = (ref: IORef): string => {
    if (ref.kind === 'story') { const r = lib.db.prepare('SELECT label FROM series_parts WHERE id = ?').get(ref.partId) as { label: string } | undefined; return r?.label ?? '' }
    return (lib.db.prepare('SELECT title FROM series WHERE id = ?').get(ref.seriesId) as { title: string } | undefined)?.title ?? ''
  }
  const owner: IORef | null = c.ownerKind === 'story' && c.seriesId && c.partId ? { kind: 'story', seriesId: c.seriesId, partId: c.partId } : c.ownerKind === 'collection' && c.seriesId ? { kind: 'collection', seriesId: c.seriesId } : null
  const photos = (c.photos ?? []).slice(0, d.maxPhotos || undefined)
  if (photos.length) data.items = photos.map((photo) => ({ photo }))
  if (c.type === 'story-card') {
    let dest: IORef | null = owner?.kind === 'story' ? owner : null
    if (!dest && c.seriesId) {
      const p = lib.db.prepare('SELECT id FROM series_parts WHERE series_id = ? AND deleted = 0 ORDER BY published DESC, parent_id IS NOT NULL, sort_order, id LIMIT 1').get(c.seriesId) as { id: number } | undefined
      if (p) dest = { kind: 'story', seriesId: c.seriesId, partId: p.id }
    }
    data.destination = dest
    if (dest) {
      data.text.headline = nameOf(dest)
      const cv = coverOf(dest)
      if (!data.items.length && cv) data.items = [{ photo: cv }]
    }
  }
  if (c.type === 'gallery-poster') {
    data.destination = owner
    if (owner) data.text.headline = nameOf(owner)
  }
  if ((c.type === 'full-width' || c.type === 'gallery-poster') && !data.items.length) {
    const cv = coverOf(owner)
    if (cv) data.items = [{ photo: cv }]
  }
  if (c.type === 'gallery-grid' && !data.items.length && owner) data.source = owner
  // 0.15: the map types open their own owner; the Cover / lead / icon is the Story's cover.
  if (c.type === 'map-group' || c.type === 'story-icon' || c.type === 'story-bar') {
    data.destination = owner
    if (!data.items.length) { const cv = coverOf(owner); if (cv) data.items = [{ photo: cv }] }
    if (c.type === 'map-group') {
      data.groups = []; data.mapAnchor = { kind: 'story-position' }; data.atlas = c.ownerKind === 'story'
      if (data.items[0] && owner) data.items[0].title = nameOf(owner).slice(0, 60)
      // Photos given beyond the Cover go into one first group.
      const rest = (c.photos ?? []).filter((p) => p !== data.items[0]?.photo)
      if (rest.length) data.groups = [{ representative: { photo: rest[0] }, members: rest.slice(1).map((photo) => ({ photo })) }]
    }
    if (c.type === 'story-bar' && owner) data.text.headline = nameOf(owner).slice(0, 60)
  }
  if (c.type === 'comparison-pair' && data.items.length < 2) {
    const own = ownerPhotos(lib, owner).filter((p) => !data.items.some((i) => i.photo === p))
    while (data.items.length < 2 && own.length) data.items.push({ photo: own.shift()! })
  }
  return data
}

export function createIO(tx: Tx, lib: Library, c: IOCreate): { id: number; ioId: string } {
  const d = ioType(c.type)
  if (!d) throw new Error(`Unknown Image Object type ${c.type}.`)
  if (!d.owners.includes(c.ownerKind)) throw new Error(`A ${d.name} cannot belong to a ${c.ownerKind === 'site' ? 'home page' : c.ownerKind === 'story' ? 'Story' : 'Collection'}.`)
  if (c.ownerKind === 'story' && (!c.seriesId || !c.partId)) throw new Error('Choose a Story first.')
  if (c.ownerKind === 'collection' && !c.seriesId) throw new Error('Choose a Collection first.')
  if (c.ownerKind === 'site' && !c.siteId) throw new Error('Choose a site first.')
  const slot = c.slot && d.slots.includes(c.slot) ? c.slot : d.slots.includes('end') ? 'end' : d.slots[0]
  const where = c.ownerKind === 'site' ? 'owner_kind = ? AND site_id = ?' : c.ownerKind === 'story' ? 'owner_kind = ? AND part_id = ?' : 'owner_kind = ? AND series_id = ?'
  const key = c.ownerKind === 'site' ? c.siteId : c.ownerKind === 'story' ? c.partId : c.seriesId
  // 0.15: on the Atlas the order counts per type (one Story Icon and one Story Bar per Story: the lowest order wins).
  const max = (slot === 'atlas'
    ? lib.db.prepare(`SELECT MAX(ord) AS m FROM image_objects WHERE ${where} AND slot = ? AND type = ?`).get(c.ownerKind, key, slot, c.type)
    : lib.db.prepare(`SELECT MAX(ord) AS m FROM image_objects WHERE ${where} AND slot = ?`).get(c.ownerKind, key, slot)) as { m: number | null }
  const maxOrd = max.m
  const ioId = `IO-${crypto.randomUUID()}`
  const now = nowIso()
  const id = tx.insert('image_objects', {
    io_id: ioId, type: c.type, owner_kind: c.ownerKind,
    series_id: c.ownerKind === 'site' ? null : c.seriesId ?? null, part_id: c.ownerKind === 'story' ? c.partId ?? null : null, site_id: c.ownerKind === 'site' ? c.siteId ?? null : null,
    slot, ord: maxOrd === null ? 0 : maxOrd + 1, status: 'draft', revision: 0, data: JSON.stringify(defaults(lib, c)), created_at: now, updated_at: now
  })
  startSites(tx, lib, 'io', id) // 0.14: no sites, or (Settings › Sites) the sites its Collection is allowed on
  return { id, ioId }
}

export interface IOPatch {
  slot?: IOSlot
  order?: number
  data?: Partial<IOData>
}

export function updateIO(tx: Tx, lib: Library, id: number, p: IOPatch): boolean {
  const r = lib.db.prepare('SELECT * FROM image_objects WHERE id = ?').get(id) as Row | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  const d = ioType(r.type)!
  let changed = false
  if (p.slot !== undefined) {
    if (!d.slots.includes(p.slot)) throw new Error(`A ${d.name} cannot go there.`)
    changed = tx.set('image_objects', id, 'slot', p.slot) || changed
  }
  if (p.order !== undefined) changed = tx.set('image_objects', id, 'ord', Math.max(0, Math.round(p.order))) || changed
  if (p.data) {
    let cur: IOData = EMPTY
    try { cur = cleanData(JSON.parse(r.data), r.type) } catch { /* empty */ }
    const next = cleanData({ ...cur, ...p.data }, r.type)
    if (d.maxPhotos && next.items.length > d.maxPhotos) next.items = next.items.slice(0, d.maxPhotos)
    changed = tx.set('image_objects', id, 'data', JSON.stringify(next)) || changed
  }
  if (changed) tx.set('image_objects', id, 'updated_at', nowIso())
  return changed
}

/**
 * Ready = publishable (the revision goes up by one); Draft = never sent (the last published version stays on the site);
 * 0.14: Kept = stays with its Story, sent nowhere. Turning a published one to Kept: `kept` says what happens on its
 * sites: 'remove' (Remove orders) or 'hold' (the published version stays there).
 */
export function setIOStatus(tx: Tx, lib: Library, id: number, status: 'ready' | 'draft' | 'kept', kept: 'remove' | 'hold' = 'hold'): void {
  const r = lib.db.prepare('SELECT status, revision FROM image_objects WHERE id = ?').get(id) as { status: string; revision: number } | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  if (r.status === status) return
  tx.set('image_objects', id, 'status', status)
  if (status === 'ready') tx.set('image_objects', id, 'revision', r.revision + 1)
  tx.set('image_objects', id, 'updated_at', nowIso())
  if (status === 'kept') {
    // Its site choices: the ones holding it get Remove or Hold (as answered); the rest are cleared (sent nowhere).
    const live = new Set((lib.db.prepare("SELECT p.site_id AS s FROM published_records p JOIN image_objects io ON io.io_id = p.public_id WHERE p.kind = 'io' AND io.id = ?").all(id) as { s: number }[]).map((x) => x.s))
    const rows = lib.db.prepare("SELECT site_id AS s FROM object_sites WHERE obj_kind = 'io' AND obj_id = ?").all(id) as { s: number }[]
    for (const s of new Set([...live, ...rows.map((x) => x.s)])) setChoice(tx, lib, 'io', [id], s, live.has(s) ? kept : null)
  }
}

export function duplicateIO(tx: Tx, lib: Library, id: number): { id: number; ioId: string } {
  const r = lib.db.prepare('SELECT * FROM image_objects WHERE id = ?').get(id) as Row | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  const ioId = `IO-${crypto.randomUUID()}`
  const now = nowIso()
  const nid = tx.insert('image_objects', { io_id: ioId, type: r.type, owner_kind: r.owner_kind, series_id: r.series_id, part_id: r.part_id, site_id: r.site_id, slot: r.slot, ord: r.ord + 1, status: 'draft', revision: 0, data: r.data, created_at: now, updated_at: now })
  copyChoices(tx, lib, 'io', id, nid)
  return { id: nid, ioId }
}

export function deleteIO(tx: Tx, ids: number[], lib?: Library): number {
  let n = 0
  for (const id of ids) {
    if (lib) for (const r of lib.db.prepare("SELECT id FROM object_sites WHERE obj_kind = 'io' AND obj_id = ?").all(id) as { id: number }[]) tx.delete('object_sites', r.id)
    if (tx.delete('image_objects', id)) n++
  }
  return n
}

/** Put IOs in this order (their `ord` = position). */
export function reorderIO(tx: Tx, ids: number[]): void {
  ids.forEach((id, i) => tx.set('image_objects', id, 'ord', i))
}

// ---------------------------------------------------------------- 0.15: Map Group quick fill and "Make the map set"

export type FillHow = 'children' | 'visit' | 'place'

/**
 * A proposed Cover and groups for a Map Group (spec §A.2.3), nothing written: the editor previews it before it
 * replaces anything. Cover = the Story's cover in every case.
 */
export function fillMapGroup(lib: Library, owner: IORef, how: FillHow): { cover: IOItem | null; groups: IOGroup[] } {
  const part = owner.kind === 'story' ? lib.db.prepare('SELECT id, series_id, cover_photo_id AS c FROM series_parts WHERE id = ?').get(owner.partId) as { id: number; series_id: number; c: number | null } | undefined : undefined
  const coverId = owner.kind === 'story'
    ? (part?.c ?? ownerPhotos(lib, owner)[0] ?? null)
    : ((lib.db.prepare('SELECT cover_photo_id AS c FROM series WHERE id = ?').get(owner.seriesId) as { c: number | null } | undefined)?.c ?? ownerPhotos(lib, owner)[0] ?? null)
  const used = new Set<number>(coverId ? [coverId] : [])
  const groups: IOGroup[] = []
  const take = (ids: number[], title: string, description: string, keys: Set<number> = new Set()): void => {
    const free = ids.filter((p) => !used.has(p))
    if (!free.length) return
    const ordered = [...free.filter((p) => keys.has(p)), ...free.filter((p) => !keys.has(p))]
    const rep = ordered[0]
    const members = ordered.slice(1).filter((p) => p !== rep)
    if (!members.length) return // a group needs at least one photo under its Representative
    used.add(rep)
    const ms = members.slice(0, 12)
    ms.forEach((p) => used.add(p))
    groups.push({ representative: { photo: rep, ...(title ? { title: title.slice(0, 60) } : {}), ...(description ? { description: description.slice(0, 300) } : {}) }, members: ms.map((photo) => ({ photo })) })
  }
  const membersOf = (partId: number): { ids: number[]; keys: Set<number> } => {
    const rows = lib.db.prepare('SELECT photo_id AS p, is_key AS k FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id').all(partId) as { p: number; k: number }[]
    return { ids: rows.map((r) => r.p), keys: new Set(rows.filter((r) => r.k).map((r) => r.p)) }
  }
  const photos = ownerPhotos(lib, owner)
  if (how === 'children') {
    const kids = owner.kind === 'story'
      ? lib.db.prepare('SELECT id, label, summary, cover_photo_id AS c FROM series_parts WHERE parent_id = ? AND deleted = 0 ORDER BY sort_order, id').all(owner.partId) as { id: number; label: string; summary: string; c: number | null }[]
      : lib.db.prepare('SELECT id, label, summary, cover_photo_id AS c FROM series_parts WHERE series_id = ? AND parent_id IS NULL AND deleted = 0 ORDER BY sort_order, id').all(owner.seriesId) as { id: number; label: string; summary: string; c: number | null }[]
    for (const k of kids) {
      const m = membersOf(k.id)
      const ids = k.c && !used.has(k.c) ? [k.c, ...m.ids.filter((p) => p !== k.c)] : m.ids
      const keys = new Set(m.keys); if (k.c) keys.add(k.c)
      // The child's cover first, then its key photos, then the rest.
      const ordered = k.c ? [k.c, ...ids.filter((p) => p !== k.c && keys.has(p)), ...ids.filter((p) => p !== k.c && !keys.has(p))] : ids
      take(ordered, k.label, (k.summary ?? '').trim(), new Set(k.c ? [k.c] : []))
    }
  } else if (how === 'visit') {
    const keys = owner.kind === 'story' ? membersOf(owner.partId).keys : new Set<number>()
    const rows = photos.length ? lib.db.prepare(`SELECT id, captured FROM photos WHERE id IN (${photos.map(() => '?').join(',')})`).all(...photos) as { id: number; captured: string | null }[] : []
    const when = new Map(rows.map((r) => [r.id, r.captured]))
    const sorted = photos.filter((p) => !used.has(p)).sort((a, b) => (when.get(a) ?? '~').localeCompare(when.get(b) ?? '~') || a - b)
    let cur: number[] = []
    let last: string | null = null
    const flush = (): void => {
      if (!cur.length) return
      const day = (when.get(cur[0]) ?? '').slice(0, 10)
      const k = cur.filter((p) => keys.has(p))
      take(k.length ? [k[0], ...cur.filter((p) => p !== k[0])] : cur, day ? fmtDay(day) : 'Undated', '')
      cur = []
    }
    for (const p of sorted) {
      const t = when.get(p) ?? null
      if (last !== null && t !== null) {
        const gap = (Date.parse(t) - Date.parse(last)) / 3600e3
        if (t.slice(0, 10) !== last.slice(0, 10) || gap > 3) flush()
      } else if ((last === null) !== (t === null) && cur.length) flush()
      cur.push(p)
      last = t
    }
    flush()
  } else {
    const place = lib.db.prepare("SELECT id FROM trees WHERE key = 'place'").get() as { id: number } | undefined
    const byPlace = new Map<string, number[]>()
    const other: number[] = []
    const q = place ? lib.db.prepare("SELECT n.label FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id WHERE pn.photo_id = ? AND n.tree_id = ? AND pn.domain = 'public' ORDER BY n.label LIMIT 1") : null
    for (const p of photos) {
      if (used.has(p)) continue
      const r = q?.get(p, place!.id) as { label: string } | undefined
      if (r) byPlace.set(r.label, [...(byPlace.get(r.label) ?? []), p]); else other.push(p)
    }
    for (const [label, ids] of byPlace) take(ids, label, '')
    if (other.length) take(other, 'Other', '')
  }
  return { cover: coverId ? { photo: coverId, ...(nameOfOwner(lib, owner) ? { title: nameOfOwner(lib, owner).slice(0, 60) } : {}) } : null, groups }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
function fmtDay(d: string): string { const [y, m, dd] = d.split('-').map(Number); return y && m && dd ? `${dd} ${MONTHS[m - 1]} ${y}` : d }

function nameOfOwner(lib: Library, r: IORef): string {
  if (r.kind === 'story') return (lib.db.prepare('SELECT label FROM series_parts WHERE id = ?').get(r.partId) as { label: string } | undefined)?.label ?? ''
  return (lib.db.prepare('SELECT title FROM series WHERE id = ?').get(r.seriesId) as { title: string } | undefined)?.title ?? ''
}

/**
 * "Make the map set…" (spec §D.2): a Map Group (quick fill from the child Stories when there are any, else by visit),
 * a Story Icon and a Story Bar (thumbnails from that Map Group), all linked, all Draft, in one step (one Undo).
 */
export function makeMapSet(tx: Tx, lib: Library, partId: number): { mapGroup: number; icon: number; bar: number } {
  const p = lib.db.prepare('SELECT id, series_id FROM series_parts WHERE id = ? AND deleted = 0').get(partId) as { id: number; series_id: number } | undefined
  if (!p) throw new Error('That Story no longer exists.')
  const owner: IORef = { kind: 'story', seriesId: p.series_id, partId }
  const hasKids = !!lib.db.prepare('SELECT 1 FROM series_parts WHERE parent_id = ? AND deleted = 0').get(partId)
  let fill = fillMapGroup(lib, owner, hasKids ? 'children' : 'visit')
  if (hasKids && !fill.groups.length) fill = fillMapGroup(lib, owner, 'visit')
  const base = { ownerKind: 'story' as const, seriesId: p.series_id, partId }
  const mg = createIO(tx, lib, { ...base, type: 'map-group', slot: 'end' })
  const icon = createIO(tx, lib, { ...base, type: 'story-icon', slot: 'atlas' })
  const bar = createIO(tx, lib, { ...base, type: 'story-bar', slot: 'atlas' })
  const cur = (id: number): IOData => cleanData(JSON.parse((lib.db.prepare('SELECT data FROM image_objects WHERE id = ?').get(id) as { data: string }).data), lib.db.prepare('SELECT type FROM image_objects WHERE id = ?').pluck().get(id) as string)
  const m = cur(mg.id)
  updateIO(tx, lib, mg.id, { data: { items: fill.cover ? [{ ...(m.items[0] ?? {}), ...fill.cover }] : m.items, groups: fill.groups, links: { storyBar: bar.id } } })
  updateIO(tx, lib, bar.id, { data: { links: { mapGroup: mg.id } } })
  return { mapGroup: mg.id, icon: icon.id, bar: bar.id }
}
