// Feature tags (0.6.0, standard 1.2 §6.8): which photos are used in a long-form Feature written in the site repository.
// The tag does not change how a photo is published; it only tells the site which photos each Feature uses.
import type { Library, Tx } from '../db/library'
import { nowIso } from '../db/library'
import type { Feature } from '@shared/types'
import { slugify } from '@shared/naming'

export function readFeatures(lib: Library): Feature[] {
  const counts = new Map((lib.db.prepare('SELECT feature_id AS f, COUNT(*) AS n FROM photo_features GROUP BY feature_id').all() as { f: number; n: number }[]).map((r) => [r.f, r.n]))
  return (lib.db.prepare('SELECT * FROM features ORDER BY retired, title COLLATE NOCASE').all() as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    slug: r.slug as string,
    title: r.title as string,
    notes: r.notes as string,
    retired: r.retired === 1,
    count: counts.get(r.id as number) ?? 0
  }))
}

export function createFeature(tx: Tx, lib: Library, title: string, slug?: string): number {
  const t = title.trim()
  if (!t) throw new Error('A Feature needs a title.')
  const s = slugify(slug?.trim() || t)
  if (!s) throw new Error('The Feature needs a folder name made of letters or numbers.')
  if (lib.db.prepare('SELECT 1 FROM features WHERE slug = ?').get(s)) throw new Error(`A Feature with the folder name "${s}" already exists.`)
  return tx.insert('features', { slug: s, title: t, notes: '', created_at: nowIso(), retired: 0 })
}

export function updateFeature(tx: Tx, lib: Library, id: number, patch: { title?: string; slug?: string; notes?: string; retired?: boolean }): void {
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw new Error('A Feature needs a title.')
    tx.set('features', id, 'title', patch.title.trim())
  }
  if (patch.slug !== undefined) {
    const s = slugify(patch.slug)
    if (!s) throw new Error('The folder name must contain letters or numbers.')
    if (lib.db.prepare('SELECT 1 FROM features WHERE slug = ? AND id <> ?').get(s, id)) throw new Error(`Another Feature already uses "${s}".`)
    tx.set('features', id, 'slug', s)
  }
  if (patch.notes !== undefined) tx.set('features', id, 'notes', patch.notes)
  if (patch.retired !== undefined) tx.set('features', id, 'retired', patch.retired ? 1 : 0)
}

/** Tag or untag photos; new tags go at the end of the Feature's order. */
export function tagFeature(tx: Tx, lib: Library, featureId: number, ids: number[], on: boolean): number {
  if (!lib.db.prepare('SELECT 1 FROM features WHERE id = ?').get(featureId)) throw new Error('That Feature no longer exists.')
  const get = lib.db.prepare('SELECT id FROM photo_features WHERE photo_id = ? AND feature_id = ?')
  let next = ((lib.db.prepare('SELECT MAX(sort_order) AS m FROM photo_features WHERE feature_id = ?').get(featureId) as { m: number | null }).m ?? 0) + 1
  let n = 0
  for (const pid of ids) {
    const row = get.get(pid, featureId) as { id: number } | undefined
    if (on && !row) { tx.insert('photo_features', { photo_id: pid, feature_id: featureId, sort_order: next++ }); n++ }
    if (!on && row) { tx.delete('photo_features', row.id); n++ }
  }
  return n
}
