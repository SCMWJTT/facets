// Image sizes and public sidecars for websites (standard 1.2, sections 7 and 8).
// Images: sRGB, orientation applied, never enlarged, mozjpeg progressive; camera details and rights kept,
// ALL GPS removed. Made once and cached in the library (cache\publish); a second publish makes nothing new.
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import sharp from 'sharp'
import type { Library } from '../../db/library'
import type { PhotoRow, Site } from '@shared/types'
import type { ImageInfo, PhotoRecord, Records } from './build'
import { sha256 } from './build'

/** Bump when the image recipe changes, so every cached image is remade. */
export const IMAGE_RECIPE = 2

export interface Made extends ImageInfo {
  files: Record<number, string> // size → cached file
}

export function cacheRoot(lib: Library): string {
  return path.join(lib.dir, 'cache', 'publish')
}

interface SourceInfo {
  hash: string
  size: number
  mtime: number
}

function sourceInfo(lib: Library, ids: number[]): Map<number, SourceInfo> {
  const st = lib.db.prepare('SELECT file_hash, file_size, file_mtime FROM photos WHERE id = ?')
  const m = new Map<number, SourceInfo>()
  for (const id of ids) {
    const r = st.get(id) as { file_hash: string; file_size: number; file_mtime: number } | undefined
    if (r) m.set(id, { hash: r.file_hash, size: r.file_size, mtime: r.file_mtime })
  }
  return m
}

/** Everything that changes the bytes of the written images. */
function cacheKey(p: PhotoRow, src: SourceInfo | undefined, site: Site): string {
  const recipe = {
    v: IMAGE_RECIPE,
    src: src?.hash || `${p.filePath}|${src?.size ?? 0}|${src?.mtime ?? 0}`,
    sizes: site.config.sizes,
    q: site.config.quality,
    meta: embedded(p)
  }
  return crypto.createHash('sha256').update(JSON.stringify(recipe)).digest('hex').slice(0, 32)
}

/** The metadata written inside the web images. */
function embedded(p: PhotoRow) {
  return {
    id: p.publicId ?? '',
    title: p.title,
    creator: p.creator,
    copyright: p.copyright,
    body: p.cameraBody,
    lens: p.lens,
    focal: p.focal,
    aperture: p.aperture,
    shutter: p.shutter,
    iso: p.iso,
    captured: p.captured
  }
}

/** What is already in the cache (no image work). */
export function lookupImages(lib: Library, site: Site, photos: PhotoRow[]): Map<number, Made> {
  const src = sourceInfo(lib, photos.map((p) => p.id))
  const out = new Map<number, Made>()
  for (const p of photos) {
    const dir = path.join(cacheRoot(lib), cacheKey(p, src.get(p.id), site))
    const meta = readMeta(dir)
    if (meta) out.set(p.id, meta)
  }
  return out
}

function readMeta(dir: string): Made | null {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) as Made
    for (const f of Object.values(m.files)) if (!fs.existsSync(f)) return null
    return { ...m, cached: true }
  } catch {
    return null
  }
}

const rational = (x: number, den = 1): string => `${Math.round(x * den)}/${den}`
const exifDate = (iso: string): string => iso.replace(/-/g, ':').replace('T', ' ').slice(0, 19)

