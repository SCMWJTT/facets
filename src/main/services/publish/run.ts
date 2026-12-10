// Publishing to a website, end to end (standard 10.2): preview, make images, upload to R2, one commit to GitHub,
// watch the site, record the result; Save to folder; rollback; Remove images now; Check a delivery.
import fs from 'fs'
import path from 'path'
import type { Library, ActionOutcome } from '../../db/library'
import type { Site } from '@shared/types'
import { readSites } from '../sites'
import { GitHub, Sender, GitHubError, type CommitFile } from './github'
import { R2, listKeys } from './r2'
import type { FetchFn } from './net'
import { prepare, deliveryFiles, writeDeliveryFolder, pruneDeliveries, r2Key, publicUrl, checkDelivery, type Prepared, type DeliveryReport, type ReadGps } from './delivery'
import { lookupImages, makeImages, type Made } from './images'
import type { Audit, Blocked, BlockedSeries, Ledger, Warning } from './build'
import { makeMilestone } from '../story'
import { readJobs, takeJobs, type Job } from './jobs'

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
}

export interface PreviewResult {
  siteId: number
  publishId: string
  previousPublishId: string | null
  ledger: { read: boolean; message: string; latest: string | null; publishedAt: string | null }
  waiting: string[]
  summary: string
  counts: {
    photos: number; series: number; albums: number; locations: number; features: number
    newPhotos: number; changedPhotos: number; removedPhotos: number; samePhotos: number
    newSeries: number; changedSeries: number; removedSeries: number
    imagesToMake: number; imagesToSend: number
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
  stops: string[] // plain reasons Publish is not possible right now
  jobs: (Job & { ready: string })[] // 0.10.3: the queue; `ready` is what the next publish would do with a waiting job
  general: string[] // 0.10.3: notes about no particular job
}

export interface HistoryRow {
  id: number
  publishId: string
  createdAt: string
  state: string
  counts: Record<string, number>
  note: string
  reportUrl: string | null
  error: string | null
  rollbackOf: string | null
  folder: string | null
  commit: string | null
  hasLog: boolean // 0.10.4: a log file exists for this publish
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
  async readSite(site: Site): Promise<{ ledger: Ledger | null; read: boolean; message: string; waiting: string[] }> {
    const gh = this.github(site)
    if (!gh) return { ledger: null, read: false, message: 'Not connected (no GitHub key or repository): everything counts as new.', waiting: [] }
    try {
      const [ledger, waiting] = await Promise.all([gh.readJson<Ledger>('content/published.json'), new Sender(gh).waiting()])
      return { ledger, read: true, message: ledger?.latest ? `Live on the site: ${ledger.latest}` : 'Nothing published on the site yet.', waiting: waiting.map((w) => w.name).filter((n) => /^P-\d+$/.test(n)).sort() }
    } catch (e) {
      return { ledger: null, read: false, message: `The site could not be read: ${(e as Error).message}`, waiting: [] }
    }
  }

  private localIds(siteId: number): string[] {
    return (this.d.lib().db.prepare('SELECT publish_id FROM publishes WHERE site_id = ?').all(siteId) as { publish_id: string }[]).map((r) => r.publish_id)
  }

  // ---------------------------------------------------------------- preview

  async preview(siteId: number): Promise<PreviewResult> {
    const lib = this.d.lib()
    const site = this.site(siteId)
    const s = await this.readSite(site)
    if (s.read) syncLive(lib, site, s.ledger)
    const content0 = (await import('./build')).selectContent(lib, site, fs.existsSync)
    const cached = lookupImages(lib, site, content0.photos)
    const p = prepare(lib, site, s.ledger, cached, [...s.waiting, ...this.localIds(siteId)], fs.existsSync)
    return this.toPreview(p, s, cached.size)
  }

