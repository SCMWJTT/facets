// Editorial responses (0.8.0, Editorial Exchange Standard 1.1, sections 7 and 8): read response.json (or the CSV
// fallback, or a zip of either), check it against its request, and turn it into proposals the owner reviews one by
// one. Accepting writes ordinary Facets data (undoable) and records where the text came from. Nothing is applied
// without the owner's accept.
import fs from 'fs'
import path from 'path'
import type { Library, Tx } from '../../db/library'
import type { Identity, PhotoRow, Series } from '@shared/types'
import { applyRowEdits, assignNode, findOrCreatePath, readNodes, readPhotos, readTrees, removeNode, updateNode } from '../catalog'
import { noteChangeBelow, parseSources, readSeriesFull, updatePart, updateSeries, generalPerspectiveId } from '../series'
import { addNeed, finishPinsAndPoints, makeMilestone, setStoryPhotoTexts, storyPhotoIds, updateStory } from '../story'
import { readIdentity, setPhotoEditorial } from './notes'
import { normaliseField, normaliseType, refOf } from './request'
import { storeArticle } from '../articles'
import { unzip } from './zip'
import { ioCsvToResponse, ioProposals, ioWordNow, setIOWord, type RespIO } from './io'
import { readImageObjects } from '../imageobjects'

export interface EdRequest {
  id: number
  requestId: string
  type: string
  status: 'open' | 'answered' | 'closed'
  folder: string
  title: string
  createdAt: string
  answeredAt: string | null
  closedAt: string | null
  report: Report | null
  pending: number
  accepted: number
  rejected: number
}

export interface Report {
  writer: string
  importedAt: string
  items: number
  ignored: string[]
  tooLong: string[]
  flags: { ref?: string; text: string }[]
  sources: { id: string; text: string; url?: string }[]
  feature: string | null // folder of a Feature package, when one came back
  features?: string[] // 0.9: Feature articles stored in the library from this response
  notes: string | null
}

export interface EdItem {
  id: number
  objKind: 'photo' | 'part' | 'series' | 'node' | 'io' // 1.4: io = an Image Object
  objId: number
  field: string
  proposed: string
  previous: string | null
  extra: Record<string, unknown>
  status: 'pending' | 'accepted' | 'rejected' | 'undone'
  final: string | null
  sort: number
}

/** House-style limits (standard 6): longer text is listed, not refused. */
export const LIMITS: Record<string, number> = {
  'photo.title': 60, 'photo.caption': 220, 'photo.alt': 125, 'story.summary': 240, 'collection.summary': 240, 'collection.title': 120,
  'story.headline': 70, 'story.photoTitle': 60, 'story.photoCaption': 220
}
const WORD_LIMITS: Record<string, [number, number]> = {
  'photo.note': [0, 150], 'story.writeup': [200, 400], 'collection.narrative': [300, 800], 'node.description': [50, 150]
}
/** The field name of an item kind as the standard says it (1.2): part → story, series → collection. */
const levelOf = (kind: string): string => (kind === 'part' ? 'story' : kind === 'series' ? 'collection' : kind)

export function readRequests(lib: Library): EdRequest[] {
  const rows = lib.db.prepare('SELECT * FROM editorial_requests ORDER BY id DESC').all() as Record<string, unknown>[]
  const counts = new Map<string, number>()
  for (const r of lib.db.prepare("SELECT request_row AS r, status AS s, COUNT(*) AS n FROM editorial_items WHERE field != 'flag' GROUP BY request_row, status").all() as { r: number; s: string; n: number }[]) counts.set(`${r.r}:${r.s}`, r.n)
  return rows.map((r) => ({
    id: r.id as number,
    requestId: r.request_id as string,
    type: r.type as string,
    status: r.status as EdRequest['status'],
    folder: r.folder as string,
    title: r.title as string,
    createdAt: r.created_at as string,
    answeredAt: (r.answered_at as string) ?? null,
    closedAt: (r.closed_at as string) ?? null,
    report: r.report ? (JSON.parse(r.report as string) as Report) : null,
    pending: counts.get(`${r.id}:pending`) ?? 0,
    accepted: counts.get(`${r.id}:accepted`) ?? 0,
    rejected: counts.get(`${r.id}:rejected`) ?? 0
  }))
}

export function readItems(lib: Library, row: number): EdItem[] {
  return (lib.db.prepare('SELECT * FROM editorial_items WHERE request_row = ? ORDER BY sort, id').all(row) as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    objKind: r.obj_kind as EdItem['objKind'],
    objId: r.obj_id as number,
    field: r.field as string,
    proposed: r.proposed as string,
    previous: (r.previous as string) ?? null,
    extra: JSON.parse((r.extra as string) || '{}'),
    status: r.status as EdItem['status'],
    final: (r.final as string) ?? null,
    sort: r.sort as number
  }))
}

// ---------------------------------------------------------------- reading the response

interface RespPhoto { ref: string; title?: string; caption?: string; alt?: string; note?: string; keywords?: { use?: { node: string }[]; propose?: { label: string; tree?: string; parent?: string | null; aliases?: string[]; reason?: string }[] }; identity?: { name: string; confidence?: string; reason?: string; for?: string; mark?: number }[]; flags?: string[] }
interface Resp {
  format?: string
  standard?: string
  requestId?: string
  writer?: { name?: string; kind?: string; model?: string }
  /** 1.2 names: `collection` (one object) and `stories`; 1.1 names `series` and `parts` are still read. */
  collection?: { id: string; title?: string; summary?: string; narrative?: string; sources?: string[] } | null
  perspective?: string
  stories?: { collection: string; story: string; headline?: string; summary?: string; writeup?: string; sources?: string[]; photos?: { ref: string; title?: string; caption?: string }[]; needs?: ({ text: string; kind?: string } | string)[] }[]
  series?: { id: string; title?: string; summary?: string; narrative?: string; sources?: string[] }[]
  parts?: { series: string; part: string; headline?: string; summary?: string; writeup?: string; sources?: string[]; photos?: { ref: string; title?: string; caption?: string }[]; needs?: ({ text: string; kind?: string } | string)[] }[]
  photos?: RespPhoto[]
  nodes?: { id: string; description?: string }[]
  feature?: unknown
  sources?: { id: string; text: string; url?: string }[]
  flags?: { ref?: string; text: string }[]
  imageObjects?: RespIO[] // 1.4
}