/** Make (or reuse) the sizes for each photo. Four at a time; progress after each photo. */
export async function makeImages(
  lib: Library,
  site: Site,
  photos: PhotoRow[],
  progress?: (done: number, total: number, made: number) => void,
  signal?: { cancelled: boolean }
): Promise<{ images: Map<number, Made>; made: number; failed: { photoId: number; reason: string }[] }> {
  const src = sourceInfo(lib, photos.map((p) => p.id))
  const images = new Map<number, Made>()
  const failed: { photoId: number; reason: string }[] = []
  let done = 0
  let made = 0
  const queue = [...photos]
  const worker = async (): Promise<void> => {
    for (;;) {
      if (signal?.cancelled) return
      const p = queue.shift()
      if (!p) return
      const dir = path.join(cacheRoot(lib), cacheKey(p, src.get(p.id), site))
      try {
        let m = readMeta(dir)
        if (!m) {
          m = await renderPhoto(p, site, dir)
          made++
        }
        images.set(p.id, m)
      } catch (e) {
        failed.push({ photoId: p.id, reason: plainImageError(e) })
      }
      progress?.(++done, photos.length, made)
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return { images, made, failed }
}

function plainImageError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  if (/ENOENT|no such file/i.test(m)) return 'The image file was not found'
  if (/unsupported image format|Input file contains unsupported/i.test(m)) return 'The file is not a readable image'
  return m
}

async function renderPhoto(p: PhotoRow, site: Site, dir: string): Promise<Made> {
  const tmp = `${dir}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  fs.mkdirSync(tmp, { recursive: true })
  const e = embedded(p)
  const ifd0: Record<string, string> = {}
  if (e.creator) ifd0.Artist = e.creator
  if (e.copyright) ifd0.Copyright = e.copyright
  if (e.title) ifd0.ImageDescription = e.title
  if (e.body) ifd0.Model = e.body
  const ifd2: Record<string, string> = {}
  if (e.lens) ifd2.LensModel = e.lens
  if (e.focal !== null) ifd2.FocalLength = rational(e.focal, 10)
  if (e.aperture !== null) ifd2.FNumber = rational(e.aperture, 10)
  if (e.shutter) ifd2.ExposureTime = /^\d+\/\d+$/.test(e.shutter) ? e.shutter : rational(Number(e.shutter) || 0, 1000)
  if (e.iso !== null) ifd2.ISOSpeedRatings = String(e.iso)
  if (e.captured) ifd2.DateTimeOriginal = exifDate(e.captured)
  const xmp = imageXmp(e)
  const files: Record<number, string> = {}
  let largest: { hash: string; width: number; height: number } | null = null
  const input = fs.readFileSync(p.filePath)
  for (const size of site.config.sizes) {
    const { data, info } = await sharp(input, { failOn: 'none' })
      .rotate()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb')
      .withIccProfile('srgb')
      .withExif({ IFD0: ifd0, IFD2: ifd2 })
      .withXmp(xmp)
      .jpeg({ quality: site.config.quality, mozjpeg: true, progressive: true })
      .toBuffer({ resolveWithObject: true })
    const f = path.join(tmp, `${size}.jpg`)
    fs.writeFileSync(f, data)
    files[size] = path.join(dir, `${size}.jpg`)
    if (!largest) largest = { hash: sha256(data), width: info.width, height: info.height }
  }
  const meta: Made = { ...largest!, cached: true, files }
  fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify(meta))
  fs.rmSync(dir, { recursive: true, force: true })
  fs.renameSync(tmp, dir)
  return meta
}

// ---------------------------------------------------------------- XMP

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const alt = (tag: string, v: string): string => (v ? `   <${tag}><rdf:Alt><rdf:li xml:lang="x-default">${esc(v)}</rdf:li></rdf:Alt></${tag}>\n` : '')
const bag = (tag: string, vs: string[], kind = 'Bag'): string => (vs.length ? `   <${tag}><rdf:${kind}>${vs.map((v) => `<rdf:li>${esc(v)}</rdf:li>`).join('')}</rdf:${kind}></${tag}>\n` : '')
const simple = (tag: string, v: string | number | null | undefined): string => (v === null || v === undefined || v === '' ? '' : `   <${tag}>${esc(String(v))}</${tag}>\n`)

const NS = [
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
  'xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"',
  'xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"',
  'xmlns:xmpDM="http://ns.adobe.com/xmp/1.0/DynamicMedia/"',
  'xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/"',
  'xmlns:lr="http://ns.adobe.com/lightroom/1.0/"',
  'xmlns:exif="http://ns.adobe.com/exif/1.0/"',
  'xmlns:tiff="http://ns.adobe.com/tiff/1.0/"',
  'xmlns:aux="http://ns.adobe.com/exif/1.0/aux/"'
].join('\n    ')

function packet(body: string): string {
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Facets">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    ${NS}>
${body}  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>
`
}

/** The small XMP inside each web image: Photo ID, title and rights only. */
function imageXmp(e: ReturnType<typeof embedded>): string {
  return packet(simple('dc:identifier', e.id) + alt('dc:title', e.title) + bag('dc:creator', e.creator ? [e.creator] : [], 'Seq') + alt('dc:rights', e.copyright))
}

/** XMP GPS coordinate: "10,39.4459N". */
export function xmpCoord(v: number, pos: string, neg: string): string {
  const a = Math.abs(v)
  const deg = Math.floor(a)
  const min = (a - deg) * 60
  return `${deg},${min.toFixed(6).replace(/\.?0+$/, '')}${v < 0 ? neg : pos}`
}

/** The public sidecar for one photo (standard 8). Labels and paths come from the published nodes only. */
export function publicSidecar(p: PhotoRecord, r: Records): string {
  const nodes = new Map(r.facets.nodes.map((n) => [n.id, n]))
  const treeName = new Map(r.facets.trees.map((t) => [t.key, t.name]))
  const chosen = Object.values(p.facets).flat()
  const leaves = [...new Set(chosen.map((id) => nodes.get(id)?.label).filter((x): x is string => !!x))]
  const hier = chosen
    .map((id) => nodes.get(id))
    .filter((n): n is NonNullable<typeof n> => !!n)
    .map((n) => [treeName.get(n.tree) ?? n.tree, ...n.path.map((x) => nodes.get(x)?.label ?? x)].join('|'))
  let body =
    simple('dc:identifier', p.id) +
    alt('dc:title', p.title) +
    simple('photoshop:Headline', p.title) +
    alt('dc:description', p.caption) +
    simple('xmpDM:logComment', p.note) +
    alt('Iptc4xmpCore:AltTextAccessibility', p.alt) +
    simple('xmp:Rating', p.rating || null) +
    bag('dc:creator', p.rights.creator ? [p.rights.creator] : [], 'Seq') +
    alt('dc:rights', p.rights.copyright) +
    alt('xmpRights:UsageTerms', p.rights.licence) +
    simple('photoshop:Credit', p.rights.credit) +
    bag('dc:subject', leaves) +
    bag('lr:hierarchicalSubject', hier)
  if (p.position) {
    body += simple('exif:GPSLatitude', xmpCoord(p.position.lat, 'N', 'S')) + simple('exif:GPSLongitude', xmpCoord(p.position.lon, 'E', 'W'))
    if (p.position.elevation !== null) body += simple('exif:GPSAltitude', rational(Math.abs(p.position.elevation), 10)) + simple('exif:GPSAltitudeRef', p.position.elevation < 0 ? 1 : 0)
  }
  const c = p.camera
  body +=
    simple('tiff:Model', c.body) +
    simple('aux:Lens', c.lens) +
    simple('exif:FocalLength', c.focal !== null ? rational(c.focal, 10) : null) +
    simple('exif:FNumber', c.aperture !== null ? rational(c.aperture, 10) : null) +
    simple('exif:ExposureTime', c.shutter || null) +
    bag('exif:ISOSpeedRatings', c.iso !== null ? [String(c.iso)] : [], 'Seq') +
    simple('exif:DateTimeOriginal', p.captured)
  return packet(body)
}