  private toPreview(p: Prepared, s: { read: boolean; message: string; waiting: string[] }, cachedCount: number): PreviewResult {
    const lib = this.d.lib()
    const rowOf = new Map(p.content.photos.map((x) => [x.publicId!, x.id]))
    const titleOf = lib.db.prepare('SELECT id, title FROM photos WHERE public_id = ?')
    const sTitle = lib.db.prepare('SELECT title FROM series WHERE public_id = ?')
    const removed = [
      ...p.diff.removedPhotos.map((id) => { const r = titleOf.get(id) as { id: number; title: string } | undefined; return { id, kind: 'photo' as const, title: r?.title ?? '', rowId: r?.id ?? null } }),
      ...p.diff.removedSeries.map((id) => ({ id, kind: 'series' as const, title: (sTitle.get(id) as { title: string } | undefined)?.title ?? '', rowId: null }))
    ]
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
      imagesToMake: p.content.photos.length - cachedCount,
      imagesToSend: p.diff.imagesToSend.length
    }
    const stops: string[] = []
    if (!p.audit.passed) stops.push(...p.audit.problems.map((x) => `Privacy check: ${x}`))
    if (!p.content.photos.length) stops.push('Nothing is ticked for this site yet (or nothing ticked can be published).')
    const site = p.site
    if (!this.github(site)) stops.push('No GitHub key or repository: Settings › Sites. (Save to folder still works.)')
    if (site.config.imageStore === 'r2' && !this.r2(site)) stops.push('The image store is not set up (R2 keys, bucket or S3 address): Settings › Sites.')
    const parts = [
      counts.newPhotos && plural(counts.newPhotos, 'new photo'),
      counts.changedPhotos && `${counts.changedPhotos} changed`,
      counts.newSeries && plural(counts.newSeries, 'new Collection', 'new Collections'),
      counts.changedSeries && `${plural(counts.changedSeries, 'Collection', 'Collections')} changed`,
      (counts.removedPhotos || counts.removedSeries) && `${counts.removedPhotos + counts.removedSeries} to remove`
    ].filter(Boolean)
    const summary = `${parts.length ? parts.join(', ') : 'No changes'}; ${plural(counts.photos, 'photo')}, ${plural(counts.series, 'Collection', 'Collections')} and ${plural(counts.albums, 'Album')} in all.`
    return {
      siteId: site.id,
      publishId: p.publishId,
      previousPublishId: p.previousPublishId,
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
      canPublish: stops.length === 0,
      stops,
      jobs: readJobs(lib, site.id).map((j) => ({ ...j, ready: j.publishRow !== null && j.publishState !== 'failed' ? '' : readiness(j, p) })),
      // Notes about no particular job: the checks' warnings, less those already logged on a job.
      general: (() => { const onJob = new Set(p.content.notes.filter((n) => n.seriesId !== undefined).map((n) => n.text)); return [...new Set([...p.content.notes.map((n) => n.text), ...p.warnings.map((w) => w.text)])].filter((t) => !onJob.has(t)) })()
    }
  }

  // ---------------------------------------------------------------- shared build

