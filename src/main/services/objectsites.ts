// 0.14 (docs/Facets_0.14_Spec.md §A, §B): each Story and each Image Object chooses its own sites. A Collection's site
// tick (series_sites.ticked) is only permission: "Allowed on". Rows in object_sites: publish | hold | remove; no row =
// not sent. Every change goes through Tx (undo, redo).
import type { Library, Tx } from '../db/library'
import { nowIso } from '../db/library'
import type { SiteChoice } from '@shared/types'

export type ObjKind = 'story' | 'io'

/** Every choice: `story:<id>` / `io:<id>` → site id → state. */
export function readChoices(lib: Library): Map<string, Record<number, SiteChoice>> {
  const out = new Map<string, Record<number, SiteChoice>>()
  for (const r of lib.db.prepare('SELECT obj_kind AS k, obj_id AS o, site_id AS s, state FROM object_sites').all() as { k: string; o: number; s: number; state: SiteChoice }[]) {
    const key = `${r.k}:${r.o}`
    out.set(key, { ...(out.get(key) ?? {}), [r.s]: r.state })
  }
  return out
}

export function choiceOf(lib: Library, kind: ObjKind, id: number, siteId: number): SiteChoice | null {
  const r = lib.db.prepare('SELECT state FROM object_sites WHERE obj_kind = ? AND obj_id = ? AND site_id = ?').get(kind, id, siteId) as { state: SiteChoice } | undefined
  return r?.state ?? null
}

/** Sites the Collection is allowed on (its tick). */
export function allowedSites(lib: Library, seriesId: number): number[] {
  return (lib.db.prepare('SELECT ss.site_id AS s FROM series_sites ss JOIN sites t ON t.id = ss.site_id WHERE ss.series_id = ? AND ss.ticked = 1 AND t.retired = 0 ORDER BY ss.site_id').all(seriesId) as { s: number }[]).map((r) => r.s)
}

const takesIO = (lib: Library, siteId: number): boolean => {
  const r = lib.db.prepare('SELECT config FROM sites WHERE id = ?').get(siteId) as { config: string } | undefined
  try { return !!r && !!JSON.parse(r.config).imageObjects } catch { return false }
}

interface Obj { seriesId: number | null; siteId: number | null; label: string }

function objOf(lib: Library, kind: ObjKind, id: number): Obj {
  if (kind === 'story') {
    const r = lib.db.prepare('SELECT series_id, label FROM series_parts WHERE id = ? AND deleted = 0').get(id) as { series_id: number; label: string } | undefined
    if (!r) throw new Error('That Story no longer exists.')
    return { seriesId: r.series_id, siteId: null, label: r.label }
  }
  const r = lib.db.prepare('SELECT series_id, site_id, owner_kind FROM image_objects WHERE id = ?').get(id) as { series_id: number | null; site_id: number | null; owner_kind: string } | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  return { seriesId: r.owner_kind === 'site' ? null : r.series_id, siteId: r.owner_kind === 'site' ? r.site_id : null, label: 'Image Object' }
}

/** Why this object cannot be set to Publish on this site, or null. */
export function cannotPublish(lib: Library, kind: ObjKind, id: number, siteId: number): string | null {
  const site = lib.db.prepare('SELECT name, retired FROM sites WHERE id = ?').get(siteId) as { name: string; retired: number } | undefined
  if (!site || site.retired) return 'That site is retired.'
  const o = objOf(lib, kind, id)
  if (kind === 'io' && !takesIO(lib, siteId)) return `${site.name} does not take Image Objects (Settings › Sites).`
  if (o.siteId !== null) return o.siteId === siteId ? null : 'A home-page Image Object goes only to its own site.'
  if (o.seriesId === null || !allowedSites(lib, o.seriesId).includes(siteId)) return `Not allowed: allow ${site.name} on the Collection first (Collection tab › Allowed on).`
  return null
}

/** Keep series_parts.published (read by older code) in step: on when the Story is set to Publish on any site. */
function syncPublished(tx: Tx, lib: Library, partId: number): void {
  const any = !!lib.db.prepare("SELECT 1 FROM object_sites WHERE obj_kind = 'story' AND obj_id = ? AND state = 'publish'").get(partId)
  tx.set('series_parts', partId, 'published', any ? 1 : 0)
}

/**
 * Set one site's choice for several objects as one step. `null` clears the choice (not sent). Publish needs permission
 * (throws with the reason when none of the objects can; skips the ones that cannot when some can). Returns how many
 * changed. A Story set to Publish gets its first photo as cover when it has none.
 */