/** Split one CSV line set (UTF-8, header row, quotes doubled). [test] */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  const t = text.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((x) => x.trim())) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim())) rows.push(row)
  const head = (rows.shift() ?? []).map((h) => h.trim().toLowerCase())
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}

/** The CSV fallback (standard 7.4) as a response object. */
export function csvToResponse(photosCsv: string | null, partsCsv: string | null, storyPhotosCsv: string | null = null): Resp {
  const list = (v: string): string[] => v.split(/;\s*/).map((x) => x.trim()).filter(Boolean)
  const out: Resp = { photos: [], parts: [], flags: [] }
  for (const r of photosCsv ? parseCsv(photosCsv) : []) {
    if (!r.ref) continue
    const p: RespPhoto = { ref: r.ref }
    for (const f of ['title', 'caption', 'alt', 'note'] as const) if (r[f]) p[f] = r[f]
    const use = list(r.keywords_use ?? '').map((node) => ({ node }))
    const propose = list(r.keywords_propose ?? '').map((x) => {
      const [label, tree, parent] = x.split(/\s*>\s*/)
      return { label, tree, parent: parent || null }
    })
    if (use.length || propose.length) p.keywords = { use, propose }
    if (r.identity) p.identity = list(r.identity).map((name) => ({ name }))
    if (r.flags) out.flags!.push(...list(r.flags).map((text) => ({ ref: r.ref, text })))
    out.photos!.push(p)
  }
  for (const r of partsCsv ? parseCsv(partsCsv) : []) {
    const ser = r.collection || r.series
    const part = r.story || r.part
    if (ser && part) out.parts!.push({ series: ser, part, headline: r.headline || undefined, summary: r.summary || undefined, writeup: r.writeup || undefined, sources: list(r.sources ?? ''), needs: list(r.needs ?? '') })
  }
  // 1.3: the Story's titles and captions for its photos.
  for (const r of storyPhotosCsv ? parseCsv(storyPhotosCsv) : []) {
    const ser = r.collection || r.series
    const part = r.story || r.part
    if (!ser || !part || !r.ref) continue
    let x = out.parts!.find((y) => y.series === ser && y.part === part)
    if (!x) out.parts!.push((x = { series: ser, part }))
    x.photos = [...(x.photos ?? []), { ref: r.ref, title: r.title || undefined, caption: r.caption || undefined }]
  }
  return out
}

/**
 * Find the response for a request: a chosen file (response.json, a CSV, or a zip), else the request's response
 * folder. A zip is unpacked into the response folder first. Returns the response and the folder it was read from.
 */
export function loadResponse(folder: string, chosen?: string | null): { resp: Resp; dir: string; notes: string | null } {
  const dir = path.join(folder, 'response')
  fs.mkdirSync(dir, { recursive: true })
  if (chosen && /\.zip$/i.test(chosen)) {
    for (const [name, data] of unzip(chosen)) {
      // Keep the part after ".../response/" (or the whole name when the zip holds the response files directly).
      const rel = name.includes('response/') ? name.slice(name.lastIndexOf('response/') + 'response/'.length) : name.split('/').slice(name.split('/').length > 1 && !/\.(json|csv|md)$/i.test(name.split('/')[0]) ? 1 : 0).join('/')
      if (!rel || rel.includes('..')) continue
      const to = path.join(dir, ...rel.split('/'))
      fs.mkdirSync(path.dirname(to), { recursive: true })
      fs.writeFileSync(to, data)
    }
    chosen = null
  } else if (chosen && path.dirname(chosen) !== dir) {
    fs.copyFileSync(chosen, path.join(dir, path.basename(chosen)))
  }
  const read = (n: string): string | null => {
    const f = path.join(dir, n)
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null
  }
  const notes = read('NOTES.md')
  const json = chosen && /\.json$/i.test(chosen) ? fs.readFileSync(chosen, 'utf8') : read('response.json')
  if (json) {
    try {
      return { resp: JSON.parse(json.replace(/^﻿/, '')) as Resp, dir, notes }
    } catch (e) {
      throw new Error(`response.json cannot be read: ${(e as Error).message}`)
    }
  }
  const pc = read('photos.csv')
  const pt = read('stories.csv') ?? read('parts.csv')
  const sp = read('story_photos.csv')
  const io = read('image_objects.csv')
  if (pc || pt || sp || io) return { resp: { ...csvToResponse(pc, pt, sp), ...(io ? { imageObjects: ioCsvToResponse(parseCsv(io)) } : {}) }, dir, notes }
  throw new Error(`No response found. Put response.json (or photos.csv and stories.csv) in ${dir}, or choose the file or zip.`)
}

// ---------------------------------------------------------------- import

const HTML = /<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i
const words = (t: string): number => t.trim().split(/\s+/).filter(Boolean).length

/**
 * Import a response for a request: check it, list what does not match, and add every proposal as pending for
 * review. Earlier pending proposals of the same request are replaced. Returns the report. [test]
 */
