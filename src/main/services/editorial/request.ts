// Editorial requests (0.8.0, Editorial Exchange Standard 1.1, sections 3–5 and 9): Facets writes a folder with small
// images, the data a writer needs (request.json) and a plain brief (REQUEST.md), and zips it so it can be attached
// to a chat. Requests are private: they hold exact positions and the owner's notes, and never go to a website.
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import type { Library } from '../../db/library'
import type { HouseStyle, PhotoRow, Series, TNode, Tree } from '@shared/types'
import { readNodes, readPhotos, readTrees } from '../catalog'
import { readSeriesFull } from '../series'
import { zipFolder } from './zip'

// Standards travel with every request (spec §6.3), taken from the docs folder at build time so they match the app.
import editorialStandard from '../../../../docs/Editorial_Exchange_Standard.md?raw'
import featureStandard from '../../../../docs/Feature_Standard.md?raw'

export const STANDARD_VERSION = '1.2'

export type RequestType = 'identify' | 'photos' | 'collection' | 'story' | 'album'
/** 0.8 names, still accepted (standard 1.2 §3). */
export type AnyRequestType = RequestType | 'series' | 'part' | 'feature'
const LEGACY_TYPES: Record<string, RequestType> = { series: 'collection', part: 'story', feature: 'story' }
export const normaliseType = (t: string): RequestType => (LEGACY_TYPES[t] ?? t) as RequestType

export const REQUEST_TYPES: Record<RequestType, string> = {
  identify: 'Identify (what is in each photo; no text)',
  photos: 'Photos (titles, captions, alt text, keywords)',
  story: 'Story (summary, write-up and its photos; the article for a Feature Story)',
  collection: 'Collection (everything: its text, every Story, Feature articles, Album intros and photos)',
  album: 'Album intros (keyword descriptions)'
}

/** Fields a request can ask for (standard 1.2 §5.1). */
export const ALL_FIELDS = [
  'photo.title', 'photo.caption', 'photo.alt', 'photo.note', 'photo.keywords', 'photo.identity',
  'story.summary', 'story.writeup', 'collection.title', 'collection.summary', 'collection.narrative', 'node.description', 'feature'
] as const
export type Field = (typeof ALL_FIELDS)[number]
const LEGACY_FIELDS: Record<string, Field> = { 'part.summary': 'story.summary', 'part.writeup': 'story.writeup', 'series.title': 'collection.title', 'series.summary': 'collection.summary', 'series.narrative': 'collection.narrative' }
export const normaliseField = (f: string): string => LEGACY_FIELDS[f] ?? f

const PHOTO_TEXT: Field[] = ['photo.title', 'photo.caption', 'photo.alt', 'photo.keywords']
export const DEFAULT_FIELDS: Record<RequestType, Field[]> = {
  identify: ['photo.identity'],
  photos: PHOTO_TEXT,
  story: ['story.summary', 'story.writeup', 'feature', ...PHOTO_TEXT],
  collection: ['collection.title', 'collection.summary', 'collection.narrative', 'story.summary', 'story.writeup', 'feature', 'node.description', ...PHOTO_TEXT],
  album: ['node.description']
}

export interface RequestSpec {
  type: AnyRequestType
  photoIds?: number[]
  seriesId?: number | null
  partId?: number | null
  nodeIds?: number[]
  fields: string[]
  brief: string
  /** Image size and compression, chosen per request (1.1). Default 1568 px, quality 70. */
  longEdge: number
  quality: number
  vocab: 'related' | 'all'
  /** Marked copies and close-ups of the areas marked in "What's in it". */
  marked: boolean
  sheets: boolean
  length?: string
  illustrations?: string[]
  language?: string
  style?: string
}

export const DEFAULT_IMAGES = { longEdge: 1568, quality: 70 }

export interface Plan {
  type: RequestType
  fields: string[]
  title: string
  photos: PhotoRow[]
  excluded: { id: number; label: string; reason: string }[]
  series: Series | null
  targets: number[] // Story ids to write
  features: number[] // Feature Story ids whose article is asked for
  nodes: TNode[]
  unconfirmed: number // photos without a confirmed identity
  marked: number // photos with a marked area
}

/** The photo's key in requests and responses: its raw name (plus the variant when there are several). */
export const refOf = (p: PhotoRow): string => (p.variantNo > 1 ? `${p.rawKey}-v${p.variantNo}` : p.rawKey)

function branch(s: Series, partId: number): number[] {
  const out = [partId]
  for (let i = 0; i < out.length; i++) for (const k of s.parts.filter((x) => x.parentId === out[i])) out.push(k.id)
  return out
}