export function setChoice(tx: Tx, lib: Library, kind: ObjKind, ids: number[], siteId: number, state: SiteChoice | null): number {
  const get = lib.db.prepare('SELECT id, state FROM object_sites WHERE obj_kind = ? AND obj_id = ? AND site_id = ?')
  let n = 0
  let refused: string | null = null
  let tried = 0
  for (const id of ids) {
    if (state === 'publish') {
      const why = cannotPublish(lib, kind, id, siteId)
      if (why) { refused = why; continue }
    } else objOf(lib, kind, id)
    tried++
    const row = get.get(kind, id, siteId) as { id: number; state: string } | undefined
    if (state === null) { if (row && tx.delete('object_sites', row.id)) n++ }
    else if (!row) { tx.insert('object_sites', { obj_kind: kind, obj_id: id, site_id: siteId, state, updated_at: nowIso() }); n++ }
    else if (row.state !== state) { tx.set('object_sites', row.id, 'state', state); tx.set('object_sites', row.id, 'updated_at', nowIso()); n++ }
    if (kind === 'story') {
      syncPublished(tx, lib, id)
      if (state === 'publish') coverIfNone(tx, lib, id)
    }
  }
  if (!tried && refused) throw new Error(refused)
  tx.touchedTables.add(kind === 'story' ? 'series_parts' : 'image_objects')
  return n
}

function coverIfNone(tx: Tx, lib: Library, partId: number): void {
  const cov = (lib.db.prepare('SELECT cover_photo_id AS c FROM series_parts WHERE id = ?').get(partId) as { c: number | null }).c
  if (cov !== null) return
  const first = lib.db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id LIMIT 1').get(partId) as { photo_id: number } | undefined
  if (first) tx.set('series_parts', partId, 'cover_photo_id', first.photo_id)
}

/**
 * "Publish on all allowed sites" (the old "Publish this Story" switch, spec §B.3): on = Publish on every site the
 * Collection is allowed on; off = Hold wherever it was set to Publish.
 */
export function publishOnAllowed(tx: Tx, lib: Library, sid: number, partIds: number[], on: boolean): number {
  const sites = allowedSites(lib, sid)
  if (on && !sites.length) throw new Error('Allow the Collection on a website first (Collection tab › Allowed on). A Story is shown on the site inside its Collection.')
  let n = 0
  for (const pid of partIds) {
    if (on) for (const s of sites) n += setChoice(tx, lib, 'story', [pid], s, 'publish')
    else for (const r of lib.db.prepare("SELECT site_id AS s FROM object_sites WHERE obj_kind = 'story' AND obj_id = ? AND state = 'publish'").all(pid) as { s: number }[]) n += setChoice(tx, lib, 'story', [pid], r.s, 'hold')
  }
  return n
}

/** Settings › Sites › New Stories and Image Objects: "none" (default) or "allowed". */
export function newObjectSites(lib: Library): 'none' | 'allowed' {
  const r = lib.db.prepare("SELECT value FROM settings WHERE key = 'newObjectSites'").get() as { value: string } | undefined
  try { return r && JSON.parse(r.value) === 'allowed' ? 'allowed' : 'none' } catch { return 'none' }
}

/** A new Story or Image Object: no sites, or (by the setting) the sites its Collection is allowed on. */
export function startSites(tx: Tx, lib: Library, kind: ObjKind, id: number): void {
  if (newObjectSites(lib) !== 'allowed') return
  const o = objOf(lib, kind, id)
  const sites = o.siteId !== null ? [o.siteId] : o.seriesId !== null ? allowedSites(lib, o.seriesId) : []
  for (const s of sites) if (!cannotPublish(lib, kind, id, s)) setChoice(tx, lib, kind, [id], s, 'publish')
}

/** Copy the choices of one object to another (duplicate). */
export function copyChoices(tx: Tx, lib: Library, kind: ObjKind, from: number, to: number): void {
  for (const r of lib.db.prepare('SELECT site_id AS s, state FROM object_sites WHERE obj_kind = ? AND obj_id = ?').all(kind, from) as { s: number; state: SiteChoice }[]) {
    if (r.state === 'publish' && cannotPublish(lib, kind, to, r.s)) continue
    setChoice(tx, lib, kind, [to], r.s, r.state === 'remove' ? 'hold' : r.state)
  }
}

// ---------------------------------------------------------------- permission withdrawn (spec §A.3)

export interface HeldItem { kind: ObjKind; id: number; label: string; choice: SiteChoice | null }
export interface HeldNotice {
  siteId: number
  seriesId: number
  collection: string // public id
  title: string
  stories: HeldItem[] // on the site, not set to Remove
  ios: HeldItem[]
  key: string // what the notice counts (a "Leave them" is remembered for exactly this)
}

/** The "Leave them" answers, per site (meta `held_ack:<site>` = notice keys). */
function acks(lib: Library, siteId: number): string[] {
  const r = lib.db.prepare('SELECT value FROM meta WHERE key = ?').get(`held_ack:${siteId}`) as { value: string } | undefined
  try { return r ? (JSON.parse(r.value) as string[]) : [] } catch { return [] }
}

