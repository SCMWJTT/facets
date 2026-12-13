// 0.12: Image Objects in a delivery (docs/IO_Standard_0.1.md, build spec §4–§6). The records go in
// manifest.json.imageObjects, the complete list for the site, only for sites with "Send Image Objects" on.
// fitIO is used both when the records are made and in the merge, so "everything ordered = fresh" stays true.
import type { Library } from '../../db/library'
import { IO_LIMITS, cleanMark, ioType, wordsOnImage, type IOTextBox, optGet, optShown, optVal, paragraphs, plainText, quoteOf, type ImageObject, type IOMark, type IOOverlay, type IORef, type IOTypeDef, type IOOptions, type Pt, type IOItem, mapGroupPhotos } from '@shared/io-types'
import { readImageObjects } from '../imageobjects'
import type { Content, Records, SeriesRecord } from './build'

export const IO_STANDARD = '0.4'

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
  description?: string // 0.4: Map Group Cover and Representatives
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
  // 0.3 (IO Standard 0.3 §2), only when drawn
  textBox?: { box: [number, number, number, number]; align: string; size: string; deck?: string; panel?: IOTextBox['panel'] }
  // 0.4 (IO Standard 0.4 §3 to §8)
  subgroups?: { representative: IORecordItem; members: IORecordItem[] }[]
  anchor?: { kind: 'story-position' } | { kind: 'photo'; photoId: string }
  atlas?: boolean
  storyBarId?: string
  mapGroupId?: string
  showCount?: boolean
  thumbnailPhotoIds?: string[]
  view?: string
}

