import Database from 'better-sqlite3'
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { MIGRATIONS, SCHEMA_VERSION } from './schema'
import { suggestShortName } from '@shared/shortname'
import type { Settings } from '@shared/types'

export const DEFAULT_SETTINGS: Settings = {
  creator: '',
  copyright: '',
  licence: 'All rights reserved',
  credit: '',
  rawKeyPattern: '',
  keywordRoots: {
    Subject: 'subject',
    Activity: 'activity',
    Event: 'event',
    People: 'people',
    Theme: 'theme',
    Place: 'place',
    Location: 'location',
    Gallery: 'subject',
    Stories: 'story',
    Fieldcraft: 'technique'
  },
  unmappedRootsTo: 'subject',
  seedLocationFromIptc: true,
  nameTemplate: '{date:YYYY-MM-DD}-{shoot}-{code}-{number}',
  defaultTimeZone: '-04:00',
  suggestDistanceM: 2000,
  editorialFolder: '',
  newObjectSites: 'none',
  houseStyle: { language: 'en-GB', tone: 'Plain and knowledgeable, like a local writing for visitors', avoid: 'stunning, breathtaking, nestled, vibrant', lengths: '', example: '' },
  tiles: {
    street: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '© OpenStreetMap contributors'
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Imagery © Esri'
    }
  },
  mapCenter: { lat: 10.5, lon: -61.3, zoom: 9 }
}

export const nowIso = (): string => new Date().toISOString()

/**
 * Format 5 (0.7.0): convert the old numbered parts into the Part tree. Runs once, inside the upgrade transaction.
 * - A Series with only part 1 and no label: every member is "Not in a part" (no Part is made).
 * - Otherwise each part becomes a top-level Part named by its label (or "Part n"), in part-number order,
 *   keeping its cover and notes; members are copied into series_part_members in Series order.
 * series_members.part_no stays in the table untouched.
 */
export function migratePartsV5(db: Database.Database): void {
  const series = db.prepare('SELECT id FROM series').all() as { id: number }[]
  const partRows = db.prepare('SELECT id, part_no, label FROM series_parts WHERE series_id = ? ORDER BY part_no')
  const members = db.prepare('SELECT photo_id, part_no FROM series_members WHERE series_id = ? ORDER BY position, id')
  const insPart = db.prepare("INSERT INTO series_parts (series_id, part_no, label, cover_photo_id, notes) VALUES (?, ?, '', NULL, '')")
  const upPart = db.prepare('UPDATE series_parts SET label = ?, sort_order = ?, parent_id = NULL, deleted = 0 WHERE id = ?')
  const delPart = db.prepare('UPDATE series_parts SET deleted = 1 WHERE id = ?')
  const insMember = db.prepare('INSERT OR IGNORE INTO series_part_members (part_id, photo_id, sort_order) VALUES (?, ?, ?)')
  for (const { id: sid } of series) {
    const defined = partRows.all(sid) as { id: number; part_no: number; label: string }[]
    const mem = members.all(sid) as { photo_id: number; part_no: number }[]
    const nos = [...new Set([...defined.map((d) => d.part_no), ...mem.map((m) => m.part_no ?? 1)])].sort((a, b) => a - b)
    const label1 = defined.find((d) => d.part_no === 1)?.label.trim() ?? ''
    if (nos.every((n) => n === 1) && !label1) {
      for (const d of defined) delPart.run(d.id)
      continue
    }
    nos.forEach((no, i) => {
      let row = defined.find((d) => d.part_no === no)
      const rid = row ? row.id : Number(insPart.run(sid, no).lastInsertRowid)
      upPart.run(row?.label.trim() || `Part ${no}`, i + 1, rid)
      let k = 0
      for (const m of mem) if ((m.part_no ?? 1) === no) insMember.run(rid, m.photo_id, ++k)
      row = undefined
    })
  }
}

/** What the format 7 upgrade changed, kept in meta `v7_report` and shown once (and under Publish › Warnings). */
export interface V7Report {
  at: string
  storiesMade: { collection: string; story: string; photos: number }[]
  coversChanged: { collection: string; title: string }[]
  storyCovers: number
  features: { slug: string; title: string; collection: string | null; story: string | null; listed: string[]; note: string }[]
}

/** Lower-case words joined by hyphens (same rule as @shared/naming slugify, kept here so the migration stands alone). */
function slugV7(t: string): string {
  return t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
}

/**
 * Format 7 (0.9.0): Series become Collections and Parts become Stories with their own identity. Runs once inside the
 * upgrade transaction; adds rows and fills new columns only. (Facets_0.9_Spec.md §3.4, §5.3.)
 * - A Collection is "published" when it is ticked for, or live on, any website. Its Stories start published; others not.
 * - A published Collection with photos in no Story gets one Story named after it holding those photos, published.
 * - Ordinary Stories get a slug from their name (unique among siblings); Feature slugs are kept.
 * - Key photos become role "key". A published Story without a cover gets its first photo. A Collection whose cover is
 *   in none of its published Stories gets the first photo of its first published Story (reported).
 * - Feature tags: merged into the Feature Story of the same slug, or a new unpublished Feature Story in the Collection
 *   holding most of the tag's photos. Photos found only in other Collections are listed for the owner. Tags stay.
 */