export function leaveHeld(lib: Library, siteId: number, key: string): void {
  const a = [...new Set([...acks(lib, siteId), key])].slice(-200)
  lib.db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(`held_ack:${siteId}`, JSON.stringify(a))
}

/**
 * Collections that are no longer allowed on the site but still have Stories or Image Objects on it (held). One notice
 * each, unless the owner answered "Leave them" for exactly what it counts (`all` = include those).
 */
export function heldNotices(lib: Library, siteId: number, pub: { series: Map<string, { title: string; parts: { id: string; name: string }[] }>; imageObjects: Map<string, unknown> }, all = false): HeldNotice[] {
  const out: HeldNotice[] = []
  const done = new Set(all ? [] : acks(lib, siteId))
  const rows = lib.db.prepare('SELECT id, public_id, title FROM series WHERE COALESCE(deleted, 0) = 0').all() as { id: number; public_id: string; title: string }[]
  const ticked = new Set((lib.db.prepare('SELECT series_id AS s FROM series_sites WHERE site_id = ? AND ticked = 1').all(siteId) as { s: number }[]).map((r) => r.s))
  const choice = (kind: ObjKind, id: number): SiteChoice | null => choiceOf(lib, kind, id, siteId)
  const partByNo = lib.db.prepare('SELECT id, label FROM series_parts WHERE series_id = ? AND part_no = ? AND deleted = 0')
  const iosOf = lib.db.prepare("SELECT id, io_id, type FROM image_objects WHERE owner_kind IN ('story','collection') AND series_id = ?")
  for (const s of rows) {
    const P = pub.series.get(s.public_id)
    if (ticked.has(s.id)) continue
    const stories: HeldItem[] = []
    for (const pp of P?.parts ?? []) {
      const r = partByNo.get(s.id, Number(pp.id.slice(1))) as { id: number; label: string } | undefined
      if (!r) continue
      const c = choice('story', r.id)
      if (c !== 'remove') stories.push({ kind: 'story', id: r.id, label: r.label || pp.name, choice: c })
    }
    const ios: HeldItem[] = []
    for (const r of iosOf.all(s.id) as { id: number; io_id: string; type: string }[]) {
      if (!pub.imageObjects.has(r.io_id)) continue
      const c = choice('io', r.id)
      if (c !== 'remove') ios.push({ kind: 'io', id: r.id, label: r.type, choice: c })
    }
    if (!stories.length && !ios.length) continue
    const key = `${s.public_id}:${stories.map((x) => x.id).sort().join(',')}:${ios.map((x) => x.id).sort().join(',')}`
    if (done.has(key)) continue
    out.push({ siteId, seriesId: s.id, collection: s.public_id, title: s.title, stories, ios, key })
  }
  return out
}

// ---------------------------------------------------------------- "Where is it" (spec §B.6)

export interface WhereLine {
  siteId: number
  site: string
  choice: SiteChoice | null
  state: 'on' | 'waiting' | 'held' | 'not-sent' | 'not-allowed' | 'removing'
  text: string // "On site since J-0007", "Waiting in the queue", …
  orderId: number | null
  jobId: number | null
  jobNo: number | null
}
export interface WhereRow { kind: 'collection' | 'story' | 'io'; id: number; label: string; lines: WhereLine[] }