  private async build(site: Site, note: string, emitId: string): Promise<{ prepared: Prepared; images: Map<number, Made>; s: Awaited<ReturnType<Publisher['readSite']>> }> {
    const lib = this.d.lib()
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => this.d.emit({ siteId: site.id, publishId: emitId, ...x })
    emit({ step: 'checking', text: 'Reading the site and checking…' })
    const s = await this.readSite(site)
    this.lg?.(`Site: ${s.read ? `read (latest live: ${s.ledger?.latest ?? 'none'})` : `not read: ${s.message}`}${s.waiting.length ? `; waiting in incoming/: ${s.waiting.join(', ')}` : ''}`)
    if (s.read) syncLive(lib, site, s.ledger)
    const { selectContent } = await import('./build')
    const content = selectContent(lib, site, fs.existsSync)
    if (!content.photos.length) throw new Error('Nothing can be published: tick Collections for this site first.')
    const made = await makeImages(lib, site, content.photos, (done, total, n) => emit({ step: 'images', done, total, text: `Making images ${done} of ${total}${n ? ` (${n} new)` : ''}` }), this.running ?? undefined)
    if (this.running?.cancelled) throw new Error('Stopped.')
    if (made.failed.length) {
      const names = made.failed.slice(0, 3).map((f) => content.photos.find((p) => p.id === f.photoId)?.publicId ?? '?')
      throw new Error(`${plural(made.failed.length, 'image')} could not be made (${names.join(', ')}${made.failed.length > 3 ? '…' : ''}): ${made.failed[0].reason}. Nothing was sent.`)
    }
    const prepared = prepare(lib, site, s.ledger, made.images, [...s.waiting, ...this.localIds(site.id)], fs.existsSync)
    if (this.lg) {
      const c = prepared.content
      this.lg(`Content: ${c.photos.length} photos, ${prepared.records.series.length} Collections, ${prepared.records.series.reduce((n, x) => n + x.parts.length, 0)} Stories, ${c.articles.size} Feature articles`)
      this.lg(`Changes: ${prepared.diff.newPhotos.length} new and ${prepared.diff.changedPhotos.length} changed photos, ${prepared.diff.removedPhotos.length} removed; Collections ${prepared.diff.newSeries.length} new, ${prepared.diff.changedSeries.length} changed, ${prepared.diff.removedSeries.length} removed; ${prepared.diff.imagesToSend.length} images to send`)
      for (const b of c.blockedSeries) this.lg(`HELD  ${b.publicId} ${b.title}: ${b.reason}`)
      for (const b of c.blocked) this.lg(`HELD photo ${b.label}: ${b.reason}`)
      for (const n of c.notes) this.lg(`NOTE  ${n.text}`)
      for (const w of prepared.warnings) if (!c.notes.some((n) => n.text === w.text)) this.lg(`NOTE  ${w.text}`)
      for (const a of prepared.audit.problems) this.lg(`PRIVACY  ${a}`)
    }
    if (!prepared.audit.passed) throw new Error(`The privacy check stopped the publish: ${prepared.audit.problems.slice(0, 3).join(' ')}`)
    void note
    return { prepared, images: made.images, s }
  }