export function importResponse(lib: Library, row: number, resp0: Resp, extra: { dir?: string; notes?: string | null } = {}): Report {
  // 1.2 names, folded into the 1.1 ones that the rest of the import reads.
  const resp: Resp = {
    ...resp0,
    series: [...(resp0.series ?? []), ...(resp0.collection ? [resp0.collection] : [])],
    parts: [...(resp0.parts ?? []), ...(resp0.stories ?? []).map((x) => ({ series: x.collection, part: x.story, headline: x.headline, summary: x.summary, writeup: x.writeup, sources: x.sources, photos: x.photos, needs: x.needs }))]
  }
  const req = lib.db.prepare('SELECT * FROM editorial_requests WHERE id = ?').get(row) as Record<string, unknown> | undefined
  if (!req) throw new Error('That request no longer exists.')
  if (resp.format && !/^facets-editorial-response\/1/.test(resp.format)) throw new Error(`This is not an editorial response (format "${resp.format}").`)
  if (resp.requestId && resp.requestId !== req.request_id) throw new Error(`This response answers ${resp.requestId}, not ${req.request_id}.`)
  if (resp0.perspective && resp0.perspective !== 'general') throw new Error(`This response is written for the Perspective "${resp0.perspective}", which this library does not have (only "general").`)
  const spec = JSON.parse(req.spec as string) as { fields: string[]; photoIds: number[]; seriesId?: number; nodeIds?: number[]; features?: number[] }
  const fields = new Set(spec.fields.map(normaliseField))
  const photos = readPhotos(lib, spec.photoIds)
  const byRef = new Map<string, PhotoRow>()
  for (const p of photos) { byRef.set(refOf(p), p); byRef.set(p.rawKey, p); if (p.publicId) byRef.set(p.publicId, p) }
  const allSeries = readSeriesFull(lib)
  const seriesByPub = new Map(allSeries.map((s) => [s.publicId, s]))
  const nodes = readNodes(lib)
  const nodeByPub = new Map(nodes.map((n) => [n.publicId, n]))
  const ignored: string[] = []
  const tooLong: string[] = []
  const items: { kind: EdItem['objKind']; id: number; field: string; proposed: string; previous: string | null; extra?: Record<string, unknown> }[] = []
  // 0.10: a writer cites a photo by its ref (raw name); a raw name must never reach a website (privacy check), so
  // every ref in the text becomes the photo's Photo ID on import, as in Feature articles.
  const refPattern = byRef.size ? new RegExp(`\\b(${[...byRef.keys()].filter((k) => /^\d{8}-/.test(k)).sort((x, y) => y.length - x.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\.jpe?g)?\\b`, 'g') : null
  const publicRefs = (t: string): string => (refPattern ? t.replace(refPattern, (m0, r: string) => byRef.get(r)?.publicId ?? m0) : t)
  const text = (kind: EdItem['objKind'], id: number, field: string, value: unknown, previous: string, where: string): void => {
    if (value === undefined || value === null) return
    const v = ['writeup', 'narrative', 'summary', 'description', 'note', 'caption'].includes(field) ? publicRefs(String(value)) : String(value)
    const key = `${levelOf(kind)}.${field}`
    if (!fields.has(key)) { ignored.push(`${where}: ${field} was not asked for`); return }
    if (HTML.test(v)) { ignored.push(`${where}: ${field} holds HTML`); return }
    if (LIMITS[key] && v.length > LIMITS[key]) tooLong.push(`${where}: ${field} has ${v.length} characters (house style ${LIMITS[key]})`)
    if (WORD_LIMITS[key]) {
      const n = words(v)
      if (n > WORD_LIMITS[key][1] * 1.2) tooLong.push(`${where}: ${field} has ${n} words (house style ${WORD_LIMITS[key][0]}–${WORD_LIMITS[key][1]})`)
    }
    if (v === previous) return
    items.push({ kind, id, field, proposed: v, previous })
  }
  // Series and Parts.
  const srcText = (ids: string[] | undefined): string => (ids ?? []).map((id) => resp.sources?.find((s) => s.id === id)).filter(Boolean).map((s) => `${s!.text}${s!.url ? ` — ${s!.url}` : ''}`).join('\n')
  for (const s of resp.series ?? []) {
    const ser = seriesByPub.get(s.id)
    if (!ser || ser.id !== spec.seriesId) { ignored.push(`Collection ${s.id}: not in this request`); continue }
    const w = `${s.id}`
    text('series', ser.id, 'title', s.title, ser.title, w)
    text('series', ser.id, 'summary', s.summary, ser.summary, w)
    text('series', ser.id, 'narrative', s.narrative, ser.narrative, w)
    const src = srcText(s.sources)
    if (src && !ser.sources.includes(src)) items.push({ kind: 'series', id: ser.id, field: 'sources', proposed: [ser.sources.trim(), src].filter(Boolean).join('\n'), previous: ser.sources })
  }
  for (const p of resp.parts ?? []) {
    const ser = seriesByPub.get(p.series)
    const part = ser?.parts.find((x) => `p${x.no}` === p.part || x.name.toLowerCase() === String(p.part).toLowerCase())
    if (!ser || !part || ser.id !== spec.seriesId) { ignored.push(`Story ${p.series} ${p.part}: not in this request`); continue }
    const w = `${part.name}`
    text('part', part.id, 'headline', p.headline, part.headline, w)
    text('part', part.id, 'summary', p.summary, part.summary, w)
    text('part', part.id, 'writeup', p.writeup, part.writeup, w)
    // 1.3: Story sources land on the Story (1.2 writers' sources on a Story still land on the Collection).
    const src = srcText(p.sources)
    if (src) {
      if (fields.has('story.sources')) {
        const cur = part.sources.map((x) => `${x.text}${x.url ? ` — ${x.url}` : ''}`).join('\n')
        const merged = [...new Set([...cur.split('\n'), ...src.split('\n')].filter(Boolean))].join('\n')
        if (merged !== cur) items.push({ kind: 'part', id: part.id, field: 'sources', proposed: merged, previous: cur })
      } else if (!ser.sources.includes(src)) items.push({ kind: 'series', id: ser.id, field: 'sources', proposed: [ser.sources.trim(), src].filter(Boolean).join('\n'), previous: ser.sources })
    }
    // 1.3: the Story's own titles and captions for its photos (D9: also offered as the photo's own when it has none).
    if (p.photos?.length) {
      if (!fields.has('story.photos')) ignored.push(`${w}: photo titles and captions for the Story were not asked for`)
      else {
        const inside = new Set(storyPhotoIds(lib, part.id))
        const seenT = new Set<string>()
        for (const ph of p.photos) {
          const photo = byRef.get(String(ph.ref ?? '').replace(/\.jpe?g$/i, ''))
          if (!photo || !inside.has(photo.id)) { ignored.push(`${w}: photo ${ph.ref} is not in this Story`); continue }
          const cur = part.texts[photo.id] ?? { title: '', caption: '' }
          for (const [f, v, own] of [['photoTitle', ph.title, photo.title], ['photoCaption', ph.caption, photo.caption]] as const) {
            if (v === undefined || v === null) continue
            const val = String(v)
            if (HTML.test(val)) { ignored.push(`${w} ${photo.rawKey}: ${f === 'photoTitle' ? 'title' : 'caption'} holds HTML`); continue }
            const lim = LIMITS[`story.${f}`]
            if (lim && val.length > lim) tooLong.push(`${w} ${refOf(photo)}: ${f === 'photoTitle' ? 'title' : 'caption'} has ${val.length} characters (house style ${lim})`)
            if (f === 'photoTitle') { if (seenT.has(val.toLowerCase())) tooLong.push(`${w}: the title "${val}" is used twice in this Story`); seenT.add(val.toLowerCase()) }
            const prev = f === 'photoTitle' ? cur.title : cur.caption
            if (val === prev) continue
            items.push({ kind: 'part', id: part.id, field: f, proposed: val, previous: prev, extra: { photo: photo.id, ref: refOf(photo), useAsOwn: !String(own ?? '').trim() } })
          }
        }
      }
    }
    // 1.3: suggested needs, each accepted on its own.
    for (const nd of p.needs ?? []) {
      const t = typeof nd === 'string' ? nd : nd?.text
      if (!t || !String(t).trim()) continue
      if (!fields.has('story.needs')) { ignored.push(`${w}: needs were not asked for`); break }
      if (part.needs.some((x) => x.text.toLowerCase() === String(t).trim().toLowerCase())) continue
      items.push({ kind: 'part', id: part.id, field: 'need', proposed: String(t).trim(), previous: null, extra: { kind: typeof nd === 'string' ? 'imagery' : nd.kind ?? 'imagery' } })
    }
  }
  // Photos.
  const vocabTree = new Map(readTrees(lib).map((t) => [t.key, t]))
  for (const r of resp.photos ?? []) {
    const p = byRef.get(String(r.ref ?? '').replace(/\.jpe?g$/i, ''))
    if (!p) { ignored.push(`Photo ${r.ref}: not in this request`); continue }
    const w = refOf(p)
    for (const f of ['title', 'caption', 'alt', 'note'] as const) text('photo', p.id, f, r[f], p[f], w)
    if (r.keywords && fields.has('photo.keywords')) {
      for (const u of r.keywords.use ?? []) {
        const n = nodeByPub.get(u.node)
        if (!n || n.retired) { ignored.push(`${w}: keyword ${u.node} is not in the library`); continue }
        if (p.nodes.includes(n.id) && !p.internal.includes(n.id)) continue
        items.push({ kind: 'photo', id: p.id, field: 'keyword', proposed: n.label, previous: null, extra: { node: n.id } })
      }
      for (const k of r.keywords.propose ?? []) {
        if (!k?.label) continue
        const parent = k.parent ? nodeByPub.get(k.parent) : undefined
        const tree = vocabTree.get(k.tree ?? '') ?? (parent ? readTrees(lib).find((t) => t.id === parent.treeId) : undefined) ?? vocabTree.get('subject')
        items.push({ kind: 'photo', id: p.id, field: 'newKeyword', proposed: k.label, previous: null, extra: { tree: tree?.id ?? null, treeName: tree?.name ?? '', parent: parent?.id ?? null, parentPath: parent ? parent.label : '', aliases: k.aliases ?? [], reason: k.reason ?? '' } })
      }
    }
    for (const s of r.identity ?? []) {
      if (!s?.name) continue
      items.push({ kind: 'photo', id: p.id, field: 'identity', proposed: s.name, previous: null, extra: { confidence: s.confidence ?? '', reason: s.reason ?? '', for: s.for ?? '', mark: s.mark ?? null } })
    }
    for (const f of r.flags ?? []) items.push({ kind: 'photo', id: p.id, field: 'flag', proposed: f, previous: null })
  }
  // 1.4: Image Objects: words only, matched by IO id; only what the request's `wants` named.
  const asked = (spec as { ios?: Record<string, string[]> }).ios ?? {}
  if (resp.imageObjects?.length || Object.keys(asked).length) {
    const ioPhotoIds = [...new Set(readImageObjects(lib).filter((o) => asked[o.ioId]).flatMap((o) => [...o.items.map((i) => i.photo), ...(o.groups ?? []).flatMap((g) => [g.representative.photo, ...g.members.map((m) => m.photo)])]))]
    const ioRef = new Map(readPhotos(lib, ioPhotoIds).map((p) => [p.id, refOf(p)]))
    const ioClean = (t: string): string => publicRefs(t)
    for (const x of ioProposals(lib, resp.imageObjects, asked, (id) => ioRef.get(id) ?? null, ignored, tooLong, ioClean)) {
      if (!fields.has(x.field.split('.').slice(0, 2).join('.'))) { ignored.push(`Image Object ${String(x.extra.ioId).slice(0, 11)}…: ${x.field.slice(3)} was not asked for`); continue }
      items.push({ kind: 'io', id: x.id, field: x.field, proposed: x.proposed, previous: x.previous, extra: x.extra })
    }
  }
  for (const n of resp.nodes ?? []) {
    const node = nodeByPub.get(n.id)
    if (!node || !(spec.nodeIds ?? []).includes(node.id)) { ignored.push(`Album ${n.id}: not in this request`); continue }
    text('node', node.id, 'description', n.description, node.description, node.label)
  }
  const flags: Report['flags'] = []
  for (const f of resp.flags ?? []) {
    const p = f.ref ? byRef.get(f.ref.replace(/\.jpe?g$/i, '')) : undefined
    if (p) items.push({ kind: 'photo', id: p.id, field: 'flag', proposed: f.text, previous: null })
    else flags.push(f)
  }
  // Feature packages (1.2): every response/feature/<slug>/ that matches a Feature Story of the request is stored in the
  // library (the previous version kept) and linked to it (spec §5.4).
  let feature: string | null = null
  const stored: string[] = []
  if (extra.dir && fs.existsSync(path.join(extra.dir, 'feature'))) {
    const dirs = fs.readdirSync(path.join(extra.dir, 'feature'), { withFileTypes: true }).filter((d) => d.isDirectory())
    if (dirs.length) feature = path.join(extra.dir, 'feature', dirs[0].name)
    const ser0 = spec.seriesId ? allSeries.find((s) => s.id === spec.seriesId) : undefined
    for (const d of dirs) {
      const st = ser0?.parts.find((x) => x.kind === 'feature' && x.slug === d.name)
      if (!st) { ignored.push(`Feature package ${d.name}: no Feature Story with that slug in this request`); continue }
      if (!fields.has('feature')) { ignored.push(`Feature package ${d.name}: an article was not asked for`); continue }
      const a = storeArticle(lib, st.id, path.join(extra.dir, 'feature', d.name), req.request_id as string)
      stored.push(`${st.name}: ${a.words} words${a.problems.length ? `; problems: ${a.problems.join('; ')}` : ''}`)
    }
  }
  // Order: Series › Part (tree order) › photo (request order), then Albums.
  const ser = spec.seriesId ? allSeries.find((s) => s.id === spec.seriesId) : undefined
  const partOrder = new Map((ser?.parts ?? []).map((p, i) => [p.id, i]))
  const photoOrder = new Map(spec.photoIds.map((id, i) => [id, i]))
  const rank = (it: (typeof items)[number]): number =>
    it.kind === 'series' ? 0 : it.kind === 'part' ? 1000 + (partOrder.get(it.id) ?? 0) : it.kind === 'io' ? 50000 + it.id : it.kind === 'photo' ? 100000 + (photoOrder.get(it.id) ?? 0) * 100 : 900000
  items.sort((a, b) => rank(a) - rank(b))
  const report: Report = {
    writer: [resp.writer?.name, resp.writer?.model].filter(Boolean).join(' · ') || 'unknown writer',
    importedAt: new Date().toISOString(),
    items: items.filter((i) => i.field !== 'flag').length,
    ignored,
    tooLong,
    flags,
    sources: resp.sources ?? [],
    feature,
    features: stored,
    notes: extra.notes ?? null
  }
  lib.db.transaction(() => {
    lib.db.prepare("DELETE FROM editorial_items WHERE request_row = ? AND status = 'pending'").run(row)
    const ins = lib.db.prepare('INSERT INTO editorial_items (request_row, obj_kind, obj_id, field, proposed, previous, extra, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    items.forEach((it, i) => ins.run(row, it.kind, it.id, it.field, it.proposed, it.previous, JSON.stringify(it.extra ?? {}), i + 1))
    lib.db.prepare("UPDATE editorial_requests SET status = 'answered', answered_at = ?, report = ? WHERE id = ?").run(report.importedAt, JSON.stringify(report), row)
  })()
  lib.log(`Editorial response for ${req.request_id}: ${report.items} proposals, ${ignored.length} ignored`)
  return report
}

// ---------------------------------------------------------------- review

function itemRow(lib: Library, itemId: number): EdItem & { requestRow: number; requestId: string } {
  const r = lib.db.prepare('SELECT i.*, q.request_id AS rid FROM editorial_items i JOIN editorial_requests q ON q.id = i.request_row WHERE i.id = ?').get(itemId) as Record<string, unknown> | undefined
  if (!r) throw new Error('That proposal no longer exists.')
  return {
    id: r.id as number, objKind: r.obj_kind as EdItem['objKind'], objId: r.obj_id as number, field: r.field as string, proposed: r.proposed as string,
    previous: (r.previous as string) ?? null, extra: JSON.parse((r.extra as string) || '{}'), status: r.status as EdItem['status'], final: (r.final as string) ?? null,
    sort: r.sort as number, requestRow: r.request_row as number, requestId: r.rid as string
  }
}

function provenance(tx: Tx, lib: Library, kind: string, id: number, field: string, source: string, requestId: string | null): void {
  const r = lib.db.prepare('SELECT id FROM editorial_provenance WHERE obj_kind = ? AND obj_id = ? AND field = ?').get(kind, id, field) as { id: number } | undefined
  const at = new Date().toISOString()
  if (r) {
    tx.set('editorial_provenance', r.id, 'source', source)
    tx.set('editorial_provenance', r.id, 'request_id', requestId)
    tx.set('editorial_provenance', r.id, 'at', at)
  } else tx.insert('editorial_provenance', { obj_kind: kind, obj_id: id, field, source, request_id: requestId, at })
}

const sourcesFromLines = (t: string): { text: string; url: string }[] =>
  t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(.*?)\s+—\s+(https?:\/\/\S+)$/.exec(l); return m ? { text: m[1].trim(), url: m[2] } : /^https?:\/\//.test(l) ? { text: l, url: l } : { text: l, url: '' } })

/** The Story's own text for a photo (General Perspective). */
function storyPhotoText(lib: Library, partId: number, photoId: number): { title: string; caption: string } {
  const r = lib.db.prepare('SELECT title, caption FROM story_perspective_photos WHERE part_id = ? AND perspective_id = ? AND photo_id = ?').get(partId, generalPerspectiveId(lib), photoId) as { title: string; caption: string } | undefined
  return r ?? { title: '', caption: '' }
}

/** The current value of a text field on its object. */
function currentText(lib: Library, kind: string, id: number, field: string, extra: Record<string, unknown> = {}): string | null {
  if (kind === 'io') return ioWordNow(lib, id, field, extra)
  if (kind === 'part' && field === 'headline') return (lib.db.prepare('SELECT headline FROM story_perspectives WHERE part_id = ? AND perspective_id = ?').get(id, generalPerspectiveId(lib)) as { headline: string } | undefined)?.headline ?? ''
  if (kind === 'part' && (field === 'photoTitle' || field === 'photoCaption')) { const t = storyPhotoText(lib, id, extra.photo as number); return field === 'photoTitle' ? t.title : t.caption }
  if (kind === 'part' && field === 'sources') return parseSources((lib.db.prepare('SELECT sources FROM series_parts WHERE id = ?').get(id) as { sources: string } | undefined)?.sources).map((x) => `${x.text}${x.url ? ` — ${x.url}` : ''}`).join('\n')
  const col = ({ narrative: 'narrative', summary: 'summary', title: 'title', sources: 'sources', writeup: 'writeup', caption: 'caption', alt: 'alt', note: 'note', description: 'description' } as Record<string, string>)[field]
  if (!col) return null
  const table = kind === 'photo' ? 'photos' : kind === 'series' ? 'series' : kind === 'part' ? 'series_parts' : 'nodes'
  const r = lib.db.prepare(`SELECT ${col} AS v FROM ${table} WHERE id = ?`).get(id) as { v: string } | undefined
  return r ? r.v : null
}

/**
 * Accept one proposal, optionally edited (`value`). Text goes into its field; a keyword is assigned (a new keyword
 * is made Internal first); an identity suggestion becomes a confirmed identity. Records provenance (`ai` or, when
 * edited, `owner`). Undoable. [test]
 */
export function acceptItem(tx: Tx, lib: Library, itemId: number, value?: string, opts: { useAsOwn?: boolean } = {}): string {
  const it = itemRow(lib, itemId)
  if (it.status !== 'pending') throw new Error('This proposal has already been decided.')
  if (it.field === 'flag') throw new Error('A flag is a note for you; there is nothing to accept.')
  const v = value !== undefined ? value : it.proposed
  const source = value !== undefined && value !== it.proposed ? 'owner' : 'ai'
  const extra: Record<string, unknown> = { ...it.extra }
  if (it.objKind === 'io') {
    // 1.4: into the Image Object's own words (a Ready one stays Ready; the next queue sync makes its Update order).
    setIOWord(tx, lib, it.objId, it.field, it.extra, v)
  } else if (it.field === 'keyword') {
    const node = it.extra.node as number
    assignNode(tx, lib, [it.objId], node)
    extra.added = true
  } else if (it.field === 'newKeyword') {
    const tree = (it.extra.tree as number | null) ?? (lib.db.prepare("SELECT id FROM trees WHERE key = 'subject'").get() as { id: number }).id
    const parent = it.extra.parent as number | null
    const labels = v.split(/\s*(?:>|›)\s*/).filter(Boolean)
    const before = new Set((lib.db.prepare('SELECT id FROM nodes').all() as { id: number }[]).map((r) => r.id))
    const nid = parent !== null ? findOrCreatePath(tx, lib, tree, labels, parent) : findOrCreatePath(tx, lib, tree, (lib.db.prepare("SELECT key FROM trees WHERE id = ?").get(tree) as { key: string }).key === 'subject' ? ['Unsorted', ...labels] : labels)
    if (!nid) throw new Error('The keyword could not be made.')
    if (!before.has(nid)) {
      tx.set('nodes', nid, 'domain', 'internal')
      if ((it.extra.aliases as string[] | undefined)?.length) updateNode(tx, nid, { aliases: it.extra.aliases as string[] })
      extra.created = nid
    }
    assignNode(tx, lib, [it.objId], nid, { domain: 'internal' })
    extra.node = nid
    extra.added = true
  } else if (it.field === 'identity') {
    const list = readIdentity(lib, it.objId)
    const node = readNodes(lib).find((n) => !n.retired && (n.label.toLowerCase() === v.toLowerCase() || n.aliases.some((a) => a.toLowerCase() === v.toLowerCase())))
    const f = String(it.extra.for ?? '').trim().toLowerCase()
    const no = it.extra.mark ? Number(it.extra.mark) : /^\d+$/.test(f) ? Number(f) : 0
    const target = no >= 1 && no <= list.length ? no - 1 : f ? list.findIndex((x) => x.name.toLowerCase() === f || (!!x.note && x.note.toLowerCase() === f)) : -1
    const entry: Identity = { name: v, status: 'confirmed', node: node?.id ?? null, note: String(it.extra.reason ?? ''), box: target >= 0 ? list[target].box : null }
    const next = target >= 0 ? list.map((x, i) => (i === target ? { ...entry, note: x.note || entry.note } : x)) : [...list, entry]
    setPhotoEditorial(tx, lib, [it.objId], { identity: next })
  } else if (it.objKind === 'photo') {
    if (it.field === 'title') applyRowEdits(tx, [{ id: it.objId, field: 'title', value: v }])
    else applyRowEdits(tx, [{ id: it.objId, field: it.field as 'caption' | 'alt' | 'note', value: v }])
  } else if (it.objKind === 'series') {
    updateSeries(tx, lib, it.objId, { [it.field]: v } as Record<string, string>)
  } else if (it.objKind === 'part') {
    const row = lib.db.prepare('SELECT series_id, parent_id FROM series_parts WHERE id = ?').get(it.objId) as { series_id: number; parent_id: number | null }
    if (it.field === 'headline') updateStory(tx, lib, it.objId, { headline: v })
    else if (it.field === 'sources') updateStory(tx, lib, it.objId, { sources: sourcesFromLines(v) })
    else if (it.field === 'need') extra.needId = addNeed(tx, lib, it.objId, v, (it.extra.kind as 'imagery') ?? 'imagery')
    else if (it.field === 'photoTitle' || it.field === 'photoCaption') {
      const photo = it.extra.photo as number
      setStoryPhotoTexts(tx, lib, it.objId, [{ photoId: photo, [it.field === 'photoTitle' ? 'title' : 'caption']: v }])
      // D9: also the photo's own text when it has none and the owner leaves "use as the photo's own" ticked.
      const useAsOwn = opts.useAsOwn ?? !!it.extra.useAsOwn
      const col = it.field === 'photoTitle' ? 'title' : 'caption'
      const own = (lib.db.prepare(`SELECT ${col} AS v FROM photos WHERE id = ?`).get(photo) as { v: string } | undefined)?.v ?? ''
      if (useAsOwn && !own.trim()) { applyRowEdits(tx, [{ id: photo, field: col, value: v }]); extra.ownSet = true }
      extra.useAsOwn = useAsOwn
    } else {
      updatePart(tx, lib, row.series_id, it.objId, { [it.field]: v })
      // 0.10 review prompts: a child Story's narrative accepted from a request counts against its parent.
      if (it.field === 'writeup') noteChangeBelow(tx, lib, row.series_id, row.parent_id)
    }
  } else if (it.objKind === 'node') {
    updateNode(tx, it.objId, { description: v })
  }
  if (it.objKind === 'io') provenance(tx, lib, 'io', it.objId, `${it.field.slice(3)}${it.extra.ref ? `:${String(it.extra.ref)}` : ''}${it.extra.n ? `#${String(it.extra.n)}` : ''}`, source, it.requestId)
  else if (!['keyword', 'newKeyword', 'identity', 'need', 'photoTitle', 'photoCaption'].includes(it.field)) provenance(tx, lib, it.objKind, it.objId, it.field, source, it.requestId)
  if (it.objKind === 'io') tx.touchedTables.add('image_objects')
  tx.set('editorial_items', it.id, 'status', 'accepted')
  tx.set('editorial_items', it.id, 'final', v)
  tx.set('editorial_items', it.id, 'decided_at', new Date().toISOString())
  tx.set('editorial_items', it.id, 'extra', JSON.stringify(extra))
  closeIfDone(tx, lib, it.requestRow)
  tx.touchedTables.add('series')
  tx.touchedTables.add('nodes')
  return it.field
}

export function rejectItem(tx: Tx, lib: Library, itemId: number): void {
  const it = itemRow(lib, itemId)
  if (it.status !== 'pending') return
  tx.set('editorial_items', it.id, 'status', 'rejected')
  tx.set('editorial_items', it.id, 'decided_at', new Date().toISOString())
  closeIfDone(tx, lib, it.requestRow)
}

function closeIfDone(tx: Tx, lib: Library, row: number): void {
  const left = (lib.db.prepare("SELECT COUNT(*) AS n FROM editorial_items WHERE request_row = ? AND status = 'pending' AND field != 'flag'").get(row) as { n: number }).n
  if (left === 0) closeRequest(tx, lib, row)
}

export interface CloseOptions { makeKey: boolean; clear: boolean }
export const DEFAULT_CLOSE: CloseOptions = { makeKey: true, clear: true }

/** What happens when a request closes (set on the review screen before the last decision; spec D10, D11). */
export function setCloseOptions(lib: Library, row: number, o: Partial<CloseOptions>): CloseOptions {
  const r = lib.db.prepare('SELECT spec FROM editorial_requests WHERE id = ?').get(row) as { spec: string } | undefined
  if (!r) throw new Error('That request no longer exists.')
  const sp = JSON.parse(r.spec) as Record<string, unknown>
  const next = { ...DEFAULT_CLOSE, ...(sp.close as Partial<CloseOptions> | undefined), ...o }
  lib.db.prepare('UPDATE editorial_requests SET spec = ? WHERE id = ?').run(JSON.stringify({ ...sp, close: next }), row)
  return next
}

/**
 * Close a request (1.3 §9.12): the pinned photos of the Stories written become Key and the points and pins are
 * cleared (as chosen; both on by default; the request folder keeps a copy), and a milestone is made of every Story
 * and Collection the request changed. Part of the same undoable step as the last decision. [test]
 */
export function closeRequest(tx: Tx, lib: Library, row: number): { keyed: number; cleared: number; milestones: number } {
  const req = lib.db.prepare('SELECT request_id, spec, status FROM editorial_requests WHERE id = ?').get(row) as { request_id: string; spec: string; status: string } | undefined
  if (!req) throw new Error('That request no longer exists.')
  if (req.status === 'closed') return { keyed: 0, cleared: 0, milestones: 0 }
  const sp = JSON.parse(req.spec) as { type: string; seriesId?: number; targets?: number[]; close?: Partial<CloseOptions> }
  const opts = { ...DEFAULT_CLOSE, ...(sp.close ?? {}) }
  const type = normaliseType(sp.type)
  const targets = (type === 'story' || type === 'collection') ? (sp.targets ?? []).filter((id) => lib.db.prepare('SELECT 1 FROM series_parts WHERE id = ? AND deleted = 0').get(id)) : []
  const f = finishPinsAndPoints(tx, lib, targets, opts)
  if (type === 'collection' && opts.clear && sp.seriesId) {
    const b = (lib.db.prepare('SELECT brief FROM series WHERE id = ?').get(sp.seriesId) as { brief: string } | undefined)?.brief ?? ''
    if (b.trim()) tx.set('series', sp.seriesId, 'brief', '')
  }
  // Milestones: each Story and Collection with an accepted change from this request.
  const changed = lib.db.prepare("SELECT DISTINCT obj_kind, obj_id FROM editorial_items WHERE request_row = ? AND status = 'accepted' AND obj_kind IN ('part', 'series')").all(row) as { obj_kind: string; obj_id: number }[]
  let milestones = 0
  for (const c of changed) {
    const kind = c.obj_kind === 'part' ? 'story' : 'collection'
    const ok = kind === 'story' ? lib.db.prepare('SELECT 1 FROM series_parts WHERE id = ? AND deleted = 0').get(c.obj_id) : lib.db.prepare('SELECT 1 FROM series WHERE id = ? AND deleted = 0').get(c.obj_id)
    if (!ok) continue
    makeMilestone(tx, lib, kind, c.obj_id, { made: 'request', requestId: req.request_id })
    milestones++
  }
  tx.set('editorial_requests', row, 'status', 'closed')
  tx.set('editorial_requests', row, 'closed_at', new Date().toISOString())
  tx.touchedTables.add('series')
  return { ...f, milestones }
}

/**
 * Accept every remaining proposal of a request, or of one object. Replacements of the owner's existing text are
 * skipped (they need their own accept), and so are new keywords and identities. Returns how many were accepted. [test]
 */
export function acceptAll(tx: Tx, lib: Library, row: number, scope: { kind?: string; id?: number } = {}): { accepted: number; skipped: number } {
  let accepted = 0
  let skipped = 0
  for (const it of readItems(lib, row)) {
    if (it.status !== 'pending' || it.field === 'flag') continue
    if (scope.kind && (it.objKind !== scope.kind || it.objId !== scope.id)) continue
    const replaces = it.previous !== null && it.previous.trim() !== '' && it.field !== 'sources'
    if (replaces || it.field === 'newKeyword' || it.field === 'identity' || it.field === 'need') { skipped++; continue }
    acceptItem(tx, lib, it.id)
    accepted++
  }
  return { accepted, skipped }
}

/**
 * Undo an import: every accepted text that has not been edited since goes back to what it was; accepted keywords
 * are taken off again. The proposals become "undone" and the request open for review again. [test]
 */
export function undoImport(tx: Tx, lib: Library, row: number): { restored: number; kept: number } {
  let restored = 0
  let kept = 0
  for (const it of readItems(lib, row)) {
    if (it.status !== 'accepted') continue
    if (it.field === 'keyword' || it.field === 'newKeyword') {
      if (it.extra.added && typeof it.extra.node === 'number') removeNode(tx, lib, [it.objId], it.extra.node)
      restored++
    } else if (it.field === 'identity') {
      kept++
      continue
    } else if (it.field === 'need') {
      if (typeof it.extra.needId === 'number' && lib.db.prepare('SELECT id FROM story_needs WHERE id = ?').get(it.extra.needId)) tx.delete('story_needs', it.extra.needId)
      restored++
    } else {
      const now = currentText(lib, it.objKind, it.objId, it.field, it.extra)
      if (now !== it.final) { kept++; continue }
      const prev = it.previous ?? ''
      if (it.objKind === 'io') setIOWord(tx, lib, it.objId, it.field, it.extra, prev)
      else if (it.objKind === 'part' && it.field === 'headline') updateStory(tx, lib, it.objId, { headline: prev })
      else if (it.objKind === 'part' && it.field === 'sources') updateStory(tx, lib, it.objId, { sources: sourcesFromLines(prev) })
      else if (it.objKind === 'part' && (it.field === 'photoTitle' || it.field === 'photoCaption')) {
        const photo = it.extra.photo as number
        const col = it.field === 'photoTitle' ? 'title' : 'caption'
        setStoryPhotoTexts(tx, lib, it.objId, [{ photoId: photo, [col]: prev }])
        if (it.extra.ownSet) {
          const own = (lib.db.prepare(`SELECT ${col} AS v FROM photos WHERE id = ?`).get(photo) as { v: string } | undefined)?.v ?? ''
          if (own === it.final) applyRowEdits(tx, [{ id: photo, field: col, value: '' }])
        }
      } else if (it.objKind === 'photo') applyRowEdits(tx, [{ id: it.objId, field: it.field as 'title', value: prev }])
      else if (it.objKind === 'series') updateSeries(tx, lib, it.objId, { [it.field]: prev } as Record<string, string>)
      else if (it.objKind === 'part') {
        const sid = (lib.db.prepare('SELECT series_id FROM series_parts WHERE id = ?').get(it.objId) as { series_id: number }).series_id
        if (it.field === 'summary' || it.field === 'writeup') tx.set('series_parts', it.objId, it.field, prev)
        else updatePart(tx, lib, sid, it.objId, { [it.field]: prev })
      } else if (it.objKind === 'node') updateNode(tx, it.objId, { description: prev })
      restored++
    }
    tx.set('editorial_items', it.id, 'status', 'undone')
  }
  tx.set('editorial_requests', row, 'status', 'answered')
  tx.touchedTables.add('series')
  tx.touchedTables.add('nodes')
  return { restored, kept }
}

/** Where each field's text came from (for the editor's small "AI" marks). */
export function readProvenance(lib: Library, kind: string, ids: number[]): { id: number; field: string; source: string; requestId: string | null }[] {
  if (!ids.length) return []
  return (lib.db.prepare(`SELECT obj_id AS id, field, source, request_id AS requestId FROM editorial_provenance WHERE obj_kind = ? AND obj_id IN (${ids.join(',')})`).all(kind) as { id: number; field: string; source: string; requestId: string | null }[])
}

export type { Resp as EditorialResponse }
export const seriesOf = (lib: Library, id: number): Series | undefined => readSeriesFull(lib, [id])[0]

// ---------------------------------------------------------------- answers waiting, editorial state (0.9)

/**
 * Open requests whose response folder now holds an answer that can be read (spec §6.4): response.json that parses,
 * photos.csv / stories.csv / parts.csv, or a zip. Facets checks this every few seconds; import is then one click. [test]
 */
export const STABLE_MS = 3000
export function answersReady(lib: Library): { row: number; requestId: string; file: string }[] {
  const out: { row: number; requestId: string; file: string }[] = []
  for (const r of lib.db.prepare("SELECT id, request_id, folder FROM editorial_requests WHERE status = 'open'").all() as { id: number; request_id: string; folder: string }[]) {
    const dir = path.join(r.folder, 'response')
    if (!fs.existsSync(dir)) continue
    const json = path.join(dir, 'response.json')
    // 1.3: ready only when response.json parses and has not changed for 3 seconds (the writer writes it last).
    if (fs.existsSync(json) && Date.now() - fs.statSync(json).mtimeMs < STABLE_MS) continue
    if (fs.existsSync(json)) {
      try { const v = JSON.parse(fs.readFileSync(json, 'utf8').replace(/^﻿/, '')) as Resp; if (!v.requestId || v.requestId === r.request_id) { out.push({ row: r.id, requestId: r.request_id, file: json }); continue } } catch { /* still being written */ }
    }
    const other = fs.readdirSync(dir).find((n) => (/^(photos|stories|parts|story_photos)\.csv$/i.test(n) || /\.zip$/i.test(n)) && Date.now() - fs.statSync(path.join(dir, n)).mtimeMs >= STABLE_MS)
    if (other) out.push({ row: r.id, requestId: r.request_id, file: path.join(dir, other) })
  }
  return out
}

export type EditorialState = 'needs' | 'requested' | 'review' | 'done'

/**
 * Editorial state of a Collection and each of its Stories (spec §6.7), derived, never stored. [test]
 * - review: proposals for it are waiting; - requested: an open request covers it; - needs: summary or write-up
 * (Collection: summary or narrative) empty; - done: otherwise.
 */
export function editorialState(lib: Library, sid: number): { collection: EditorialState; stories: Record<number, EditorialState> } {
  const s = readSeriesFull(lib, [sid])[0]
  if (!s) throw new Error('That Collection no longer exists.')
  const requested = new Set<string>()
  for (const r of lib.db.prepare("SELECT spec FROM editorial_requests WHERE status IN ('open', 'answered')").all() as { spec: string }[]) {
    const sp = JSON.parse(r.spec) as { type: string; seriesId?: number; partId?: number; targets?: number[] }
    if (sp.seriesId !== sid) continue
    const t = normaliseType(sp.type)
    if (t === 'collection' || t === 'story' && sp.partId === undefined) { requested.add('c'); s.parts.forEach((p) => requested.add(`p${p.id}`)) }
    for (const id of sp.targets ?? (sp.partId ? [sp.partId] : [])) requested.add(`p${id}`)
  }
  const pending = new Set<string>()
  for (const r of lib.db.prepare("SELECT obj_kind, obj_id FROM editorial_items WHERE status = 'pending' AND field != 'flag' AND obj_kind IN ('series', 'part')").all() as { obj_kind: string; obj_id: number }[])
    pending.add(r.obj_kind === 'series' ? `s${r.obj_id}` : `p${r.obj_id}`)
  const state = (key: string, reqKey: string, empty: boolean): EditorialState => (pending.has(key) ? 'review' : requested.has(reqKey) ? 'requested' : empty ? 'needs' : 'done')
  return {
    collection: state(`s${sid}`, 'c', !s.summary.trim() || !s.narrative.trim()),
    stories: Object.fromEntries(s.parts.map((p) => [p.id, state(`p${p.id}`, `p${p.id}`, !p.summary.trim() || !p.writeup.trim())]))
  }
}
