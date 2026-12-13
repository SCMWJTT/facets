// Publishing to a website, end to end (0.11, docs/Facets_0.11_Publishing_Spec.md): anything you want on or off the site
// is an order in the site's queue (orders.ts); Publish sends the site's Ready orders as one numbered job. The delivery is
// the site's last published version plus the ordered changes only (merge.ts); images are made and uploaded only for what
// goes fresh; one commit to GitHub; then the site's answer and the website build. A job is Live only after the build is
// confirmed. Also: Save to folder, rollback, Remove images now, Check a delivery.
import fs from 'fs'
import path from 'path'
import type { Library, ActionOutcome } from '../../db/library'
import type { Site } from '@shared/types'
import { readSites } from '../sites'
import { GitHub, Sender, GitHubError, type CommitFile } from './github'
import { R2, listKeys } from './r2'
import type { FetchFn } from './net'
import { deliveryFiles, writeDeliveryFolder, pruneDeliveries, r2Key, publicUrl, checkDelivery, featureFiles, prepareMerged, type Prepared, type DeliveryReport, type ReadGps } from './delivery'
import { lookupImages, makeImages, type Made } from './images'
import { buildRecords, selectContent, type Audit, type Blocked, type BlockedSeries, type Content, type ImageInfo, type Ledger, type PhotoRecord, type Records, type SeriesRecord, type FeatureRecord, type NodeRecord, type LocationRecord, type ShootRecord, type Warning } from './build'
import { makeMilestone } from '../story'
import { mergeRecords, type Merged, type Published } from './merge'
import { applyCandidates, candidates, goes, planOf, readOrders, type Order } from './orders'
import { articleHashes, hasPublished, loadPublished, pNumber, publishedFromFolder, publishedId, savePublished, savePublishedSet } from './published'
import { CODES, readRules, relaxed, type Rules } from './rules'

export type Step = 'checking' | 'images' | 'uploading' | 'sending' | 'processing' | 'building' | 'live' | 'waiting' | 'failed' | 'saved' | 'rollback'

export interface Progress {
  siteId: number
  publishId: string
  step: Step
  done?: number
  total?: number
  text: string
  finished?: boolean
  error?: string
  reportUrl?: string
  code?: string // 0.11: the error code of a stop or result
  result?: Result
  jobNo?: number
}

/** 0.11: a job's result (spec §3). */
export type Result = 'live' | 'received' | 'build_failed' | 'refused' | 'failed' | 'waiting' | 'saved' | 'running'
export const RESULT_LABEL: Record<Result, string> = {
  live: 'Live',
  received: 'Received, website build not confirmed',
  build_failed: 'Website build failed',
  refused: 'Refused by the site',
  failed: 'Failed (nothing sent)',
  waiting: 'Sent, waiting for the site',
  saved: 'Saved to folder',
  running: 'Running'
}

/** An error with its code (PUB-1xx sending, PUB-0xx checks). */
export class CodedError extends Error {
  constructor(public code: string, message: string) { super(message) }
}

export interface PreviewResult {
  siteId: number
  publishId: string
  previousPublishId: string | null
  jobNo: number
  ledger: { read: boolean; message: string; latest: string | null; publishedAt: string | null }
  waiting: string[]
  summary: string
  counts: {
    photos: number; series: number; albums: number; locations: number; features: number
    newPhotos: number; changedPhotos: number; removedPhotos: number; samePhotos: number
    newSeries: number; changedSeries: number; removedSeries: number
    imagesToMake: number; imagesToSend: number
    ready: number; warn: number; blocked: number; review: number; photosAffected: number
  }
  lists: {
    newPhotos: number[]
    changedPhotos: number[]
    removed: { id: string; kind: 'photo' | 'series'; title: string; rowId: number | null }[]
    newSeries: string[]
    changedSeries: string[]
    blocked: Blocked[]
    blockedSeries: BlockedSeries[]
    warnings: Warning[]
  }
  audit: Audit
  canPublish: boolean
  stops: { code: string; text: string }[] // plain reasons the whole job cannot go right now
  orders: Order[] // 0.11: the queue
  relaxed: string[] // rules set away from their defaults ("PUB-020 is Warn")
}

export interface HistoryRow {
  id: number
  publishId: string
  jobNo: number | null
  createdAt: string
  state: string
  result: Result | null
  resultCode: string | null
  resultLabel: string
  counts: Record<string, number>
  note: string
  reportUrl: string | null
  buildUrl: string | null
  error: string | null
  rollbackOf: string | null
  folder: string | null
  commit: string | null
  hasLog: boolean // 0.10.4: a log file exists for this publish
  finishedAt: string | null // 0.13: when the job ended (from info)
  orders: number
}

/** 0.10.4: what the website build said about a publish (Cloudflare Pages, read from the site commit's checks). */
export interface WebStatus { state: 'ok' | 'failed' | 'building' | 'unknown'; text: string; url: string | null; commit: string | null }

export interface Deps {
  lib: () => Library
  keys: { get(libraryId: string, siteKey: string, name: 'github' | 'r2Id' | 'r2Secret'): string | null }
  fetch: FetchFn
  emit: (p: Progress) => void
  appVersion: string
  readGps: ReadGps
  sleep?: (ms: number) => Promise<void>
  pollMs?: number
}

/** What the library would send now, and the queue worked out from it (syncOrders). */
export interface SiteState {
  site: Site
  rules: Rules
  content: Content
  fresh: Records
  pub: Published
  keep: Set<string>
  orders: Order[]
}

const plural = (n: number, one: string, many = one + 's'): string => `${n.toLocaleString()} ${n === 1 ? one : many}`

export class Publisher {
  running: { siteId: number; publishId: string; cancelled: boolean } | null = null
  private lg: ((t: string) => void) | null = null // 0.10.4: the running publish's log
  constructor(private d: Deps) {}

  /** 0.10.4: logs live beside the deliveries: exports/sites/<site>/logs/<P-id>.log (one per Publish ID; tries append). */
  logDir(site: Site): string {
    return path.join(this.deliveriesDir(site), 'logs')
  }

  readLog(siteId: number, publishId: string): string {
    const f = path.join(this.logDir(this.site(siteId)), `${publishId}.log`)
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''
  }

  openLogs(siteId: number): string {
    const d = this.logDir(this.site(siteId))
    fs.mkdirSync(d, { recursive: true })
    return d
  }

  private site(id: number): Site {
    const s = readSites(this.d.lib()).find((x) => x.id === id)
    if (!s) throw new Error('That site no longer exists.')
    return s
  }

  github(site: Site): GitHub | null {
    const token = this.d.keys.get(this.d.lib().libraryId, site.key, 'github')
    if (!token || !site.config.repo) return null
    return new GitHub(site.config.repo, site.config.branch, token, this.d.fetch)
  }

  r2(site: Site): R2 | null {
    const lib = this.d.lib()
    const id = this.d.keys.get(lib.libraryId, site.key, 'r2Id')
    const secret = this.d.keys.get(lib.libraryId, site.key, 'r2Secret')
    if (!id || !secret || !site.config.endpoint || !site.config.bucket) return null
    return new R2({ endpoint: site.config.endpoint, bucket: site.config.bucket, accessKeyId: id, secretAccessKey: secret }, this.d.fetch)
  }

  deliveriesDir(site: Site): string {
    return path.join(this.d.lib().dir, 'exports', 'sites', site.key)
  }

  /** Read the site's ledger and the deliveries still waiting in incoming/. */
  async readSite(site: Site): Promise<{ ledger: Ledger | null; read: boolean; message: string; waiting: string[]; connected: boolean }> {
    const gh = this.github(site)
    if (!gh) return { ledger: null, read: false, connected: false, message: 'Not connected (no GitHub key or repository).', waiting: [] }
    try {
      const [ledger, waiting] = await Promise.all([gh.readJson<Ledger>('content/published.json'), new Sender(gh).waiting()])
      return { ledger, read: true, connected: true, message: ledger?.latest ? `Live on the site: ${ledger.latest}` : 'Nothing published on the site yet.', waiting: waiting.map((w) => w.name).filter((n) => /^P-\d+$/.test(n)).sort() }
    } catch (e) {
      return { ledger: null, read: false, connected: true, message: `The site could not be read: ${(e as Error).message}`, waiting: [] }
    }
  }

