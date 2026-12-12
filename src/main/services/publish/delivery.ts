// One delivery (standard 6): preparing it, writing it to a folder, and checking a delivery folder.
import { IO_STANDARD, type IORecord } from './io'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import type { Library } from '../../db/library'
import type { CheckLine, Site } from '@shared/types'
import {
  FORMAT, STANDARD, buildRecords, buildRedirects, buildWithdrawn, diffAgainst, jsonFile, nextPublishId, privacyAudit, recordHash, runChecks, selectContent,
  newTally, type Audit, type Content, type Diff, type ImageInfo, type Ledger, type Records, type Warning, type WithdrawnRecord
} from './build'
import { publicSidecar, type Made } from './images'
import type { Merged, Published } from './merge'
import type { Rules } from './rules'

export interface Prepared {
  site: Site
  content: Content
  records: Records
  diff: Diff
  withdrawn: WithdrawnRecord[]
  warnings: Warning[]
  audit: Audit
  ledger: Ledger | null
  publishId: string
  previousPublishId: string | null
  images: Map<number, ImageInfo>
  sidecars: Map<string, string> // Photo ID → XMP text (new or changed photos only)
  features?: DeliveryFile[] // 0.11: the Feature packages of this delivery (fresh ones and those carried from the last publish)
  merged?: Merged // 0.11: how the delivery was put together (orders)
}

/** Work out everything for one publish. `images` may be partial (preview) or complete (publish). */
export function prepare(lib: Library, site: Site, ledger: Ledger | null, images: Map<number, ImageInfo>, knownIds: string[] = [], fileExists?: (f: string) => boolean): Prepared {
  const content = selectContent(lib, site, fileExists)
  const records = buildRecords(lib, content, new Map([...images].filter(([, v]) => v.cached)))
  // Preview only: a photo not made yet that the site already has is assumed unchanged (it keeps the site's image hash).
  for (const p of content.photos) {
    if (images.get(p.id)?.cached) continue
    const h = p.publicId ? ledger?.images?.[p.publicId] : undefined
    if (h) records.photoByRow.get(p.id)!.imageHash = h
  }
  const diff = diffAgainst(records, ledger)
  const withdrawn = buildWithdrawn(lib, records, diff, ledger?.publishedAt ?? null)
  const warnings = runChecks(content, records, ledger, images)
  const sidecars = new Map<string, string>()
  const sideSet = new Set(diff.sidecarsFor)
  for (const p of records.photos) if (sideSet.has(p.id)) sidecars.set(p.id, publicSidecar(p, records))
  const files = dataFiles(records, withdrawn).map(([name, text]) => ({ name, text }))
  for (const [id, x] of sidecars) files.push({ name: `xmp/${id}.xmp`, text: x })
  // Feature packages travel with the delivery (1.5); their text files are audited like the data.
  for (const f of featureFiles(content, true)) if (f.text !== undefined) files.push({ name: f.path, text: f.text })
  const audit = privacyAudit(lib, content, records, files)
  const publishId = nextPublishId(ledger?.latest, ...knownIds)
  return { site, content, records, diff, withdrawn, warnings, audit, ledger, publishId, previousPublishId: ledger?.latest ?? null, images, sidecars }
}

/**
 * Files of the Feature packages of the delivered Feature Stories: features/<slug>/… (1.5). briefs.md never leaves.
 * 0.10.3: text files go cleaned (camera names → Photo IDs, [VERIFY] markers removed); with `log`, what was done is noted.
 */