/**
 * Album intros a Collection request asks for (spec §6.2): the Facet keywords that are Primary or Secondary on the
 * Collection or its Stories and have no intro yet (not Private, not Subject › Unsorted).
 */
export function introNodes(lib: Library, s: Series): TNode[] {
  const want = new Set<number>([s.primaryNodeId, ...s.secondary, ...s.parts.flatMap((p) => [p.primaryNodeId, ...p.secondary])].filter((x): x is number => x !== null))
  const nodes = readNodes(lib)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const priv = (id: number): boolean => { let n = byId.get(id); while (n) { if (n.domain === 'private') return true; n = n.parentId !== null ? byId.get(n.parentId) : undefined } return false }
  return [...want].map((id) => byId.get(id)).filter((n): n is TNode => !!n && !n.retired && !n.description.trim() && !priv(n.id) && n.label.toLowerCase() !== 'unsorted')
}

/** Work out what a request covers, without writing anything. Old type and field names are accepted. [test] */
export function planRequest(lib: Library, spec: RequestSpec): Plan {
  const type = normaliseType(spec.type)
  if (!(type in REQUEST_TYPES)) throw new Error(`Unknown request type "${spec.type}".`)
  const fields = [...new Set((spec.fields ?? []).map(normaliseField))]
  const bad = fields.filter((f) => !(ALL_FIELDS as readonly string[]).includes(f))
  if (bad.length) throw new Error(`Unknown field${bad.length === 1 ? '' : 's'}: ${bad.join(', ')}. Fields are ${ALL_FIELDS.join(', ')}.`)
  const all = new Map(readPhotos(lib).map((p) => [p.id, p]))
  let ids: number[] = []
  let series: Series | null = null
  let targets: number[] = []
  let features: number[] = []
  let nodes: TNode[] = []
  let title = ''
  if (type === 'identify' || type === 'photos') {
    ids = spec.photoIds ?? []
    title = `${ids.length} photo${ids.length === 1 ? '' : 's'}`
  } else if (type === 'story' || type === 'collection') {
    series = readSeriesFull(lib, spec.seriesId ? [spec.seriesId] : []).at(0) ?? null
    if (!series) throw new Error('Choose a Collection first.')
    if (type === 'collection') {
      ids = series.members
      targets = series.parts.map((p) => p.id)
      title = series.title
      if (fields.includes('node.description')) nodes = introNodes(lib, series)
    } else {
      const part = series.parts.find((p) => p.id === spec.partId)
      if (!part) throw new Error('Choose a Story first.')
      if (spec.type === 'feature' && part.kind !== 'feature') throw new Error(`"${part.name}" is not a Feature Story. Mark it as a Feature first (Collection tab).`)
      targets = branch(series, part.id)
      const inBranch = new Set(targets.flatMap((id) => series!.parts.find((x) => x.id === id)?.members ?? []))
      ids = series.members.filter((m) => inBranch.has(m))
      title = `${series.title} › ${part.name}`
    }
    if (fields.includes('feature')) features = targets.filter((id) => series!.parts.find((x) => x.id === id)?.kind === 'feature')
  } else if (type === 'album') {
    const byId = new Map(readNodes(lib).map((n) => [n.id, n]))
    nodes = (spec.nodeIds ?? []).map((id) => byId.get(id)).filter((n): n is TNode => !!n)
    if (!nodes.length) throw new Error('Choose one or more keywords first.')
    title = nodes.map((n) => n.label).join(', ')
  }
  // Album intros come with up to 12 of the best-rated photos of each keyword.
  if (nodes.length) {
    const desc = lib.db.prepare('SELECT descendant FROM node_closure WHERE ancestor = ?')
    const pick = new Set<number>(ids)
    for (const n of nodes) {
      const under = new Set((desc.all(n.id) as { descendant: number }[]).map((r) => r.descendant))
      under.add(n.id)
      const pool = type === 'album' ? [...all.values()] : ids.map((id) => all.get(id)).filter((p): p is PhotoRow => !!p)
      const best = pool.filter((p) => p.nodes.some((x) => under.has(x))).sort((a, b) => b.rating - a.rating || (a.captured ?? '').localeCompare(b.captured ?? '')).slice(0, 12)
      for (const p of best) pick.add(p.id)
    }
    ids = [...pick]
  }
  const photos: PhotoRow[] = []
  const excluded: Plan['excluded'] = []
  for (const id of ids) {
    const p = all.get(id)
    if (!p) continue
    const label = p.publicId ?? p.rawKey
    if (p.privacy === 'private') excluded.push({ id, label, reason: 'Private photo' })
    else if (p.privacy === 'internal') excluded.push({ id, label, reason: 'Internal photo' })
    else if (p.fileOffline || !fs.existsSync(p.filePath)) excluded.push({ id, label, reason: 'File missing (drive not connected?)' })
    else photos.push(p)
  }
  return {
    type,
    fields,
    title,
    photos,
    excluded,
    series,
    targets,
    features,
    nodes,
    unconfirmed: photos.filter((p) => !p.identity.some((x) => x.status === 'confirmed')).length,
    marked: photos.filter((p) => p.identity.some((x) => x.box)).length
  }
}

