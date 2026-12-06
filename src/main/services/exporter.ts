// Export selected photos (0.8.0): JPEG copies at a chosen size and quality into a folder, with an optional data file
// (CSV or JSON) of their names, places, dates, text and keywords. Not for websites (that is Publish): for editorial
// work, sharing a set, or another tool.
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import type { Library } from '../db/library'
import type { PhotoRow } from '@shared/types'
import { readNodes, readPhotos, readTrees } from './catalog'
import { refOf } from './editorial/request'

export interface ExportSpec {
  ids: number[]
  folder: string
  longEdge: number // 0 = full size
  quality: number
  name: 'raw' | 'photoId' | 'title'
  data: 'none' | 'csv' | 'json'
  gps: boolean // keep GPS in the data file (never in the images)
  keepMeta: boolean // camera details and rights inside the images
}

const safe = (t: string): string => t.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)

function fileName(p: PhotoRow, how: ExportSpec['name'], taken: Set<string>): string {
  let base = how === 'photoId' && p.publicId ? p.publicId : how === 'title' && p.title.trim() ? safe(p.title) : refOf(p)
  if (!base) base = refOf(p)
  let name = `${base}.jpg`
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} ${i}.jpg`
  taken.add(name.toLowerCase())
  return name
}

const csvCell = (v: unknown): string => {
  const t = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/** Export photos. Returns counts; photos whose file is missing are listed, never stop the rest. [test] */
export async function exportPhotos(lib: Library, spec: ExportSpec, progress: (done: number, total: number) => void = () => {}): Promise<{ written: number; failed: { label: string; reason: string }[]; dataFile: string | null }> {
  fs.mkdirSync(spec.folder, { recursive: true })
  const photos = readPhotos(lib, spec.ids)
  const order = new Map(spec.ids.map((id, i) => [id, i]))
  photos.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  const nodes = new Map(readNodes(lib).map((n) => [n.id, n]))
  const trees = new Map(readTrees(lib).map((t) => [t.id, t]))
  const pathOf = (id: number): string => {
    const out: string[] = []
    let n = nodes.get(id)
    while (n && out.length < 12) { out.unshift(n.label); n = n.parentId !== null ? nodes.get(n.parentId) : undefined }
    return out.join(' > ')
  }
  const taken = new Set<string>()
  const failed: { label: string; reason: string }[] = []
  const rows: Record<string, unknown>[] = []
  let done = 0
  for (const p of photos) {
    const name = fileName(p, spec.name, taken)
    try {
      if (p.fileOffline || !fs.existsSync(p.filePath)) throw new Error('file missing (drive not connected?)')
      let img = sharp(p.filePath, { failOn: 'none' }).rotate()
      if (spec.longEdge > 0) img = img.resize({ width: spec.longEdge, height: spec.longEdge, fit: 'inside', withoutEnlargement: true })
      img = img.toColourspace('srgb')
      if (spec.keepMeta) {
        const ifd0: Record<string, string> = {}
        for (const [k, v] of [['Artist', p.creator], ['Copyright', p.copyright], ['ImageDescription', p.title], ['Model', p.cameraBody]] as const) if (v) ifd0[k] = v
        if (Object.keys(ifd0).length) img = img.withExif({ IFD0: ifd0 })
      }
      await img.jpeg({ quality: spec.quality, mozjpeg: true }).toFile(path.join(spec.folder, name))
      const kw = p.nodes.filter((id) => !p.privateNodes.includes(id) && nodes.has(id))
      rows.push({
        file: name,
        ref: refOf(p),
        photoId: p.publicId ?? '',
        captured: p.captured ?? '',
        title: p.title,
        caption: p.caption,
        alt: p.alt,
        rating: p.rating,
        ...(spec.gps ? { lat: p.privatePlace ? '' : p.lat, lon: p.privatePlace ? '' : p.lon, elevation: p.privatePlace ? '' : p.elevation } : {}),
        keywords: kw.map((id) => `${trees.get(nodes.get(id)!.treeId)?.name ?? ''}: ${pathOf(id)}`),
        identity: p.identity.map((x) => `${x.name} (${x.status})`),
        brief: p.brief,
        camera: [p.cameraBody, p.lens].filter(Boolean).join(', ')
      })
    } catch (e) {
      failed.push({ label: p.publicId ?? p.rawKey, reason: (e as Error).message })
    }
    progress(++done, photos.length)
  }
  let dataFile: string | null = null
  if (spec.data === 'json') {
    dataFile = path.join(spec.folder, 'photos.json')
    fs.writeFileSync(dataFile, JSON.stringify(rows, null, 2))
  } else if (spec.data === 'csv' && rows.length) {
    dataFile = path.join(spec.folder, 'photos.csv')
    const head = Object.keys(rows[0])
    const lines = [head.join(','), ...rows.map((r) => head.map((h) => csvCell(Array.isArray(r[h]) ? (r[h] as string[]).join('; ') : r[h])).join(','))]
    fs.writeFileSync(dataFile, '﻿' + lines.join('\r\n'))
  }
  lib.log(`Exported ${rows.length} photos to ${spec.folder}${failed.length ? `, ${failed.length} failed` : ''}`)
  return { written: rows.length, failed, dataFile }
}