/**
 * Format 8 (0.10.0): every Story and Collection starts Growing; Seed when it has no photos; Mature when it is live
 * on a website (spec §4.7). The Story's summary and narrative stay where they are (they are its General texts). [test]
 */
export function migrateV8(db: Database.Database): void {
  const live = new Set((db.prepare("SELECT series_id AS s FROM series_sites WHERE state = 'published'").all() as { s: number }[]).map((r) => r.s))
  const parts = db.prepare('SELECT id, series_id, parent_id, published FROM series_parts WHERE deleted = 0').all() as { id: number; series_id: number; parent_id: number | null; published: number }[]
  const own = new Map<number, number>()
  for (const r of db.prepare('SELECT part_id AS p, COUNT(*) AS n FROM series_part_members GROUP BY part_id').all() as { p: number; n: number }[]) own.set(r.p, r.n)
  const kids = new Map<number, number[]>()
  for (const p of parts) if (p.parent_id !== null) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p.id])
  const count = (id: number, depth = 0): number => (own.get(id) ?? 0) + (depth > 10 ? 0 : (kids.get(id) ?? []).reduce((a, k) => a + count(k, depth + 1), 0))
  const upP = db.prepare('UPDATE series_parts SET stage = ? WHERE id = ?')
  for (const p of parts) upP.run(count(p.id) === 0 ? 'seed' : live.has(p.series_id) && p.published ? 'mature' : 'growing', p.id)
  const upS = db.prepare('UPDATE series SET stage = ? WHERE id = ?')
  for (const s of db.prepare('SELECT s.id, (SELECT COUNT(*) FROM series_members m WHERE m.series_id = s.id) AS n FROM series s').all() as { id: number; n: number }[])
    upS.run(s.n === 0 ? 'seed' : live.has(s.id) ? 'mature' : 'growing', s.id)
}

/** What the format 12 upgrade (0.14) set, kept in meta `v12_report`, shown once and under Publish › Warnings. */
export interface V12Report {
  at: string
  stories: { site: string; story: string; state: 'publish' | 'hold' | 'remove' }[]
  ios: { site: string; io: string; state: 'publish' | 'hold' }[]
  cancelled: { site: string; label: string }[]
}

export const V12_CANCEL_NOTE = 'Not removed: from 0.14 a Collection tick is permission only. Choose Remove on the Story if you want it off this site.'

/**
 * Format 12 (0.14, spec §B.2): every Story and Image Object gets its own site choices from what was ticked and what is
 * live. Stories: published + Collection ticked → publish; live where the Collection is no longer ticked → hold (the
 * owner's Mot Mot on Fotografia); live, not published, Collection ticked → remove (the order the owner already had).
 * Ready Image Objects → publish on sites that take them and allow their Collection (home-page ones: their own site);
 * live ones elsewhere → hold. Waiting Remove orders that came from unticking a Collection are cancelled. [test]
 */
