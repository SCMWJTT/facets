// Editorial requests (0.8.0, Editorial Exchange Standard 1.1, sections 3–5 and 9): Facets writes a folder with small
// images, the data a writer needs (request.json) and a plain brief (REQUEST.md), and zips it so it can be attached
// to a chat. Requests are private: they hold exact positions and the owner's notes, and never go to a website.
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import type { Library } from '../../db/library'
import type { PhotoRow, Series, TNode, Tree } from '@shared/types'
import { readNodes, readPhotos, readTrees } from '../catalog'
import { readSeriesFull } from '../series'
import { zipFolder } from './zip'

export type RequestType = 'identify' | 'photos' | 'part' | 'series' | 'album' | 'feature'

export const REQUEST_TYPES: Record<RequestType, string> = {
  identify: 'Identify (what is in each photo; no text)',
  photos: 'Photos (titles, captions, alt text, keywords)',
  part: 'Story (summary, write-up and its photos)',
  series: 'Collection (summary, narrative, every Story and photo)',
  album: 'Album intros (keyword descriptions)',
  feature: 'Feature (a long article, as a Feature package)'
}

/** Fields a request can ask for (standard 5.1). */
export const ALL_FIELDS = [
  'photo.title', 'photo.caption', 'photo.alt', 'photo.note', 'photo.keywords', 'photo.identity',
  'part.summary', 'part.writeup', 'series.title', 'series.summary', 'series.narrative', 'node.description', 'feature'
] as const
export type Field = (typeof ALL_FIELDS)[number]

const PHOTO_TEXT: Field[] = ['photo.title', 'photo.caption', 'photo.alt', 'photo.keywords']
export const DEFAULT_FIELDS: Record<RequestType, Field[]> = {
  identify: ['photo.identity'],
  photos: PHOTO_TEXT,
  part: ['part.summary', 'part.writeup', ...PHOTO_TEXT],
  series: ['series.summary', 'series.narrative', 'part.summary', 'part.writeup', ...PHOTO_TEXT],
  album: ['node.description'],
  feature: ['feature', 'part.summary']
}