  private localIds(siteId: number): string[] {
    return (this.d.lib().db.prepare('SELECT publish_id FROM publishes WHERE site_id = ?').all(siteId) as { publish_id: string }[]).map((r) => r.publish_id)
  }

  // ---------------------------------------------------------------- what the site holds (published_records)

  /**
   * No network: when the newest publish this library knows went to the site (live, saved by hand or waiting) is newer than
   * the published records, take the records from its delivery folder (after a publish that was confirmed later).
   */
  private catchUpLocal(site: Site): void {
    const lib = this.d.lib()
    const cur = publishedId(lib, site.id)
    const rows = lib.db.prepare("SELECT publish_id FROM publishes WHERE site_id = ? AND state IN ('live','by_hand','waiting') AND publish_id LIKE 'P-%'").all(site.id) as { publish_id: string }[]
    const newest = rows.map((r) => r.publish_id).sort((a, b) => pNumber(b) - pNumber(a))[0]
    if (!newest || pNumber(newest) <= pNumber(cur)) return
    const p = publishedFromFolder(path.join(this.deliveriesDir(site), newest))
    if (p) savePublishedSet(lib, site.id, p)
  }

  /**
   * Make sure the published records match the site's latest publish (first run after the upgrade, a publish confirmed
   * later, a rollback on the site): from the delivery folder of that publish when Facets has it, else from the site's
   * own content/ files. Returns a stop when the site holds content Facets cannot read (PUB-001).
   */
  async ensurePublished(site: Site, s: Awaited<ReturnType<Publisher['readSite']>>): Promise<{ code: string; text: string } | null> {
    const lib = this.d.lib()
    this.catchUpLocal(site)
    if (!s.read) return s.connected ? { code: 'PUB-001', text: `${s.message} Facets needs the site's last version to send only what you ordered.` } : null
    const latest = s.ledger?.latest ?? null
    if (!latest) return null
    const cur = publishedId(lib, site.id)
    if (cur && pNumber(latest) <= pNumber(cur)) return null
    const local = publishedFromFolder(path.join(this.deliveriesDir(site), latest))
    if (local) { savePublishedSet(lib, site.id, local); this.lg?.(`Site version ${latest} read from its delivery folder`); return null }
    const gh = this.github(site)
    try {
      const read = async <T>(f: string): Promise<T | null> => gh!.readJson<T>(`content/${f}`)
      const [photos, series, facets, locations, shoots, features] = await Promise.all([
        read<PhotoRecord[]>('photos.json'), read<SeriesRecord[]>('series.json'), read<{ nodes: NodeRecord[] }>('facets.json'),
        read<LocationRecord[]>('locations.json'), read<ShootRecord[]>('shoots.json'), read<FeatureRecord[]>('features.json')
      ])
      if (!photos || !series) throw new Error('its content files are missing')
      // The articles as they are on the site are not read back: their present text counts as published.
      const c = selectContent(lib, site, fs.existsSync, readRules(lib, site.id))
      const articles = articleHashes(featureFiles(c))
      savePublished(lib, site.id, { photos, series, features: features ?? [], facets: { trees: [], nodes: facets?.nodes ?? [] }, locations: locations ?? [], shoots: shoots ?? [] }, latest, articles)
      this.lg?.(`Site version ${latest} read from the site's content folder`)
      return null
    } catch (e) {
      return { code: 'PUB-001', text: `Facets cannot read the site's last version (${latest}): ${(e as Error).message}. Nothing can be sent until it can, so nothing on the site changes by mistake.` }
    }
  }

  // ---------------------------------------------------------------- the queue

  /**
   * Work the site's queue out from the library (no network). `images`: images already made (default: the cache).
   * Photos whose image is not made yet keep the picture details they were published with.
   */
  syncOrders(siteId: number, images?: Map<number, ImageInfo>): SiteState {
    const lib = this.d.lib()
    const site = this.site(siteId)
    this.catchUpLocal(site)
    const rules = readRules(lib, siteId)
    const content = selectContent(lib, site, fs.existsSync, rules)
    const imgs = images ?? new Map([...lookupImages(lib, site, content.photos)].map(([k, v]) => [k, { ...v, cached: true }] as [number, ImageInfo]))
    const pub = loadPublished(lib, siteId)
    content.held = { series: [...pub.series.values()], photos: new Set(pub.photos.keys()) } // 0.14: pages the site holds count for Image Objects
    const fresh = buildRecords(lib, content, imgs)
    for (const [row, r] of fresh.photoByRow) {
      if (imgs.get(row)?.cached) continue
      const pp = pub.photos.get(r.id)
      if (pp) { r.imageHash = pp.imageHash; r.width = pp.width; r.height = pp.height; r.aspect = pp.aspect }
    }
    const keep = new Set(content.blocked.filter((b) => (b.code === 'PUB-010' || b.code === 'PUB-011') && pub.photos.has(b.label)).map((b) => b.label))
    const articles = articleHashes(featureFiles(content))
    applyCandidates(lib, siteId, candidates(lib, { site, content, fresh, pub, rules, articles, keep }), rules)
    return { site, rules, content, fresh, pub, keep, orders: readOrders(lib, siteId, { queue: true }) }
  }

  /** Sites that have anything to work out (ticked or published). */
  sitesWithWork(): number[] {
    const lib = this.d.lib()
    return (lib.db.prepare("SELECT DISTINCT site_id AS id FROM series_sites WHERE ticked = 1 OR state = 'published' UNION SELECT DISTINCT site_id FROM published_records UNION SELECT DISTINCT site_id FROM image_objects WHERE site_id IS NOT NULL").all() as { id: number }[]).map((r) => r.id)
      .filter((id) => readSites(lib).some((s) => s.id === id && !s.retired))
  }

  /** The job number the next press of Publish gets. */
  private nextJobNo(siteId: number): number {
    const r = this.d.lib().db.prepare('SELECT MAX(job_no) AS n FROM publishes WHERE site_id = ?').get(siteId) as { n: number | null }
    return (r.n ?? 0) + 1
  }

  // ---------------------------------------------------------------- preview

  async preview(siteId: number): Promise<PreviewResult> {
    const lib = this.d.lib()
    const site = this.site(siteId)
    const s = await this.readSite(site)
    if (s.read) syncLive(lib, site, s.ledger)
    const stop = await this.ensurePublished(site, s)
    const st = this.syncOrders(siteId)
    const ready = st.orders.filter(goes)
    const merged = mergeRecords(st.fresh, st.pub, planOf(ready, st.keep))
    const cached = new Map([...lookupImages(lib, site, st.content.photos)].map(([k, v]) => [k, { ...v, cached: true }] as [number, ImageInfo]))
    const p = prepareMerged(lib, site, s.ledger, st.content, merged, cached, [...s.waiting, ...this.localIds(siteId)], { rules: st.rules, pubFolder: st.pub.publishId ? path.join(this.deliveriesDir(site), st.pub.publishId) : null, pub: st.pub })
    const stops: { code: string; text: string }[] = []
    if (stop) stops.push(stop)
    if (!p.audit.passed) stops.push(...p.audit.problems.map((x) => ({ code: 'PUB-012', text: `Privacy check: ${x}` })))
    if (!this.github(site)) stops.push({ code: 'PUB-101', text: 'No GitHub key or repository: Settings › Sites. (Save to folder still works.)' })
    if (site.config.imageStore === 'r2' && !this.r2(site)) stops.push({ code: 'PUB-002', text: 'The image store is not set up (R2 keys, bucket or S3 address): Settings › Sites.' })
    return this.toPreview(p, s, st, cached.size, stops)
  }