export function migrateV12(db: Database.Database): V12Report {
  const rep: V12Report = { at: nowIso(), stories: [], ios: [], cancelled: [] }
  const now = rep.at
  const sites = db.prepare('SELECT id, name, config, retired FROM sites').all() as { id: number; name: string; config: string; retired: number }[]
  const siteName = new Map(sites.map((x) => [x.id, x.name]))
  const takesIO = new Set(sites.filter((x) => { try { return !!JSON.parse(x.config).imageObjects } catch { return false } }).map((x) => x.id))
  const allowed = new Set((db.prepare('SELECT series_id AS s, site_id AS t FROM series_sites WHERE ticked = 1').all() as { s: number; t: number }[]).map((r) => `${r.s}:${r.t}`))
  // What each site holds (the last records Facets published).
  const liveStory = new Set<string>() // `${siteId}:${SER-…}/p3`
  const liveSeries = new Set<string>()
  for (const r of db.prepare("SELECT site_id AS t, public_id AS id, record FROM published_records WHERE kind = 'series'").all() as { t: number; id: string; record: string }[]) {
    liveSeries.add(`${r.t}:${r.id}`)
    try { for (const p of (JSON.parse(r.record) as { parts?: { id: string }[] }).parts ?? []) liveStory.add(`${r.t}:${r.id}/${p.id}`) } catch { /* unreadable record */ }
  }
  const liveIO = new Set((db.prepare("SELECT site_id AS t, public_id AS id FROM published_records WHERE kind = 'io'").all() as { t: number; id: string }[]).map((r) => `${r.t}:${r.id}`))
  const ins = db.prepare('INSERT OR IGNORE INTO object_sites (obj_kind, obj_id, site_id, state, updated_at) VALUES (?,?,?,?,?)')
  const parts = db.prepare('SELECT sp.id, sp.series_id, sp.part_no, sp.published, sp.label, s.public_id, s.title FROM series_parts sp JOIN series s ON s.id = sp.series_id WHERE sp.deleted = 0 AND COALESCE(s.deleted, 0) = 0').all() as { id: number; series_id: number; part_no: number; published: number; label: string; public_id: string; title: string }[]
  for (const p of parts) {
    for (const st of sites) {
      const ok = allowed.has(`${p.series_id}:${st.id}`)
      const live = liveStory.has(`${st.id}:${p.public_id}/p${p.part_no}`)
      const state = ok && p.published ? 'publish' : live && !ok ? 'hold' : live && ok && !p.published ? 'remove' : null
      if (!state) continue
      ins.run('story', p.id, st.id, state, now)
      rep.stories.push({ site: st.name, story: `${p.label} · ${p.title}`, state })
    }
  }
  const ios = db.prepare('SELECT io.id, io.io_id, io.type, io.owner_kind, io.series_id, io.site_id, io.status FROM image_objects io').all() as { id: number; io_id: string; type: string; owner_kind: string; series_id: number | null; site_id: number | null; status: string }[]
  for (const o of ios) {
    for (const st of sites) {
      const ok = o.owner_kind === 'site' ? o.site_id === st.id : o.series_id !== null && allowed.has(`${o.series_id}:${st.id}`)
      const live = liveIO.has(`${st.id}:${o.io_id}`)
      const state = o.status === 'ready' && ok && takesIO.has(st.id) ? 'publish' : live ? 'hold' : null
      if (!state) continue
      ins.run('io', o.id, st.id, state, now)
      rep.ios.push({ site: st.name, io: `${o.type} ${o.io_id.slice(0, 11)}…`, state })
    }
  }
  // Waiting Remove orders that came from unticking a Collection (not the owner's own Remove or Withdraw): cancelled.
  const orders = db.prepare("SELECT o.id, o.site_id, o.label, o.series_id FROM publish_orders o LEFT JOIN series s ON s.id = o.series_id WHERE o.job_id IS NULL AND o.status NOT IN ('cancelled','sent') AND o.action = 'remove' AND o.source = 'collection' AND o.kind = 'collection' AND o.urgent = 0 AND s.id IS NOT NULL AND COALESCE(s.deleted, 0) = 0 AND s.privacy = 'public'").all() as { id: number; site_id: number; label: string }[]
  const cancel = db.prepare("UPDATE publish_orders SET status = 'cancelled', result = ?, updated = ? WHERE id = ?")
  for (const o of orders) { cancel.run(V12_CANCEL_NOTE, now, o.id); rep.cancelled.push({ site: siteName.get(o.site_id) ?? `site ${o.site_id}`, label: o.label }) }
  void liveSeries
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('v12_report', ?)").run(JSON.stringify(rep))
  return rep
}

/** The format 12 upgrade report, or null. */
export function readV12Report(lib: { db: Database.Database }): V12Report | null {
  const r = lib.db.prepare("SELECT value FROM meta WHERE key = 'v12_report'").get() as { value: string } | undefined
  if (!r) return null
  try { return JSON.parse(r.value) as V12Report } catch { return null }
}

