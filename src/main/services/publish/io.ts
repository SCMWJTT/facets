// 0.12: Image Objects in a delivery (docs/IO_Standard_0.1.md, build spec §4–§6). The records go in
// manifest.json.imageObjects, the complete list for the site, only for sites with "Send Image Objects" on.
// fitIO is used both when the records are made and in the merge, so "everything ordered = fresh" stays true.
import type { Library } from '../../db/library'
import { cleanMark, ioType, optGet, optShown, optVal, paragraphs, plainText, quoteOf, type ImageObject, type IOMark, type IOOverlay, type IORef, type IOTypeDef, type IOOptions, type Pt } from '@shared/io-types'
import { readImageObjects } from '../imageobjects'
import type { Content, Records, SeriesRecord } from './build'

export const IO_STANDARD = '0.2'

/** 0.2: a mark as sent (shape, its geometry, label, note; colour and labelOnPhoto when chosen). */
export type IORecordMark = {
  shape: 'point' | 'rect' | 'arrow' | 'circle' | 'line'
  at?: Pt; box?: [number, number, number, number]; from?: Pt; to?: Pt; points?: Pt[]
  label: string; note: string; colour?: string; labelOnPhoto?: boolean
}

export type IORecordRef = { kind: 'story'; collectionId: string; storyId: string } | { kind: 'collection'; collectionId: string }

export interface IORecordItem {
  photoId: string
  crop?: [number, number, number, number]
  keep?: [number, number, number, number]
  marks?: IORecordMark[]
  title?: string
  caption?: string
  alt?: string
}

export interface IORecord {
  id: string
  type: string
  revision: number
  owner: IORecordRef | { kind: 'site' }
  placement: { slot: string; order: number; anchor?: { quote: string; side: 'before' | 'after' } }
  items?: IORecordItem[]
  text?: Record<string, string>
  destination?: IORecordRef
  source?: IORecordRef
  fade?: string
  side?: string
  layout?: string
  // 0.2 (IO Standard 0.2 §2.1), only when chosen
  captionOn?: string
  overlay?: IOOverlay
  textPosition?: string
  textTone?: string
  buttonStyle?: string
}

/** A mark as IO Standard 0.2 §2.2 sends it (clamped; freehand lines 2 to 200 points). */
export function markRecord(raw: IOMark, clean: (s: string) => string = (s) => s): IORecordMark | null {
  const m = cleanMark(raw)
  if (!m) return null
  const out = { shape: m.shape } as IORecordMark
  if (m.shape === 'point') out.at = m.at
  else if (m.shape === 'rect' || m.shape === 'circle') out.box = m.box
  else if (m.shape === 'arrow') { out.from = m.from; out.to = m.to }
  else out.points = m.points
  out.label = clean(m.label)
  out.note = clean(m.note)
  if (m.colour) out.colour = m.colour
  if (m.labelOnPhoto) out.labelOnPhoto = true
  return out
}

/**
 * The type's options as sent: 0.1 options always (as in 0.1); 0.2 style options only when chosen and in play, so a
 * record stays short; `overlay` whole (kind, from, strength, colour) whenever any part of it was chosen.
 */
export function optionFields(d: IOTypeDef, o: IOOptions): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const def of d.options) {
    if (!def.style) { const v = optGet(o, def.key); out[def.key] = typeof v === 'string' && def.values.includes(v) ? v : def.default; continue }
    if (!optShown(o, def, d.options)) continue
    if (def.key.startsWith('overlay.')) {
      if (def.key !== 'overlay.kind' || !o.overlay || typeof o.overlay !== 'object') continue
      const kind = String(optVal(o, def))
      const ov: IOOverlay = { kind: kind as IOOverlay['kind'] }
      if (kind !== 'none') {
        const from = optGet(o, 'overlay.from')
        if (kind === 'gradient' && from && from !== 'auto') ov.from = from as IOOverlay['from']
        ov.strength = Number(optGet(o, 'overlay.strength') ?? 0.55)
        ov.colour = (optGet(o, 'overlay.colour') ?? 'dark') as IOOverlay['colour']
      }
      out.overlay = ov
      continue
    }
    const v = optGet(o, def.key)
    if (v !== undefined) out[def.key] = v
  }
  return out
}

export interface IOCheck {
  code: 'PUB-070' | 'PUB-071' | 'PUB-072' | 'PUB-073' | 'PUB-074'
  text: string
  held: boolean // the IO cannot go (it stays as it is on the site)
}

