// XMP sidecar files (0.4.0, option A): Facets writes its catalogue data to "<name>.xmp" beside each JPEG.
// The JPEG is never touched. Photo tools that read sidecars (digiKam, Bridge, darktable…) pick the data up;
// Lightroom Classic reads sidecars for RAW files only, not for JPEGs.
import fs from 'fs'
import path from 'path'
import type { Library } from '../db/library'
import { readPhotos } from './catalog'
import { writeXmpSidecar } from './exif'
import { nodePaths } from './backup'

export interface SidecarOptions {
  includePrivate?: boolean // Private-domain keywords (names etc.). Internal tags are never written.
}

export interface SidecarResult {
  written: number
  skipped: { file: string; reason: string }[]
  folders: { folder: string; count: number; sample: string }[] // where the .xmp files went (0.5.0)
}

export const sidecarPath = (imageFile: string): string => path.join(path.dirname(imageFile), path.parse(imageFile).name + '.xmp')

export async function writeSidecars(lib: Library, ids: number[], opts: SidecarOptions = {}, progress?: (done: number, total: number) => void): Promise<SidecarResult> {
  const paths = nodePaths(lib)
  const photos = readPhotos(lib, ids)
  const out: SidecarResult = { written: 0, skipped: [], folders: [] }
  const byFolder = new Map<string, { count: number; sample: string }>()
  let i = 0
  for (const p of photos) {
    progress?.(i++, photos.length)
    if (p.fileOffline || !fs.existsSync(path.dirname(p.filePath))) {
      out.skipped.push({ file: p.filePath, reason: 'Folder not available (drive not connected?)' })
      continue
    }
    const internal = new Set(p.internal)
    const priv = new Set(p.privateNodes)
    const nodes = p.nodes.filter((id) => !internal.has(id) && (opts.includePrivate || !priv.has(id)))
    const hier = nodes.map((id) => paths.get(id)).filter(Boolean).map((x) => [x!.tree, ...x!.path].join('|'))
    const leaves = [...new Set(nodes.map((id) => paths.get(id)?.path.at(-1)).filter((x): x is string => !!x))]
    const tags: Record<string, unknown> = {
      'XMP-dc:Title': p.title,
      'XMP-dc:Description': p.caption,
      'XMP-photoshop:Headline': p.title,
      'XMP-xmp:Rating': p.rating,
      'XMP-dc:Subject': leaves,
      'XMP-lr:HierarchicalSubject': hier,
      'XMP-iptcCore:AltTextAccessibility': p.alt,
      'XMP-xmpDM:LogComment': p.note
    }
    if (p.publicId) tags['XMP-dc:Identifier'] = p.publicId
    const exact = p.lat !== null && p.lon !== null && p.precision !== 'hidden' && (opts.includePrivate || !p.privatePlace)
    if (exact) {
      tags['XMP-exif:GPSLatitude'] = p.lat
      tags['XMP-exif:GPSLongitude'] = p.lon
    }
    try {
      const target = sidecarPath(p.filePath)
      await writeXmpSidecar(target, tags)
      out.written++
      const dir = path.dirname(target)
      const f = byFolder.get(dir) ?? { count: 0, sample: target }
      f.count++
      byFolder.set(dir, f)
    } catch (e) {
      out.skipped.push({ file: p.filePath, reason: (e as Error).message })
    }
  }
  progress?.(photos.length, photos.length)
  out.folders = [...byFolder].map(([folder, f]) => ({ folder, count: f.count, sample: f.sample })).sort((a, b) => b.count - a.count)
  return out
}
