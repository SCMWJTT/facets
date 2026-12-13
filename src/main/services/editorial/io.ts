// 0.13 (spec C, Editorial Exchange Standard 1.4): Image Objects in editorial requests and responses. A request carries
// each Image Object of its Collection and Stories that wants words (`imageObjects`), with an image of each photo cut to
// the Image Object's crop and its marks drawn and numbered; the writer returns words only (`imageObjects` in
// response.json, or image_objects.csv); the owner reviews them field by field and accepted words go into the Image
// Object's own data.
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import type { Library, Tx } from '../../db/library'
import type { PhotoRow, Series } from '@shared/types'
import { IO_LIMITS, MARK_HEX, SLOT_NAMES, ioType, markAnchor, type ImageObject, type IOItem, type IOMark } from '@shared/io-types'
import { readImageObject, readImageObjects, updateIO } from '../imageobjects'

export type IOWords = 'all' | 'missing' | 'none'
export const IO_WORDS: Record<IOWords, string> = { all: 'All of them', missing: 'Only those missing words', none: 'None' }
export const IO_FIELDS = ['io.text', 'io.items', 'io.marks', 'io.map'] as const // 1.5: io.map = Map Group titles and descriptions

/** The Image Object as the request names its parts. */
export interface IOPlanned { io: ImageObject; wants: string[] }

const ITEM_WORDS = ['title', 'caption', 'alt'] as const

/** Every word the type uses, as `wants` names them (text.headline, items.alt, marks.label…). */
export function wordsOf(io: ImageObject, fields: string[]): string[] {
  const d = ioType(io.type)
  if (!d) return []
  const out: string[] = []
  if (fields.includes('io.text')) for (const f of d.text) out.push(`text.${f.key}`)
  // 1.5: a Map Group's words are its Cover's and Representatives' title and description (io.map), and its Members'
  // captions (optional, never counted as missing).
  if (io.type === 'map-group') { if (fields.includes('io.map')) out.push('map.title', 'map.description', 'map.caption'); return out }
  if (io.type === 'story-icon') return out
  if (fields.includes('io.items') && io.items.length) for (const f of d.itemText) out.push(`items.${f}`)
  if (fields.includes('io.marks') && io.items.some((i) => i.marks?.length)) out.push('marks.label', 'marks.note')
  return out
}

/** The words that are empty now (an item or mark word counts when any item or mark lacks it). */
export function missingWords(io: ImageObject, fields: string[]): string[] {
  return wordsOf(io, fields).filter((w) => {
    const [g, k] = w.split('.')
    if (g === 'text') return !(io.text[k] ?? '').trim()
    if (g === 'map') {
      if (k === 'caption') return false
      const tops = [io.items[0], ...(io.groups ?? []).map((x) => x.representative)].filter(Boolean)
      return tops.some((i) => !((i as unknown as Record<string, string | undefined>)[k] ?? '').trim())
    }
    if (g === 'items') return io.items.some((i) => !((i as unknown as Record<string, string | undefined>)[k] ?? '').trim())
    return io.items.some((i) => (i.marks ?? []).some((m) => !((m as unknown as Record<string, string>)[k] ?? '').trim()))
  })
}

/** The Image Objects a story or collection request covers, with what is asked of each. [test] */
export function planIOs(lib: Library, series: Series | null, targets: number[], type: string, fields: string[], words: IOWords): IOPlanned[] {
  if (!series || words === 'none' || !(type === 'story' || type === 'collection')) return []
  if (!fields.some((f) => (IO_FIELDS as readonly string[]).includes(f))) return []
  const out: IOPlanned[] = []
  for (const io of readImageObjects(lib)) {
    if (io.seriesId !== series.id) continue
    if (io.ownerKind === 'story' && !targets.includes(io.partId!)) continue
    if (io.ownerKind === 'collection' && type !== 'collection') continue
    if (io.ownerKind === 'site') continue
    const all = wordsOf(io, fields)
    const wants = words === 'all' ? all : missingWords(io, fields)
    if (wants.length) out.push({ io, wants })
  }
  return out
}