/** Does the site take Image Objects? */
export const takesIO = (c: Pick<Content, 'site'>): boolean => !!c.site.config.imageObjects

const refExists = (r: IORecordRef, series: SeriesRecord[]): boolean => {
  const s = series.find((x) => x.id === r.collectionId)
  return !!s && (r.kind === 'collection' || s.parts.some((p) => p.id === r.storyId))
}

/**
 * The IO as it can go with these photos and Collections: items whose photo is not there are left out, a link to a
 * page that is not there is dropped; null when its page is not there or too few photos are left.
 */
export function fitIO(o: IORecord, photos: Set<string>, series: SeriesRecord[]): IORecord | null {
  if (o.owner.kind !== 'site' && !refExists(o.owner, series)) return null
  const d = ioType(o.type)
  const out: IORecord = JSON.parse(JSON.stringify(o))
  if (out.items) { out.items = out.items.filter((i) => photos.has(i.photoId)); if (!out.items.length) delete out.items }
  if (out.destination && !refExists(out.destination, series)) delete out.destination
  if (out.source && !refExists(out.source, series)) delete out.source
  const n = out.items?.length ?? 0
  if (d) {
    if (d.source && out.source) return out
    if (n < d.minPhotos) return null
    if (d.type === 'gallery-grid' && n === 0) return null
  }
  return out
}

export interface IOBuild {
  records: IORecord[]
  checks: Map<string, IOCheck[]> // IO-… → its checks (held ones are not in records)
}