/** The next Request ID (ER-0001…), never reused within a library. */
export function nextRequestId(lib: Library): string {
  const rows = lib.db.prepare('SELECT request_id FROM editorial_requests').all() as { request_id: string }[]
  const n = Math.max(0, ...rows.map((r) => Number(/ER-(\d+)/.exec(r.request_id)?.[1] ?? 0)))
  return `ER-${String(n + 1).padStart(4, '0')}`
}

// ---------------------------------------------------------------- images

async function small(file: string, longEdge: number, quality: number): Promise<{ data: Buffer; width: number; height: number }> {
  const r = await sharp(file, { failOn: 'none' })
    .rotate()
    .resize({ width: longEdge, height: longEdge, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .jpeg({ quality, mozjpeg: true })
    .toBuffer({ resolveWithObject: true })
  return { data: r.data, width: r.info.width, height: r.info.height }
}

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** The small image with each marked area outlined and numbered (1, 2… as in "What's in it"). */
async function marked(img: { data: Buffer; width: number; height: number }, boxes: { n: number; box: [number, number, number, number] }[], quality: number): Promise<Buffer> {
  const { width: W, height: H } = img
  const sw = Math.max(2, Math.round(Math.max(W, H) / 400))
  const r = Math.max(11, Math.round(Math.max(W, H) / 60))
  const parts = boxes.map(({ n, box: [x, y, w, h] }) => {
    const bx = Math.round(x * W), by = Math.round(y * H), bw = Math.round(w * W), bh = Math.round(h * H)
    const cx = Math.max(r, Math.min(W - r, bx)), cy = Math.max(r, Math.min(H - r, by))
    return `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="#000" stroke-width="${sw * 2 + 2}" opacity=".55"/>
<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="#ffd400" stroke-width="${sw}"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffd400" stroke="#000" stroke-width="2"/>
<text x="${cx}" y="${cy + r * 0.38}" font-family="Arial, sans-serif" font-size="${Math.round(r * 1.1)}" font-weight="700" text-anchor="middle" fill="#000">${n}</text>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}</svg>`
  return sharp(img.data).composite([{ input: Buffer.from(svg) }]).jpeg({ quality, mozjpeg: true }).toBuffer()
}

/** A close-up of a marked area from the full-size file, with a margin around it, up to `longEdge`. */
async function closeUp(file: string, box: [number, number, number, number], longEdge: number, quality: number): Promise<Buffer> {
  const full = await sharp(file, { failOn: 'none' }).rotate().toBuffer({ resolveWithObject: true })
  const W = full.info.width, H = full.info.height
  const [x, y, w, h] = box
  const mx = w * 0.15, my = h * 0.15
  const left = Math.max(0, Math.floor((x - mx) * W)), top = Math.max(0, Math.floor((y - my) * H))
  const right = Math.min(W, Math.ceil((x + w + mx) * W)), bottom = Math.min(H, Math.ceil((y + h + my) * H))
  return sharp(full.data)
    .extract({ left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) })
    .resize({ width: longEdge, height: longEdge, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .jpeg({ quality, mozjpeg: true })
    .toBuffer()
}

/** Contact sheets of up to 12 thumbnails, labelled with the ref (and the Part name). */
async function sheets(items: { ref: string; label: string; data: Buffer }[], dir: string): Promise<string[]> {
  const out: string[] = []
  const TW = 400, TH = 300, LH = 44, COLS = 4
  for (let s = 0; s * 12 < items.length; s++) {
    const page = items.slice(s * 12, s * 12 + 12)
    const rows = Math.ceil(page.length / COLS)
    const comps: sharp.OverlayOptions[] = []
    for (let i = 0; i < page.length; i++) {
      const cx = (i % COLS) * (TW + 16) + 16
      const cy = Math.floor(i / COLS) * (TH + LH + 16) + 16
      const t = await sharp(page[i].data).resize({ width: TW, height: TH, fit: 'contain', background: '#202020' }).toBuffer()
      comps.push({ input: t, left: cx, top: cy })
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${LH}"><text x="4" y="18" font-family="Arial" font-size="16" font-weight="700" fill="#fff">${esc(page[i].ref)}</text><text x="4" y="38" font-family="Arial" font-size="13" fill="#bbb">${esc(page[i].label.slice(0, 56))}</text></svg>`
      comps.push({ input: Buffer.from(svg), left: cx, top: cy + TH })
    }
    const name = `sheet-${String(s + 1).padStart(2, '0')}.jpg`
    await sharp({ create: { width: COLS * (TW + 16) + 16, height: rows * (TH + LH + 16) + 16, channels: 3, background: '#111111' } })
      .composite(comps)
      .jpeg({ quality: 75 })
      .toFile(path.join(dir, name))
    out.push(`sheets/${name}`)
  }
  return out
}

// ---------------------------------------------------------------- the request

export interface Written {
  requestId: string
  row: number
  folder: string
  zip: string
  photos: number
  excluded: Plan['excluded']
  bytes: number
  instruction: string
}

const round = (v: number | null, d: number): number | null => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d)

/**
 * Write a request folder (standard section 4) under `root`, zip it, and record it. Returns where it went. [test]
 * `progress` is called after each photo.
 */
export async function writeRequest(
  lib: Library,
  spec: RequestSpec,
  root: string,
  app: { version: string; owner: { name: string; creator: string; copyright: string }; library: string; style?: HouseStyle },
  progress: (done: number, total: number) => void = () => {}
): Promise<Written> {
  const plan = planRequest(lib, spec)
  if (!plan.photos.length && plan.type !== 'album') throw new Error('None of these photos can be sent (Private, Internal or missing files).')
  const longEdge = Math.max(512, Math.min(4096, Math.round(spec.longEdge || DEFAULT_IMAGES.longEdge)))
  const quality = Math.max(40, Math.min(95, Math.round(spec.quality || DEFAULT_IMAGES.quality)))
  const requestId = nextRequestId(lib)
  fs.mkdirSync(root, { recursive: true })
  let folder = path.join(root, requestId)
  if (fs.existsSync(folder)) folder = path.join(root, `${requestId} (${app.library})`)
  for (const d of ['images', 'response', 'reference']) fs.mkdirSync(path.join(folder, d), { recursive: true })

  const trees = readTrees(lib)
  const nodes = readNodes(lib)
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const treeById = new Map(trees.map((t) => [t.id, t]))
  const pathOf = (id: number): string => {
    const out: string[] = []
    let n = nodeById.get(id)
    while (n && out.length < 12) { out.unshift(n.label); n = n.parentId !== null ? nodeById.get(n.parentId) : undefined }
    return out.join(' › ')
  }
  const isPrivate = (id: number): boolean => {
    let n = nodeById.get(id)
    while (n) { if (n.domain === 'private') return true; n = n.parentId !== null ? nodeById.get(n.parentId) : undefined }
    return false
  }
  const pub = (id: number | null): string | null => (id !== null && nodeById.get(id) && !isPrivate(id) ? nodeById.get(id)!.publicId : null)
  const allSeries = readSeriesFull(lib)
  const ser = plan.series
  const storyRef = (id: number): string => `p${ser!.parts.find((x) => x.id === id)?.no}`

  // Images.
  const photosOut: Record<string, unknown>[] = []
  const sheetItems: { ref: string; label: string; data: Buffer }[] = []
  let bytes = 0
  let done = 0
  for (const p of plan.photos) {
    const ref = refOf(p)
    const img = await small(p.filePath, longEdge, quality)
    fs.writeFileSync(path.join(folder, 'images', `${ref}.jpg`), img.data)
    bytes += img.data.length
    const boxes = p.identity.map((x, i) => ({ n: i + 1, box: x.box })).filter((x): x is { n: number; box: [number, number, number, number] } => !!x.box)
    let markedImage: string | null = null
    const details: { mark: number; image: string }[] = []
    if (spec.marked && boxes.length) {
      fs.mkdirSync(path.join(folder, 'images', 'marked'), { recursive: true })
      fs.mkdirSync(path.join(folder, 'images', 'detail'), { recursive: true })
      const m = await marked(img, boxes, quality)
      markedImage = `images/marked/${ref}.jpg`
      fs.writeFileSync(path.join(folder, markedImage), m)
      bytes += m.length
      for (const b of boxes) {
        const c = await closeUp(p.filePath, b.box, longEdge, quality)
        const rel = `images/detail/${ref}-${b.n}.jpg`
        fs.writeFileSync(path.join(folder, rel), c)
        bytes += c.length
        details.push({ mark: b.n, image: rel })
      }
    }
    const inSeries = allSeries.filter((s) => s.members.includes(p.id))
    const placeTree = trees.find((t) => t.key === 'place')
    const locTree = trees.find((t) => t.kind === 'location')
    const locNode = p.nodes.find((id) => nodeById.get(id)?.treeId === locTree?.id)
    const partLabel = ser ? ser.parts.filter((x) => x.members.includes(p.id)).map((x) => x.name).join(', ') : ''
    sheetItems.push({ ref, label: partLabel || p.title, data: img.data })
    photosOut.push({
      ref,
      photoId: p.publicId,
      image: `images/${ref}.jpg`,
      ...(markedImage ? { marked: markedImage, details } : {}),
      size: { width: img.width, height: img.height },
      captured: p.captured,
      camera: { body: p.cameraBody, lens: p.lens, focal: p.focal, aperture: p.aperture, shutter: p.shutter, iso: p.iso },
      position: p.lat !== null && p.lon !== null && !p.privatePlace ? { lat: round(p.lat, 6), lon: round(p.lon, 6), elevation: round(p.elevation, 1) } : null,
      place: p.privatePlace ? [] : p.nodes.filter((id) => nodeById.get(id)?.treeId === placeTree?.id).map((id) => pub(id)).filter(Boolean),
      location: locNode !== undefined && !p.privatePlace ? pub(locNode) : null,
      locationPath: locNode !== undefined && !p.privatePlace ? pathOf(locNode) : '',
      rating: p.rating,
      identity: p.identity.map((x, i) => ({ mark: i + 1, name: x.name, node: pub(x.node), status: x.status, ...(x.note ? { note: x.note } : {}), ...(x.box ? { box: x.box.map((v) => Math.round(v * 1000) / 1000) } : {}) })),
      keywords: p.nodes.filter((id) => !p.privateNodes.includes(id) && !isPrivate(id) && nodeById.get(id)?.treeId !== locTree?.id).map((id) => nodeById.get(id)!.publicId),
      current: { title: p.title, caption: p.caption, alt: p.alt, note: p.note },
      brief: p.brief,
      // 1.2: the Collections and Stories the photo is in, with its role and Feature note in each Story (roles belong to the Story).
      collections: inSeries.map((s) => ({
        id: s.publicId,
        stories: s.parts.filter((x) => x.members.includes(p.id)).map((x) => `p${x.no}`),
        key: s.parts.filter((x) => x.keyPhotos.includes(p.id)).map((x) => `p${x.no}`),
        roles: Object.fromEntries(s.parts.filter((x) => x.kind === 'feature' && (x.members.includes(p.id) || x.keyPhotos.includes(p.id))).map((x) => [`p${x.no}`, x.cover === p.id ? 'cover' : x.keyPhotos.includes(p.id) ? 'key' : 'supporting'])),
        featureNotes: Object.fromEntries(s.parts.filter((x) => x.featureNotes[p.id]).map((x) => [`p${x.no}`, x.featureNotes[p.id]]))
      }))
    })
    progress(++done, plan.photos.length)
  }
  const sheetFiles = spec.sheets && sheetItems.length > 1 ? (fs.mkdirSync(path.join(folder, 'sheets'), { recursive: true }), await sheets(sheetItems, path.join(folder, 'sheets'))) : []

  // The Collection and its Stories (the whole tree, targets marked). Each Story carries its own Facets (1.2).
  const refById = new Map(plan.photos.map((p) => [p.id, refOf(p)]))
  const pubs = (ids: number[]): string[] => ids.map((x) => pub(x)).filter((x): x is string => !!x)
  const collectionOut = ser
    ? {
        id: ser.publicId,
        label: `COL-${Number(ser.publicId.replace(/\D/g, ''))}: ${ser.shortName}`,
        title: ser.title,
        summary: ser.summary,
        narrative: ser.narrative,
        brief: ser.brief,
        primary: pub(ser.primaryNodeId),
        secondary: pubs(ser.secondary),
        keywords: pubs(ser.supporting.filter((x) => !ser.secondary.includes(x))),
        ...(plan.type === 'collection' ? { target: true } : {}),
        stories: ser.parts.map((x) => ({
          id: `p${x.no}`,
          parent: x.parentId !== null ? storyRef(x.parentId) : null,
          depth: x.depth,
          order: x.order,
          name: x.name,
          kind: x.kind === 'feature' ? 'feature' : 'story',
          slug: x.slug,
          published: x.published,
          primary: pub(x.primaryNodeId),
          secondary: pubs(x.secondary),
          keywords: pubs(x.supporting.filter((y) => !x.secondary.includes(y))),
          summary: x.summary,
          writeup: x.writeup,
          brief: x.brief,
          members: x.members.map((m) => refById.get(m)).filter(Boolean),
          key: x.keyPhotos.map((m) => refById.get(m)).filter(Boolean),
          cover: x.cover !== null ? refById.get(x.cover) ?? null : null,
          ...(x.kind === 'feature'
            ? {
                roles: Object.fromEntries(storyPhotos(ser, x.id).map((m) => [refById.get(m), m === x.cover ? 'cover' : x.keyPhotos.includes(m) ? 'key' : 'supporting']).filter(([r]) => r)),
                featureNotes: Object.fromEntries(Object.entries(x.featureNotes).map(([m, n]) => [refById.get(Number(m)), n]).filter(([r]) => r))
              }
            : {}),
          ...(plan.targets.includes(x.id) ? { target: true } : {})
        })),
        notInStory: ser.members.filter((m, i) => !(ser.memberParts[i] ?? []).length).map((m) => refById.get(m)).filter(Boolean)
      }
    : null

  // Vocabulary: Facet keywords (Public and Internal only).
  const facetTrees = trees.filter((t) => t.kind === 'facet' && !t.archived)
  const facetIds = new Set(facetTrees.map((t) => t.id))
  const used = new Set<number>([
    ...plan.photos.flatMap((p) => p.nodes),
    ...(ser ? [ser.primaryNodeId, ...ser.supporting, ...ser.parts.flatMap((x) => [x.primaryNodeId, ...x.supporting])] : []),
    ...plan.nodes.map((n) => n.id)
  ].filter((x): x is number => x !== null))
  const topOf = (id: number): number => { let n = nodeById.get(id)!; while (n.parentId !== null && nodeById.get(n.parentId)) n = nodeById.get(n.parentId)!; return n.id }
  const depthOf = (id: number): number => { let d = 1; let n = nodeById.get(id)!; while (n.parentId !== null && nodeById.get(n.parentId)) { n = nodeById.get(n.parentId)!; d++ } return d }
  const usedTops = new Set([...used].filter((id) => nodeById.has(id)).map(topOf))
  const vocabNodes = nodes.filter((n) => facetIds.has(n.treeId) && !n.retired && !n.mergedInto && !isPrivate(n.id) && n.label.toLowerCase() !== 'unsorted' &&
    (spec.vocab === 'all' || usedTops.has(topOf(n.id)) || depthOf(n.id) <= 2) && !pathOf(n.id).toLowerCase().startsWith('unsorted'))
  const vocabulary = {
    trees: facetTrees.map((t: Tree) => ({ key: t.key, name: t.name, ...(t.levels?.length ? { levels: t.levels } : {}) })),
    nodes: vocabNodes.map((n) => ({ id: n.publicId, tree: treeById.get(n.treeId)!.key, path: pathOf(n.id), label: n.label, aliases: n.aliases })),
    scope: spec.vocab === 'all' ? 'all Facet keywords (Public and Internal)' : 'the branches these photos and Collections use, plus the top two levels of every Facet'
  }

  // Feature articles asked for: one entry per Feature Story.
  const featuresOut = ser
    ? plan.features.map((id) => {
        const x = ser.parts.find((y) => y.id === id)!
        const photos = storyPhotos(ser, id)
        return {
          slug: x.slug,
          title: x.name,
          collection: ser.publicId,
          story: `p${x.no}`,
          brief: [x.brief, spec.brief].filter(Boolean).join('\n\n'),
          length: spec.length || '1200-3000',
          illustrations: spec.illustrations ?? [],
          media: [],
          photos: photos.map((m) => refById.get(m)).filter(Boolean),
          key: x.keyPhotos.map((m) => refById.get(m)).filter(Boolean),
          cover: x.cover !== null ? refById.get(x.cover) ?? null : null,
          nodes: [x.primaryNodeId, ...x.secondary].map((y) => pub(y)).filter(Boolean),
          article: !!lib.db.prepare('SELECT 1 FROM feature_articles WHERE story_id = ?').get(id)
        }
      })
    : []
  const hs = app.style ?? { language: 'en-GB', tone: '', avoid: '', lengths: '', example: '' }
  const now = new Date()
  const request = {
    format: 'facets-editorial-request/1',
    standard: STANDARD_VERSION,
    requestId,
    type: plan.type,
    title: plan.title,
    createdAt: now.toISOString(),
    app: { name: 'Facets', version: app.version },
    library: app.library,
    owner: app.owner,
    fields: plan.fields,
    images: { longEdge, quality, marked: spec.marked, sheets: sheetFiles },
    style: { language: spec.language || hs.language || 'en-GB', tone: hs.tone, avoid: hs.avoid, lengths: hs.lengths, example: hs.example, notes: spec.style ?? '' },
    brief: spec.brief,
    collection: collectionOut,
    photos: photosOut,
    vocabulary,
    nodes: plan.nodes.map((n) => ({
      id: n.publicId,
      tree: treeById.get(n.treeId)?.key ?? '',
      path: pathOf(n.id),
      label: n.label,
      aliases: n.aliases,
      description: n.description,
      brief: n.brief,
      photos: plan.photos.filter((p) => p.nodes.some((x) => x === n.id || pathOf(x).startsWith(pathOf(n.id)))).slice(0, 12).map(refOf)
    })),
    features: featuresOut,
    feature: featuresOut[0] ?? null,
    excluded: plan.excluded.map((x) => ({ photo: x.label, reason: x.reason }))
  }
  fs.writeFileSync(path.join(folder, 'request.json'), JSON.stringify(request, null, 2))
  fs.writeFileSync(path.join(folder, 'REQUEST.md'), requestMd(request as unknown as RequestJson, plan, path.basename(folder)))
  // The standards travel with the request (spec §6.3).
  fs.mkdirSync(path.join(folder, 'standards'), { recursive: true })
  fs.writeFileSync(path.join(folder, 'standards', 'Editorial_Exchange_Standard.md'), editorialStandard)
  fs.writeFileSync(path.join(folder, 'standards', 'Feature_Standard.md'), featureStandard)
  fs.writeFileSync(path.join(folder, 'response', 'PUT-THE-RESPONSE-HERE.txt'), 'The writer puts response.json here (or photos.csv and stories.csv). Feature articles go in response/feature/<slug>/.\n')
  const zip = `${folder}.zip`
  zipFolder(folder, zip, (rel) => rel.startsWith('response/'))
  const row = Number(
    lib.db
      .prepare('INSERT INTO editorial_requests (request_id, type, status, folder, title, spec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(requestId, plan.type, 'open', folder, plan.title, JSON.stringify({ ...spec, type: plan.type, fields: plan.fields, longEdge, quality, photoIds: plan.photos.map((p) => p.id), nodeIds: plan.nodes.map((n) => n.id), targets: plan.targets, features: plan.features }), now.toISOString()).lastInsertRowid
  )
  lib.log(`Editorial request ${requestId} (${plan.type}, ${plan.photos.length} photos) written to ${folder}`)
  return { requestId, row, folder, zip, photos: plan.photos.length, excluded: plan.excluded, bytes, instruction: instructionFor(requestId, path.basename(folder)) }
}

/** A Story's photos with its sub-Stories' (each once), own first. */
function storyPhotos(s: Series, id: number): number[] {
  const out: number[] = []
  for (const pid of branch(s, id)) for (const m of s.parts.find((x) => x.id === pid)?.members ?? []) if (!out.includes(m)) out.push(m)
  return out
}

/**
 * The instruction to paste into a Claude session that has the editorial folder added (spec §6.4). The zip is still
 * made for anyone who prefers attaching.
 */
export function instructionFor(requestId: string, folderName: string): string {
  return `Complete editorial request ${requestId} in the folder ${folderName} of this folder, following its REQUEST.md and the standards in its standards folder. Write your answer into its response folder.`
}

interface RequestJson {
  requestId: string
  type: RequestType
  title: string
  fields: string[]
  brief: string
  images: { longEdge: number; quality: number; marked: boolean; sheets: string[] }
  style: { language: string; tone: string; avoid: string; lengths: string; example: string; notes: string }
  photos: { ref: string; marked?: string; identity: { mark: number; name: string; status: string; box?: number[] }[]; brief: string; collections: { stories: string[]; key: string[] }[] }[]
  collection: { title: string; brief: string; target?: boolean; stories: { id: string; name: string; depth: number; kind: string; target?: boolean; brief: string; members: string[]; primary: string | null }[] } | null
  nodes: { path: string }[]
  features: { slug: string; title: string; length: string; story: string; article: boolean }[]
}

/** REQUEST.md: the brief in plain words, readable by any writer (standard 4.3). */
function requestMd(r: RequestJson, plan: Plan, folderName: string): string {
  const L: string[] = []
  L.push(`# Editorial request ${r.requestId}: ${r.title}`, '')
  L.push(`**Type:** ${r.type} (${REQUEST_TYPES[r.type]}). **Fields to fill:** ${r.fields.map((f) => `\`${f}\``).join(', ')}.`, '')
  L.push(`Follow the **Facets Editorial Exchange Standard ${STANDARD_VERSION}** (in \`standards/\` beside this file) and, for Feature articles, the **Facets Feature Standard** (same folder). Everything you need is in \`request.json\`; this page sums it up.`, '')
  L.push(`**Where to answer:** write everything into the \`response\` folder of this request folder (\`${folderName}/response/\`). Facets notices the answer by itself.`, '')
  if (r.brief.trim()) L.push("## The owner's brief", '', r.brief.trim(), '')
  const c = r.collection
  if (c) {
    L.push('## The Collection and its Stories', '', `**${c.title}**${c.target ? ' (write its title, summary and narrative)' : ''}${c.brief ? `: ${c.brief}` : ''}`, '')
    L.push('Each Story is classified on its own (its own Primary Facet in `request.json`); write it on its own terms, not as a slice of the Collection.', '')
    for (const p of c.stories) L.push(`${'  '.repeat(p.depth - 1)}- ${p.target ? '**' : ''}${p.name}${p.target ? '** (write this)' : ''}${p.kind === 'feature' ? ' [Feature Story]' : ''} (${p.members.length} photo${p.members.length === 1 ? '' : 's'})${p.brief ? `: ${p.brief}` : ''}`)
    L.push('')
  }
  if (r.nodes.length) L.push('## Album intros to write', '', ...r.nodes.map((n) => `- ${n.path}`), '')
  if (r.features.length) {
    L.push('## Feature articles', '')
    for (const f of r.features) L.push(`- **${f.title}** (Story \`${f.story}\`, slug \`${f.slug}\`, ${f.length} words): answer with a Feature package in \`response/feature/${f.slug}/\`. Embed only photos of that Feature Story; build around its Cover and Key photos (\`roles\` in \`request.json\`).${f.article ? ' An earlier article exists in Facets: write a complete new package.' : ''}`)
    L.push('')
  }
  L.push('## What is in each photo', '', 'The owner decided these. Name a subject in published text **only when it is confirmed**; otherwise describe it neutrally and put your suggestion in `identity`.', '')
  L.push('| Photo (ref) | Mark | Subject | Status | Key in |', '|---|---|---|---|---|')
  for (const p of r.photos) {
    const key = p.collections.flatMap((x) => x.key).join(', ')
    if (!p.identity.length) L.push(`| ${p.ref} | | (not identified) | unknown | ${key} |`)
    for (const x of p.identity) L.push(`| ${p.ref} | ${x.box ? x.mark : ''} | ${x.name || '(no name)'} | ${x.status} | ${key} |`)
  }
  L.push('')
  const briefs = r.photos.filter((p) => p.brief.trim())
  if (briefs.length) L.push('### Notes on single photos', '', ...briefs.map((p) => `- **${p.ref}**: ${p.brief.trim()}`), '')
  L.push('## The images', '',
    `- \`images/<ref>.jpg\`: each photo, ${r.images.longEdge} px on the long side, JPEG quality ${r.images.quality}. The file name **is** the ref: use it in your answer.`,
    ...(plan.marked && r.images.marked ? ["- `images/marked/<ref>.jpg`: the same photo with the owner's marked areas outlined in yellow and numbered (the \"Mark\" column above).", '- `images/detail/<ref>-<mark>.jpg`: a close-up of each marked area from the full-size photo. Use these to see small subjects.'] : []),
    ...(r.images.sheets.length ? ['- `sheets/`: contact sheets for an overview only.'] : []),
    '')
  const st = r.style
  L.push('## House style', '',
    `- Language and spelling: ${st.language}.`,
    ...(st.tone ? [`- Tone: ${st.tone}.`] : []),
    ...(st.avoid ? [`- Words to avoid: ${st.avoid}.`] : []),
    ...(st.lengths ? [`- Preferred lengths: ${st.lengths}.`] : ['- Lengths: titles up to 60 characters, captions up to 220, alt text up to 125, summaries up to 240, Story write-ups 200–400 words with `##` headings, Collection narratives 300–800 words.']),
    ...(st.notes ? [`- For this request: ${st.notes}`] : []),
    '- Markdown-light only, no HTML.',
    ...(st.example ? ['', 'An example of the owner\'s voice:', '', ...st.example.split(/\r?\n/).map((x) => `> ${x}`)] : []),
    '')
  L.push('## How to answer', '',
    '1. Write `response/response.json` in the format `facets-editorial-response/1` (standard section 7). Key every photo by its `ref`, every Story by `collection` + `story` (its `id`, e.g. `p3`), the Collection by its `id`, every Album by `id`.',
    '2. Fill only the fields listed above. Leave out a field to make no proposal.',
    '3. Keywords: reuse `vocabulary` nodes first (`use`); propose new ones (`propose`) with a `tree`, a `parent` node id and a `reason`, at the most specific level that is certain.',
    '4. Facts not from the owner and not visible: give a source in `sources`, or mark `[VERIFY: what to check]`.',
    '5. Put doubts in `flags`. Never guess a ref.',
    '6. If you cannot write JSON, use the CSV files of standard 7.4.',
    '')
  if (plan.excluded.length) L.push('## Left out', '', ...plan.excluded.map((x) => `- ${x.label}: ${x.reason}`), '')
  return L.join('\n')
}