export function featureFiles(c: Content, log = false, only?: Set<string>): DeliveryFile[] {
  const out: DeliveryFile[] = []
  for (const [storyId, a] of [...c.articles].sort(([, x], [, y]) => x.slug.localeCompare(y.slug))) {
    if (only && !only.has(a.slug)) continue
    const t = newTally()
    for (const rel of a.files) {
      if (rel === 'briefs.md') continue
      const file = path.join(a.folder, ...rel.split('/'))
      if (TEXT.test(rel)) out.push({ path: `features/${a.slug}/${rel}`, text: c.clean(fs.readFileSync(file, 'utf8'), t) })
      else out.push({ path: `features/${a.slug}/${rel}`, file })
    }
    if (!log) continue
    const seriesId = c.series.find((s) => s.parts.some((p) => p.id === storyId))?.id
    const where = `Feature article ${a.slug}`
    if (t.verify.length) c.notes.push({ kind: 'verify', text: `${where}: ${t.verify.length} [VERIFY] marker${t.verify.length === 1 ? '' : 's'} removed from the published text`, photos: [], seriesId, storyId })
    if (t.swapped) c.notes.push({ kind: 'names', text: `${where}: ${t.swapped} camera file name${t.swapped === 1 ? '' : 's'} replaced by Photo IDs`, photos: [], seriesId, storyId })
    if (t.removed.length) c.notes.push({ kind: 'names', text: `${where}: camera file names of photos without a Photo ID taken out (${[...new Set(t.removed)].slice(0, 3).join(', ')})`, photos: [], seriesId, storyId })
  }
  return out
}
const TEXT = /\.(md|json|csv|svg|txt|vtt|html?)$/i

function dataFiles(r: Records, withdrawn: WithdrawnRecord[]): [string, string][] {
  return [
    ['redirects.json', jsonFile(buildRedirects(r))],
    ['photos.json', jsonFile(r.photos)],
    ['series.json', jsonFile(r.series)],
    ['facets.json', jsonFile(r.facets)],
    ['locations.json', jsonFile(r.locations)],
    ['shoots.json', jsonFile(r.shoots)],
    ['withdrawn.json', jsonFile(withdrawn)],
    ['features.json', jsonFile(r.features)]
  ]
}