// ---------------------------------------------------------------- the request

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** The marks drawn and numbered over a W×H image showing `crop` of the photo (all five shapes, in their colours). */
export function marksSvg(marks: IOMark[], crop: [number, number, number, number], W: number, H: number): string {
  const [cx, cy, cw, ch] = crop
  const X = (x: number): number => ((x - cx) / cw) * W
  const Y = (y: number): number => ((y - cy) / ch) * H
  const sw = Math.max(2, Math.round(Math.max(W, H) / 300))
  const r = Math.max(11, Math.round(Math.max(W, H) / 60))
  const parts: string[] = []
  marks.forEach((m, i) => {
    const col = MARK_HEX[m.colour ?? 'accent']
    const halo = `stroke="#000" stroke-opacity=".5" stroke-width="${sw * 2 + 2}" fill="none"`
    const line = `stroke="${col}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round"`
    if ((m.shape === 'rect' || m.shape === 'circle') && m.box) {
      const [bx, by, bw, bh] = [X(m.box[0]), Y(m.box[1]), (m.box[2] / cw) * W, (m.box[3] / ch) * H]
      const el = (a: string): string => (m.shape === 'rect' ? `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" ${a}/>` : `<ellipse cx="${bx + bw / 2}" cy="${by + bh / 2}" rx="${bw / 2}" ry="${bh / 2}" ${a}/>`)
      parts.push(el(halo), el(line))
    } else if (m.shape === 'arrow' && m.from && m.to) {
      const [x1, y1, x2, y2] = [X(m.from[0]), Y(m.from[1]), X(m.to[0]), Y(m.to[1])]
      const d = Math.hypot(x2 - x1, y2 - y1) || 1
      const ux = (x2 - x1) / d, uy = (y2 - y1) / d
      const L = Math.min(r * 1.6, d * 0.6), w = L * 0.55
      const bx = x2 - ux * L, by = y2 - uy * L
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" ${halo}/>`, `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" ${line}/>`,
        `<polygon points="${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}" fill="${col}" stroke="#000" stroke-opacity=".5" stroke-width="1"/>`)
    } else if (m.shape === 'line' && m.points?.length) {
      const pts = m.points.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')
      parts.push(`<polyline points="${pts}" ${halo}/>`, `<polyline points="${pts}" ${line}/>`)
    }
  })
  marks.forEach((m, i) => {
    const [ax, ay] = markAnchor(m)
    const x = X(ax), y = Y(ay)
    if (x < -r || y < -r || x > W + r || y > H + r) return
    const col = MARK_HEX[m.colour ?? 'accent']
    const txt = m.colour === 'black' || m.colour === 'red' ? '#fff' : '#000'
    const nx = Math.max(r, Math.min(W - r, x)), ny = Math.max(r, Math.min(H - r, y))
    parts.push(`<circle cx="${nx}" cy="${ny}" r="${r}" fill="${col}" stroke="#000" stroke-width="2"/>`,
      `<text x="${nx}" y="${ny + r * 0.38}" font-family="Arial, sans-serif" font-size="${Math.round(r * 1.1)}" font-weight="700" text-anchor="middle" fill="${txt}">${i + 1}</text>`)
    if (m.labelOnPhoto && m.label) parts.push(`<text x="${nx + r + 4}" y="${ny + r * 0.38}" font-family="Arial, sans-serif" font-size="${Math.round(r * 0.95)}" font-weight="700" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${esc(m.label)}</text>`)
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}</svg>`
}

/** The photo cut to the item's crop, at the request's size, with its marks drawn (what the reader will see). */
export async function ioItemImage(file: string, item: IOItem, longEdge: number, quality: number): Promise<Buffer> {
  const full = await sharp(file, { failOn: 'none' }).rotate().toBuffer({ resolveWithObject: true })
  const FW = full.info.width, FH = full.info.height
  const crop = item.crop ?? ([0, 0, 1, 1] as [number, number, number, number])
  const left = Math.max(0, Math.floor(crop[0] * FW)), top = Math.max(0, Math.floor(crop[1] * FH))
  const width = Math.max(1, Math.min(FW - left, Math.round(crop[2] * FW))), height = Math.max(1, Math.min(FH - top, Math.round(crop[3] * FH)))
  const cut = await sharp(full.data).extract({ left, top, width, height }).resize({ width: longEdge, height: longEdge, fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').toBuffer({ resolveWithObject: true })
  const marks = item.marks ?? []
  const img = sharp(cut.data)
  if (marks.length) img.composite([{ input: Buffer.from(marksSvg(marks, crop, cut.info.width, cut.info.height)) }])
  return img.jpeg({ quality, mozjpeg: true }).toBuffer()
}

export interface IORequestEntry {
  id: string
  type: string
  typeName: string
  purpose: string
  owner: { collection: string; story?: string }
  slot: string
  anchor?: string
  opens?: { collection: string; story?: string; title: string }
  items: { ref: string; image: string; title: string; caption: string; alt: string; own: { title: string; caption: string; alt: string }; marks?: { n: number; shape: string; label: string; note: string }[] }[]
  text: Record<string, string>
  wants: string[]
  limits: Record<string, number>
  /** 1.5: a Map Group's Cover and groups (one image per group: the Representative large, its Members as a strip). */
  map?: {
    cover: { ref: string; image: string; title: string; description: string; places: string[] }
    groups: { n: number; image: string; representative: { ref: string; title: string; description: string }; members: { ref: string; caption: string }[]; places: string[] }[]
  }
  /** 1.5: Story Bar thumbnails come from this Map Group. */
  mapGroup?: string
}

/** 1.5: the names of the Places and Locations a photo carries (never coordinates). */
export function placeNames(lib: Library, photo: number): string[] {
  const rows = lib.db.prepare("SELECT n.label FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id JOIN trees t ON t.id = n.tree_id WHERE pn.photo_id = ? AND pn.domain = 'public' AND (t.key = 'place' OR t.kind = 'location') ORDER BY t.kind, n.label").all(photo) as { label: string }[]
  return [...new Set(rows.map((r) => r.label))]
}

/** 1.5: one image for a group: the Representative large, its Members as a strip under it. */
export async function groupImage(rep: { file: string; item: IOItem }, members: { file: string; item: IOItem }[], longEdge: number, quality: number): Promise<Buffer> {
  const big = await sharp(await ioItemImage(rep.file, rep.item, longEdge, 90)).toBuffer({ resolveWithObject: true })
  const W = big.info.width
  if (!members.length) return sharp(big.data).jpeg({ quality, mozjpeg: true }).toBuffer()
  const n = Math.min(members.length, 8)
  const gap = 6
  const tw = Math.floor((W - gap * (n - 1)) / n)
  const th = Math.max(40, Math.round(tw * 0.75))
  const thumbs = await Promise.all(members.slice(0, n).map(async (m) => sharp(await ioItemImage(m.file, m.item, Math.max(tw, th) * 2, 85)).resize({ width: tw, height: th, fit: 'cover' }).toBuffer()))
  const H = big.info.height + gap + th
  return sharp({ create: { width: W, height: H, channels: 3, background: '#111111' } })
    .composite([{ input: big.data, left: 0, top: 0 }, ...thumbs.map((t, i) => ({ input: t, left: i * (tw + gap), top: big.info.height + gap }))])
    .jpeg({ quality, mozjpeg: true }).toBuffer()
}

/**
 * Write images/io/<IO id>-<n>.jpg for each Image Object and return the request.json entries. Private and Internal
 * photos are left out (and listed). [test]
 */
export async function writeIOEntries(lib: Library, planned: IOPlanned[], folder: string, ser: Series, photoOf: (id: number) => PhotoRow | undefined, refOf: (p: PhotoRow) => string, longEdge: number, quality: number, excluded: { label: string; reason: string }[]): Promise<{ entries: IORequestEntry[]; bytes: number }> {
  const entries: IORequestEntry[] = []
  let bytes = 0
  const storyId = (partId: number | null | undefined): string | undefined => { const p = ser.parts.find((x) => x.id === partId); return p ? `p${p.no}` : undefined }
  for (const { io, wants } of planned) {
    const d = ioType(io.type)!
    const items: IORequestEntry['items'] = []
    const usable = (photo: number, label: string): PhotoRow | null => {
      const p = photoOf(photo)
      if (!p) return null
      if (p.privacy === 'private' || p.privacy === 'internal' || p.fileOffline || !fs.existsSync(p.filePath)) { excluded.push({ label, reason: p.privacy === 'private' ? 'Private photo' : p.privacy === 'internal' ? 'Internal photo' : 'File missing' }); return null }
      return p
    }
    let map: IORequestEntry['map']
    if (io.type === 'map-group') {
      fs.mkdirSync(path.join(folder, 'images', 'io'), { recursive: true })
      const cov = io.items[0]
      const cp = cov ? usable(cov.photo, `${io.ioId} Cover`) : null
      if (cov && cp) {
        const rel = `images/io/${io.ioId}-cover.jpg`
        const data = await ioItemImage(cp.filePath, cov, longEdge, quality)
        fs.writeFileSync(path.join(folder, rel), data); bytes += data.length
        map = { cover: { ref: refOf(cp), image: rel, title: cov.title ?? '', description: cov.description ?? '', places: placeNames(lib, cov.photo) }, groups: [] }
        for (let g = 0; g < (io.groups ?? []).length; g++) {
          const grp = io.groups![g]
          const rp = usable(grp.representative.photo, `${io.ioId} group ${g + 1}`)
          if (!rp) continue
          const ms = grp.members.map((m) => ({ m, p: usable(m.photo, `${io.ioId} group ${g + 1} photo`) })).filter((x): x is { m: IOItem; p: PhotoRow } => !!x.p)
          const relg = `images/io/${io.ioId}-g${g + 1}.jpg`
          const gd = await groupImage({ file: rp.filePath, item: grp.representative }, ms.map((x) => ({ file: x.p.filePath, item: x.m })), longEdge, quality)
          fs.writeFileSync(path.join(folder, relg), gd); bytes += gd.length
          const places = [...new Set([grp.representative.photo, ...ms.map((x) => x.m.photo)].flatMap((ph) => placeNames(lib, ph)))]
          map.groups.push({ n: g + 1, image: relg, representative: { ref: refOf(rp), title: grp.representative.title ?? '', description: grp.representative.description ?? '' }, members: ms.map((x) => ({ ref: refOf(x.p), caption: x.m.caption ?? '' })), places })
        }
      }
    }
    for (let i = 0; i < (io.type === 'map-group' ? 0 : io.items.length); i++) {
      const it = io.items[i]
      const p = photoOf(it.photo)
      if (!p) continue
      if (p.privacy === 'private' || p.privacy === 'internal' || p.fileOffline || !fs.existsSync(p.filePath)) { excluded.push({ label: `${io.ioId} photo ${i + 1}`, reason: p.privacy === 'private' ? 'Private photo' : p.privacy === 'internal' ? 'Internal photo' : 'File missing' }); continue }
      const rel = `images/io/${io.ioId}-${i + 1}.jpg`
      fs.mkdirSync(path.join(folder, 'images', 'io'), { recursive: true })
      const data = await ioItemImage(p.filePath, it, longEdge, quality)
      fs.writeFileSync(path.join(folder, rel), data)
      bytes += data.length
      items.push({
        ref: refOf(p), image: rel, title: it.title ?? '', caption: it.caption ?? '', alt: it.alt ?? '',
        own: { title: p.title, caption: p.caption, alt: p.alt },
        ...(d.tools.includes('marks') && it.marks?.length ? { marks: it.marks.map((m, n) => ({ n: n + 1, shape: m.shape, label: m.label, note: m.note })) } : {})
      })
    }
    const text: Record<string, string> = {}
    for (const f of d.text) text[f.key] = io.text[f.key] ?? ''
    const limits: Record<string, number> = {}
    for (const f of d.text) if (f.maxLength) limits[f.key] = f.maxLength
    for (const f of d.itemText) limits[f] = d.itemLimits?.[f as 'title' | 'caption'] ?? IO_LIMITS[f]
    if (d.tools.includes('marks')) { limits.label = IO_LIMITS.label; limits.note = IO_LIMITS.note }
    if (io.type === 'map-group') { for (const k of Object.keys(limits)) delete limits[k]; limits.title = IO_LIMITS.mapTitle; limits.description = IO_LIMITS.description; limits.caption = IO_LIMITS.caption }
    const dest = io.destination
    const destSer = dest ? (dest.seriesId === ser.id ? ser : undefined) : undefined
    const destPart = dest?.kind === 'story' ? destSer?.parts.find((x) => x.id === dest.partId) : undefined
    const destTitle = dest ? (dest.kind === 'story' ? (destPart?.name ?? (lib.db.prepare('SELECT label FROM series_parts WHERE id = ?').get(dest.partId) as { label: string } | undefined)?.label ?? '') : (lib.db.prepare('SELECT title FROM series WHERE id = ?').get(dest.seriesId) as { title: string } | undefined)?.title ?? '') : ''
    const destPub = dest ? (lib.db.prepare('SELECT public_id FROM series WHERE id = ?').get(dest.seriesId) as { public_id: string } | undefined)?.public_id : undefined
    const destNo = dest?.kind === 'story' ? (lib.db.prepare('SELECT part_no FROM series_parts WHERE id = ?').get(dest.partId) as { part_no: number } | undefined)?.part_no : undefined
    entries.push({
      id: io.ioId,
      type: io.type,
      typeName: d.name,
      purpose: d.blurb,
      owner: { collection: ser.publicId, ...(io.ownerKind === 'story' ? { story: storyId(io.partId) } : {}) },
      slot: io.slot,
      ...(io.slot === 'body' && io.anchor?.quote ? { anchor: io.anchor.quote } : {}),
      ...(dest && destPub ? { opens: { collection: destPub, ...(destNo ? { story: `p${destNo}` } : {}), title: destTitle } } : {}),
      items,
      text,
      wants,
      limits,
      ...(map ? { map } : {}),
      ...(io.type === 'story-bar' && io.links?.mapGroup ? { mapGroup: (lib.db.prepare('SELECT io_id FROM image_objects WHERE id = ?').get(io.links.mapGroup) as { io_id: string } | undefined)?.io_id } : {})
    })
  }
  return { entries, bytes }
}

/** REQUEST.md › "Image Objects": one line per Image Object (type, page, place, what to write). */
export function ioRequestMd(entries: IORequestEntry[], pageName: (e: IORequestEntry) => string): string[] {
  if (!entries.length) return []
  const L = ['### Image Objects', '', 'Words for photos used in a set way on a page (a poster, a card, an annotated detail…). `images/io/<id>-<n>.jpg` shows each photo **exactly as the reader will see it**: cut to its crop, with its marks drawn and numbered. Write only the words `wants` lists, within `limits`; never change the type, photos, crops or marks. Answer in `imageObjects` of `response.json` (section 7.5 of the Editorial Exchange Standard). A **Map group** shows a Story on a map: write a short `title` and a `description` for its Cover and for each group (`map` in the entry; `images/io/<id>-cover.jpg`, and `<id>-g<n>.jpg` = the group\'s Representative large with its photos as a strip under it; `places` names where they were taken). A **Comparison pair** needs a short label (`title`) for each photo and a caption saying what the pair shows. The Image Object Standard is in `standards/IO_Standard_0.4.md`.', '']
  for (const e of entries) {
    const place = SLOT_NAMES[e.slot as keyof typeof SLOT_NAMES] ?? e.slot
    const imgs = e.map ? [e.map.cover.image, ...e.map.groups.map((g) => g.image)] : e.items.map((i) => i.image)
    L.push(`- **${e.typeName}** \`${e.id}\` on ${pageName(e)}, ${place.toLowerCase()}${e.anchor ? ` (beside the paragraph starting "${e.anchor}")` : ''}${e.opens ? `, opens ${e.opens.title || e.opens.collection}` : ''}: write ${e.wants.map((w) => `\`${w}\``).join(', ')}${e.map ? ` for the Cover and ${e.map.groups.length} group${e.map.groups.length === 1 ? '' : 's'}` : ''}. ${imgs.map((i) => `\`${i}\``).join(', ')}`)
  }
  L.push('')
  return L
}

// ---------------------------------------------------------------- the response

export interface RespIO {
  id: string
  text?: Record<string, unknown>
  items?: { ref: string; title?: unknown; caption?: unknown; alt?: unknown; [k: string]: unknown }[]
  marks?: { ref?: string; n: number; label?: unknown; note?: unknown; [k: string]: unknown }[]
  /** 1.5: Map Group words: the Cover's and each group's title and description; Members' captions by ref. */
  map?: { cover?: { title?: unknown; description?: unknown }; groups?: { n?: number; title?: unknown; description?: unknown; members?: { ref: string; caption?: unknown }[] }[] }
  [k: string]: unknown
}

/** image_objects.csv (`id, ref, n, field, value`) → the JSON form. [test] */
export function ioCsvToResponse(rows: Record<string, string>[]): RespIO[] {
  const by = new Map<string, RespIO>()
  for (const r of rows) {
    if (!r.id || !r.field) continue
    let o = by.get(r.id)
    if (!o) by.set(r.id, (o = { id: r.id }))
    const [g, k] = r.field.split('.')
    if (g === 'text' && k) o.text = { ...(o.text ?? {}), [k]: r.value ?? '' }
    else if (g === 'items' && k && r.ref) {
      o.items = o.items ?? []
      let it = o.items.find((x) => x.ref === r.ref)
      if (!it) o.items.push((it = { ref: r.ref }))
      it[k] = r.value ?? ''
    } else if (g === 'map' && k) {
      // 1.5: n = 0 (or empty) the Cover, n = the group number; a member caption has its ref.
      o.map = o.map ?? {}
      const gn = Number(r.n || 0)
      if (!gn) { if (!r.ref) o.map.cover = { ...(o.map.cover ?? {}), [k]: r.value ?? '' } }
      else {
        o.map.groups = o.map.groups ?? []
        let grp = o.map.groups.find((x) => x.n === gn)
        if (!grp) o.map.groups.push((grp = { n: gn }))
        if (r.ref && k === 'caption') { grp.members = grp.members ?? []; grp.members.push({ ref: r.ref, caption: r.value ?? '' }) }
        else (grp as Record<string, unknown>)[k] = r.value ?? ''
      }
    } else if (g === 'marks' && k && r.n) {
      o.marks = o.marks ?? []
      let m = o.marks.find((x) => x.n === Number(r.n) && (x.ref ?? '') === (r.ref ?? ''))
      if (!m) o.marks.push((m = { ref: r.ref || undefined, n: Number(r.n) }))
      m[k] = r.value ?? ''
    }
  }
  return [...by.values()]
}

export interface IOProposal { id: number; field: string; proposed: string; previous: string; extra: Record<string, unknown> }

const HTML = /<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i

/**
 * The proposals of a response's `imageObjects` for the Image Objects a request asked about. Only words `wants`
 * names are taken; changes to type, photos, crops or marks are listed and ignored. [test]
 */
export function ioProposals(lib: Library, resp: RespIO[] | undefined, asked: Record<string, string[]>, refOf: (photoId: number) => string | null, ignored: string[], tooLong: string[], clean: (t: string) => string): IOProposal[] {
  const out: IOProposal[] = []
  for (const r of resp ?? []) {
    const wants = r?.id ? asked[r.id] : undefined
    if (!wants) { ignored.push(`Image Object ${r?.id ?? '(no id)'}: not in this request`); continue }
    const row = lib.db.prepare('SELECT id FROM image_objects WHERE io_id = ?').get(r.id) as { id: number } | undefined
    const io = row ? readImageObject(lib, row.id) : null
    if (!io) { ignored.push(`Image Object ${r.id}: no longer in the library`); continue }
    const d = ioType(io.type)!
    const w = `${d.name} ${r.id.slice(0, 11)}…`
    const changed = Object.keys(r).filter((k) => !['id', 'text', 'items', 'marks', 'map'].includes(k))
    if (changed.length) ignored.push(`${w}: ${changed.join(', ')} cannot be changed by a writer (ignored)`)
    const take = (field: string, key: string, value: unknown, previous: string, extra: Record<string, unknown>, where: string): void => {
      if (value === undefined || value === null) return
      if (!wants.includes(field)) { ignored.push(`${w}${where}: ${field} was not asked for`); return }
      const v = clean(String(value))
      if (HTML.test(v)) { ignored.push(`${w}${where}: ${field} holds HTML`); return }
      const lim = (field.startsWith('items.') ? d.itemLimits?.[key as 'title' | 'caption'] : undefined) ?? IO_LIMITS[key]
      if (lim && v.length > lim) tooLong.push(`${w}${where}: ${key === 'mapTitle' ? 'title' : key} has ${v.length} characters (guide ${lim})`)
      if (v === previous) return
      out.push({ id: io.id, field: `io.${field}`, proposed: v, previous, extra: { ...extra, key: key === 'mapTitle' ? 'title' : key, ioId: io.ioId } })
    }
    for (const [k, v] of Object.entries(r.text ?? {})) take(`text.${k}`, k, v, io.text[k] ?? '', {}, '')
    // 1.5: Map Group words.
    if (r.map && io.type === 'map-group') {
      const cov = io.items[0]
      if (cov && r.map.cover) for (const k of ['title', 'description'] as const) { take(`map.${k}`, k === 'title' ? 'mapTitle' : k, r.map.cover[k], cov[k] ?? '', { where: 'cover', group: -1, photo: cov.photo }, ' Cover') }
      ;(r.map.groups ?? []).forEach((rg, idx) => {
        const gi = typeof rg.n === 'number' && rg.n >= 1 ? rg.n - 1 : idx
        const grp = io.groups?.[gi]
        if (!grp) { ignored.push(`${w}: group ${gi + 1} is not one of its groups`); return }
        for (const k of ['title', 'description'] as const) { take(`map.${k}`, k === 'title' ? 'mapTitle' : k, rg[k], grp.representative[k] ?? '', { where: 'group', group: gi, photo: grp.representative.photo }, ` group ${gi + 1}`) }
        for (const m of rg.members ?? []) {
          const mi = grp.members.findIndex((x) => refOf(x.photo) === String(m.ref ?? '').replace(/\.jpe?g$/i, ''))
          if (mi < 0) { ignored.push(`${w}: photo ${m.ref} is not in group ${gi + 1}`); continue }
          take('map.caption', 'caption', m.caption, grp.members[mi].caption ?? '', { where: 'member', group: gi, item: mi, photo: grp.members[mi].photo, ref: m.ref }, ` ${m.ref}`)
        }
      })
    }
    for (const it of r.items ?? []) {
      const i = io.items.findIndex((x) => refOf(x.photo) === String(it.ref ?? '').replace(/\.jpe?g$/i, ''))
      if (i < 0) { ignored.push(`${w}: photo ${it.ref} is not one of its photos`); continue }
      const extraKeys = Object.keys(it).filter((k) => !['ref', ...ITEM_WORDS].includes(k))
      if (extraKeys.length) ignored.push(`${w} ${it.ref}: ${extraKeys.join(', ')} cannot be changed by a writer (ignored)`)
      for (const f of ITEM_WORDS) take(`items.${f}`, f, it[f], io.items[i][f] ?? '', { item: i, photo: io.items[i].photo, ref: it.ref }, ` ${it.ref}`)
    }
    for (const m of r.marks ?? []) {
      const withMarks = io.items.map((x, i) => ({ x, i })).filter(({ x }) => x.marks?.length)
      const hit = m.ref ? withMarks.find(({ x }) => refOf(x.photo) === String(m.ref).replace(/\.jpe?g$/i, '')) : withMarks[0]
      const n = Number(m.n)
      if (!hit || !Number.isInteger(n) || n < 1 || n > hit.x.marks!.length) { ignored.push(`${w}: mark ${m.n}${m.ref ? ` on ${m.ref}` : ''} is not one of its marks`); continue }
      const extraKeys = Object.keys(m).filter((k) => !['ref', 'n', 'label', 'note'].includes(k))
      if (extraKeys.length) ignored.push(`${w} mark ${n}: ${extraKeys.join(', ')} cannot be changed by a writer (ignored)`)
      const mk = hit.x.marks![n - 1]
      for (const f of ['label', 'note'] as const) take(`marks.${f}`, f, m[f], mk[f] ?? '', { item: hit.i, photo: hit.x.photo, ref: m.ref ?? refOf(hit.x.photo), n }, ` mark ${n}`)
    }
  }
  return out
}

/** The current value of an Image Object word (`io.text.headline`, `io.items.alt`, `io.marks.note`). */
export function ioWordNow(lib: Library, id: number, field: string, extra: Record<string, unknown>): string | null {
  const io = readImageObject(lib, id)
  if (!io) return null
  const [, g, k] = field.split('.')
  if (g === 'text') return io.text[k] ?? ''
  if (g === 'map') { const it = mapItem(io, extra); return it ? ((it as unknown as Record<string, string | undefined>)[k] ?? '') : null }
  const it = io.items[extra.item as number]
  if (!it || it.photo !== extra.photo) return null
  if (g === 'items') return (it as unknown as Record<string, string | undefined>)[k] ?? ''
  const m = it.marks?.[(extra.n as number) - 1]
  return m ? ((m as unknown as Record<string, string>)[k] ?? '') : null
}

/** Put a word into the Image Object (one undoable step with the rest of the accept). A Ready one stays Ready. */
export function setIOWord(tx: Tx, lib: Library, id: number, field: string, extra: Record<string, unknown>, value: string): void {
  const io = readImageObject(lib, id)
  if (!io) throw new Error('That Image Object no longer exists.')
  const [, g, k] = field.split('.')
  if (g === 'map') {
    if (!mapItem(io, extra)) throw new Error('That photo is no longer in the Map Group.')
    const set = (it: IOItem): IOItem => ({ ...it, [k]: value || undefined })
    const w = extra.where
    if (w === 'cover') { updateIO(tx, lib, id, { data: { items: [set(io.items[0]), ...io.items.slice(1)] } }); return }
    const gi = extra.group as number
    const groups = (io.groups ?? []).map((g2, i) => (i !== gi ? g2 : w === 'group' ? { ...g2, representative: set(g2.representative) } : { ...g2, members: g2.members.map((m, j) => (j === extra.item ? set(m) : m)) }))
    updateIO(tx, lib, id, { data: { groups } })
    return
  }
  if (g === 'text') { const text = { ...io.text, [k]: value }; if (!value) delete text[k]; updateIO(tx, lib, id, { data: { text } }); return }
  const i = extra.item as number
  const it = io.items[i]
  if (!it || it.photo !== extra.photo) throw new Error('That photo is no longer in the Image Object.')
  const items = io.items.slice()
  if (g === 'items') items[i] = { ...it, [k]: value || undefined }
  else {
    const n = (extra.n as number) - 1
    if (!it.marks?.[n]) throw new Error('That mark is no longer there.')
    const marks = it.marks.slice()
    marks[n] = { ...marks[n], [k]: value }
    items[i] = { ...it, marks }
  }
  updateIO(tx, lib, id, { data: { items } })
}

/** 1.5: the Map Group photo a word belongs to (Cover, a Representative, a Member), if it is still there. */
function mapItem(io: ImageObject, extra: Record<string, unknown>): IOItem | null {
  const w = extra.where
  const it = w === 'cover' ? io.items[0] : w === 'group' ? io.groups?.[extra.group as number]?.representative : io.groups?.[extra.group as number]?.members[extra.item as number]
  return it && it.photo === extra.photo ? it : null
}