/** For a Collection (with each of its Stories and Image Objects), or one Story, or one Image Object: one line per site. */
export function whereIs(lib: Library, ref: { kind: 'collection' | 'story' | 'io'; id: number }): WhereRow[] {
  const sites = lib.db.prepare('SELECT id, name, config FROM sites WHERE retired = 0 ORDER BY id').all() as { id: number; name: string; config: string }[]
  const ioSite = new Set(sites.filter((x) => { try { return !!JSON.parse(x.config).imageObjects } catch { return false } }).map((x) => x.id))
  const rec = lib.db.prepare('SELECT publish_id FROM published_records WHERE site_id = ? AND kind = ? AND public_id = ?')
  const seriesRec = lib.db.prepare("SELECT record, publish_id FROM published_records WHERE site_id = ? AND kind = 'series' AND public_id = ?")
  const order = lib.db.prepare("SELECT id, action FROM publish_orders WHERE site_id = ? AND item_key = ? AND job_id IS NULL AND status NOT IN ('cancelled','sent') ORDER BY id DESC LIMIT 1")
  const jobOf = lib.db.prepare('SELECT id, job_no FROM publishes WHERE site_id = ? AND publish_id = ?')
  const jobLabel = (n: number | null): string => (n ? `J-${String(n).padStart(4, '0')}` : '')
  const choices = readChoices(lib)
  const line = (siteId: number, name: string, itemKey: string, onSite: string | null, choice: SiteChoice | null, allowed: boolean): WhereLine => {
    const o = order.get(siteId, itemKey) as { id: number; action: string } | undefined
    const job = onSite ? (jobOf.get(siteId, onSite) as { id: number; job_no: number | null } | undefined) : undefined
    const base = { siteId, site: name, choice, orderId: o?.id ?? null, jobId: job?.id ?? null, jobNo: job?.job_no ?? null }
    if (o) return { ...base, state: o.action === 'remove' ? 'removing' : 'waiting', text: o.action === 'remove' ? 'Waiting in the queue to be removed' : 'Waiting in the queue' }
    if (onSite) {
      const since = job?.job_no ? ` since ${jobLabel(job.job_no)}` : ''
      if (choice === 'publish' && allowed) return { ...base, state: 'on', text: `On site${since}` }
      return { ...base, state: 'held', text: `Held (on site${since}; nothing new is sent${allowed ? '' : ', the Collection is not allowed there'})` }
    }
    if (!allowed) return { ...base, state: 'not-allowed', text: 'Not allowed' }
    return { ...base, state: 'not-sent', text: 'Not sent' }
  }
  const out: WhereRow[] = []
  const storyRows = (sid: number, only?: number): void => {
    const s = lib.db.prepare('SELECT public_id, title FROM series WHERE id = ?').get(sid) as { public_id: string; title: string } | undefined
    if (!s) return
    const allowed = new Set(allowedSites(lib, sid))
    if (only === undefined) {
      out.push({ kind: 'collection', id: sid, label: s.title, lines: sites.map((t) => {
        const r = seriesRec.get(t.id, s.public_id) as { publish_id: string } | undefined
        return line(t.id, t.name, `series:${s.public_id}`, r?.publish_id ?? null, allowed.has(t.id) ? 'publish' : null, allowed.has(t.id))
      }) })
    }
    const parts = lib.db.prepare(`SELECT id, part_no, label FROM series_parts WHERE series_id = ? AND deleted = 0 ${only !== undefined ? 'AND id = ?' : ''} ORDER BY parent_id IS NOT NULL, sort_order, id`).all(...(only !== undefined ? [sid, only] : [sid])) as { id: number; part_no: number; label: string }[]
    for (const p of parts) {
      out.push({ kind: 'story', id: p.id, label: p.label, lines: sites.map((t) => {
        const r = seriesRec.get(t.id, s.public_id) as { record: string; publish_id: string } | undefined
        let on: string | null = null
        try { if (r && (JSON.parse(r.record) as { parts?: { id: string }[] }).parts?.some((x) => x.id === `p${p.part_no}`)) on = r.publish_id } catch { /* unreadable */ }
        return line(t.id, t.name, `story:${s.public_id}/p${p.part_no}`, on, (choices.get(`story:${p.id}`) ?? {})[t.id] ?? null, allowed.has(t.id))
      }) })
    }
    if (only === undefined) for (const io of lib.db.prepare("SELECT id FROM image_objects WHERE series_id = ? AND owner_kind IN ('story','collection') ORDER BY part_id, slot, ord").all(sid) as { id: number }[]) ioRow(io.id)
    else for (const io of lib.db.prepare("SELECT id FROM image_objects WHERE owner_kind = 'story' AND part_id = ? ORDER BY slot, ord").all(only) as { id: number }[]) ioRow(io.id)
  }
  const ioRow = (id: number): void => {
    const io = lib.db.prepare('SELECT io_id, type, owner_kind, series_id, site_id, status FROM image_objects WHERE id = ?').get(id) as { io_id: string; type: string; owner_kind: string; series_id: number | null; site_id: number | null; status: string } | undefined
    if (!io) return
    const allowed = new Set(io.owner_kind === 'site' ? [io.site_id!] : io.series_id !== null ? allowedSites(lib, io.series_id) : [])
    out.push({ kind: 'io', id, label: `${io.type}${io.status === 'kept' ? ' (Kept)' : io.status === 'draft' ? ' (Draft)' : ''}`, lines: sites.map((t) => {
      const r = rec.get(t.id, 'io', io.io_id) as { publish_id: string } | undefined
      return line(t.id, t.name, `io:${io.io_id}`, r?.publish_id ?? null, (choices.get(`io:${id}`) ?? {})[t.id] ?? null, allowed.has(t.id) && ioSite.has(t.id))
    }) })
  }
  if (ref.kind === 'collection') storyRows(ref.id)
  else if (ref.kind === 'story') { const r = lib.db.prepare('SELECT series_id FROM series_parts WHERE id = ?').get(ref.id) as { series_id: number } | undefined; if (r) storyRows(r.series_id, ref.id) }
  else ioRow(ref.id)
  return out
}