/** 0.14: the text box as IO Standard 0.3 §2 sends it (posters carry `deck`; `panel` only when it has a colour). */
export function textBoxRecord(type: string, t: IOTextBox): NonNullable<IORecord['textBox']> {
  const out: NonNullable<IORecord['textBox']> = { box: t.box, align: t.align, size: t.size }
  if (type === 'gallery-poster') out.deck = t.deck
  if (t.panel.colour !== 'none') out.panel = { colour: t.panel.colour, opacity: t.panel.opacity, corners: t.panel.corners }
  return out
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
  code: 'PUB-070' | 'PUB-071' | 'PUB-072' | 'PUB-073' | 'PUB-074' | 'PUB-075' | 'PUB-076' | 'PUB-077' | 'PUB-078'
  text: string
  held: boolean // the IO cannot go (it stays as it is on the site)
  storyToPublish?: number // 0.14: PUB-070 on a Story page: "Publish its Story on <site> too" sets this Story to Publish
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
  // 0.4: a group whose Representative is not there goes with its Members; Members and thumbnails not there are left out.
  if (out.subgroups) {
    out.subgroups = out.subgroups.filter((g) => photos.has(g.representative.photoId)).map((g) => ({ ...g, members: g.members.filter((m) => photos.has(m.photoId)) })).filter((g) => g.members.length)
    if (!out.subgroups.length) return null
  }
  if (out.anchor?.kind === 'photo' && !photos.has(out.anchor.photoId)) out.anchor = { kind: 'story-position' }
  if (out.thumbnailPhotoIds) { out.thumbnailPhotoIds = out.thumbnailPhotoIds.filter((p) => photos.has(p)); if (!out.thumbnailPhotoIds.length) delete out.thumbnailPhotoIds }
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
  // 0.14: a page the site already holds (a Story on Hold there) counts too.
  const heldSeries = new Map((c.held?.series ?? []).map((x) => [x.id, x]))
  const pubOfSeries = lib.db.prepare('SELECT public_id FROM series WHERE id = ?')
  const noOfPart = lib.db.prepare('SELECT series_id, part_no FROM series_parts WHERE id = ?')
  const ref = (x: IORef | null | undefined): IORecordRef | null => {
    if (!x) return null
    const S = r.seriesByRow.get(x.seriesId)
    if (S) {
      if (x.kind === 'collection') return { kind: 'collection', collectionId: S.id }
      const pn = partNo.get(x.partId)
      if (pn && pn.sid === x.seriesId && S.parts.some((p) => p.id === `p${pn.no}`)) return { kind: 'story', collectionId: S.id, storyId: `p${pn.no}` }
    }
    const pid = (pubOfSeries.get(x.seriesId) as { public_id: string } | undefined)?.public_id
    const H = pid ? heldSeries.get(pid) : undefined
    if (!H) return null
    if (x.kind === 'collection') return { kind: 'collection', collectionId: H.id }
    const row = noOfPart.get(x.partId) as { series_id: number; part_no: number } | undefined
    if (!row || row.series_id !== x.seriesId) return null
    return H.parts.some((p) => p.id === `p${row.part_no}`) ? { kind: 'story', collectionId: H.id, storyId: `p${row.part_no}` } : null
  }
  const known: SeriesRecord[] = [...r.series.map((S) => { const H = heldSeries.get(S.id); return H ? { ...S, parts: [...S.parts, ...H.parts.filter((p) => !S.parts.some((q) => q.id === p.id))] } : S }), ...[...heldSeries.values()].filter((H) => !r.series.some((S) => S.id === H.id))]
  for (const id of c.held?.photos ?? []) photoSet.add(id)
  const pubOfPhoto = lib.db.prepare('SELECT public_id FROM photos WHERE id = ?')
  // 0.14: the Collection's tick is permission; each IO's own choice for this site decides (spec §B.4).
  const allowed = new Set((lib.db.prepare('SELECT series_id AS s FROM series_sites WHERE site_id = ? AND ticked = 1').all(c.site.id) as { s: number }[]).map((x) => x.s))
  const pendingLinks = new Map<string, NonNullable<ImageObject['links']>>() // 0.15: resolved once every record is known
  for (const io of all) {
    if (io.status !== 'ready') continue
    if ((io.siteChoice ?? {})[c.site.id] !== 'publish') continue
    if (io.ownerKind === 'site' && io.siteId !== c.site.id) continue
    const d = ioType(io.type)
    if (!d) continue
    const ch: IOCheck[] = []
    let owner: IORecord['owner'] | null = io.ownerKind === 'site' ? { kind: 'site' } : null
    if (io.ownerKind !== 'site') {
      if (io.seriesId === null || !allowed.has(io.seriesId)) continue // no permission: nothing (spec §A.3)
      owner = ref(io.ownerKind === 'story' ? { kind: 'story', seriesId: io.seriesId!, partId: io.partId! } : { kind: 'collection', seriesId: io.seriesId! })
      if (!owner) { checks.set(io.ioId, [{ code: 'PUB-070', text: `its ${io.ownerKind === 'story' ? 'Story' : 'Collection'} page is not on this site and is not set to Publish there`, held: true, ...(io.ownerKind === 'story' && io.partId ? { storyToPublish: io.partId } : {}) }]); continue }
    }
    const rec: IORecord = { id: io.ioId, type: io.type, revision: io.revision, owner: owner!, placement: { slot: io.slot, order: io.order } }
    // Photos.
    const items: IORecordItem[] = []
    const missing: number[] = []
    for (const it of io.items) {
      let pidOf = r.photoByRow.get(it.photo)?.id
      if (!pidOf) { const h = (pubOfPhoto.get(it.photo) as { public_id: string | null } | undefined)?.public_id; if (h && c.held?.photos.has(h)) pidOf = h }
      if (!pidOf) { missing.push(it.photo); continue }
      const x: IORecordItem = { photoId: pidOf }
      if (it.crop && d.tools.includes('crop')) x.crop = it.crop
      if (it.keep && d.tools.includes('keep')) x.keep = it.keep
      if (it.marks?.length && d.tools.includes('marks')) { const ms = it.marks.map((m) => markRecord(m, c.clean)).filter((m): m is IORecordMark => !!m); if (ms.length) x.marks = ms }
      for (const f of d.itemText) { const v = (it[f] ?? '').trim(); if (v) x[f] = c.clean(v) }
      if (io.type === 'map-group') { const v = (it.description ?? '').trim(); if (v) x.description = c.clean(v); delete x.caption } // the Cover: title + description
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
    // 0.15 (IO Standard 0.4): the map types and the Comparison Pair.
    if (d.selfDestination && owner && owner.kind !== 'site') rec.destination = owner as IORecordRef
    const pidOfRow = (row: number): string | null => {
      const id = r.photoByRow.get(row)?.id
      if (id) return id
      const h = (pubOfPhoto.get(row) as { public_id: string | null } | undefined)?.public_id
      return h && c.held?.photos.has(h) ? h : null
    }
    const recItem = (it: IOItem, withDesc: boolean): IORecordItem | null => {
      const pid = pidOfRow(it.photo)
      if (!pid) return null
      const x: IORecordItem = { photoId: pid }
      if (it.crop) x.crop = it.crop
      for (const f of ['title', 'caption', 'alt'] as const) { const v = (it[f] ?? '').trim(); if (v) x[f] = c.clean(v) }
      if (withDesc) { const v = (it.description ?? '').trim(); if (v) x.description = c.clean(v); delete x.caption }
      return x
    }
    if (io.type === 'map-group') {
      const subgroups: NonNullable<IORecord['subgroups']> = []
      let left = 0
      ;(io.groups ?? []).forEach((g, gi) => {
        const rep = recItem(g.representative, true)
        if (!rep) { left++; return }
        const members = g.members.map((m) => recItem(m, false)).filter((m): m is IORecordItem => !!m)
        if (members.length < g.members.length) left += g.members.length - members.length
        if (!(g.representative.title ?? '').trim() || !(g.representative.description ?? '').trim()) ch.push({ code: 'PUB-072', text: `group ${gi + 1} needs a title and a description`, held: false })
        if (members.length) subgroups.push({ representative: rep, members })
      })
      if (left) ch.push({ code: 'PUB-071', text: `${left} photo${left === 1 ? ' is' : 's are'} not in this delivery, so ${left === 1 ? 'it is' : 'they are'} left out (a group without its Representative goes with it)`, held: false })
      rec.subgroups = subgroups
      const cov = io.items[0]
      if (cov && (!(cov.title ?? '').trim() || !(cov.description ?? '').trim())) ch.push({ code: 'PUB-072', text: 'the Cover needs a title and a description', held: false })
      if (!subgroups.length) ch.push({ code: 'PUB-072', text: 'no group can go', held: false })
      const a = io.mapAnchor
      const ap = a && a.kind === 'photo' ? pidOfRow(a.photo) : null
      rec.anchor = ap ? { kind: 'photo', photoId: ap } : { kind: 'story-position' }
      if (io.atlas) rec.atlas = true
      // PUB-076: photos with no published position (in the list, no marker).
      const recs = [rec.items?.[0], ...subgroups.flatMap((g) => [g.representative, ...g.members])].filter((x): x is IORecordItem => !!x)
      const posOf = new Map(r.photos.map((p) => [p.id, (p as { position?: unknown }).position ?? null]))
      const noPos = recs.filter((x) => posOf.has(x.photoId) && !posOf.get(x.photoId))
      if (noPos.length) {
        const tops = [rec.items?.[0], ...subgroups.map((g) => g.representative)].filter((x): x is IORecordItem => !!x)
        const allTop = tops.length > 0 && tops.every((x) => posOf.has(x.photoId) && !posOf.get(x.photoId))
        ch.push({ code: 'PUB-076', text: `${noPos.length} photo${noPos.length === 1 ? ' has' : 's have'} no published position (${noPos.slice(0, 4).map((x) => x.photoId).join(', ')}${noPos.length > 4 ? '…' : ''}): in the list, no marker${allTop ? '. The Cover and every Representative have none, so the site shows the list only' : ''}`, held: false })
      }
    }
    if (io.type === 'story-icon' && io.showCount) rec.showCount = true
    if (io.type === 'story-bar' && !io.links?.mapGroup) {
      const ids = (io.thumbs ?? []).map(pidOfRow).filter((x): x is string => !!x)
      if (ids.length) rec.thumbnailPhotoIds = ids
    }
    if (io.type === 'comparison-pair') {
      const empty = (io.items ?? []).map((it, i) => (!(it.title ?? '').trim() ? i + 1 : 0)).filter(Boolean)
      if (empty.length) ch.push({ code: 'PUB-072', text: `photo ${empty.join(' and ')} need${empty.length === 1 ? 's' : ''} a label`, held: false })
      if (optGet(io.options, 'view') === 'slider' && io.items.length === 2) {
        const dim = lib.db.prepare('SELECT width AS w, height AS h FROM photos WHERE id = ?')
        const shape = (it: IOItem): number => { const p = dim.get(it.photo) as { w: number; h: number } | undefined; const W = p?.w || 3, H = p?.h || 2; const cr = it.crop ?? [0, 0, 1, 1]; return (cr[2] * W) / (cr[3] * H) }
        const a = shape(io.items[0]), b = shape(io.items[1])
        if (Math.abs(a - b) / Math.max(a, b) > 0.1) ch.push({ code: 'PUB-078', text: 'the two photos have different shapes; the slider works best with the same crop', held: false })
      }
    }
    if (io.links) pendingLinks.set(io.ioId, io.links)
    // Options.
    Object.assign(rec, optionFields(d, io.options))
    // 0.14: the text box (IO Standard 0.3): where it is drawn, the site ignores textPosition.
    if (io.textBox && wordsOnImage(io.type, io.options)) {
      rec.textBox = textBoxRecord(io.type, io.textBox)
      delete rec.textPosition
      const [, , bw, bh] = io.textBox.box
      if (bw < 0.15 || bh < 0.15) ch.push({ code: 'PUB-075', text: `its text box is small (${Math.round(bw * 100)}% × ${Math.round(bh * 100)}% of the crop); the site may not fit the words`, held: false })
    }
    // 0.14: words longer than their guide (PUB-072), unless the site may shorten the supporting line.
    if (wordsOnImage(io.type, io.options)) {
      for (const f of d.text.filter((x) => x.key === 'headline' || x.key === 'deck')) {
        const v = (io.text[f.key] ?? '').trim()
        const max = IO_LIMITS[f.key]
        if (!max || v.length <= max) continue
        if (f.key === 'deck' && io.textBox?.deck === 'shorten') continue
        ch.push({ code: 'PUB-072', text: `the ${f.label.toLowerCase()} is ${v.length} characters, longer than its guide of ${max}${f.key === 'deck' ? ' (choose "Let the site shorten it" or shorten it)' : ''}`, held: false })
      }
    }
    // Paragraph anchor (Story pages only), from the delivered text.
    if (io.slot === 'body') {
      const S = owner && owner.kind === 'story' ? known.find((s) => s.id === (owner as IORecordRef).collectionId)?.parts.find((p) => p.id === (owner as { storyId: string }).storyId) : undefined
      const want = io.anchor?.quote ?? ''
      const paras = paragraphs(S?.writeup ?? '').map(quoteOf)
      const cleaned = quoteOf(plainText(c.clean(want)))
      const hit = paras.find((q) => q === want || q === cleaned || (want.length > 10 && q.startsWith(want.slice(0, Math.min(want.length, 40)))))
      if (!owner || owner.kind !== 'story') ch.push({ code: 'PUB-073', text: 'only Story pages have a write-up to go in; it goes after the write-up', held: false })
      else if (!hit) ch.push({ code: 'PUB-073', text: io.anchor ? 'its paragraph is no longer in the write-up; the site puts it after the write-up' : 'no paragraph chosen; the site puts it after the write-up', held: false })
      rec.placement.anchor = { quote: hit ?? want, side: io.anchor?.side ?? 'after' }
    }
    const fitted = fitIO(rec, photoSet, known)
    if (!fitted) {
      ch.push({ code: 'PUB-071', text: d.source ? 'it has no photos that can go, and no Story or Collection to show' : `it needs ${d.minPhotos > 1 ? `at least ${d.minPhotos} photos` : 'a photo'} that can go`, held: true })
      checks.set(io.ioId, ch)
      continue
    }
    if (ch.length) checks.set(io.ioId, ch)
    records.push(fitted)
  }
  // 0.15 (IO Standard 0.4 §7): links name an Image Object in the same delivery; otherwise left out (PUB-077).
  const byRow = new Map(all.map((o) => [o.id, o]))
  const sent = new Map(records.map((x) => [x.id, x]))
  for (const rec of records) {
    const l = pendingLinks.get(rec.id)
    if (!l) continue
    const add = (t: string): void => { checks.set(rec.id, [...(checks.get(rec.id) ?? []), { code: 'PUB-077', text: t, held: false }]) }
    const target = (row: number | undefined, type: string): ImageObject | null => { const o = row !== undefined ? byRow.get(row) : undefined; return o && o.type === type ? o : null }
    if (rec.type === 'map-group' && l.storyBar !== undefined) {
      const t = target(l.storyBar, 'story-bar')
      if (t && sent.has(t.ioId)) rec.storyBarId = t.ioId
      else add('its Story Bar does not go to this site, so the link is left out')
    }
    if ((rec.type === 'story-bar' || rec.type === 'map-inset') && l.mapGroup !== undefined) {
      const t = target(l.mapGroup, 'map-group')
      if (t && sent.has(t.ioId)) rec.mapGroupId = t.ioId
      else {
        add('its Map Group does not go to this site, so the link is left out')
        if (rec.type === 'story-bar' && t) {
          const ids = [...new Set(mapGroupPhotos(t).map((row) => r.photoByRow.get(row)?.id).filter((x): x is string => !!x))]
          if (ids.length) rec.thumbnailPhotoIds = ids
        }
      }
    }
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