/** The Image Objects the site would get now (Ready ones of its pages), with their checks. */
export function buildIORecords(lib: Library, c: Content, r: Pick<Records, 'photos' | 'series' | 'photoByRow' | 'seriesByRow'>, all: ImageObject[] = readImageObjects(lib)): IOBuild {
  const checks = new Map<string, IOCheck[]>()
  const records: IORecord[] = []
  const photoSet = new Set(r.photos.map((p) => p.id))
  const partNo = new Map<number, { sid: number; no: number }>()
  for (const s of c.series) for (const p of s.parts) partNo.set(p.id, { sid: s.id, no: p.no })
  const ref = (x: IORef | null | undefined): IORecordRef | null => {
    if (!x) return null
    const S = r.seriesByRow.get(x.seriesId)
    if (!S) return null
    if (x.kind === 'collection') return { kind: 'collection', collectionId: S.id }
    const pn = partNo.get(x.partId)
    if (!pn || pn.sid !== x.seriesId) return null
    const storyId = `p${pn.no}`
    return S.parts.some((p) => p.id === storyId) ? { kind: 'story', collectionId: S.id, storyId } : null
  }
  for (const io of all) {
    if (io.status !== 'ready') continue
    if (io.ownerKind === 'site' && io.siteId !== c.site.id) continue
    const d = ioType(io.type)
    if (!d) continue
    const ch: IOCheck[] = []
    let owner: IORecord['owner'] | null = io.ownerKind === 'site' ? { kind: 'site' } : null
    if (io.ownerKind !== 'site') {
      // Only pages of Collections ticked for (or live on) this site are this site's business.
      const sx = c.series.find((s) => s.id === io.seriesId)
      const forSite = sx && (sx.sites.includes(c.site.id) || r.seriesByRow.has(sx.id))
      if (!forSite) continue
      owner = ref(io.ownerKind === 'story' ? { kind: 'story', seriesId: io.seriesId!, partId: io.partId! } : { kind: 'collection', seriesId: io.seriesId! })
      if (!owner) { checks.set(io.ioId, [{ code: 'PUB-070', text: `its ${io.ownerKind === 'story' ? 'Story' : 'Collection'} is not delivered to this site (not published, or nothing in it can go)`, held: true }]); continue }
    }
    const rec: IORecord = { id: io.ioId, type: io.type, revision: io.revision, owner: owner!, placement: { slot: io.slot, order: io.order } }
    // Photos.
    const items: IORecordItem[] = []
    const missing: number[] = []
    for (const it of io.items) {
      const P = r.photoByRow.get(it.photo)
      if (!P) { missing.push(it.photo); continue }
      const x: IORecordItem = { photoId: P.id }
      if (it.crop && d.tools.includes('crop')) x.crop = it.crop
      if (it.keep && d.tools.includes('keep')) x.keep = it.keep
      if (it.marks?.length && d.tools.includes('marks')) { const ms = it.marks.map((m) => markRecord(m, c.clean)).filter((m): m is IORecordMark => !!m); if (ms.length) x.marks = ms }
      for (const f of d.itemText) { const v = (it[f] ?? '').trim(); if (v) x[f] = c.clean(v) }
      items.push(x)
    }
    if (missing.length) ch.push({ code: 'PUB-071', text: `${missing.length} photo${missing.length === 1 ? ' is' : 's are'} not in this delivery, so ${missing.length === 1 ? 'it is' : 'they are'} left out`, held: false })
    if (items.length) rec.items = items
    // Words.
    const text: Record<string, string> = {}
    for (const f of d.text) { const v = (io.text[f.key] ?? '').trim(); if (v) text[f.key] = c.clean(v) }
    const empty = d.text.filter((f) => f.required && !text[f.key]).map((f) => f.label)
    if (empty.length) ch.push({ code: 'PUB-072', text: `${empty.join(' and ')} ${empty.length === 1 ? 'is' : 'are'} empty`, held: false })
    if (d.type === 'annotated-detail' && !(rec.items?.[0]?.marks ?? []).length) ch.push({ code: 'PUB-072', text: 'no marks are placed', held: false })
    if (Object.keys(text).length) rec.text = text
    // Links.
    if (d.destination) {
      const dest = ref(io.destination)
      if (dest && (d.destination === 'any' || dest.kind === 'story')) rec.destination = dest
      else if (io.destination) ch.push({ code: 'PUB-074', text: 'the page it opens is not delivered to this site, so it goes without a link', held: false })
      else ch.push({ code: 'PUB-072', text: 'no page to open is chosen', held: false })
    }
    if (d.source && io.source) {
      const src = ref(io.source)
      if (src) rec.source = src
      else ch.push({ code: 'PUB-074', text: 'the Story or Collection it shows is not delivered to this site', held: false })
    }
    // Options.
    Object.assign(rec, optionFields(d, io.options))
    // Paragraph anchor (Story pages only), from the delivered text.
    if (io.slot === 'body') {
      const S = owner && owner.kind === 'story' ? r.series.find((s) => s.id === (owner as IORecordRef).collectionId)?.parts.find((p) => p.id === (owner as { storyId: string }).storyId) : undefined
      const want = io.anchor?.quote ?? ''
      const paras = paragraphs(S?.writeup ?? '').map(quoteOf)
      const cleaned = quoteOf(plainText(c.clean(want)))
      const hit = paras.find((q) => q === want || q === cleaned || (want.length > 10 && q.startsWith(want.slice(0, Math.min(want.length, 40)))))
      if (!owner || owner.kind !== 'story') ch.push({ code: 'PUB-073', text: 'only Story pages have a write-up to go in; it goes after the write-up', held: false })
      else if (!hit) ch.push({ code: 'PUB-073', text: io.anchor ? 'its paragraph is no longer in the write-up; the site puts it after the write-up' : 'no paragraph chosen; the site puts it after the write-up', held: false })
      rec.placement.anchor = { quote: hit ?? want, side: io.anchor?.side ?? 'after' }
    }
    const fitted = fitIO(rec, photoSet, r.series)
    if (!fitted) {
      ch.push({ code: 'PUB-071', text: d.source ? 'it has no photos that can go, and no Story or Collection to show' : `it needs ${d.minPhotos > 1 ? `at least ${d.minPhotos} photos` : 'a photo'} that can go`, held: true })
      checks.set(io.ioId, ch)
      continue
    }
    if (ch.length) checks.set(io.ioId, ch)
    records.push(fitted)
  }
  records.sort((a, b) => a.id.localeCompare(b.id))
  return { records, checks }
}

/** What the site's page and list call it ("Gallery poster · Mot Mot"). */
export function ioLabel(lib: Library, io: ImageObject): string {
  const name = ioType(io.type)?.name ?? io.type
  if (io.ownerKind === 'site') return `${name} · home page`
  if (io.ownerKind === 'story') {
    const r = lib.db.prepare('SELECT sp.label AS p, s.title AS s FROM series_parts sp JOIN series s ON s.id = sp.series_id WHERE sp.id = ?').get(io.partId) as { p: string; s: string } | undefined
    return `${name} · ${r ? `${r.p} · ${r.s}` : 'Story'}`
  }
  const r = lib.db.prepare('SELECT title FROM series WHERE id = ?').get(io.seriesId) as { title: string } | undefined
  return `${name} · ${r?.title ?? 'Collection'}`
}