export function migrateV7(db: Database.Database): V7Report {
  const rep: V7Report = { at: nowIso(), storiesMade: [], coversChanged: [], storyCovers: 0, features: [] }
  const series = db.prepare('SELECT id, public_id, title, cover_photo_id FROM series WHERE deleted = 0').all() as { id: number; public_id: string; title: string; cover_photo_id: number | null }[]
  const publishedSet = new Set((db.prepare("SELECT DISTINCT series_id AS s FROM series_sites WHERE ticked = 1 OR state = 'published'").all() as { s: number }[]).map((r) => r.s))
  const partsOf = db.prepare('SELECT id, parent_id, sort_order, part_no, label, kind, slug, cover_photo_id FROM series_parts WHERE series_id = ? AND deleted = 0 ORDER BY sort_order, part_no')
  const membersOf = db.prepare('SELECT photo_id FROM series_members WHERE series_id = ? ORDER BY position, id')
  const ownOf = db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id')
  const setSlug = db.prepare('UPDATE series_parts SET slug = ? WHERE id = ?')
  const setPub = db.prepare('UPDATE series_parts SET published = ? WHERE id = ?')
  const setCover = db.prepare('UPDATE series_parts SET cover_photo_id = ? WHERE id = ?')
  const insPart = db.prepare("INSERT INTO series_parts (series_id, part_no, label, cover_photo_id, notes, parent_id, sort_order, kind, slug, published) VALUES (?, ?, ?, ?, '', NULL, ?, ?, ?, ?)")
  const insMember = db.prepare('INSERT OR IGNORE INTO series_part_members (part_id, photo_id, sort_order) VALUES (?, ?, ?)')
  const nextNo = (sid: number): number => Math.max(1, (db.prepare('SELECT COALESCE(MAX(part_no), 1) AS n FROM series_parts WHERE series_id = ?').get(sid) as { n: number }).n) + 1
  const featureSlugs = new Set((db.prepare("SELECT slug FROM series_parts WHERE kind = 'feature' AND deleted = 0").all() as { slug: string }[]).map((r) => r.slug))
  type P = { id: number; parent_id: number | null; sort_order: number; part_no: number; label: string; kind: string; slug: string; cover_photo_id: number | null }

  // Key photos become role "key" (all Stories).
  db.exec("INSERT OR IGNORE INTO story_photo_roles (story_id, photo_id, role, feature_note) SELECT pm.part_id, pm.photo_id, 'key', '' FROM series_part_members pm JOIN series_parts sp ON sp.id = pm.part_id WHERE pm.is_key = 1 AND sp.deleted = 0")

  for (const s of series) {
    const published = publishedSet.has(s.id)
    let parts = partsOf.all(s.id) as P[]
    // Slugs: ordinary Stories from their name, unique among siblings.
    const used = new Map<number | null, Set<string>>()
    for (const p of parts) {
      const sib = used.get(p.parent_id) ?? new Set<string>()
      used.set(p.parent_id, sib)
      if (p.kind === 'feature' && p.slug) { sib.add(p.slug); continue }
      const base = slugV7(p.label) || `story-${p.part_no}`
      let slug = base
      for (let i = 2; sib.has(slug); i++) slug = `${base}-${i}`
      sib.add(slug)
      setSlug.run(slug, p.id)
    }
    for (const p of parts) setPub.run(published ? 1 : 0, p.id)
    if (!published) continue
    // Photos in no Story of a published Collection: one Story made for them.
    const inPart = new Set<number>()
    for (const p of parts) for (const r of ownOf.all(p.id) as { photo_id: number }[]) inPart.add(r.photo_id)
    const loose = (membersOf.all(s.id) as { photo_id: number }[]).map((r) => r.photo_id).filter((id) => !inPart.has(id))
    if (loose.length) {
      const top = used.get(null) ?? new Set<string>()
      const base = slugV7(s.title) || 'photos'
      let slug = base
      for (let i = 2; top.has(slug); i++) slug = `${base}-${i}`
      top.add(slug)
      const order = Math.max(0, ...parts.filter((p) => p.parent_id === null).map((p) => p.sort_order)) + 1
      const cover = s.cover_photo_id !== null && loose.includes(s.cover_photo_id) ? s.cover_photo_id : loose[0]
      const pid = Number(insPart.run(s.id, nextNo(s.id), s.title, cover, order, 'part', slug, 1).lastInsertRowid)
      loose.forEach((ph, i) => insMember.run(pid, ph, i + 1))
      rep.storiesMade.push({ collection: s.public_id, story: s.title, photos: loose.length })
      parts = partsOf.all(s.id) as P[]
    }
    // Story covers: a published Story needs one from its own photos (or its sub-Stories').
    const kids = new Map<number, number[]>()
    for (const p of parts) if (p.parent_id !== null) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p.id])
    const branch = (id: number): number[] => {
      const out = (ownOf.all(id) as { photo_id: number }[]).map((r) => r.photo_id)
      for (const k of kids.get(id) ?? []) for (const x of branch(k)) if (!out.includes(x)) out.push(x)
      return out
    }
    // Depth-first order of the tree (first published Story = first in that order with photos).
    const ordered: P[] = []
    const walk = (parent: number | null): void => { for (const p of parts.filter((x) => x.parent_id === parent).sort((a, b) => a.sort_order - b.sort_order || a.part_no - b.part_no)) { ordered.push(p); walk(p.id) } }
    walk(null)
    const all = new Set<number>()
    let firstPhoto: number | null = null
    for (const p of ordered) {
      const b = branch(p.id)
      b.forEach((x) => all.add(x))
      if (b.length && firstPhoto === null) firstPhoto = b[0]
      if (b.length && (p.cover_photo_id === null || !b.includes(p.cover_photo_id))) { setCover.run(b[0], p.id); rep.storyCovers++ }
    }
    if (firstPhoto !== null && (s.cover_photo_id === null || !all.has(s.cover_photo_id))) {
      db.prepare('UPDATE series SET cover_photo_id = ? WHERE id = ?').run(firstPhoto, s.id)
      rep.coversChanged.push({ collection: s.public_id, title: s.title })
    }
  }

  // Old Feature tags (spec §5.3).
  const tags = db.prepare('SELECT id, slug, title FROM features WHERE retired = 0 ORDER BY slug').all() as { id: number; slug: string; title: string }[]
  const tagPhotos = db.prepare('SELECT photo_id FROM photo_features WHERE feature_id = ? ORDER BY sort_order, id')
  const pubOf = db.prepare('SELECT COALESCE(public_id, raw_key) AS n FROM photos WHERE id = ?')
  const seriesOfPhotos = (ids: number[]): { id: number; public_id: string; n: number }[] =>
    ids.length
      ? (db.prepare(`SELECT s.id, s.public_id, COUNT(*) AS n FROM series_members m JOIN series s ON s.id = m.series_id AND s.deleted = 0 WHERE m.photo_id IN (${ids.join(',')}) GROUP BY s.id ORDER BY n DESC, s.public_id`).all() as { id: number; public_id: string; n: number }[])
      : []
  for (const t of tags) {
    const photos = (tagPhotos.all(t.id) as { photo_id: number }[]).map((r) => r.photo_id)
    const existing = db.prepare("SELECT sp.id, sp.series_id, s.public_id FROM series_parts sp JOIN series s ON s.id = sp.series_id AND s.deleted = 0 WHERE sp.kind = 'feature' AND sp.slug = ? AND sp.deleted = 0").get(t.slug) as { id: number; series_id: number; public_id: string } | undefined
    let target: { story: number; sid: number; pub: string } | null = existing ? { story: existing.id, sid: existing.series_id, pub: existing.public_id } : null
    let note = existing ? 'Merged into the Feature Story of the same name' : ''
    if (!target) {
      const best = seriesOfPhotos(photos)[0]
      if (!best) { rep.features.push({ slug: t.slug, title: t.title, collection: null, story: null, listed: photos.map((id) => (pubOf.get(id) as { n: string } | undefined)?.n ?? String(id)), note: 'None of its photos is in a Collection; add them to one, then make the Feature Story' }); continue }
      let slug = t.slug
      for (let i = 2; featureSlugs.has(slug); i++) slug = `${t.slug}-${i}`
      featureSlugs.add(slug)
      const order = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS n FROM series_parts WHERE series_id = ? AND parent_id IS NULL AND deleted = 0').get(best.id) as { n: number }).n + 1
      const id = Number(insPart.run(best.id, nextNo(best.id), t.title, null, order, 'feature', slug, 0).lastInsertRowid)
      target = { story: id, sid: best.id, pub: best.public_id }
      note = 'Made as an unpublished Feature Story'
    }
    const inCol = new Set((membersOf.all(target.sid) as { photo_id: number }[]).map((r) => r.photo_id))
    let pos = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS n FROM series_part_members WHERE part_id = ?').get(target.story) as { n: number }).n
    const listed: string[] = []
    for (const ph of photos) {
      if (inCol.has(ph)) insMember.run(target.story, ph, ++pos)
      else listed.push((pubOf.get(ph) as { n: string } | undefined)?.n ?? String(ph))
    }
    const cov = db.prepare('SELECT cover_photo_id AS c FROM series_parts WHERE id = ?').get(target.story) as { c: number | null }
    if (cov.c === null) { const first = db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id LIMIT 1').get(target.story) as { photo_id: number } | undefined; if (first) setCover.run(first.photo_id, target.story) }
    rep.features.push({ slug: t.slug, title: t.title, collection: target.pub, story: t.title, listed, note })
  }
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('v7_report', ?)").run(JSON.stringify(rep))
  return rep
}

