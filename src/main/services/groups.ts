// Working groups (0.7.0): flat, temporary containers for sorting photos, stored in the library.
// Each has a code (G1, G2…), a name and a colour from a palette of twelve. Membership is not "content":
// putting a photo in a group does not change its modified time (like photo_sites).
import type { Library, Tx } from '../db/library'
import { GROUP_PALETTE, type WorkingGroup } from '@shared/types'

const nowIso = (): string => new Date().toISOString()

export function readGroups(lib: Library): WorkingGroup[] {
  const rows = lib.db.prepare('SELECT * FROM working_groups ORDER BY sort_order, id').all() as {
    id: number; code: string; name: string; color: number; created_at: string; sort_order: number
  }[]
  const mem = new Map<number, number[]>()
  for (const r of lib.db
    .prepare('SELECT m.group_id AS g, m.photo_id AS p FROM working_group_members m JOIN photos ph ON ph.id = m.photo_id AND ph.retired = 0 ORDER BY m.id')
    .all() as { g: number; p: number }[]) {
    const a = mem.get(r.g) ?? []
    a.push(r.p)
    mem.set(r.g, a)
  }
  return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, color: r.color, createdAt: r.created_at, sortOrder: r.sort_order, ids: mem.get(r.id) ?? [] }))
}

/**
 * The colour for a new group: the lowest palette colour no existing group uses; once all twelve are in use,
 * the least-used colour (lowest first), so colours repeat only past twelve groups. [test]
 */
export function nextGroupColor(used: number[]): number {
  const n = GROUP_PALETTE.length
  const count = new Array<number>(n).fill(0)
  for (const c of used) if (c >= 0 && c < n) count[c]++
  let best = 0
  for (let i = 1; i < n; i++) if (count[i] < count[best]) best = i
  return best
}

function nextCode(lib: Library): string {
  const codes = (lib.db.prepare('SELECT code FROM working_groups').all() as { code: string }[]).map((r) => Number(/^G(\d+)$/.exec(r.code)?.[1] ?? 0))
  return `G${Math.max(0, ...codes) + 1}`
}

export function createGroup(tx: Tx, lib: Library, name: string, ids: number[]): number {
  const code = nextCode(lib)
  const used = (lib.db.prepare('SELECT color FROM working_groups').all() as { color: number }[]).map((r) => r.color)
  const order = (lib.db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM working_groups').get() as { n: number }).n
  const id = tx.insert('working_groups', { code, name: name.trim() || code, color: nextGroupColor(used), created_at: nowIso(), sort_order: order })
  addToGroup(tx, lib, id, ids)
  tx.touchedTables.add('working_groups')
  return id
}

export function addToGroup(tx: Tx, lib: Library, groupId: number, ids: number[]): number {
  const have = new Set((lib.db.prepare('SELECT photo_id FROM working_group_members WHERE group_id = ?').all(groupId) as { photo_id: number }[]).map((r) => r.photo_id))
  let n = 0
  for (const id of ids) {
    if (have.has(id)) continue
    have.add(id)
    tx.insert('working_group_members', { group_id: groupId, photo_id: id })
    n++
  }
  tx.touchedTables.add('working_groups')
  return n
}

export function removeFromGroup(tx: Tx, lib: Library, groupId: number, ids: number[]): number {
  const want = new Set(ids)
  let n = 0
  for (const r of lib.db.prepare('SELECT id, photo_id FROM working_group_members WHERE group_id = ?').all(groupId) as { id: number; photo_id: number }[])
    if (want.has(r.photo_id) && tx.delete('working_group_members', r.id)) n++
  tx.touchedTables.add('working_groups')
  return n
}

export function updateGroup(tx: Tx, groupId: number, patch: { name?: string; color?: number }): void {
  if (patch.name !== undefined) {
    const name = patch.name.trim()
    if (!name) throw new Error('A group needs a name.')
    tx.set('working_groups', groupId, 'name', name)
  }
  if (patch.color !== undefined) {
    if (!Number.isInteger(patch.color) || patch.color < 0 || patch.color >= GROUP_PALETTE.length) throw new Error('Unknown colour.')
    tx.set('working_groups', groupId, 'color', patch.color)
  }
  tx.touchedTables.add('working_groups')
}

/** Delete a group. The photos themselves are not affected. */
export function deleteGroup(tx: Tx, lib: Library, groupId: number): number {
  const rows = lib.db.prepare('SELECT id FROM working_group_members WHERE group_id = ?').all(groupId) as { id: number }[]
  for (const r of rows) tx.delete('working_group_members', r.id)
  tx.delete('working_groups', groupId)
  tx.touchedTables.add('working_groups')
  return rows.length
}

/** A group kept by an earlier version in the window's storage (0.3.0–0.6.x). */
export interface LegacyGroup {
  code: string
  name: string
  ids: number[]
}

/**
 * Copy the groups an earlier version kept per computer into the library (once, on the first open in 0.7). [test]
 * Photos that no longer exist are dropped. Returns the old code → new code map (for the Map's layer settings).
 */
export function importLegacyGroups(tx: Tx, lib: Library, groups: LegacyGroup[]): Record<string, string> {
  const live = new Set((lib.db.prepare('SELECT id FROM photos WHERE retired = 0').all() as { id: number }[]).map((r) => r.id))
  const map: Record<string, string> = {}
  for (const g of groups) {
    if (!g || !Array.isArray(g.ids)) continue
    const id = createGroup(tx, lib, String(g.name || g.code || ''), g.ids.filter((x) => live.has(x)))
    map[g.code] = (lib.db.prepare('SELECT code FROM working_groups WHERE id = ?').get(id) as { code: string }).code
  }
  return map
}
