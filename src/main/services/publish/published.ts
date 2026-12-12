// 0.11: what Facets last published to each site, item by item (table published_records), so a delivery can be the
// site's last version plus the ordered changes. Filled after every publish the site received, and on the first run
// (or after a rollback on the site) from the last delivery folder or from the site's own content/ files.
import fs from 'fs'
import path from 'path'
import type { Library } from '../../db/library'
import { recordHash, sha256, type FeatureRecord, type LocationRecord, type NodeRecord, type PhotoRecord, type Records, type SeriesRecord, type ShootRecord } from './build'
import { emptyPublished, type Published } from './merge'
import type { DeliveryFile } from './delivery'
import type { IORecord } from './io'

export function loadPublished(lib: Library, siteId: number): Published {
  const out = emptyPublished()
  const rows = lib.db.prepare('SELECT kind, public_id, record, publish_id FROM published_records WHERE site_id = ?').all(siteId) as { kind: string; public_id: string; record: string; publish_id: string }[]
  for (const r of rows) {
    out.publishId = r.publish_id
    if (!r.public_id) continue // the marker of an empty site
    const v = JSON.parse(r.record)
    if (r.kind === 'photo') out.photos.set(r.public_id, v as PhotoRecord)
    else if (r.kind === 'series') out.series.set(r.public_id, v as SeriesRecord)
    else if (r.kind === 'feature') out.features.set(r.public_id, v as FeatureRecord)
    else if (r.kind === 'node') out.nodes.set(r.public_id, v as NodeRecord)
    else if (r.kind === 'location') out.locations.set(r.public_id, v as LocationRecord)
    else if (r.kind === 'shoot') out.shoots.set(r.public_id, v as ShootRecord)
    else if (r.kind === 'article') out.articles.set(r.public_id, v as string)
    else if (r.kind === 'io') out.imageObjects.set(r.public_id, v as IORecord)
  }
  return out
}

export const hasPublished = (lib: Library, siteId: number): boolean => !!lib.db.prepare('SELECT 1 FROM published_records WHERE site_id = ? LIMIT 1').get(siteId)
export const publishedId = (lib: Library, siteId: number): string | null =>
  (lib.db.prepare('SELECT publish_id FROM published_records WHERE site_id = ? LIMIT 1').get(siteId) as { publish_id: string } | undefined)?.publish_id ?? null

/** Replace the site's published set with these records (one transaction). */
export function savePublished(lib: Library, siteId: number, r: Pick<Records, 'photos' | 'series' | 'features' | 'facets' | 'locations' | 'shoots' | 'imageObjects'>, publishId: string, articles: Map<string, string>): void {
  const ins = lib.db.prepare('INSERT INTO published_records (site_id, kind, public_id, record, hash, publish_id) VALUES (?,?,?,?,?,?)')
  lib.db.transaction(() => {
    lib.db.prepare('DELETE FROM published_records WHERE site_id = ?').run(siteId)
    const put = (kind: string, id: string, v: unknown): void => { ins.run(siteId, kind, id, JSON.stringify(v), recordHash(v), publishId) }
    for (const x of r.photos) put('photo', x.id, x)
    for (const x of r.series) put('series', x.id, x)
    for (const x of r.features) put('feature', x.slug, x)
    for (const x of r.facets.nodes) put('node', x.id, x)
    for (const x of r.locations) put('location', x.id, x)
    for (const x of r.shoots) put('shoot', x.code, x)
    for (const [slug, h] of articles) put('article', slug, h)
    for (const x of r.imageObjects ?? []) put('io', x.id, x)
    // An empty site still records which publish it matches.
    if (!r.photos.length && !r.series.length) put('series', '', null)
  })()
}

/** The hash of each Feature package in a delivery (features/<slug>/…), from its files as sent. */
export function articleHashes(files: DeliveryFile[]): Map<string, string> {
  const by = new Map<string, string[]>()
  for (const f of files) {
    const m = /^features\/([^/]+)\/(.+)$/.exec(f.path)
    if (!m) continue
    const body = f.text !== undefined ? f.text : f.file && fs.existsSync(f.file) ? sha256(fs.readFileSync(f.file)) : ''
    by.set(m[1], [...(by.get(m[1]) ?? []), `${m[2]}\n${body}`])
  }
  return new Map([...by].map(([slug, parts]) => [slug, sha256(parts.sort().join('\n\u0000'))]))
}

const readJson = <T>(file: string): T | null => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T } catch { return null } }

/** A delivery folder (exports\sites\<site>\P-…) read back as a published set; null when it is not complete. */
export function publishedFromFolder(folder: string): Published | null {
  const man = readJson<{ publishId: string; imageObjects?: { objects?: IORecord[] } }>(path.join(folder, 'manifest.json'))
  const photos = readJson<PhotoRecord[]>(path.join(folder, 'photos.json'))
  const series = readJson<SeriesRecord[]>(path.join(folder, 'series.json'))
  if (!man || !photos || !series) return null
  const facets = readJson<{ nodes: NodeRecord[] }>(path.join(folder, 'facets.json')) ?? { nodes: [] }
  const out = emptyPublished()
  out.publishId = man.publishId
  photos.forEach((x) => out.photos.set(x.id, x))
  series.forEach((x) => out.series.set(x.id, x))
  ;(readJson<FeatureRecord[]>(path.join(folder, 'features.json')) ?? []).forEach((x) => out.features.set(x.slug, x))
  facets.nodes.forEach((x) => out.nodes.set(x.id, x))
  ;(readJson<LocationRecord[]>(path.join(folder, 'locations.json')) ?? []).forEach((x) => out.locations.set(x.id, x))
  ;(readJson<ShootRecord[]>(path.join(folder, 'shoots.json')) ?? []).forEach((x) => out.shoots.set(x.code, x))
  ;(man.imageObjects?.objects ?? []).forEach((x) => out.imageObjects.set(x.id, x))
  const files: DeliveryFile[] = []
  const fdir = path.join(folder, 'features')
  const walk = (d: string, rel: string): void => {
    if (!fs.existsSync(d)) return
    for (const n of fs.readdirSync(d)) {
      const f = path.join(d, n)
      const r = `${rel}/${n}`
      if (fs.statSync(f).isDirectory()) walk(f, r)
      else files.push(/\.(md|json|csv|svg|txt|vtt|html?)$/i.test(n) ? { path: r, text: fs.readFileSync(f, 'utf8') } : { path: r, file: f })
    }
  }
  walk(fdir, 'features')
  out.articles = articleHashes(files)
  return out
}

/** Save a published set read from elsewhere (seeding). */
export function savePublishedSet(lib: Library, siteId: number, p: Published): void {
  savePublished(lib, siteId, {
    photos: [...p.photos.values()], series: [...p.series.values()], features: [...p.features.values()],
    facets: { trees: [], nodes: [...p.nodes.values()] }, locations: [...p.locations.values()], shoots: [...p.shoots.values()],
    imageObjects: [...p.imageObjects.values()]
  }, p.publishId ?? '', p.articles)
}

export const pNumber = (id: string | null | undefined): number => { const m = id ? /^P-(\d+)$/.exec(id) : null; return m ? Number(m[1]) : 0 }