/** The format 7 upgrade report, or null when the library was never upgraded from an older format. */
export function readV7Report(lib: { db: Database.Database }): V7Report | null {
  const r = lib.db.prepare("SELECT value FROM meta WHERE key = 'v7_report'").get() as { value: string } | undefined
  if (!r) return null
  try { return JSON.parse(r.value) as V7Report } catch { return null }
}

const json = (v: unknown): string | null => (v === undefined ? null : JSON.stringify(v))
const unjson = (s: string | null): unknown => (s === null ? null : JSON.parse(s))

/** Tables whose rows carry a photo_id column (used to find which photo a change concerns). */
const PHOTO_LINK_TABLES = new Set(['photo_nodes', 'set_members', 'photo_sites', 'photo_features', 'series_members', 'series_featured', 'series_part_members', 'working_group_members', 'photo_editorial', 'progress', 'story_photo_roles'])

export class LockedError extends Error {}

/**
 * Records every change made inside one user operation so it can be undone and shown in history.
 * All writes to catalogue data go through this class.
 */
/** Link tables whose changes do not count as editing the photo itself (its "modified" time stays put). */
const NOT_CONTENT = new Set(['photo_sites', 'working_group_members', 'photo_editorial', 'story_photo_roles'])

export class Tx {
  touchedPhotos = new Set<number>()
  /** Photos whose content changed (drives "changed since publish"); a subset of touchedPhotos. */
  modifiedPhotos = new Set<number>()
  touchedTables = new Set<string>()
  private stmts = new Map<string, Database.Statement>()
  private insChange: Database.Statement

  constructor(
    public readonly lib: Library,
    public opId: number
  ) {
    this.insChange = lib.db.prepare(
      'INSERT INTO changes (op_id, op, tbl, row_id, photo_id, field, old_value, new_value) VALUES (?,?,?,?,?,?,?,?)'
    )
  }

  private stmt(sql: string): Database.Statement {
    let s = this.stmts.get(sql)
    if (!s) {
      s = this.lib.db.prepare(sql)
      this.stmts.set(sql, s)
    }
    return s
  }

  private note(tbl: string, photoId: number | null): void {
    this.touchedTables.add(tbl)
    if (photoId !== null && photoId !== undefined) {
      this.touchedPhotos.add(photoId)
      if (!NOT_CONTENT.has(tbl)) this.modifiedPhotos.add(photoId)
    }
  }

  /** Set one field on one row. Returns true if the value changed. */
  set(tbl: string, id: number, field: string, value: unknown): boolean {
    const row = this.stmt(`SELECT ${field} AS v FROM ${tbl} WHERE id = ?`).get(id) as { v: unknown } | undefined
    if (!row) return false
    const v = typeof value === 'boolean' ? (value ? 1 : 0) : value === undefined ? null : value
    if (row.v === v) return false
    this.stmt(`UPDATE ${tbl} SET ${field} = ? WHERE id = ?`).run(v, id)
    const photoId = tbl === 'photos' ? id : null
    this.insChange.run(this.opId, 'set', tbl, id, photoId, field, json(row.v), json(v))
    this.note(tbl, photoId)
    return true
  }