/** Local time with its offset, e.g. 2026-12-10T14:32:05-04:00. */
export function isoLocal(d = new Date()): string {
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const pad = (n: number): string => String(Math.floor(Math.abs(n))).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`
}

export interface DeliveryFile {
  path: string // relative to the delivery folder, forward slashes
  text?: string
  file?: string // a file on disk (images)
}

export interface Manifest {
  format: string
  standard: string
  publishId: string
  previousPublishId: string | null
  site: { key: string; name: string; url: string }
  app: { name: string; version: string }
  createdAt: string
  complete: true
  counts: Record<string, number>
  position: { decimals: number; elevation: boolean }
  images: { sizes: number[]; format: 'jpeg'; sent: number; store: string; base: string; naming: string }
  imageHashes: Record<string, string>
  recordHashes: Record<string, string>
  privacyAudit: { passed: boolean; checkedAt: string }
  note: string
  imageObjects?: { standard: string; objects: IORecord[] } // 0.12: only for sites that take Image Objects
}

/** Every file of the delivery, the manifest last. Images are included only for a site that keeps them in its repository. */
export function deliveryFiles(p: Prepared, opts: { appVersion: string; note: string; createdAt?: string }, images: Map<number, Made>): { files: DeliveryFile[]; manifest: Manifest } {
  const createdAt = opts.createdAt ?? isoLocal()
  const site = p.site
  const files: DeliveryFile[] = dataFiles(p.records, p.withdrawn).map(([name, text]) => ({ path: name, text }))
  for (const [id, x] of [...p.sidecars].sort(([a], [b]) => a.localeCompare(b))) files.push({ path: `xmp/${id}.xmp`, text: x })
  files.push(...(p.features ?? featureFiles(p.content)))
  const send = new Set(p.diff.imagesToSend)
  if (site.config.imageStore === 'repository') {
    for (const ph of p.content.photos) {
      if (!send.has(ph.publicId!)) continue
      const m = images.get(ph.id)
      if (!m) continue
      for (const size of site.config.sizes) files.push({ path: `images/${size}/${ph.publicId}.jpg`, file: m.files[size] })
    }
  }
  const r2 = site.config.imageStore === 'r2'
  const manifest: Manifest = {
    format: FORMAT,
    standard: STANDARD,
    publishId: p.publishId,
    previousPublishId: p.previousPublishId,
    site: { key: site.key, name: site.name, url: site.config.url },
    app: { name: 'Facets', version: opts.appVersion },
    createdAt,
    complete: true,
    counts: {
      photos: p.records.photos.length,
      series: p.records.series.length,
      nodes: p.records.facets.nodes.length,
      locations: p.records.locations.length,
      shoots: p.records.shoots.length,
      withdrawn: p.withdrawn.length,
      features: p.records.features.length,
      stories: p.records.series.reduce((t, s) => t + s.parts.length, 0)
    },
    position: { decimals: site.decimals, elevation: site.config.elevation },
    images: {
      sizes: site.config.sizes,
      format: 'jpeg',
      sent: p.diff.imagesToSend.length,
      store: r2 ? 'r2' : 'repository',
      base: r2 ? site.config.publicBase : '/images',
      naming: r2 ? '<size>/<id>-<hash8>.jpg' : '<size>/<id>.jpg'
    },
    imageHashes: p.diff.imageHashes,
    recordHashes: p.diff.recordHashes,
    privacyAudit: { passed: p.audit.passed, checkedAt: createdAt },
    note: opts.note
  }
  if (p.records.imageObjects !== undefined) {
    manifest.counts.imageObjects = p.records.imageObjects.length
    manifest.imageObjects = { standard: IO_STANDARD, objects: p.records.imageObjects }
  }
  files.push({ path: 'manifest.json', text: jsonFile(manifest) })
  return { files, manifest }
}

/** R2 object name of one size of one photo. */
export function r2Key(site: Site, size: number, photoId: string, hash: string): string {
  const h8 = hash.replace(/^sha256:/, '').slice(0, 8)
  return `${site.config.folder ? site.config.folder + '/' : ''}${size}/${photoId}-${h8}.jpg`
}
export function publicUrl(site: Site, size: number, photoId: string, hash: string): string {
  const h8 = hash.replace(/^sha256:/, '').slice(0, 8)
  return `${site.config.publicBase.replace(/\/+$/, '')}/${size}/${photoId}-${h8}.jpg`
}

export function writeDeliveryFolder(folder: string, files: DeliveryFile[]): void {
  if (fs.existsSync(folder) && fs.readdirSync(folder).length) throw new Error(`The folder ${folder} is not empty.`)
  fs.mkdirSync(folder, { recursive: true })
  for (const f of files) {
    const target = path.join(folder, ...f.path.split('/'))
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (f.text !== undefined) fs.writeFileSync(target, f.text)
    else if (f.file) fs.copyFileSync(f.file, target)
  }
}

/** Keep the last `keep` deliveries per site in the library's exports\sites\<site> folder. */
export function pruneDeliveries(dir: string, keep = 10): void {
  if (!fs.existsSync(dir)) return
  const ds = fs.readdirSync(dir).filter((n) => /^P-\d{4,}$/.test(n)).sort()
  for (const n of ds.slice(0, Math.max(0, ds.length - keep))) fs.rmSync(path.join(dir, n), { recursive: true, force: true })
}

// ---------------------------------------------------------------- Check a delivery

export interface DeliveryReport {
  folder: string
  ok: boolean
  lines: CheckLine[]
  manifest: Partial<Manifest> | null
  files: { path: string; bytes: number }[]
  photos: { id: string; title: string; sizes: { size: number; width: number; height: number; bytes: number; gps: boolean; source: string }[] }[]
}

export type ReadGps = (file: string) => Promise<boolean>
export type FetchBytes = (url: string) => Promise<Buffer | null>

/**
 * Look inside a delivery folder and say whether it is right: what is in it, the image sizes,
 * and that no GPS is inside any image and no camera file name or private file appears anywhere.
 * With an R2 site the images are fetched from the public address (a sample when there are many).
 */
export async function checkDelivery(folder: string, readGps: ReadGps, fetchBytes?: FetchBytes, sample = 12): Promise<DeliveryReport> {
  const rep: DeliveryReport = { folder, ok: true, lines: [], manifest: null, files: [], photos: [] }
  const add = (ok: boolean | null, text: string): void => { rep.lines.push({ ok, text }); if (ok === false) rep.ok = false }
  const all: string[] = []
  const walk = (d: string, rel = ''): void => {
    for (const n of fs.readdirSync(d)) {
      const f = path.join(d, n)
      const r = rel ? `${rel}/${n}` : n
      if (fs.statSync(f).isDirectory()) walk(f, r)
      else all.push(r)
    }
  }
  if (!fs.existsSync(folder)) { add(false, 'The folder does not exist.'); return rep }
  walk(folder)
  rep.files = all.sort().map((p) => ({ path: p, bytes: fs.statSync(path.join(folder, ...p.split('/'))).size }))
  const read = (p: string): string | null => { try { return fs.readFileSync(path.join(folder, p), 'utf8') } catch { return null } }
  const json = <T,>(p: string): T | null => { const t = read(p); if (t === null) return null; try { return JSON.parse(t) as T } catch { add(false, `${p} is not valid JSON.`); return null } }

  const m = json<Manifest>('manifest.json')
  rep.manifest = m
  if (!m) { add(false, 'No manifest.json: this is not a complete delivery.'); return rep }
  add(m.format === FORMAT, m.format === FORMAT ? `Format ${m.format}, standard ${m.standard}, ${m.publishId} for ${m.site?.name ?? '?'} (made ${m.createdAt}).` : `Unknown format "${m.format}".`)
  for (const f of ['photos.json', 'series.json', 'facets.json', 'locations.json', 'shoots.json', 'withdrawn.json', 'features.json'])
    if (!all.includes(f)) add(false, `${f} is missing.`)
  const photos = json<{ id: string; title: string; position: { lat: number; lon: number; elevation: number | null } | null; imageHash: string }[]>('photos.json') ?? []
  const series = json<{ id: string }[]>('series.json') ?? []
  const facets = json<{ nodes: unknown[] }>('facets.json') ?? { nodes: [] }
  const withdrawn = json<unknown[]>('withdrawn.json') ?? []
  const features = json<unknown[]>('features.json') ?? []
  add(m.counts?.photos === photos.length && m.counts?.series === series.length, `Contents: ${photos.length} photos, ${series.length} Collections, ${facets.nodes.length} Albums, ${withdrawn.length} removals, ${features.length} Feature Stories${all.some((f) => f.startsWith('features/')) ? ' (with their articles)' : ''}${m.counts?.photos === photos.length ? '' : ' (the manifest counts do not match)'}.`)
  // Hashes as written.
  let bad = 0
  for (const p of photos) if (m.recordHashes?.[`photo:${p.id}`] !== recordHash(p)) bad++
  add(bad === 0, bad ? `${bad} photo record${bad > 1 ? 's do' : ' does'} not match its hash in the manifest.` : 'Every record matches its hash in the manifest.')
  // Privacy.
  if (all.some((f) => /(^|\/)private\.json$/i.test(f))) add(false, 'A private.json file is in the delivery.')
  const rawPattern = /\b\d{8}-[A-Z0-9]{4}\d{4}\b/
  const offenders = all.filter((f) => !/\.jpe?g$/i.test(f) && rawPattern.test(read(f) ?? ''))
  if (all.some((f) => rawPattern.test(f))) offenders.push('a file name')
  add(offenders.length === 0, offenders.length ? `Something like a camera file name appears in: ${offenders.slice(0, 5).join(', ')}.` : 'No camera file names anywhere.')
  const d = m.position?.decimals ?? 3
  const fine = photos.filter((p) => p.position && [p.position.lat, p.position.lon].some((x) => (x.toString().split('.')[1]?.length ?? 0) > d))
  const withPos = photos.filter((p) => p.position).length
  const withEle = photos.filter((p) => p.position?.elevation !== null && p.position?.elevation !== undefined).length
  add(fine.length === 0, fine.length ? `${fine.length} position${fine.length > 1 ? 's are' : ' is'} finer than the site allows (${d} decimals).` : `Positions: ${withPos} of ${photos.length} photos, ${d === 6 ? 'full accuracy' : `${d} decimals`}${withEle ? `, ${withEle} with elevation` : ''}.`)
  const xmps = all.filter((f) => f.startsWith('xmp/'))
  add(true, `Sidecars: ${xmps.length} (for new or changed photos).`)
  if (m.privacyAudit) add(m.privacyAudit.passed, m.privacyAudit.passed ? "Facets' privacy check passed when it was made." : "Facets' privacy check did not pass.")

  // Images.
  const sizes = m.images?.sizes ?? []
  const byId = new Map(photos.map((p) => [p.id, p]))
  const sentIds = new Set<string>()
  const local = all.filter((f) => /^images\/\d+\//.test(f))
  for (const f of local) sentIds.add(path.basename(f, '.jpg'))
  if (m.images?.store === 'repository') {
    add(true, `Images in the delivery: ${local.length} files for ${sentIds.size} photos (sizes ${sizes.join(', ')}).`)
    let gpsBad = 0
    let sizeBad = 0
    for (const id of [...sentIds].sort()) {
      const entry = { id, title: byId.get(id)?.title ?? '', sizes: [] as DeliveryReport['photos'][number]['sizes'] }
      for (const size of sizes) {
        const f = path.join(folder, 'images', String(size), `${id}.jpg`)
        if (!fs.existsSync(f)) { add(false, `${id}: the ${size} px image is missing.`); continue }
        const meta = await sharp(f).metadata()
        const gps = await readGps(f)
        if (gps) gpsBad++
        if (Math.max(meta.width ?? 0, meta.height ?? 0) > size) sizeBad++
        entry.sizes.push({ size, width: meta.width ?? 0, height: meta.height ?? 0, bytes: fs.statSync(f).size, gps, source: 'delivery' })
      }
      rep.photos.push(entry)
    }
    add(gpsBad === 0, gpsBad ? `GPS found inside ${gpsBad} image file${gpsBad > 1 ? 's' : ''}.` : 'No GPS inside any image.')
    add(sizeBad === 0, sizeBad ? `${sizeBad} image${sizeBad > 1 ? 's are' : ' is'} larger than its size.` : 'Every image is within its size.')
  } else {
    add(local.length === 0, local.length ? 'Images are in the folder although the site keeps them in R2.' : `Images: kept in R2 at ${m.images?.base} (${m.images?.sent ?? 0} sent with this publish).`)
    if (fetchBytes && m.images?.base) {
      const ids = Object.keys(m.imageHashes ?? {}).sort()
      const pick = ids.length <= sample ? ids : Array.from({ length: sample }, (_, i) => ids[Math.floor((i * ids.length) / sample)])
      let gpsBad = 0
      let missing = 0
      let sizeBad = 0
      let offline = false
      for (const id of pick) {
        const h8 = (m.imageHashes[id] ?? '').replace(/^sha256:/, '').slice(0, 8)
        const entry = { id, title: byId.get(id)?.title ?? '', sizes: [] as DeliveryReport['photos'][number]['sizes'] }
        for (const size of sizes) {
          const url = `${m.images.base.replace(/\/+$/, '')}/${size}/${id}-${h8}.jpg`
          let buf: Buffer | null = null
          try { buf = await fetchBytes(url) } catch { offline = true; break }
          if (!buf) { missing++; continue }
          const meta = await sharp(buf).metadata()
          const tmp = path.join(folder, `.check-${id}-${size}.jpg`)
          fs.writeFileSync(tmp, buf)
          let gps = false
          try { gps = await readGps(tmp) } finally { fs.rmSync(tmp, { force: true }) }
          if (gps) gpsBad++
          if (Math.max(meta.width ?? 0, meta.height ?? 0) > size) sizeBad++
          entry.sizes.push({ size, width: meta.width ?? 0, height: meta.height ?? 0, bytes: buf.length, gps, source: url })
        }
        if (offline) break
        rep.photos.push(entry)
      }
      if (offline) add(null, 'The image store could not be reached, so the images were not checked.')
      else {
        add(missing === 0, missing ? `${missing} image file${missing > 1 ? 's were' : ' was'} not found at the public address (not uploaded yet?).` : `Images checked at the public address: ${pick.length} photo${pick.length > 1 ? 's' : ''}${ids.length > pick.length ? ` (a sample of ${ids.length})` : ''}, all sizes found.`)
        if (rep.photos.some((p) => p.sizes.length)) {
          add(gpsBad === 0, gpsBad ? `GPS found inside ${gpsBad} image file${gpsBad > 1 ? 's' : ''}.` : 'No GPS inside any image checked.')
          add(sizeBad === 0, sizeBad ? `${sizeBad} image${sizeBad > 1 ? 's are' : ' is'} larger than its size.` : 'Every image checked is within its size.')
        }
      }
    }
  }
  return rep
}

/**
 * 0.11: a delivery put together from the site's last version and the ordered changes (merge.ts). Feature packages of the
 * Feature Stories that go fresh come from the library now; the others are copied from the last delivery folder (exactly
 * as sent), or from the library when that folder is gone. Only photos sent fresh are checked for privacy settings.
 */
export function prepareMerged(lib: Library, site: Site, ledger: Ledger | null, content: Content, merged: Merged, images: Map<number, ImageInfo>, knownIds: string[], opts: { rules: Rules; pubFolder: string | null; log?: (t: string) => void; pub?: Published }): Prepared {
  const records = merged.records
  // 0.11: when the site's ledger cannot be read (preview offline, a Save-to-folder site), compare with what Facets
  // last published there instead, so the counts say what this job changes.
  if (!ledger && opts.pub?.publishId) ledger = ledgerFrom(opts.pub)
  const diff = diffAgainst(records, ledger)
  const withdrawn = buildWithdrawn(lib, records, diff, ledger?.publishedAt ?? null)
  const warnings = runChecks(content, records, ledger, images)
  const sidecars = new Map<string, string>()
  const sideSet = new Set(diff.sidecarsFor)
  for (const p of records.photos) if (sideSet.has(p.id)) sidecars.set(p.id, publicSidecar(p, records))
  // Feature packages.
  const features: DeliveryFile[] = []
  const withPkg = records.features.filter((f) => f.package).map((f) => f.slug)
  const freshSlugs = new Set(withPkg.filter((s) => merged.freshFeatures.has(s)))
  const fromLib = new Set(freshSlugs)
  for (const slug of withPkg) {
    if (freshSlugs.has(slug)) continue
    const dir = opts.pubFolder ? path.join(opts.pubFolder, 'features', slug) : null
    if (dir && fs.existsSync(dir)) {
      const walk = (d: string, rel: string): void => {
        for (const n of fs.readdirSync(d).sort()) {
          const f = path.join(d, n)
          const r = `${rel}/${n}`
          if (fs.statSync(f).isDirectory()) walk(f, r)
          else features.push(TEXT.test(n) ? { path: r, text: fs.readFileSync(f, 'utf8') } : { path: r, file: f })
        }
      }
      walk(dir, `features/${slug}`)
    } else {
      fromLib.add(slug)
      opts.log?.(`NOTE  Feature ${slug}: its article as last sent is not in the deliveries folder, so the article in the library goes`)
    }
  }
  features.push(...featureFiles(content, !!opts.log, fromLib))
  features.sort((a, b) => a.path.localeCompare(b.path))
  const files = dataFiles(records, withdrawn).map(([name, text]) => ({ name, text }))
  for (const [id, x] of sidecars) files.push({ name: `xmp/${id}.xmp`, text: x })
  for (const f of features) if (f.text !== undefined) files.push({ name: f.path, text: f.text })
  const audit = privacyAudit(lib, content, records, files, { rules: opts.rules, fresh: merged.freshPhotos })
  const publishId = nextPublishId(ledger?.latest, ...knownIds)
  return { site, content, records, diff, withdrawn, warnings, audit, ledger, publishId, previousPublishId: ledger?.latest ?? null, images, sidecars, features, merged }
}

/** A ledger as the site would write it, from the records Facets last published there (standard 10.3). */
export function ledgerFrom(p: Published): Ledger {
  const records: Record<string, string> = {}
  const images: Record<string, string> = {}
  for (const x of p.photos.values()) { records[`photo:${x.id}`] = recordHash(x); images[x.id] = x.imageHash }
  for (const x of p.series.values()) records[`series:${x.id}`] = recordHash(x)
  return { latest: p.publishId ?? undefined, records, images }
}