  private toPreview(p: Prepared, s: { read: boolean; message: string; waiting: string[] }, st: SiteState, cachedCount: number, stops: { code: string; text: string }[]): PreviewResult {
    const lib = this.d.lib()
    const rowOf = new Map(st.content.photos.map((x) => [x.publicId!, x.id]))
    const titleOf = lib.db.prepare('SELECT id, title FROM photos WHERE public_id = ?')
    const sTitle = lib.db.prepare('SELECT title FROM series WHERE public_id = ?')
    const removed = [
      ...p.diff.removedPhotos.map((id) => { const r = titleOf.get(id) as { id: number; title: string } | undefined; return { id, kind: 'photo' as const, title: r?.title ?? '', rowId: r?.id ?? null } }),
      ...p.diff.removedSeries.map((id) => ({ id, kind: 'series' as const, title: (sTitle.get(id) as { title: string } | undefined)?.title ?? '', rowId: null }))
    ]
    const q = st.orders
    const freshMake = [...(p.merged?.freshPhotos ?? [])].filter((id) => rowOf.has(id))
    const counts = {
      photos: p.records.photos.length,
      series: p.records.series.length,
      albums: p.records.facets.nodes.length,
      locations: p.records.locations.length,
      features: p.records.features.length,
      newPhotos: p.diff.newPhotos.length,
      changedPhotos: p.diff.changedPhotos.length,
      removedPhotos: p.diff.removedPhotos.length,
      samePhotos: p.diff.samePhotos.length,
      newSeries: p.diff.newSeries.length,
      changedSeries: p.diff.changedSeries.length,
      removedSeries: p.diff.removedSeries.length,
      imagesToMake: Math.max(0, freshMake.length - freshMake.filter((id) => p.images.get(rowOf.get(id)!)?.cached).length),
      imagesToSend: p.diff.imagesToSend.length,
      ready: q.filter((o) => o.status === 'ready').length,
      warn: q.filter((o) => o.status === 'warn').length,
      blocked: q.filter((o) => o.status === 'blocked').length,
      review: q.filter((o) => o.status === 'review').length,
      photosAffected: p.diff.newPhotos.length + p.diff.changedPhotos.length + p.diff.removedPhotos.length
    }
    void cachedCount
    const n = counts.ready + counts.warn
    const parts = [
      counts.newPhotos && plural(counts.newPhotos, 'new photo'),
      counts.changedPhotos && `${counts.changedPhotos} changed`,
      counts.newSeries && plural(counts.newSeries, 'new Collection', 'new Collections'),
      counts.changedSeries && `${plural(counts.changedSeries, 'Collection', 'Collections')} changed`,
      (counts.removedPhotos || counts.removedSeries) && `${counts.removedPhotos + counts.removedSeries} to remove`
    ].filter(Boolean)
    const summary = n ? `${plural(n, 'order')} ready: ${parts.length ? parts.join(', ') : 'no change to photos or Collections'}.` : 'Nothing is Ready to publish.'
    return {
      siteId: p.site.id,
      publishId: p.publishId,
      previousPublishId: p.previousPublishId,
      jobNo: this.nextJobNo(p.site.id),
      ledger: { read: s.read, message: s.message, latest: p.ledger?.latest ?? null, publishedAt: p.ledger?.publishedAt ?? null },
      waiting: s.waiting,
      summary,
      counts,
      lists: {
        newPhotos: p.diff.newPhotos.map((id) => rowOf.get(id)!).filter(Boolean),
        changedPhotos: p.diff.changedPhotos.map((id) => rowOf.get(id)!).filter(Boolean),
        removed,
        newSeries: p.diff.newSeries,
        changedSeries: p.diff.changedSeries,
        blocked: p.content.blocked,
        blockedSeries: p.content.blockedSeries,
        warnings: p.warnings
      },
      audit: p.audit,
      canPublish: stops.length === 0 && n > 0,
      stops,
      orders: q,
      relaxed: relaxed(st.rules).map((r) => `${r.code} is ${r.setting === 'block' ? 'Block' : r.setting === 'warn' ? 'Warn' : 'Off'}`)
    }
  }

  // ---------------------------------------------------------------- building one job