  /** Insert a row; returns its id. */
  insert(tbl: string, row: Record<string, unknown>): number {
    const cols = Object.keys(row)
    const vals = cols.map((c) => {
      const v = row[c]
      return typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v
    })
    const info = this.stmt(`INSERT INTO ${tbl} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(
      ...vals
    )
    const id = Number(info.lastInsertRowid)
    const full = this.stmt(`SELECT * FROM ${tbl} WHERE id = ?`).get(id) as Record<string, unknown>
    const photoId = tbl === 'photos' ? id : PHOTO_LINK_TABLES.has(tbl) ? (full.photo_id as number) : null
    this.insChange.run(this.opId, 'insert', tbl, id, photoId, null, null, json(full))
    this.note(tbl, photoId)
    return id
  }

  /** Delete a row (only used for link rows and never-used records). */
  delete(tbl: string, id: number): boolean {
    const full = this.stmt(`SELECT * FROM ${tbl} WHERE id = ?`).get(id) as Record<string, unknown> | undefined
    if (!full) return false
    this.stmt(`DELETE FROM ${tbl} WHERE id = ?`).run(id)
    const photoId = tbl === 'photos' ? id : PHOTO_LINK_TABLES.has(tbl) ? (full.photo_id as number) : null
    this.insChange.run(this.opId, 'delete', tbl, id, photoId, null, json(full), null)
    this.note(tbl, photoId)
    return true
  }
}

export interface ActionOutcome<T> {
  value: T
  touchedPhotos: Set<number>
  touchedTables: Set<string>
  opId: number | null
}

/** Describes an operation for the persistent Operation History. */
export interface OpOptions {
  bulkCount?: number
  undoable?: boolean
  source?: 'manual' | 'palette' | 'bulk' | 'ai_patch' | 'migration' | 'import' | 'publish' | 'system'
  scope?: string
  params?: Record<string, unknown>
}

export class Library {
  db: Database.Database
  readonly dir: string
  private undoStack: number[] = []
  /** 0.11: called after every action, undo and redo that changed something (the publishing queue follows). */
  onChange: ((o: { touchedTables: Set<string>; source: string }) => void) | null = null
  private redoStack: number[] = []
  private lockPath: string

  private constructor(dir: string, db: Database.Database) {
    this.dir = dir
    this.db = db
    this.lockPath = path.join(dir, 'library.lock')
  }

  get dbPath(): string {
    return path.join(this.dir, 'library.sqlite')
  }

  static create(dir: string): Library {
    if (fs.existsSync(path.join(dir, 'library.sqlite'))) throw new Error('A library already exists in that folder.')
    fs.mkdirSync(dir, { recursive: true })
    return Library.open(dir, true)
  }

  static open(dir: string, creating = false): Library {
    const file = path.join(dir, 'library.sqlite')
    // Facets never writes to a Legend library: refuse before touching anything in the folder.
    if (/\.legendlib$/i.test(dir) || (fs.existsSync(file) && Library.isLegend(file)))
      throw new Error('That folder is a Legend library. Facets never opens or changes Legend libraries; File › Import Legend Library (a later stage) will read one safely.')
    if (!creating && !fs.existsSync(file)) throw new Error('No Facets library found in that folder.')
    for (const sub of ['thumbs', 'backups', 'logs', 'exports']) fs.mkdirSync(path.join(dir, sub), { recursive: true })
    Library.takeLock(dir)
    const db = new Database(file)
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    db.pragma('foreign_keys = OFF')
    db.pragma('cache_size = -64000')
    const lib = new Library(dir, db)
    try {
      lib.migrate()
      if (!creating) lib.dailyBackup()
      lib.purgeDeletedSeries()
    } catch (e) {
      lib.close()
      throw e
    }
    return lib
  }

  /** True when the database file belongs to Legend (read-only check). */
  static isLegend(file: string): boolean {
    let db: Database.Database | null = null
    try {
      db = new Database(file, { readonly: true, fileMustExist: true })
      const r = db.prepare("SELECT value FROM meta WHERE key = 'legend_format'").get()
      return !!r
    } catch {
      return false
    } finally {
      db?.close()
    }
  }

  private static takeLock(dir: string): void {
    const lockPath = path.join(dir, 'library.lock')
    if (fs.existsSync(lockPath)) {
      try {
        const info = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as { pid: number; host: string }
        if (info.host === os.hostname() && info.pid !== process.pid && Library.alive(info.pid)) {
          throw new LockedError('This library is already open in another Facets window.')
        }
      } catch (e) {
        if (e instanceof LockedError) throw e
      }
    }
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, host: os.hostname(), at: nowIso() }))
  }

  private static alive(pid: number): boolean {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  close(): void {
    try {
      this.db.pragma('wal_checkpoint(TRUNCATE)')
    } catch {
      /* ignore */
    }
    this.db.close()
    try {
      fs.unlinkSync(this.lockPath)
    } catch {
      /* ignore */
    }
  }

  get schemaVersion(): number {
    const hasMeta = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'").get()
    if (!hasMeta) return 0
    const r = this.db.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as { value: string } | undefined
    return r ? Number(r.value) : 0
  }

  private migrate(): void {
    const current = this.schemaVersion
    if (current > SCHEMA_VERSION) {
      throw new Error(
        `This library was made by a newer version of Facets (format ${current}). Please update Facets to open it. The library has not been changed.`
      )
    }
    if (current === SCHEMA_VERSION) return
    if (current > 0) this.backup(`before-upgrade-v${current}-to-v${SCHEMA_VERSION}`)
    const run = this.db.transaction(() => {
      for (let v = current; v < SCHEMA_VERSION; v++) this.db.exec(MIGRATIONS[v])
      this.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)").run(String(SCHEMA_VERSION))
      if (current === 0) {
        this.db.prepare("INSERT INTO meta (key, value) VALUES ('created_at', ?)").run(nowIso())
        this.db.prepare("INSERT INTO meta (key, value) VALUES ('format', 'facets-library/1')").run()
        this.db.prepare("INSERT INTO meta (key, value) VALUES ('library_id', ?)").run(crypto.randomUUID())
        this.db.prepare("INSERT INTO meta (key, value) VALUES ('next_series', '1')").run()
      }
      // Give every existing Series a short name (new column in format 2).
      const rows = this.db.prepare("SELECT id, title, short_name FROM series ORDER BY id").all() as { id: number; title: string; short_name: string }[]
      const taken = rows.map((r) => r.short_name).filter(Boolean)
      const up = this.db.prepare('UPDATE series SET short_name = ? WHERE id = ?')
      for (const r of rows) if (!r.short_name) { const n = suggestShortName(r.title, taken); taken.push(n); up.run(n, r.id) }
      // Format 5: existing Series parts become top-level Parts (0.7.0).
      if (current >= 3 && current < 5) migratePartsV5(this.db)
      // Format 7: Collections and Stories (0.9.0).
      if (current > 0 && current < 7) migrateV7(this.db)
      // Format 8: the Living Story Tree (0.10.0): stages.
      if (current > 0 && current < 8) migrateV8(this.db)
      // Format 12: each Story and Image Object chooses its own sites (0.14.0).
      if (current > 0 && current < 12) migrateV12(this.db)
    })
    run()
    this.log(`Library format upgraded from ${current} to ${SCHEMA_VERSION}`)
  }

  /**
   * Series deleted in an earlier session: their links (members, Parts, keywords…) are cleared on open, so undo
   * works only until the library is closed. The Series row stays (deleted, retired) so its ID, title and slugs
   * are kept for the registry and for website redirects; the ID is never reused.
   */
  purgeDeletedSeries(): number {
    const ids = (this.db.prepare('SELECT id FROM series WHERE deleted = 1').all() as { id: number }[]).map((r) => r.id)
    if (!ids.length) return 0
    const list = ids.join(',')
    this.db.transaction(() => {
      this.db.exec(`DELETE FROM series_part_members WHERE part_id IN (SELECT id FROM series_parts WHERE series_id IN (${list}))`)
      for (const t of ['story_nodes', 'story_photo_roles']) this.db.exec(`DELETE FROM ${t} WHERE story_id IN (SELECT id FROM series_parts WHERE series_id IN (${list}))`)
      for (const t of ['series_members', 'series_parts', 'series_featured', 'series_nodes', 'series_places']) this.db.exec(`DELETE FROM ${t} WHERE series_id IN (${list})`)
      this.db.exec(`UPDATE series_registry SET state = 'deleted', retired_at = COALESCE(retired_at, '${nowIso()}') WHERE series_row_id IN (${list})`)
    })()
    return ids.length
  }

  // ---------- backups ----------

  backup(reason: string): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const file = path.join(this.dir, 'backups', `library-${stamp}-${reason}.sqlite`)
    this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`)
    this.pruneBackups(30)
    return file
  }