export interface RequestSpec {
  type: RequestType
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
  title: string
  photos: PhotoRow[]
  excluded: { id: number; label: string; reason: string }[]
  series: Series | null
  targets: number[] // Part ids to write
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

/** Work out what a request covers, without writing anything. [test] */
export function planRequest(lib: Library, spec: RequestSpec): Plan {
  const bad = (spec.fields ?? []).filter((f) => !(ALL_FIELDS as readonly string[]).includes(f))
  if (bad.length) throw new Error(`Unknown field${bad.length === 1 ? '' : 's'}: ${bad.join(', ')}. Fields are ${ALL_FIELDS.join(', ')}.`)
  const all = new Map(readPhotos(lib).map((p) => [p.id, p]))
  let ids: number[] = []
  let series: Series | null = null
  let targets: number[] = []
  let nodes: TNode[] = []
  let title = ''
  if (spec.type === 'identify' || spec.type === 'photos') {
    ids = spec.photoIds ?? []
    title = `${ids.length} photo${ids.length === 1 ? '' : 's'}`
  } else if (spec.type === 'part' || spec.type === 'feature' || spec.type === 'series') {
    series = readSeriesFull(lib, spec.seriesId ? [spec.seriesId] : []).at(0) ?? null
    if (!series) throw new Error('Choose a Collection first.')
    if (spec.type === 'series') {
      ids = series.members
      targets = series.parts.map((p) => p.id)
      title = series.title
    } else {
      const part = series.parts.find((p) => p.id === spec.partId)
      if (!part) throw new Error('Choose a Story first.')
      if (spec.type === 'feature' && part.kind !== 'feature') throw new Error(`"${part.name}" is not a Feature Story. Mark it as a Feature first (Story editor).`)
      targets = branch(series, part.id)
      const inBranch = new Set(targets.flatMap((id) => series!.parts.find((x) => x.id === id)?.members ?? []))
      ids = series.members.filter((m) => inBranch.has(m))
      title = `${series.title} › ${part.name}`
    }
  } else if (spec.type === 'album') {
    const byId = new Map(readNodes(lib).map((n) => [n.id, n]))
    nodes = (spec.nodeIds ?? []).map((id) => byId.get(id)).filter((n): n is TNode => !!n)
    if (!nodes.length) throw new Error('Choose one or more keywords first.')
    const desc = lib.db.prepare('SELECT descendant FROM node_closure WHERE ancestor = ?')
    const pick = new Set<number>()
    for (const n of nodes) {
      const under = new Set((desc.all(n.id) as { descendant: number }[]).map((r) => r.descendant))
      under.add(n.id)
      const best = [...all.values()].filter((p) => p.nodes.some((x) => under.has(x))).sort((a, b) => b.rating - a.rating || (a.captured ?? '').localeCompare(b.captured ?? '')).slice(0, 12)
      for (const p of best) pick.add(p.id)
    }
    ids = [...pick]
    title = nodes.map((n) => n.label).join(', ')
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
    title,
    photos,
    excluded,
    series,
    targets,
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
  app: { version: string; owner: { name: string; creator: string; copyright: string }; library: string },
  progress: (done: number, total: number) => void = () => {}
): Promise<Written> {
  const plan = planRequest(lib, spec)
  if (!plan.photos.length && spec.type !== 'album') throw new Error('None of these photos can be sent (Private, Internal or missing files).')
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
  const featureSlugs = new Map((lib.db.prepare('SELECT id, slug FROM features').all() as { id: number; slug: string }[]).map((r) => [r.id, r.slug]))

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
    const partLabel = plan.series ? plan.series.parts.filter((x) => x.members.includes(p.id)).map((x) => x.name).join(', ') : ''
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
      series: inSeries.map((s) => ({
        id: s.publicId,
        parts: s.parts.filter((x) => x.members.includes(p.id)).map((x) => `p${x.no}`),
        key: s.parts.filter((x) => x.keyPhotos.includes(p.id)).map((x) => `p${x.no}`)
      })),
      features: p.features.map((f) => featureSlugs.get(f)).filter(Boolean)
    })
    progress(++done, plan.photos.length)
  }
  const sheetFiles = spec.sheets && sheetItems.length > 1 ? (fs.mkdirSync(path.join(folder, 'sheets'), { recursive: true }), await sheets(sheetItems, path.join(folder, 'sheets'))) : []

  // Series and Parts (the whole tree, targets marked).
  const refById = new Map(plan.photos.map((p) => [p.id, refOf(p)]))
  const seriesOut = plan.series
    ? [{
        id: plan.series.publicId,
        label: `COL-${Number(plan.series.publicId.replace(/\D/g, ''))}: ${plan.series.shortName}`,
        title: plan.series.title,
        summary: plan.series.summary,
        narrative: plan.series.narrative,
        brief: plan.series.brief,
        primary: pub(plan.series.primaryNodeId),
        parts: plan.series.parts.map((x) => ({
          id: `p${x.no}`,
          parent: x.parentId !== null ? `p${plan.series!.parts.find((y) => y.id === x.parentId)?.no}` : null,
          depth: x.depth,
          order: x.order,
          name: x.name,
          kind: x.kind,
          ...(x.kind === 'feature' ? { slug: x.slug } : {}),
          summary: x.summary,
          writeup: x.writeup,
          brief: x.brief,
          members: x.members.map((m) => refById.get(m)).filter(Boolean),
          key: x.keyPhotos.map((m) => refById.get(m)).filter(Boolean),
          cover: x.cover !== null ? refById.get(x.cover) ?? null : null,
          ...(plan.targets.includes(x.id) ? { target: true } : {})
        })),
        notInPart: plan.series.members.filter((m, i) => !(plan.series!.memberParts[i] ?? []).length).map((m) => refById.get(m)).filter(Boolean)
      }]
    : []

  // Vocabulary: Facet keywords (Public and Internal only).
  const facetTrees = trees.filter((t) => t.kind === 'facet' && !t.archived)
  const facetIds = new Set(facetTrees.map((t) => t.id))
  const used = new Set<number>([
    ...plan.photos.flatMap((p) => p.nodes),
    ...(plan.series ? [plan.series.primaryNodeId, ...plan.series.supporting, ...plan.series.parts.map((x) => x.primaryNodeId)] : []),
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

  const featurePart = spec.type === 'feature' && plan.series ? plan.series.parts.find((x) => x.id === spec.partId) : undefined
  const now = new Date()
  const request = {
    format: 'facets-editorial-request/1',
    standard: '1.1',
    requestId,
    type: spec.type,
    title: plan.title,
    createdAt: now.toISOString(),
    app: { name: 'Facets', version: app.version },
    library: app.library,
    owner: app.owner,
    fields: spec.fields,
    images: { longEdge, quality, marked: spec.marked, sheets: sheetFiles },
    style: { language: spec.language || 'en-GB', house: 'default', notes: spec.style ?? '' },
    brief: spec.brief,
    series: seriesOut,
    photos: photosOut,
    vocabulary,
    nodes: plan.nodes.map((n) => ({
      id: n.publicId,
      path: pathOf(n.id),
      label: n.label,
      aliases: n.aliases,
      description: n.description,
      brief: n.brief,
      photos: plan.photos.filter((p) => p.nodes.some((x) => x === n.id || pathOf(x).startsWith(pathOf(n.id)))).slice(0, 12).map(refOf)
    })),
    feature: featurePart && plan.series
      ? {
          slug: featurePart.slug,
          title: featurePart.name,
          brief: [featurePart.brief, spec.brief].filter(Boolean).join('\n\n'),
          length: spec.length || '1200-3000',
          illustrations: spec.illustrations ?? [],
          media: [],
          photos: plan.photos.map(refOf),
          key: featurePart.keyPhotos.map((m) => refById.get(m)).filter(Boolean),
          series: [plan.series.publicId],
          part: `p${featurePart.no}`,
          nodes: [featurePart.primaryNodeId, plan.series.primaryNodeId].map((x) => pub(x)).filter(Boolean)
        }
      : null,
    excluded: plan.excluded.map((x) => ({ photo: x.label, reason: x.reason }))
  }
  fs.writeFileSync(path.join(folder, 'request.json'), JSON.stringify(request, null, 2))
  fs.writeFileSync(path.join(folder, 'REQUEST.md'), requestMd(request as unknown as RequestJson, plan))
  fs.writeFileSync(path.join(folder, 'response', 'PUT-THE-RESPONSE-HERE.txt'), 'The writer puts response.json here (or `photos.csv` and `parts.csv`). For a Feature: response/feature/<slug>/.\n')
  const zip = `${folder}.zip`
  zipFolder(folder, zip, (rel) => rel.startsWith('response/'))
  const row = Number(
    lib.db
      .prepare('INSERT INTO editorial_requests (request_id, type, status, folder, title, spec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(requestId, spec.type, 'open', folder, plan.title, JSON.stringify({ ...spec, longEdge, quality, photoIds: plan.photos.map((p) => p.id) }), now.toISOString()).lastInsertRowid
  )
  lib.log(`Editorial request ${requestId} (${spec.type}, ${plan.photos.length} photos) written to ${folder}`)
  return { requestId, row, folder, zip, photos: plan.photos.length, excluded: plan.excluded, bytes }
}

interface RequestJson {
  requestId: string
  type: RequestType
  title: string
  fields: string[]
  brief: string
  images: { longEdge: number; quality: number; marked: boolean; sheets: string[] }
  photos: { ref: string; marked?: string; identity: { mark: number; name: string; status: string; box?: number[] }[]; brief: string; series: { parts: string[]; key: string[] }[] }[]
  series: { title: string; brief: string; parts: { id: string; name: string; depth: number; kind: string; target?: boolean; brief: string; members: string[] }[] }[]
  nodes: { path: string }[]
  feature: { slug: string; title: string; length: string } | null
}

/** REQUEST.md: the brief in plain words, readable by any writer (standard 4.3). */
function requestMd(r: RequestJson, plan: Plan): string {
  const L: string[] = []
  L.push(`# Editorial request ${r.requestId}: ${r.title}`, '')
  L.push(`**Type:** ${r.type} (${REQUEST_TYPES[r.type]}). **Fields to fill:** ${r.fields.map((f) => `\`${f}\``).join(', ')}.`, '')
  L.push('Follow the **Facets Editorial Exchange Standard 1.1**. Everything you need is in `request.json`; this page sums it up.', '')
  if (r.brief.trim()) L.push('## The owner\'s brief', '', r.brief.trim(), '')
  const s = r.series[0]
  if (s) {
    L.push('## The Collection and its Stories', '', `**${s.title}**${s.brief ? `: ${s.brief}` : ''}`, '')
    for (const p of s.parts) L.push(`${'  '.repeat(p.depth - 1)}- ${p.target ? '**' : ''}${p.name}${p.target ? '** (write this)' : ''}${p.kind === 'feature' ? ' [Feature]' : ''} (${p.members.length} photo${p.members.length === 1 ? '' : 's'})${p.brief ? `: ${p.brief}` : ''}`)
    L.push('')
  }
  if (r.nodes.length) L.push('## Album intros to write', '', ...r.nodes.map((n) => `- ${n.path}`), '')
  if (r.feature) L.push('## The Feature', '', `Slug \`${r.feature.slug}\`, title "${r.feature.title}", length ${r.feature.length} words. Answer with a Feature package in \`response/feature/${r.feature.slug}/\` following the **Facets Feature Standard**. Key photos are listed in \`request.json\` › \`feature.key\`.`, '')
  L.push('## What is in each photo', '', 'The owner decided these. Name a subject in published text **only when it is confirmed**; otherwise describe it neutrally and put your suggestion in `identity`.', '')
  L.push('| Photo (ref) | Mark | Subject | Status | Key in |', '|---|---|---|---|---|')
  for (const p of r.photos) {
    const key = p.series.flatMap((x) => x.key).join(', ')
    if (!p.identity.length) L.push(`| ${p.ref} | | (not identified) | unknown | ${key} |`)
    for (const x of p.identity) L.push(`| ${p.ref} | ${x.box ? x.mark : ''} | ${x.name || '(no name)'} | ${x.status} | ${key} |`)
  }
  L.push('')
  const briefs = r.photos.filter((p) => p.brief.trim())
  if (briefs.length) L.push('### Notes on single photos', '', ...briefs.map((p) => `- **${p.ref}**: ${p.brief.trim()}`), '')
  L.push('## The images', '',
    `- \`images/<ref>.jpg\`: each photo, ${r.images.longEdge} px on the long side, JPEG quality ${r.images.quality}. The file name **is** the ref: use it in your answer.`,
    ...(plan.marked && r.images.marked ? ['- `images/marked/<ref>.jpg`: the same photo with the owner\'s marked areas outlined in yellow and numbered (the "Mark" column above).', '- `images/detail/<ref>-<mark>.jpg`: a close-up of each marked area from the full-size photo. Use these to see small subjects.'] : []),
    ...(r.images.sheets.length ? ['- `sheets/`: contact sheets for an overview only.'] : []),
    '')
  L.push('## How to answer', '',
    '1. Write `response/response.json` in the format `facets-editorial-response/1` (standard section 7). Key every photo by its `ref`, every Story by `series` + `Story`, every Album by `id`.',
    '2. Fill only the fields listed above. Leave out a field to make no proposal.',
    '3. Keywords: reuse `vocabulary` nodes first (`use`); propose new ones (`propose`) with a `tree`, a `parent` node id and a `reason`, at the most specific level that is certain.',
    '4. Facts not from the owner and not visible: give a source in `sources`, or mark `[VERIFY: what to check]`.',
    '5. Put doubts in `flags`. Never guess a ref.',
    '6. If you cannot write JSON, use the two CSV files of standard 7.4.',
    '',
    'House style: plain language, no marketing words; titles up to 60 characters, captions up to 220, alt text up to 125, Story summaries up to 240, Story write-ups 200–400 words with `##` headings; Markdown-light only, no HTML.',
    '')
  if (plan.excluded.length) L.push('## Left out', '', ...plan.excluded.map((x) => `- ${x.label}: ${x.reason}`), '')
  return L.join('\n')
}