  /**
   * Build the delivery of a job: the site's last version plus these orders. Images are made only for photos that go
   * fresh. Throws a CodedError for anything that holds the whole job.
   */
  private async buildJob(site: Site, s: Awaited<ReturnType<Publisher['readSite']>>, only: number[] | null, emitId: string): Promise<{ prepared: Prepared; images: Map<number, Made>; orders: Order[]; st: SiteState }> {
    const lib = this.d.lib()
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => this.d.emit({ siteId: site.id, publishId: emitId, ...x })
    emit({ step: 'checking', text: 'Checking…' })
    const stop = await this.ensurePublished(site, s)
    if (stop) throw new CodedError(stop.code, stop.text)
    let st = this.syncOrders(site.id)
    const orders = st.orders.filter((o) => goes(o) && (!only || only.includes(o.id)))
    if (!orders.length) throw new CodedError('PUB-100', only ? 'That order is not Ready (it may have been sent or cancelled).' : 'Nothing is Ready to publish: the queue is empty, or every order is Blocked or Needs review.')
    const plan = planOf(orders, st.keep)
    let merged = mergeRecords(st.fresh, st.pub, plan)
    // Images for the photos that go fresh.
    const rows = st.content.photos.filter((p) => merged.freshPhotos.has(p.publicId!))
    const made = await makeImages(lib, site, rows, (done, total, n) => emit({ step: 'images', done, total, text: `Making images ${done} of ${total}${n ? ` (${n} new)` : ''}` }), this.running ?? undefined)
    if (this.running?.cancelled) throw new CodedError('PUB-106', 'Stopped. Nothing was sent.')
    if (made.failed.length) {
      this.lg?.(`IMAGES  ${made.failed.length} could not be made, first: ${made.failed[0].reason}`)
      const names = made.failed.slice(0, 3).map((f) => rows.find((p) => p.id === f.photoId)?.publicId ?? '?')
      throw new CodedError('PUB-105', `${plural(made.failed.length, 'image')} could not be made (${names.join(', ')}${made.failed.length > 3 ? '…' : ''}): ${made.failed[0].reason}. Nothing was sent.`)
    }
    // Again with the made images (their exact sizes and hashes), from the same orders.
    const imgs = new Map<number, ImageInfo>([...lookupImages(lib, site, st.content.photos)].map(([k, v]) => [k, { ...v, cached: true }]))
    for (const [k, v] of made.images) imgs.set(k, { ...v, cached: true })
    st = { ...this.syncOrders(site.id, imgs) }
    merged = mergeRecords(st.fresh, st.pub, planOf(orders, st.keep))
    const prepared = prepareMerged(lib, site, s.ledger, st.content, merged, imgs, [...s.waiting, ...this.localIds(site.id)], { rules: st.rules, pubFolder: st.pub.publishId ? path.join(this.deliveriesDir(site), st.pub.publishId) : null, log: this.lg ?? undefined, pub: st.pub })
    if (this.lg) {
      const c = prepared.content
      this.lg(`Orders: ${orders.length} (${orders.map((o) => `#${o.id} ${o.action} ${o.kind} "${o.label}"`).join('; ')})`)
      for (const r of relaxed(st.rules)) this.lg(`RULE  ${r.code} is ${r.setting} (default ${r.default}): ${CODES[r.code]}`)
      this.lg(`Delivery: ${prepared.records.photos.length} photos (${merged.freshPhotos.size} sent fresh), ${prepared.records.series.length} Collections, ${prepared.records.series.reduce((n, x) => n + x.parts.length, 0)} Stories, ${prepared.records.features.length} Feature Stories`)
      this.lg(`Changes: ${prepared.diff.newPhotos.length} new and ${prepared.diff.changedPhotos.length} changed photos, ${prepared.diff.removedPhotos.length} removed; Collections ${prepared.diff.newSeries.length} new, ${prepared.diff.changedSeries.length} changed, ${prepared.diff.removedSeries.length} removed; ${prepared.diff.imagesToSend.length} images to send`)
      for (const n of merged.notes) this.lg(`NOTE  ${n}`)
      for (const o of orders) for (const ch of o.checks) this.lg(`${ch.level === 'warn' ? 'WARN ' : 'HELD '} ${ch.code} #${o.id}: ${ch.text}`)
      for (const b of c.blocked) if (merged.freshPhotos.size && orders.some((o) => o.checks.some((x) => x.text.startsWith(b.label)))) void b
      for (const a of prepared.audit.problems) this.lg(`PRIVACY  ${a}`)
    }
    if (!prepared.audit.passed) throw new CodedError('PUB-012', `The privacy check stopped the job: ${prepared.audit.problems.slice(0, 3).join(' ')}`)
    return { prepared, images: made.images, orders, st }
  }

  /** Upload missing image files to R2 and check each answers at its public address (standard 7.1). */
  private async upload(site: Site, p: Prepared, images: Map<number, Made>, emitId: string): Promise<number> {
    const r2 = this.r2(site)
    if (!r2) throw new CodedError('PUB-002', 'The image store is not set up (R2 keys, bucket or S3 address). Nothing was sent.')
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => this.d.emit({ siteId: site.id, publishId: emitId, ...x })
    const rowOf = new Map(p.content.photos.map((x) => [x.publicId!, x.id]))
    const jobs: { key: string; url: string; file: string }[] = []
    for (const id of p.diff.imagesToSend) {
      const m = images.get(rowOf.get(id)!)
      if (!m) continue
      for (const size of site.config.sizes) jobs.push({ key: r2Key(site, size, id, m.hash), url: publicUrl(site, size, id, m.hash), file: m.files[size] })
    }
    let done = 0
    let uploaded = 0
    const queue = [...jobs]
    const errors: string[] = []
    const worker = async (): Promise<void> => {
      for (;;) {
        const j = queue.shift()
        if (!j || errors.length || this.running?.cancelled) return
        // 0.12.1: if the "already there?" check fails, upload anyway; a failed upload reports R2's own reason, and
        // the check's reason is kept with it and in facets.log.
        let there = false
        let checkNote = ''
        try {
          there = await r2.exists(j.key)
        } catch (e) {
          checkNote = (e as Error).message
          this.d.lib().log(`R2 check for ${j.key}: ${checkNote}. Uploading anyway.`)
          this.lg?.(`IMAGES  check ${j.key}: ${checkNote}. Uploading anyway.`)
        }
        if (!there) {
          try {
            await r2.put(j.key, fs.readFileSync(j.file), 'image/jpeg', 'public, max-age=31536000, immutable')
            uploaded++
          } catch (e) {
            const m = `${j.key}: the upload failed: ${(e as Error).message}${checkNote ? ` Before that, ${checkNote}.` : ''}`
            this.d.lib().log(`R2 ${m}`)
            this.lg?.(`IMAGES  upload failed: ${m}`)
            errors.push(m)
          }
        }
        emit({ step: 'uploading', done: ++done, total: jobs.length, text: `Uploading images ${done} of ${jobs.length}` })
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker))
    if (this.running?.cancelled) throw new CodedError('PUB-106', 'Stopped. Images already uploaded are kept and reused next time.')
    if (errors.length) throw new CodedError('PUB-103', `Uploading images failed, so nothing was sent to GitHub. ${errors[0]}`)
    if (site.config.publicBase) {
      const check = [...jobs]
      let ok = 0
      const bad: string[] = []
      const w2 = async (): Promise<void> => {
        for (;;) {
          const j = check.shift()
          if (!j) return
          try {
            const r = await this.d.fetch(j.url, { method: 'HEAD' })
            if (r.ok) ok++
            else bad.push(`${j.url} (${r.status})`)
          } catch {
            bad.push(j.url)
          }
          emit({ step: 'uploading', done: ok + bad.length, total: jobs.length, text: `Checking images at ${site.config.publicBase} ${ok + bad.length} of ${jobs.length}` })
        }
      }
      await Promise.all(Array.from({ length: 8 }, w2))
      if (bad.length) this.lg?.(`IMAGES  ${bad.length} did not answer at the public address, first: ${bad[0]}`)
      if (bad.length) throw new CodedError('PUB-002', `${plural(bad.length, 'image')} did not answer at the public address, so nothing was sent to GitHub: ${bad[0]}`)
    }
    return uploaded
  }

  /** Record the job (a row of publishes) and give it its orders. */
  private record(site: Site, p: Prepared, orders: Order[], state: string, note: string, folder: string, extra: Partial<{ commit: string; error: string; reportUrl: string }> = {}): number {
    const lib = this.d.lib()
    const counts = {
      photos: p.records.photos.length, series: p.records.series.length, albums: p.records.facets.nodes.length,
      added: p.diff.newPhotos.length, changed: p.diff.changedPhotos.length, removed: p.diff.removedPhotos.length,
      newSeries: p.diff.newSeries.length, changedSeries: p.diff.changedSeries.length, removedSeries: p.diff.removedSeries.length,
      imagesSent: p.diff.imagesToSend.length, orders: orders.length,
      photosAffected: p.diff.newPhotos.length + p.diff.changedPhotos.length + p.diff.removedPhotos.length,
      stories: p.records.series.reduce((n, x) => n + x.parts.length, 0)
    }
    const existing = lib.db.prepare('SELECT id, job_no FROM publishes WHERE site_id = ? AND publish_id = ?').get(site.id, p.publishId) as { id: number; job_no: number | null } | undefined
    if (existing) { lib.db.prepare('UPDATE publish_orders SET job_id = NULL WHERE job_id = ?').run(existing.id); lib.db.prepare('DELETE FROM publishes WHERE id = ?').run(existing.id) }
    const jobNo = existing?.job_no ?? this.nextJobNo(site.id)
    const info = { relaxed: relaxed(readRules(lib, site.id)).map((r) => `${r.code} is ${r.setting}`), notes: p.merged?.notes ?? [] }
    const id = Number(
      lib.db.prepare('INSERT INTO publishes (site_id, publish_id, created_at, state, counts, note, commit_sha, report_url, error, delivery_folder, job_no, result, info) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(site.id, p.publishId, new Date().toISOString(), state, JSON.stringify(counts), note, extra.commit ?? null, extra.reportUrl ?? null, extra.error ?? null, folder, jobNo, 'running', JSON.stringify(info)).lastInsertRowid
    )
    const ins = lib.db.prepare('INSERT INTO publish_items (publish_id, kind, public_id, change, hash) VALUES (?,?,?,?,?)')
    lib.db.transaction(() => {
      const ch = new Set(p.diff.changedPhotos)
      const nw = new Set(p.diff.newPhotos)
      for (const ph of p.records.photos) ins.run(id, 'photo', ph.id, nw.has(ph.id) ? 'new' : ch.has(ph.id) ? 'changed' : 'same', p.diff.recordHashes[`photo:${ph.id}`])
      for (const x of p.diff.removedPhotos) ins.run(id, 'photo', x, 'removed', null)
      const chs = new Set(p.diff.changedSeries)
      const nws = new Set(p.diff.newSeries)
      for (const s of p.records.series) ins.run(id, 'series', s.id, nws.has(s.id) ? 'new' : chs.has(s.id) ? 'changed' : 'same', p.diff.recordHashes[`series:${s.id}`])
      for (const x of p.diff.removedSeries) ins.run(id, 'series', x, 'removed', null)
      for (const s of p.records.series) for (const st of s.parts) ins.run(id, 'story', `${s.id}/${st.id}`, 'same', null)
      const take = lib.db.prepare("UPDATE publish_orders SET job_id = ?, result = ?, result_code = '' WHERE id = ?")
      for (const o of orders) take.run(id, orderNote(o), o.id)
    })()
    return id
  }

  private setState(id: number, state: string, extra: Partial<{ error: string | null; reportUrl: string | null; siteCommit: string | null; commit: string | null; result: Result; code: string | null; buildUrl: string | null }> = {}): void {
    const db = this.d.lib().db
    db.prepare('UPDATE publishes SET state = ? WHERE id = ?').run(state, id)
    if (extra.error !== undefined) db.prepare('UPDATE publishes SET error = ? WHERE id = ?').run(extra.error, id)
    if (extra.reportUrl !== undefined) db.prepare('UPDATE publishes SET report_url = ? WHERE id = ?').run(extra.reportUrl, id)
    if (extra.siteCommit !== undefined) db.prepare('UPDATE publishes SET site_commit_sha = ? WHERE id = ?').run(extra.siteCommit, id)
    if (extra.commit !== undefined) db.prepare('UPDATE publishes SET commit_sha = ? WHERE id = ?').run(extra.commit, id)
    if (extra.result !== undefined) db.prepare('UPDATE publishes SET result = ? WHERE id = ?').run(extra.result, id)
    // 0.13: when a job ends, its time goes into info (no new column) for the one-line status.
    if (extra.result !== undefined && extra.result !== 'running') db.prepare("UPDATE publishes SET info = json_set(CASE WHEN json_valid(info) THEN info ELSE '{}' END, '$.finishedAt', ?) WHERE id = ?").run(new Date().toISOString(), id)
    if (extra.code !== undefined) db.prepare('UPDATE publishes SET result_code = ? WHERE id = ?').run(extra.code, id)
    if (extra.buildUrl !== undefined) db.prepare('UPDATE publishes SET build_url = ? WHERE id = ?').run(extra.buildUrl, id)
  }

  /** The site received the job (or it was saved by hand): its records become what the site holds; its orders are done. */
  private delivered(site: Site, row: number, p: Prepared): void {
    const lib = this.d.lib()
    const files = deliveryFiles(p, { appVersion: this.d.appVersion, note: '' }, new Map()).files
    savePublished(lib, site.id, p.records, p.publishId, articleHashes(files))
    lib.db.prepare("UPDATE publish_orders SET status = 'sent' WHERE job_id = ?").run(row)
    // 0.10: a milestone of each Story delivered fresh (not when only saving a test folder).
    const fresh = p.merged?.freshParts ?? new Set<string>()
    const rowOf = lib.db.prepare('SELECT sp.id FROM series_parts sp JOIN series s ON s.id = sp.series_id WHERE s.public_id = ? AND sp.part_no = ? AND sp.deleted = 0')
    const ids = [...fresh].map((k) => { const m = /^(.+)\/p(\d+)$/.exec(k); return m ? (rowOf.get(m[1], Number(m[2])) as { id: number } | undefined)?.id : undefined }).filter((x): x is number => x !== undefined)
    if (ids.length) {
      try {
        lib.action('Milestones at publish', (tx) => { for (const sid of ids) makeMilestone(tx, lib, 'story', sid, { made: 'publish', note: `${site.name}: ${p.publishId}` }) }, { undoable: false, source: 'publish' })
      } catch (e) { lib.log(`Milestones at publish failed: ${(e as Error).message}`) }
    }
  }

  /** The job did not reach the site: its orders go back to the queue with the reason. */
  private returned(row: number, code: string, why: string): void {
    this.d.lib().db.prepare('UPDATE publish_orders SET job_id = NULL, result = ?, result_code = ? WHERE job_id = ?').run(`The last try (job failed): ${why}`, code, row)
  }

  // ---------------------------------------------------------------- publish

  /** Press Publish: send the site's Ready orders (or only `only`) as one job. */
  async publish(siteId: number, note = '', only: number[] | null = null): Promise<{ publishId: string; state: string; message: string; result: Result; code: string; jobNo: number }> {
    if (this.running) throw new Error(`A publish is already running (${this.running.publishId}).`)
    const site = this.site(siteId)
    const gh = this.github(site)
    if (!gh) throw new CodedError('PUB-101', 'No GitHub key or repository for this site: Settings › Sites.')
    this.running = { siteId, publishId: 'P-…', cancelled: false }
    let pubRow = 0
    let publishId = 'P-…'
    let jobNo = this.nextJobNo(siteId)
    const buf: string[] = []
    let logFile: string | null = null
    const write = (l: string): void => { try { fs.appendFileSync(logFile!, l + '\n') } catch { /* a log must never stop a publish */ } }
    this.lg = (t: string): void => { const l = `${new Date().toISOString()}  ${t}`; if (logFile) write(l); else buf.push(l) }
    const startLog = (name: string): void => {
      try { fs.mkdirSync(this.logDir(site), { recursive: true }) } catch { /* ignore */ }
      logFile = path.join(this.logDir(site), `${name}.log`)
      write(`==== ${name} · J-${String(jobNo).padStart(4, '0')} · ${site.name} · Facets ${this.d.appVersion} · started ${buf[0]?.slice(0, 24) ?? new Date().toISOString()}`)
      buf.splice(0).forEach(write)
    }
    let lastStep = ''
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => {
      if (x.step !== lastStep || x.finished || x.error) { lastStep = x.step; this.lg?.(`${x.step.toUpperCase()}  ${x.text}${x.code ? ` [${x.code}]` : ''}${x.reportUrl ? ` (${x.reportUrl})` : ''}`) }
      this.d.emit({ siteId, publishId, jobNo, ...x })
    }
    this.lg(`Publish to ${site.name} (${site.config.repo}, ${site.config.branch}; images: ${site.config.imageStore})${note ? `; note: ${note}` : ''}${only ? `; only orders ${only.join(', ')}` : ''}`)
    try {
      const s = await this.readSite(site)
      this.lg(`Site: ${s.read ? `read (latest live: ${s.ledger?.latest ?? 'none'})` : `not read: ${s.message}`}${s.waiting.length ? `; waiting in incoming/: ${s.waiting.join(', ')}` : ''}`)
      if (!s.read) throw new CodedError('PUB-001', `${s.message} Nothing was sent.`)
      syncLive(this.d.lib(), site, s.ledger)
      const { prepared: p, images, orders } = await this.buildJob(site, s, only, publishId)
      publishId = p.publishId
      this.running.publishId = publishId
      startLog(publishId)
      const { files } = deliveryFiles(p, { appVersion: this.d.appVersion, note }, images)
      const dir = this.deliveriesDir(site)
      const local = path.join(dir, publishId)
      fs.rmSync(local, { recursive: true, force: true })
      writeDeliveryFolder(local, files)
      pruneDeliveries(dir)
      pubRow = this.record(site, p, orders, 'building', note, local)
      jobNo = (this.d.lib().db.prepare('SELECT job_no FROM publishes WHERE id = ?').get(pubRow) as { job_no: number }).job_no
      this.lg(`Job J-${String(jobNo).padStart(4, '0')} · ${publishId}: ${orders.length} order${orders.length === 1 ? '' : 's'}; delivery folder ${local} (${files.length} files)`)
      if (site.config.imageStore === 'r2') {
        this.setState(pubRow, 'uploading')
        const n = await this.upload(site, p, images, publishId)
        emit({ step: 'uploading', text: n ? `${plural(n, 'image file')} uploaded` : 'Images already in the store' })
      }
      // One commit to incoming/<Publish ID>/, replacing deliveries still waiting there.
      this.setState(pubRow, 'sending')
      const sender = new Sender(gh)
      const deletes: string[] = []
      let c: { sha: string; url: string }
      try {
        for (const w of await sender.waiting()) if (w.name !== publishId) deletes.push(...(await sender.filesUnder(w.sha, `incoming/${w.name}`)))
        const commitFiles: CommitFile[] = files.map((f) => ({
          path: `incoming/${publishId}/${f.path}`,
          content: f.text !== undefined ? Buffer.from(f.text) : fs.readFileSync(f.file!),
          text: f.text !== undefined
        }))
        const totalMb = commitFiles.reduce((n, f) => n + f.content.length, 0) / 1e6
        const msg = `Facets ${publishId}: ${p.diff.newPhotos.length} new, ${p.diff.changedPhotos.length} changed, ${p.diff.removedPhotos.length} removed`
        c = await sender.commit(commitFiles, deletes, msg, (done, total) => emit({ step: 'sending', done, total, text: `Sending ${done} of ${total} files (${totalMb.toFixed(1)} MB)` }))
      } catch (e) {
        this.lg?.(`COMMIT  failed: ${(e as Error).message}`)
        if (e instanceof GitHubError && (e.status === 401 || e.status === 403)) throw new CodedError('PUB-101', `GitHub refused the key: ${e.message}. Nothing was sent.`)
        throw new CodedError('PUB-104', `The commit to GitHub failed, so nothing was sent: ${(e as Error).message}`)
      }
      this.setState(pubRow, 'processing', { commit: c.sha })
      this.lg(`COMMIT  ${c.sha} ${c.url}`)
      const hasJob = await gh.exists('.github/workflows/receive.yml').catch(() => false)
      if (!hasJob) {
        this.setState(pubRow, 'waiting', { result: 'waiting', code: 'PUB-204' })
        this.delivered(site, pubRow, p)
        const text = `Sent ${publishId}. The site has no receiving job yet, so the delivery waits in incoming/${publishId}.`
        emit({ step: 'waiting', text, finished: true, code: 'PUB-204', result: 'waiting' })
        return { publishId, state: 'waiting', message: text, result: 'waiting', code: 'PUB-204', jobNo }
      }
      emit({ step: 'processing', text: 'Sent. Site receiving…' })
      const r = await this.watch(site, pubRow, publishId, c.sha, p)
      return { publishId, state: r.state, message: r.message, result: r.result, code: r.code, jobNo }
    } catch (e) {
      const m = (e as Error).message
      const code = e instanceof CodedError ? e.code : e instanceof GitHubError ? 'PUB-104' : 'PUB-104'
      this.lg?.(`FAILED [${code}] at step "${lastStep || 'start'}": ${m}`)
      if (pubRow) { this.setState(pubRow, 'failed', { error: m, result: 'failed', code }); this.returned(pubRow, code, m) }
      else try { this.d.lib().db.prepare("UPDATE publish_orders SET result = ?, result_code = ? WHERE site_id = ? AND job_id IS NULL AND status IN ('ready','warn')").run(`The last try stopped before anything was sent: ${m}`, code, siteId) } catch { /* ignore */ }
      emit({ step: 'failed', text: m, error: m, finished: true, code, result: 'failed' })
      if (!logFile) startLog(`stopped-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`)
      throw e instanceof GitHubError ? new CodedError(code, m) : e
    } finally {
      this.running = null
      this.lg = null
    }
  }

  stop(): void {
    if (this.running) this.running.cancelled = true
  }

  /** Follow the site's receiving job for one commit until it finishes (or 20 minutes pass), then the website build. */
  async watch(site: Site, pubRow: number, publishId: string, sha: string, p?: Prepared): Promise<{ state: string; message: string; result: Result; code: string }> {
    const gh = this.github(site)!
    const sender = new Sender(gh)
    const sleep = this.d.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
    const every = this.d.pollMs ?? 8000
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => { this.lg?.(`${x.step.toUpperCase()}  ${x.text}${x.code ? ` [${x.code}]` : ''}`); this.d.emit({ siteId: site.id, publishId, ...x }) }
    const deadline = Date.now() + 20 * 60 * 1000
    let seenRun = false
    while (Date.now() < deadline) {
      await sleep(every)
      let runs = [] as Awaited<ReturnType<Sender['runsFor']>>
      try { runs = (await sender.runsFor(sha)).filter((r) => /receive\.ya?ml$/.test(r.path)) } catch { continue }
      const run = runs[0]
      if (!run) {
        if (!seenRun && Date.now() > deadline - 17 * 60 * 1000) emit({ step: 'processing', text: 'Sent. The site has not started receiving yet…' })
        continue
      }
      seenRun = true
      if (run.status !== 'completed') { emit({ step: 'processing', text: 'Site receiving…', reportUrl: run.html_url }); continue }
      const ledger = await gh.readJson<Ledger>('content/published.json').catch(() => null)
      const live = !!ledger && (ledger.latest === publishId || (ledger.history ?? []).some((h) => h.id === publishId))
      if (run.conclusion === 'success' && live) {
        syncLive(this.d.lib(), site, ledger)
        const h = ledger!.history?.find((x) => x.id === publishId)
        this.setState(pubRow, 'live', { reportUrl: run.html_url, siteCommit: h?.commit ?? null, error: null })
        if (p) this.delivered(site, pubRow, p)
        this.lg?.(`Received by the site (${run.html_url}); ledger latest ${ledger!.latest}`)
        emit({ step: 'building', text: `Received: ${publishId}. Website building…`, reportUrl: run.html_url })
        let web: WebStatus = { state: 'unknown', text: '', url: null, commit: null }
        for (let i = 0, n = every > 0 ? Math.ceil(300000 / every) : 6; i < n; i++) {
          web = await this.webStatus(site.id, publishId).catch((e) => ({ state: 'unknown' as const, text: `Could not read the website build: ${(e as Error).message}`, url: null, commit: null }))
          if (web.state !== 'building' && (web.state !== 'unknown' || i >= 3)) break
          await sleep(every)
        }
        this.lg?.(`BUILD  ${web.state}: ${web.text}${web.url ? ` (${web.url})` : ''}`)
        if (web.state === 'failed') {
          const text = `Website build failed: ${publishId} reached the site, but the live site still shows the previous version. ${web.text}`
          emit({ step: 'failed', text, error: text, finished: true, reportUrl: web.url ?? run.html_url, code: 'PUB-202', result: 'build_failed' })
          return { state: 'live', message: text, result: 'build_failed', code: 'PUB-202' }
        }
        if (web.state === 'ok') {
          const text = `Live: ${publishId}. The website build is confirmed.`
          emit({ step: 'live', text, finished: true, reportUrl: run.html_url, result: 'live' })
          return { state: 'live', message: text, result: 'live', code: '' }
        }
        const text = `Received, website build not confirmed: ${publishId}. ${web.text || 'The build could not be read.'} Use Check again in the job's Details.`
        emit({ step: 'building', text, finished: true, reportUrl: run.html_url, code: 'PUB-203', result: 'received' })
        return { state: 'live', message: text, result: 'received', code: 'PUB-203' }
      }
      const refused = await gh.readText(`reports/${publishId}-refused.md`).catch(() => null)
      const reason = refused ? refused.replace(/^#.*\n/, '').trim().split('\n').filter(Boolean).slice(0, 4).join(' ') : run.conclusion === 'success' ? "The site's job finished but did not record this publish." : `The site's job ended: ${run.conclusion}.`
      this.setState(pubRow, 'failed', { error: reason, reportUrl: run.html_url, result: 'refused', code: 'PUB-201' })
      this.returned(pubRow, 'PUB-201', `Refused by the site: ${reason}`)
      this.lg?.(`REFUSED by the site: ${reason} (${run.html_url})`)
      emit({ step: 'failed', text: `Refused by the site: ${reason} Nothing changed; the orders are back in the queue.`, error: reason, finished: true, reportUrl: run.html_url, code: 'PUB-201', result: 'refused' })
      return { state: 'failed', message: reason, result: 'refused', code: 'PUB-201' }
    }
    const text = `Sent ${publishId}; the site has not finished receiving it yet. Facets checks again when you open Publish.`
    this.setState(pubRow, 'processing', { result: 'running' })
    emit({ step: 'processing', text, finished: true })
    return { state: 'processing', message: text, result: 'running', code: '' }
  }

  /**
   * 0.10.4: the website build for a publish: find the site's own commit for it ("Publish P-…") and read its checks
   * (Cloudflare Pages). 0.11: the job's result follows: Live only when the build is confirmed.
   */
  async webStatus(siteId: number, publishId: string): Promise<WebStatus> {
    const site = this.site(siteId)
    const lib = this.d.lib()
    const row = lib.db.prepare('SELECT id, error, state FROM publishes WHERE site_id = ? AND publish_id = ?').get(siteId, publishId) as { id: number; error: string | null; state: string } | undefined
    const set = (result: Result, code: string | null, url: string | null): void => { if (row && row.state === 'live') this.setState(row.id, 'live', { result, code, buildUrl: url }) }
    const gh = this.github(site)
    if (!gh) return { state: 'unknown', text: 'No GitHub key for this site.', url: null, commit: null }
    const c = await gh.siteCommitFor(publishId)
    if (!c) return { state: 'unknown', text: `The site has no commit for ${publishId} yet.`, url: null, commit: null }
    let runs: Awaited<ReturnType<GitHub['checkRuns']>>
    try { runs = await gh.checkRuns(c.sha) } catch (e) {
      set('received', 'PUB-203', c.url)
      return { state: 'unknown', text: `Could not read the website build (${(e as Error).message}). The GitHub key needs read access to Checks (GitHub › Settings › Developer settings › your fine-grained key › Repository permissions › Checks: Read-only).`, url: c.url, commit: c.sha }
    }
    if (!runs.length) {
      set('received', 'PUB-203', c.url)
      return { state: 'unknown', text: 'No website build reported for this commit (a later publish may have replaced it).', url: c.url, commit: c.sha }
    }
    const bad = runs.find((r) => r.status === 'completed' && r.conclusion && !['success', 'neutral', 'skipped'].includes(r.conclusion))
    if (bad) {
      const text = `Website build failed (${bad.name}${bad.title ? `: ${bad.title}` : ''}). The delivery is in the site's repository; the live site still shows the previous version. Open the build page for the reason.`
      if (row) lib.db.prepare('UPDATE publishes SET error = ? WHERE id = ?').run(text, row.id)
      set('build_failed', 'PUB-202', bad.url || c.url)
      return { state: 'failed', text, url: bad.url || c.url, commit: c.sha }
    }
    if (runs.some((r) => r.status !== 'completed')) { set('received', 'PUB-203', runs[0].url || c.url); return { state: 'building', text: 'The website is building…', url: runs[0].url || c.url, commit: c.sha } }
    if (row?.error?.startsWith('Website build failed')) lib.db.prepare('UPDATE publishes SET error = NULL WHERE id = ?').run(row.id)
    set('live', null, runs[0].url || c.url)
    return { state: 'ok', text: `Website built (${runs.map((r) => r.name).join(', ')}).`, url: runs[0].url || c.url, commit: c.sha }
  }

  /** For jobs still marked sent or waiting: ask the site whether they arrived (never sends them again). */
  async refresh(siteId: number): Promise<void> {
    const lib = this.d.lib()
    const site = this.site(siteId)
    const open = lib.db.prepare("SELECT id, publish_id, state, rollback_of FROM publishes WHERE site_id = ? AND state IN ('processing','waiting','sending','rollback')").all(siteId) as { id: number; publish_id: string; state: string; rollback_of: string | null }[]
    if (!open.length || (this.running && this.running.siteId === siteId)) return
    const gh = this.github(site)
    if (!gh) return
    const ledger = await gh.readJson<Ledger>('content/published.json').catch(() => null)
    if (!ledger) return
    syncLive(lib, site, ledger)
    for (const o of open) {
      if (o.state === 'rollback') {
        const h = (ledger.history ?? []).find((x) => x.rollbackOf && x.id !== o.publish_id && ledger.latest === x.id)
        if (h) this.setState(o.id, 'live', { siteCommit: h.commit ?? null, result: 'live' })
        continue
      }
      if ((ledger.history ?? []).some((h) => h.id === o.publish_id)) {
        this.setState(o.id, 'live', { error: null, result: 'received', code: 'PUB-203' })
        lib.db.prepare("UPDATE publish_orders SET status = 'sent' WHERE job_id = ?").run(o.id)
        await this.webStatus(siteId, o.publish_id).catch(() => null)
      } else if (await gh.exists(`reports/${o.publish_id}-refused.md`).catch(() => false)) {
        this.setState(o.id, 'failed', { error: 'The site refused this delivery; see its report.', result: 'refused', code: 'PUB-201' })
        this.returned(o.id, 'PUB-201', 'Refused by the site; see its report.')
      }
    }
    this.catchUpLocal(site)
  }

  // ---------------------------------------------------------------- Save to folder

  /** The same job, written to a folder (for GitHub Desktop, or a test destination). */
  async saveToFolder(siteId: number, target: string, note = '', only: number[] | null = null): Promise<{ folder: string; publishId: string; message: string }> {
    if (this.running) throw new Error(`A publish is already running (${this.running.publishId}).`)
    const site = this.site(siteId)
    this.running = { siteId, publishId: 'P-…', cancelled: false }
    try {
      const s = await this.readSite(site)
      if (s.read) syncLive(this.d.lib(), site, s.ledger)
      const { prepared: p, images, orders } = await this.buildJob(site, s, only, 'P-…')
      this.running.publishId = p.publishId
      if (site.config.imageStore === 'r2') await this.upload(site, p, images, p.publishId)
      const { files } = deliveryFiles(p, { appVersion: this.d.appVersion, note }, images)
      const folder = path.basename(target).toLowerCase() === p.publishId.toLowerCase() ? target : path.join(target, p.publishId)
      writeDeliveryFolder(folder, files)
      const local = path.join(this.deliveriesDir(site), p.publishId)
      fs.rmSync(local, { recursive: true, force: true })
      writeDeliveryFolder(local, files)
      pruneDeliveries(this.deliveriesDir(site))
      const row = this.record(site, p, orders, 'by_hand', note, folder)
      this.setState(row, 'by_hand', { result: 'saved' })
      this.delivered(site, row, p)
      const message = `${p.publishId} saved to ${folder}. Push it with GitHub Desktop into the site's incoming folder.`
      this.d.emit({ siteId, publishId: p.publishId, step: 'saved', text: message, finished: true, result: 'saved' })
      return { folder, publishId: p.publishId, message }
    } catch (e) {
      const m = (e as Error).message
      this.d.emit({ siteId, publishId: 'P-…', step: 'failed', text: m, error: m, finished: true, code: e instanceof CodedError ? e.code : undefined, result: 'failed' })
      throw e
    } finally {
      this.running = null
    }
  }

  // ---------------------------------------------------------------- history, rollback, removal, checking

  history(siteId: number): HistoryRow[] {
    const lib = this.d.lib()
    const n = new Map((lib.db.prepare('SELECT job_id, COUNT(*) AS n FROM publish_orders WHERE site_id = ? AND job_id IS NOT NULL GROUP BY job_id').all(siteId) as { job_id: number; n: number }[]).map((r) => [r.job_id, r.n]))
    return (lib.db.prepare('SELECT * FROM publishes WHERE site_id = ? ORDER BY id DESC').all(siteId) as Record<string, unknown>[]).map((r) => {
      const result = (r.result as Result) ?? legacyResult(r.state as string, (r.error as string) ?? null)
      return {
        id: r.id as number,
        publishId: r.publish_id as string,
        jobNo: (r.job_no as number) ?? null,
        createdAt: r.created_at as string,
        state: r.state as string,
        result,
        resultCode: (r.result_code as string) ?? null,
        resultLabel: r.rollback_of ? (r.state === 'live' ? 'Rolled back' : 'Rolling back') : result ? RESULT_LABEL[result] : (r.state as string),
        counts: JSON.parse((r.counts as string) || '{}'),
        note: r.note as string,
        reportUrl: (r.report_url as string) ?? null,
        buildUrl: (r.build_url as string) ?? null,
        error: (r.error as string) ?? null,
        rollbackOf: (r.rollback_of as string) ?? null,
        folder: (r.delivery_folder as string) ?? null,
        commit: (r.commit_sha as string) ?? null,
        hasLog: fs.existsSync(path.join(this.deliveriesDir(this.site(siteId)), 'logs', `${r.publish_id as string}.log`)),
        orders: n.get(r.id as number) ?? 0,
        finishedAt: (() => { try { return (JSON.parse((r.info as string) || '{}').finishedAt as string) ?? null } catch { return null } })()
      }
    })
  }

  /** The orders a job carried, with what happened to each. */
  jobOrders(siteId: number, jobId: number): Order[] {
    return readOrders(this.d.lib(), siteId, { jobId })
  }

  /** What rolling back to `to` would undo, from the site's ledger (for the confirmation). */
  async rollbackPreview(siteId: number, to: string): Promise<{ undoes: string[]; latest: string | null }> {
    const s = await this.readSite(this.site(siteId))
    const h = s.ledger?.history ?? []
    const i = h.findIndex((x) => x.id === to)
    return { undoes: i >= 0 ? h.slice(i + 1).map((x) => x.id) : [], latest: s.ledger?.latest ?? null }
  }

  async rollback(siteId: number, to: string): Promise<string> {
    const site = this.site(siteId)
    const gh = this.github(site)
    if (!gh) throw new Error('No GitHub key or repository for this site.')
    if (!(await gh.exists('.github/workflows/rollback.yml'))) throw new Error("The site has no rollback job yet (.github/workflows/rollback.yml), so it cannot be rolled back from Facets.")
    await new Sender(gh).dispatchRollback(to)
    const lib = this.d.lib()
    const tag = `rollback-${Date.now().toString(36)}`
    lib.db.prepare("INSERT INTO publishes (site_id, publish_id, created_at, state, counts, note, rollback_of) VALUES (?,?,?,'rollback','{}',?,?)").run(siteId, tag, new Date().toISOString(), `Roll back to ${to}`, to)
    return `The site is rolling back to ${to}. It takes a minute or two; Facets shows the result in Jobs, and reads the site's version again before the next job.`
  }

  /** Delete every size of these photos from the image store at once (urgent privacy cases). */
  async removeImagesNow(siteId: number, photoIds: string[]): Promise<{ removed: number; message: string }> {
    const site = this.site(siteId)
    const r2 = this.r2(site)
    if (!r2) throw new Error('The image store is not set up for this site.')
    let removed = 0
    for (const id of photoIds) {
      for (const size of site.config.sizes) {
        const prefix = `${site.config.folder ? site.config.folder + '/' : ''}${size}/${id}-`
        for (const key of await listKeys(r2, prefix)) {
          await r2.del(key)
          removed++
        }
      }
    }
    return { removed, message: `${plural(removed, 'image file')} deleted from the image store.` }
  }

  /** 0.11: an urgent removal: delete the photo's images from the store now, then publish only that order. */
  async withdrawNow(siteId: number, orderId: number): Promise<{ message: string }> {
    const lib = this.d.lib()
    const o = readOrders(lib, siteId, { queue: true }).find((x) => x.id === orderId)
    if (!o) throw new Error('That order is no longer in the queue.')
    const site = this.site(siteId)
    const parts: string[] = []
    if (o.itemKey.startsWith('photo:') && site.config.imageStore === 'r2' && this.r2(site)) {
      const r = await this.removeImagesNow(siteId, [o.itemKey.slice(6)])
      parts.push(r.message)
    }
    const r = await this.publish(siteId, `Withdraw now: ${o.label}`, [orderId])
    parts.push(r.message)
    return { message: parts.join(' ') }
  }

  async check(folder: string): Promise<DeliveryReport> {
    const fetchBytes = async (url: string): Promise<Buffer | null> => {
      const r = await this.d.fetch(url, { method: 'GET' })
      if (r.status === 404 || r.status === 403) return null
      if (!r.ok) return null
      return Buffer.from(await r.arrayBuffer())
    }
    return checkDelivery(folder, this.d.readGps, fetchBytes)
  }

  /** For the tests and the upgrade: is anything recorded as published for this site? */
  hasPublished(siteId: number): boolean { return hasPublished(this.d.lib(), siteId) }
}

/** Results of jobs made before 0.11 (from their state and error). */
function legacyResult(state: string, error: string | null): Result | null {
  if (state === 'live') return error?.startsWith('Website build failed') ? 'build_failed' : 'live'
  if (state === 'failed') return 'failed'
  if (state === 'by_hand') return 'saved'
  if (state === 'waiting') return 'waiting'
  if (state === 'rollback') return null
  return 'running'
}

/** What an order carried into its job, in one line (shown per order in the job's Details). */
function orderNote(o: Order): string {
  const held = o.checks.filter((c) => c.level === 'held')
  const warn = o.checks.filter((c) => c.level === 'warn')
  return [`Went: ${o.changes.join('; ') || o.action}`, held.length && `${held.length} photo${held.length === 1 ? '' : 's'} held: ${held.map((c) => `${c.text} [${c.code}]`).join('; ')}`, warn.length && `${warn.length} warning${warn.length === 1 ? '' : 's'}: ${warn.map((c) => `${c.code}`).join(', ')}`].filter(Boolean).join(' · ')
}

export type { Merged }

// ---------------------------------------------------------------- what is live (from the ledger)

/**
 * Bring Facets' record of what is live on a site in line with the site's ledger: photos and Series in the ledger
 * are live; anything else marked live is not (removed or rolled back). Not an undoable action.
 */
export function syncLive(lib: Library, site: Site, ledger: Ledger | null): ActionOutcome<number> {
  const images = ledger?.images ?? {}
  const records = ledger?.records ?? {}
  const livePhotos = new Set(Object.keys(images))
  for (const k of Object.keys(records)) if (k.startsWith('photo:')) livePhotos.add(k.slice(6))
  const liveSeries = new Set(Object.keys(records).filter((k) => k.startsWith('series:')).map((k) => k.slice(7)))
  const at = new Date().toISOString()
  const out = lib.action(
    `Site status: ${site.name}`,
    (tx) => {
      let n = 0
      const photoRows = lib.db.prepare('SELECT id, public_id FROM photos WHERE public_id IS NOT NULL').all() as { id: number; public_id: string }[]
      const pid = new Map(photoRows.map((r) => [r.public_id, r.id]))
      const cur = new Map((lib.db.prepare('SELECT id, photo_id, state, ticked, live_hash FROM photo_sites WHERE site_id = ?').all(site.id) as { id: number; photo_id: number; state: string; ticked: number; live_hash: string | null }[]).map((r) => [r.photo_id, r]))
      for (const id of livePhotos) {
        const row = pid.get(id)
        if (row === undefined) continue
        const h = records[`photo:${id}`] ?? null
        const c = cur.get(row)
        if (!c) {
          const rid = tx.insert('photo_sites', { photo_id: row, site_id: site.id, state: 'published', ticked: 0, published_at: at, live_hash: h, live_image_hash: images[id] ?? null, live_publish: ledger?.latest ?? null })
          void rid
          n++
        } else if (c.state !== 'published' || c.live_hash !== h) {
          tx.set('photo_sites', c.id, 'state', 'published')
          tx.set('photo_sites', c.id, 'published_at', at)
          tx.set('photo_sites', c.id, 'live_hash', h)
          tx.set('photo_sites', c.id, 'live_image_hash', images[id] ?? null)
          tx.set('photo_sites', c.id, 'live_publish', ledger?.latest ?? null)
          n++
        }
      }
      const liveRows = new Set([...livePhotos].map((id) => pid.get(id)).filter((x): x is number => x !== undefined))
      for (const c of cur.values()) {
        if (c.state !== 'published' || liveRows.has(c.photo_id)) continue
        if (c.ticked) tx.set('photo_sites', c.id, 'state', 'withdrawn')
        else tx.delete('photo_sites', c.id)
        n++
      }
      // Series.
      const sRows = lib.db.prepare('SELECT id, public_id FROM series').all() as { id: number; public_id: string }[]
      const sid = new Map(sRows.map((r) => [r.public_id, r.id]))
      const scur = new Map((lib.db.prepare('SELECT id, series_id, state, ticked, live_hash FROM series_sites WHERE site_id = ?').all(site.id) as { id: number; series_id: number; state: string; ticked: number; live_hash: string | null }[]).map((r) => [r.series_id, r]))
      for (const id of liveSeries) {
        const row = sid.get(id)
        if (row === undefined) continue
        const h = records[`series:${id}`] ?? null
        const c = scur.get(row)
        if (!c) { tx.insert('series_sites', { series_id: row, site_id: site.id, state: 'published', ticked: 0, published_at: at, live_hash: h, live_publish: ledger?.latest ?? null }); n++ }
        else if (c.state !== 'published' || c.live_hash !== h) {
          tx.set('series_sites', c.id, 'state', 'published')
          tx.set('series_sites', c.id, 'published_at', at)
          tx.set('series_sites', c.id, 'live_hash', h)
          tx.set('series_sites', c.id, 'live_publish', ledger?.latest ?? null)
          n++
        }
        // The slug is frozen once a Series is live (standard 3).
        const frozen = lib.db.prepare('SELECT slug_frozen FROM series WHERE id = ?').get(row) as { slug_frozen: number }
        if (!frozen.slug_frozen) tx.set('series', row, 'slug_frozen', 1)
      }
      // 0.9: a Story's slug freezes once it has been sent in a publish that went live (or was saved by hand).
      const sent = lib.db.prepare("SELECT DISTINCT i.public_id FROM publish_items i JOIN publishes p ON p.id = i.publish_id WHERE i.kind = 'story' AND p.site_id = ? AND p.state IN ('live', 'by_hand')").all(site.id) as { public_id: string }[]
      const storyRow = lib.db.prepare('SELECT sp.id, sp.slug_frozen FROM series_parts sp JOIN series s ON s.id = sp.series_id WHERE s.public_id = ? AND sp.part_no = ?')
      for (const r of sent) {
        const m = /^(SER-\d+)\/p(\d+)$/.exec(r.public_id)
        if (!m || !liveSeries.has(m[1])) continue
        const st = storyRow.get(m[1], Number(m[2])) as { id: number; slug_frozen: number } | undefined
        if (st && !st.slug_frozen) tx.set('series_parts', st.id, 'slug_frozen', 1)
      }
      const liveS = new Set([...liveSeries].map((id) => sid.get(id)).filter((x): x is number => x !== undefined))
      for (const c of scur.values()) {
        if (c.state !== 'published' || liveS.has(c.series_id)) continue
        if (c.ticked) tx.set('series_sites', c.id, 'state', 'withdrawn')
        else tx.delete('series_sites', c.id)
        n++
      }
      return n
    },
    { undoable: false, source: 'publish' }
  )
  onSynced?.(out)
  return out
}

let onSynced: ((o: ActionOutcome<number>) => void) | undefined
/** The main process sends the interface an update after each sync. */
export function setOnSynced(fn: (o: ActionOutcome<number>) => void): void {
  onSynced = fn
}