  /** Upload missing image files to R2 and check each answers at its public address (standard 7.1). */
  private async upload(site: Site, p: Prepared, images: Map<number, Made>, emitId: string): Promise<number> {
    const r2 = this.r2(site)
    if (!r2) throw new Error('The image store is not set up (R2 keys, bucket or S3 address). Nothing was sent.')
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
        try {
          if (!(await r2.exists(j.key))) {
            await r2.put(j.key, fs.readFileSync(j.file), 'image/jpeg', 'public, max-age=31536000, immutable')
            uploaded++
          }
        } catch (e) {
          errors.push(`${j.key}: ${(e as Error).message}`)
        }
        emit({ step: 'uploading', done: ++done, total: jobs.length, text: `Uploading images ${done} of ${jobs.length}` })
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker))
    if (this.running?.cancelled) throw new Error('Stopped. Images already uploaded are kept and reused next time.')
    if (errors.length) throw new Error(`Uploading images failed, so nothing was sent to GitHub. ${errors[0]}`)
    // Reachable at the public address.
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
      if (bad.length) throw new Error(`${plural(bad.length, 'image')} did not answer at the public address, so nothing was sent to GitHub: ${bad[0]}`)
    }
    return uploaded
  }

  private record(site: Site, p: Prepared, state: string, note: string, folder: string, extra: Partial<{ commit: string; error: string; reportUrl: string }> = {}): number {
    const lib = this.d.lib()
    const counts = {
      photos: p.records.photos.length, series: p.records.series.length, albums: p.records.facets.nodes.length,
      added: p.diff.newPhotos.length, changed: p.diff.changedPhotos.length, removed: p.diff.removedPhotos.length,
      newSeries: p.diff.newSeries.length, changedSeries: p.diff.changedSeries.length, removedSeries: p.diff.removedSeries.length,
      imagesSent: p.diff.imagesToSend.length
    }
    const existing = lib.db.prepare('SELECT id FROM publishes WHERE site_id = ? AND publish_id = ?').get(site.id, p.publishId) as { id: number } | undefined
    if (existing) { lib.db.prepare('UPDATE publish_jobs SET publish_row = NULL WHERE publish_row = ?').run(existing.id); lib.db.prepare('DELETE FROM publishes WHERE id = ?').run(existing.id) }
    const id = Number(
      lib.db.prepare('INSERT INTO publishes (site_id, publish_id, created_at, state, counts, note, commit_sha, report_url, error, delivery_folder) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(site.id, p.publishId, new Date().toISOString(), state, JSON.stringify(counts), note, extra.commit ?? null, extra.reportUrl ?? null, extra.error ?? null, folder).lastInsertRowid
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
      // 0.9: the Stories sent, so their slugs freeze once the publish is live (syncLive).
      for (const s of p.records.series) for (const st of s.parts) ins.run(id, 'story', `${s.id}/${st.id}`, 'same', null)
    })()
    // 0.10.3: this publish takes the waiting jobs (not a test folder): held items keep waiting with the reason.
    if (state !== 'by_hand') takeJobs(lib, site.id, id, p.content.blockedSeries.map((b) => ({ seriesId: b.seriesId, storyId: b.storyId, reason: b.reason })), p.content.notes)
    // 0.10: a milestone of each Story delivered in a new or changed Collection (not when only saving a test folder).
    if (state !== 'failed') {
      const touched = new Set([...p.diff.newSeries, ...p.diff.changedSeries])
      const row = lib.db.prepare('SELECT sp.id FROM series_parts sp JOIN series s ON s.id = sp.series_id WHERE s.public_id = ? AND sp.part_no = ? AND sp.deleted = 0')
      const ids = p.records.series.filter((s) => touched.has(s.id)).flatMap((s) => s.parts.map((st) => (row.get(s.id, st.no) as { id: number } | undefined)?.id)).filter((x): x is number => x !== undefined)
      if (ids.length) {
        try {
          lib.action('Milestones at publish', (tx) => { for (const sid of ids) makeMilestone(tx, lib, 'story', sid, { made: 'publish', note: `${site.name}: ${p.publishId}` }) }, { undoable: false, source: 'publish' })
        } catch (e) { lib.log(`Milestones at publish failed: ${(e as Error).message}`) }
      }
    }
    return id
  }

  private setState(id: number, state: string, extra: Partial<{ error: string | null; reportUrl: string | null; siteCommit: string | null; commit: string | null }> = {}): void {
    const db = this.d.lib().db
    db.prepare('UPDATE publishes SET state = ? WHERE id = ?').run(state, id)
    if (extra.error !== undefined) db.prepare('UPDATE publishes SET error = ? WHERE id = ?').run(extra.error, id)
    if (extra.reportUrl !== undefined) db.prepare('UPDATE publishes SET report_url = ? WHERE id = ?').run(extra.reportUrl, id)
    if (extra.siteCommit !== undefined) db.prepare('UPDATE publishes SET site_commit_sha = ? WHERE id = ?').run(extra.siteCommit, id)
    if (extra.commit !== undefined) db.prepare('UPDATE publishes SET commit_sha = ? WHERE id = ?').run(extra.commit, id)
  }

  // ---------------------------------------------------------------- publish

  async publish(siteId: number, note = ''): Promise<{ publishId: string; state: string; message: string }> {
    if (this.running) throw new Error(`A publish is already running (${this.running.publishId}).`)
    const site = this.site(siteId)
    const gh = this.github(site)
    if (!gh) throw new Error('No GitHub key or repository for this site: Settings › Sites.')
    this.running = { siteId, publishId: 'P-…', cancelled: false }
    let pubRow = 0
    let publishId = 'P-…'
    // 0.10.4: the log. Lines wait in memory until the Publish ID is known, then go to logs/<P-id>.log.
    const buf: string[] = []
    let logFile: string | null = null
    const write = (l: string): void => { try { fs.appendFileSync(logFile!, l + '\n') } catch { /* a log must never stop a publish */ } }
    this.lg = (t: string): void => { const l = `${new Date().toISOString()}  ${t}`; if (logFile) write(l); else buf.push(l) }
    const startLog = (name: string): void => {
      try { fs.mkdirSync(this.logDir(site), { recursive: true }) } catch { /* ignore */ }
      logFile = path.join(this.logDir(site), `${name}.log`)
      write(`==== ${name} · ${site.name} · Facets ${this.d.appVersion} · started ${buf[0]?.slice(0, 24) ?? new Date().toISOString()}`)
      buf.splice(0).forEach(write)
    }
    let lastStep = ''
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => {
      if (x.step !== lastStep || x.finished || x.error) { lastStep = x.step; this.lg?.(`${x.step.toUpperCase()}  ${x.text}${x.reportUrl ? ` (${x.reportUrl})` : ''}`) }
      this.d.emit({ siteId, publishId, ...x })
    }
    this.lg(`Publish to ${site.name} (${site.config.repo}, ${site.config.branch}; images: ${site.config.imageStore})${note ? `; note: ${note}` : ''}`)
    try {
      const { prepared: p, images, s } = await this.build(site, note, publishId)
      publishId = p.publishId
      this.running.publishId = publishId
      startLog(publishId)
      const { files } = deliveryFiles(p, { appVersion: this.d.appVersion, note }, images)
      // Keep a local copy (also what Check a delivery opens).
      const dir = this.deliveriesDir(site)
      const local = path.join(dir, publishId)
      fs.rmSync(local, { recursive: true, force: true })
      writeDeliveryFolder(local, files)
      pruneDeliveries(dir)
      pubRow = this.record(site, p, 'building', note, local)
      for (const j of readJobs(this.d.lib(), site.id).filter((x) => x.publishRow === pubRow || (x.publishRow === null && x.held))) this.lg(`JOB   ${j.publishRow === pubRow ? 'taken' : 'held '} #${j.id} ${j.kind} "${j.label}"${j.held ? `: ${j.held}` : ''}${j.notes.length ? ` (${j.notes.length} note${j.notes.length === 1 ? '' : 's'})` : ''}`)
      this.lg(`Delivery folder: ${local} (${files.length} files)`)
      if (site.config.imageStore === 'r2') {
        this.setState(pubRow, 'uploading')
        const n = await this.upload(site, p, images, publishId)
        emit({ step: 'uploading', text: n ? `${plural(n, 'image file')} uploaded` : 'Images already in the store' })
      }
      // One commit to incoming/<Publish ID>/, replacing deliveries still waiting there.
      this.setState(pubRow, 'sending')
      const sender = new Sender(gh)
      const deletes: string[] = []
      for (const w of await sender.waiting()) if (w.name !== publishId) deletes.push(...(await sender.filesUnder(w.sha, `incoming/${w.name}`)))
      const commitFiles: CommitFile[] = files.map((f) => ({
        path: `incoming/${publishId}/${f.path}`,
        content: f.text !== undefined ? Buffer.from(f.text) : fs.readFileSync(f.file!),
        text: f.text !== undefined
      }))
      const totalMb = commitFiles.reduce((n, f) => n + f.content.length, 0) / 1e6
      const msg = `Facets ${publishId}: ${p.diff.newPhotos.length} new, ${p.diff.changedPhotos.length} changed, ${p.diff.removedPhotos.length} removed`
      const c = await sender.commit(commitFiles, deletes, msg, (done, total) => emit({ step: 'sending', done, total, text: `Sending to GitHub ${done} of ${total} files (${totalMb.toFixed(1)} MB)` }))
      this.setState(pubRow, 'processing', { commit: c.sha })
      this.lg(`Commit ${c.sha} ${c.url}`)
      const hasJob = await gh.exists('.github/workflows/receive.yml').catch(() => false)
      if (!hasJob) {
        this.setState(pubRow, 'waiting')
        const text = `Sent ${publishId}. The site has no receiving job yet, so the delivery waits in incoming/${publishId}.`
        emit({ step: 'waiting', text, finished: true })
        return { publishId, state: 'waiting', message: text }
      }
      emit({ step: 'processing', text: 'Sent. Waiting for the site to process it…' })
      void s
      const r = await this.watch(site, pubRow, publishId, c.sha)
      return { publishId, state: r.state, message: r.message }
    } catch (e) {
      const m = (e as Error).message
      if (pubRow) this.setState(pubRow, 'failed', { error: m })
      // 0.10.3: stopped before anything went: the waiting jobs say why.
      else try { this.d.lib().db.prepare('UPDATE publish_jobs SET held = ? WHERE site_id = ? AND publish_row IS NULL').run(`The last publish stopped: ${m}`, siteId) } catch { /* ignore */ }
      emit({ step: 'failed', text: m, error: m, finished: true })
      if (!logFile) startLog(`stopped-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`)
      throw e instanceof GitHubError ? new Error(m) : e
    } finally {
      this.running = null
      this.lg = null
    }
  }

  stop(): void {
    if (this.running) this.running.cancelled = true
  }

  /** Follow the site's receiving job for one commit until it finishes (or 20 minutes pass). */
  async watch(site: Site, pubRow: number, publishId: string, sha: string): Promise<{ state: string; message: string }> {
    const gh = this.github(site)!
    const sender = new Sender(gh)
    const sleep = this.d.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
    const every = this.d.pollMs ?? 8000
    const emit = (x: Omit<Progress, 'siteId' | 'publishId'>): void => this.d.emit({ siteId: site.id, publishId, ...x })
    const deadline = Date.now() + 20 * 60 * 1000
    let seenRun = false
    while (Date.now() < deadline) {
      await sleep(every)
      let runs = [] as Awaited<ReturnType<Sender['runsFor']>>
      try { runs = (await sender.runsFor(sha)).filter((r) => /receive\.ya?ml$/.test(r.path)) } catch { continue }
      const run = runs[0]
      if (!run) {
        if (!seenRun && Date.now() > deadline - 17 * 60 * 1000) emit({ step: 'processing', text: 'Sent. The site has not started processing yet…' })
        continue
      }
      seenRun = true
      if (run.status !== 'completed') { emit({ step: 'processing', text: 'The site is processing the delivery…', reportUrl: run.html_url }); continue }
      const ledger = await gh.readJson<Ledger>('content/published.json').catch(() => null)
      const live = !!ledger && (ledger.latest === publishId || (ledger.history ?? []).some((h) => h.id === publishId))
      if (run.conclusion === 'success' && live) {
        syncLive(this.d.lib(), site, ledger)
        const h = ledger!.history?.find((x) => x.id === publishId)
        this.setState(pubRow, 'live', { reportUrl: run.html_url, siteCommit: h?.commit ?? null, error: null })
        this.lg?.(`Received by the site (${run.html_url}); ledger latest ${ledger!.latest}`)
        // 0.10.4: wait for the website build (Cloudflare Pages) and say plainly when it failed.
        emit({ step: 'live', text: `Delivered: ${publishId}. Waiting for the website build…`, reportUrl: run.html_url })
        let web: WebStatus = { state: 'unknown', text: '', url: null, commit: null }
        for (let i = 0, n = every > 0 ? Math.ceil(300000 / every) : 6; i < n; i++) {
          web = await this.webStatus(site.id, publishId).catch((e) => ({ state: 'unknown' as const, text: `Could not read the website build: ${(e as Error).message}`, url: null, commit: null }))
          if (web.state !== 'building' && (web.state !== 'unknown' || i >= 3)) break
          await sleep(every)
        }
        this.lg?.(`WEBSITE ${web.state}: ${web.text}${web.url ? ` (${web.url})` : ''}`)
        if (web.state === 'failed') {
          const text = `Delivered ${publishId}, but the website build failed, so the live site still shows the previous version. ${web.text}`
          emit({ step: 'failed', text, error: text, finished: true, reportUrl: web.url ?? run.html_url })
          return { state: 'live', message: text }
        }
        const text = web.state === 'ok' ? `Live: ${publishId}. The website is rebuilt.` : `Live: ${publishId}. ${web.text || 'Cloudflare rebuilds the site in about a minute.'}`
        emit({ step: 'live', text, finished: true, reportUrl: run.html_url })
        return { state: 'live', message: text }
      }
      const refused = await gh.readText(`reports/${publishId}-refused.md`).catch(() => null)
      const reason = refused ? refused.replace(/^#.*\n/, '').trim().split('\n').filter(Boolean).slice(0, 4).join(' ') : run.conclusion === 'success' ? "The site's job finished but did not record this publish." : `The site's job ended: ${run.conclusion}.`
      this.setState(pubRow, 'failed', { error: reason, reportUrl: run.html_url })
      this.lg?.(`REFUSED by the site: ${reason} (${run.html_url})`)
      emit({ step: 'failed', text: `Not published: ${reason}`, error: reason, finished: true, reportUrl: run.html_url })
      return { state: 'failed', message: reason }
    }
    const text = `Sent ${publishId}; the site has not finished processing it yet. Facets checks again when you open Publish.`
    emit({ step: 'processing', text, finished: true })
    return { state: 'processing', message: text }
  }

  /**
   * 0.10.4: the website build for a publish: find the site's own commit for it ("Publish P-…") and read its checks
   * (Cloudflare Pages). A failed build is kept as the publish's error (the delivery is in, the live site is not).
   */
  async webStatus(siteId: number, publishId: string): Promise<WebStatus> {
    const site = this.site(siteId)
    const gh = this.github(site)
    if (!gh) return { state: 'unknown', text: 'No GitHub key for this site.', url: null, commit: null }
    const c = await gh.siteCommitFor(publishId)
    if (!c) return { state: 'unknown', text: `The site has no commit for ${publishId} yet.`, url: null, commit: null }
    let runs: Awaited<ReturnType<GitHub['checkRuns']>>
    try { runs = await gh.checkRuns(c.sha) } catch (e) { return { state: 'unknown', text: `Could not read the website build (${(e as Error).message}). The GitHub key may need read access to Checks.`, url: c.url, commit: c.sha } }
    const lib = this.d.lib()
    const row = lib.db.prepare('SELECT id, error FROM publishes WHERE site_id = ? AND publish_id = ?').get(siteId, publishId) as { id: number; error: string | null } | undefined
    if (!runs.length) {
      // A newer publish may have replaced this one before it built; that is not a failure.
      return { state: 'unknown', text: 'No website build reported for this commit (a later publish may have replaced it).', url: c.url, commit: c.sha }
    }
    const bad = runs.find((r) => r.status === 'completed' && r.conclusion && !['success', 'neutral', 'skipped'].includes(r.conclusion))
    if (bad) {
      const text = `Website build failed (${bad.name}${bad.title ? `: ${bad.title}` : ''}). The delivery is in the site's repository; the live site still shows the previous version. Open the build log for the reason.`
      if (row) lib.db.prepare('UPDATE publishes SET error = ? WHERE id = ?').run(text, row.id)
      return { state: 'failed', text, url: bad.url || c.url, commit: c.sha }
    }
    if (runs.some((r) => r.status !== 'completed')) return { state: 'building', text: 'The website is building…', url: runs[0].url || c.url, commit: c.sha }
    if (row?.error?.startsWith('Website build failed')) lib.db.prepare('UPDATE publishes SET error = NULL WHERE id = ?').run(row.id)
    return { state: 'ok', text: `Website built (${runs.map((r) => r.name).join(', ')}).`, url: runs[0].url || c.url, commit: c.sha }
  }

  /** For publishes still marked sent or waiting: ask the site whether they went live. */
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
        if (h) this.setState(o.id, 'live', { siteCommit: h.commit ?? null })
        continue
      }
      if ((ledger.history ?? []).some((h) => h.id === o.publish_id)) this.setState(o.id, 'live', { error: null })
      else if (await gh.exists(`reports/${o.publish_id}-refused.md`).catch(() => false)) this.setState(o.id, 'failed', { error: 'The site refused this delivery; see its report.' })
    }
  }

  // ---------------------------------------------------------------- Save to folder

  async saveToFolder(siteId: number, target: string, note = ''): Promise<{ folder: string; publishId: string; message: string }> {
    if (this.running) throw new Error(`A publish is already running (${this.running.publishId}).`)
    const site = this.site(siteId)
    this.running = { siteId, publishId: 'P-…', cancelled: false }
    try {
      const { prepared: p, images } = await this.build(site, note, 'P-…')
      this.running.publishId = p.publishId
      if (site.config.imageStore === 'r2') await this.upload(site, p, images, p.publishId)
      const { files } = deliveryFiles(p, { appVersion: this.d.appVersion, note }, images)
      const folder = path.basename(target).toLowerCase() === p.publishId.toLowerCase() ? target : path.join(target, p.publishId)
      writeDeliveryFolder(folder, files)
      const local = path.join(this.deliveriesDir(site), p.publishId)
      fs.rmSync(local, { recursive: true, force: true })
      writeDeliveryFolder(local, files)
      pruneDeliveries(this.deliveriesDir(site))
      this.record(site, p, 'by_hand', note, folder)
      const message = `${p.publishId} saved to ${folder}. Push it with GitHub Desktop into the site's incoming folder.`
      this.d.emit({ siteId, publishId: p.publishId, step: 'saved', text: message, finished: true })
      return { folder, publishId: p.publishId, message }
    } catch (e) {
      const m = (e as Error).message
      this.d.emit({ siteId, publishId: 'P-…', step: 'failed', text: m, error: m, finished: true })
      throw e
    } finally {
      this.running = null
    }
  }

  // ---------------------------------------------------------------- history, rollback, removal, checking

  history(siteId: number): HistoryRow[] {
    return (this.d.lib().db.prepare('SELECT * FROM publishes WHERE site_id = ? ORDER BY id DESC').all(siteId) as Record<string, unknown>[]).map((r) => ({
      id: r.id as number,
      publishId: r.publish_id as string,
      createdAt: r.created_at as string,
      state: r.state as string,
      counts: JSON.parse((r.counts as string) || '{}'),
      note: r.note as string,
      reportUrl: (r.report_url as string) ?? null,
      error: (r.error as string) ?? null,
      rollbackOf: (r.rollback_of as string) ?? null,
      folder: (r.delivery_folder as string) ?? null,
      commit: (r.commit_sha as string) ?? null,
      hasLog: fs.existsSync(path.join(this.deliveriesDir(this.site(siteId)), 'logs', `${r.publish_id as string}.log`))
    }))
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
    return `The site is rolling back to ${to}. It takes a minute or two; Facets shows the result in the history.`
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
    return { removed, message: `${plural(removed, 'image file')} deleted from the image store. Publish again so the site's pages stop referring to them.` }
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
}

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

/** 0.10.3: what the next publish would do with a waiting job: '' = it goes; otherwise why it is held. */
function readiness(j: Job, p: Prepared): string {
  if (j.kind === 'remove') return ''
  const b = p.content.blockedSeries.find((x) => x.seriesId === j.seriesId && (x.storyId === undefined || x.storyId === j.partId))
  return b ? b.reason : ''
}