  private dailyBackup(): void {
    const dir = path.join(this.dir, 'backups')
    const today = new Date().toISOString().slice(0, 10)
    const exists = fs.readdirSync(dir).some((f) => f.startsWith(`library-${today}`))
    if (!exists) this.backup('daily')
  }

  private pruneBackups(keep: number): void {
    const dir = path.join(this.dir, 'backups')
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith('library-') && f.endsWith('.sqlite'))
      .sort()
    while (files.length > keep) {
      const f = files.shift()!
      try {
        fs.unlinkSync(path.join(dir, f))
      } catch {
        /* ignore */
      }
    }
  }

  log(line: string): void {
    const file = path.join(this.dir, 'logs', `facets-${new Date().toISOString().slice(0, 7)}.log`)
    fs.appendFileSync(file, `${nowIso()}  ${line}\n`)
  }

  // ---------- settings ----------

  getSettings(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    const s: Record<string, unknown> = structuredClone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>
    for (const r of rows) s[r.key] = JSON.parse(r.value)
    return s as unknown as Settings
  }

  saveSettings(patch: Partial<Settings>): Settings {
    const up = this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    this.db.transaction(() => {
      for (const [k, v] of Object.entries(patch)) up.run(k, JSON.stringify(v))
    })()
    return this.getSettings()
  }

  // ---------- operations, undo and redo ----------

  get libraryId(): string {
    const r = this.db.prepare("SELECT value FROM meta WHERE key='library_id'").get() as { value: string } | undefined
    return r?.value ?? ''
  }

  /**
   * Run one user action as a single transaction and a single undo step, recorded as one
   * persistent operation. bulkCount: number of photos the action touches; over 500 takes a backup first.
   */
  action<T>(label: string, fn: (tx: Tx) => T, opts: OpOptions = {}): ActionOutcome<T> {
    if ((opts.bulkCount ?? 0) > 500) this.backup('before-bulk')
    const undoable = opts.undoable !== false
    let tx!: Tx
    const run = this.db.transaction(() => {
      const info = this.db
        .prepare('INSERT INTO operations (at, label, source, scope, params) VALUES (?, ?, ?, ?, ?)')
        .run(nowIso(), label, opts.source ?? 'manual', opts.scope ?? '', JSON.stringify(opts.params ?? {}))
      tx = new Tx(this, Number(info.lastInsertRowid))
      const value = fn(tx)
      const changed = (this.db.prepare('SELECT COUNT(*) AS n FROM changes WHERE op_id = ?').get(tx.opId) as {
        n: number
      }).n
      if (changed === 0) {
        this.db.prepare('DELETE FROM operations WHERE id = ?').run(tx.opId)
      } else {
        this.touchModified(tx.modifiedPhotos)
        this.db
          .prepare('UPDATE operations SET targets = ?, result = ? WHERE id = ?')
          .run(
            JSON.stringify([...tx.touchedPhotos]),
            JSON.stringify({ changes: changed, photos: tx.touchedPhotos.size, tables: [...tx.touchedTables] }),
            tx.opId
          )
      }
      return { value, changed }
    })
    const { value, changed } = run()
    if (changed > 0) { try { this.onChange?.({ touchedTables: tx.touchedTables, source: opts.source ?? 'manual' }) } catch { /* never stops an action */ } }
    if (changed > 0 && undoable) {
      this.undoStack.push(tx.opId)
      if (this.undoStack.length > 500) this.undoStack.shift()
      this.redoStack = []
    }
    return {
      value,
      touchedPhotos: tx.touchedPhotos,
      touchedTables: tx.touchedTables,
      opId: changed > 0 ? tx.opId : null
    }
  }

  private touchModified(ids: Set<number>): void {
    if (ids.size === 0) return
    const st = this.db.prepare('UPDATE photos SET modified_at = ? WHERE id = ?')
    const t = nowIso()
    for (const id of ids) st.run(t, id)
  }

  undoLabel(): string | null {
    const id = this.undoStack[this.undoStack.length - 1]
    return id ? this.opLabel(id) : null
  }
  redoLabel(): string | null {
    const id = this.redoStack[this.redoStack.length - 1]
    return id ? this.opLabel(id) : null
  }
  private opLabel(id: number): string | null {
    const r = this.db.prepare('SELECT label FROM operations WHERE id = ?').get(id) as { label: string } | undefined
    return r?.label ?? null
  }

  clearUndo(): void {
    this.undoStack = []
    this.redoStack = []
  }

  undo(): ActionOutcome<string> | null {
    const id = this.undoStack.pop()
    if (!id) return null
    const out = this.replay(id, true)
    this.redoStack.push(id)
    return out
  }

  redo(): ActionOutcome<string> | null {
    const id = this.redoStack.pop()
    if (!id) return null
    const out = this.replay(id, false)
    this.undoStack.push(id)
    return out
  }

  private replay(opId: number, backwards: boolean): ActionOutcome<string> {
    const changes = this.db
      .prepare('SELECT * FROM changes WHERE op_id = ? ORDER BY id ' + (backwards ? 'DESC' : 'ASC'))
      .all(opId) as {
      op: string
      tbl: string
      row_id: number
      photo_id: number | null
      field: string | null
      old_value: string | null
      new_value: string | null
    }[]
    const touchedPhotos = new Set<number>()
    const modifiedPhotos = new Set<number>()
    const touchedTables = new Set<string>()
    const insertRow = (tbl: string, row: Record<string, unknown>): void => {
      const cols = Object.keys(row)
      this.db
        .prepare(`INSERT OR REPLACE INTO ${tbl} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
        .run(...cols.map((c) => row[c]))
    }
    this.db.transaction(() => {
      for (const c of changes) {
        touchedTables.add(c.tbl)
        if (c.photo_id !== null) {
          touchedPhotos.add(c.photo_id)
          if (!NOT_CONTENT.has(c.tbl)) modifiedPhotos.add(c.photo_id)
        }
        if (c.op === 'set') {
          const v = unjson(backwards ? c.old_value : c.new_value)
          this.db.prepare(`UPDATE ${c.tbl} SET ${c.field} = ? WHERE id = ?`).run(v as never, c.row_id)
        } else if ((c.op === 'insert') === backwards) {
          this.db.prepare(`DELETE FROM ${c.tbl} WHERE id = ?`).run(c.row_id)
        } else {
          insertRow(c.tbl, unjson(c.op === 'insert' ? c.new_value : c.old_value) as Record<string, unknown>)
        }
      }
      this.db.prepare('UPDATE operations SET undone = ? WHERE id = ?').run(backwards ? 1 : 0, opId)
      this.touchModified(modifiedPhotos)
    })()
    const label = this.opLabel(opId) ?? ''
    try { this.onChange?.({ touchedTables, source: backwards ? 'undo' : 'redo' }) } catch { /* ignore */ }
    return { value: label, touchedPhotos, touchedTables, opId }
  }
}
