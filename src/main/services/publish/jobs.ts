// The publish job queue (0.10.3). Ticking "Publish this Story" (or a Collection for a site, or unticking either when it
// is live) adds a job. The next publish takes every waiting job: each job then points at that publish (its state is the
// publish's state: sent, live, failed) and keeps the notes about it. A job the publish could not take stays waiting
// with the reason. Jobs are written through the Tx, so Undo of a tick also removes its job.
import type { Library, Tx } from '../../db/library'

export type JobKind = 'story' | 'feature' | 'collection' | 'remove'

export interface Job {
  id: number
  siteId: number
  seriesId: number
  partId: number | null
  kind: JobKind
  label: string
  created: string
  publishRow: number | null
  publishId: string | null
  publishState: string | null // building | uploading | sending | processing | waiting | live | failed …
  publishedAt: string | null
  error: string | null
  notes: string[]
  held: string
}

function labelOf(lib: Library, sid: number, partId: number | null): string {
  const s = lib.db.prepare('SELECT title FROM series WHERE id = ?').get(sid) as { title: string } | undefined
  if (partId === null) return s?.title ?? 'Collection'
  const names: string[] = []
  for (let id: number | null = partId, g = 0; id !== null && g < 10; g++) {
    const r = lib.db.prepare('SELECT label, parent_id FROM series_parts WHERE id = ?').get(id) as { label: string; parent_id: number | null } | undefined
    if (!r) break
    names.unshift(r.label)
    id = r.parent_id
  }
  return `${names.join(' › ')} · ${s?.title ?? ''}`
}

const isLive = (lib: Library, sid: number, siteId: number): boolean =>
  !!lib.db.prepare("SELECT 1 FROM series_sites WHERE series_id = ? AND site_id = ? AND state = 'published'").get(sid, siteId)

/** Add a job for every site the Collection is ticked for (or the one site given). A waiting job for the same item is replaced. */
export function queueJob(tx: Tx, lib: Library, sid: number, partId: number | null, on: boolean, siteId?: number): void {
  const sites = siteId !== undefined ? [siteId] : (lib.db.prepare('SELECT site_id FROM series_sites WHERE series_id = ? AND ticked = 1').all(sid) as { site_id: number }[]).map((r) => r.site_id)
  const kindRow = partId !== null ? (lib.db.prepare('SELECT kind FROM series_parts WHERE id = ?').get(partId) as { kind: string } | undefined) : undefined
  for (const site of sites) {
    // A waiting job for the same item is replaced by this one (ticking twice, or tick then untick, leaves one or none).
    const old = lib.db.prepare(`SELECT id, kind FROM publish_jobs WHERE site_id = ? AND series_id = ? AND part_id ${partId === null ? 'IS NULL' : '= ?'} AND publish_row IS NULL`).all(...(partId === null ? [site, sid] : [site, sid, partId])) as { id: number; kind: string }[]
    for (const o of old) tx.delete('publish_jobs', o.id)
    if (!on && old.some((o) => o.kind !== 'remove') && !isLive(lib, sid, site)) continue // queued and taken back before it went out
    const kind: JobKind = !on ? 'remove' : partId === null ? 'collection' : kindRow?.kind === 'feature' ? 'feature' : 'story'
    if (!on && !isLive(lib, sid, site)) continue // nothing on the site to remove
    tx.insert('publish_jobs', { site_id: site, series_id: sid, part_id: partId, kind, label: labelOf(lib, sid, partId), created: new Date().toISOString(), publish_row: null, notes: '[]', held: '' })
  }
}

export function readJobs(lib: Library, siteId: number, limit = 200): Job[] {
  const rows = lib.db.prepare(`SELECT j.*, p.publish_id, p.state, p.created_at AS pat, p.error FROM publish_jobs j LEFT JOIN publishes p ON p.id = j.publish_row
    WHERE j.site_id = ? ORDER BY (j.publish_row IS NULL) DESC, COALESCE(p.created_at, j.created) DESC, j.id DESC LIMIT ?`).all(siteId, limit) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: r.id as number, siteId: r.site_id as number, seriesId: r.series_id as number, partId: (r.part_id as number) ?? null, kind: r.kind as JobKind, label: r.label as string,
    created: r.created as string, publishRow: (r.publish_row as number) ?? null, publishId: (r.publish_id as string) ?? null, publishState: (r.state as string) ?? null,
    publishedAt: (r.pat as string) ?? null, error: (r.error as string) ?? null, notes: safe(r.notes as string), held: (r.held as string) ?? ''
  }))
}
const safe = (t: string): string[] => { try { const a = JSON.parse(t); return Array.isArray(a) ? a.map(String) : [] } catch { return [] } }

export interface ItemNote { seriesId?: number; storyId?: number; text: string }

/**
 * The publish that just started takes every waiting job of the site (and jobs whose publish failed). A job whose item
 * was held back keeps waiting with the reason; the others point at this publish with the notes about their item.
 */
export function takeJobs(lib: Library, siteId: number, publishRow: number, held: { seriesId: number; storyId?: number; reason: string }[], notes: ItemNote[]): number {
  const waiting = lib.db.prepare(`SELECT j.id, j.series_id, j.part_id, j.kind FROM publish_jobs j LEFT JOIN publishes p ON p.id = j.publish_row
    WHERE j.site_id = ? AND (j.publish_row IS NULL OR p.state = 'failed')`).all(siteId) as { id: number; series_id: number; part_id: number | null; kind: string }[]
  const set = lib.db.prepare('UPDATE publish_jobs SET publish_row = ?, notes = ?, held = ? WHERE id = ?')
  // A note about a whole Collection goes on its Collection job when one is in this publish, else on its Story jobs.
  const colJob = new Set(waiting.filter((j) => j.part_id === null && j.kind !== 'remove').map((j) => j.series_id))
  let n = 0
  lib.db.transaction(() => {
    for (const j of waiting) {
      const mine = (x: { seriesId?: number; storyId?: number }): boolean =>
        x.seriesId === j.series_id && (j.part_id === null ? x.storyId === undefined : x.storyId === j.part_id || (x.storyId === undefined && !colJob.has(j.series_id)))
      const h = j.kind === 'remove' ? undefined : held.find((x) => x.seriesId === j.series_id && (x.storyId === undefined || x.storyId === j.part_id))
      if (h) { set.run(null, '[]', h.reason, j.id); continue }
      set.run(publishRow, JSON.stringify([...new Set(notes.filter(mine).map((x) => x.text))]), '', j.id)
      n++
    }
  })()
  return n
}

/** Take a waiting job off the queue (it does not untick anything). */
export function dropJob(lib: Library, jobId: number): void {
  lib.db.prepare('DELETE FROM publish_jobs WHERE id = ? AND publish_row IS NULL').run(jobId)
}
