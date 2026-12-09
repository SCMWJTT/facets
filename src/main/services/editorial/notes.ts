// The owner's editorial notes on photos (0.8.0): a private brief for writers and "What's in it" (identity entries,
// each optionally with a marked area). Stored in photo_editorial; not content, so editing them does not change a
// photo's modified time and never reaches a website.
import type { Library, Tx } from '../../db/library'
import type { Identity } from '@shared/types'

const STATUSES = new Set(['confirmed', 'probable', 'unknown'])

/** Clean an identity list: names trimmed, status checked, boxes kept inside the picture. [test] */
export function cleanIdentity(list: unknown): Identity[] {
  if (!Array.isArray(list)) return []
  const clamp = (v: number): number => Math.max(0, Math.min(1, Number(v) || 0))
  return list.slice(0, 40).map((x) => {
    const r = (x ?? {}) as Partial<Identity>
    let box: Identity['box'] = null
    if (Array.isArray(r.box) && r.box.length === 4) {
      const [bx, by] = [clamp(r.box[0]), clamp(r.box[1])]
      const bw = Math.min(clamp(r.box[2]), 1 - bx)
      const bh = Math.min(clamp(r.box[3]), 1 - by)
      if (bw > 0.005 && bh > 0.005) box = [bx, by, bw, bh]
    }
    return {
      name: String(r.name ?? '').trim(),
      status: STATUSES.has(r.status as string) ? (r.status as Identity['status']) : 'unknown',
      node: typeof r.node === 'number' ? r.node : null,
      note: String(r.note ?? '').trim(),
      box
    }
  })
}

/** Set the brief (several photos) and/or "What's in it" (usually one photo). Returns how many photos changed. */
export function setPhotoEditorial(tx: Tx, lib: Library, ids: number[], patch: { brief?: string; identity?: unknown }): number {
  let n = 0
  const st = lib.db.prepare('SELECT id, brief, identity FROM photo_editorial WHERE photo_id = ?')
  for (const pid of ids) {
    let row = st.get(pid) as { id: number; brief: string; identity: string } | undefined
    if (!row) {
      const id = tx.insert('photo_editorial', { photo_id: pid, brief: '', identity: '[]' })
      row = { id, brief: '', identity: '[]' }
    }
    let changed = false
    if (patch.brief !== undefined && tx.set('photo_editorial', row.id, 'brief', patch.brief)) changed = true
    if (patch.identity !== undefined && tx.set('photo_editorial', row.id, 'identity', JSON.stringify(cleanIdentity(patch.identity)))) changed = true
    if (changed) { n++; tx.touchedPhotos.add(pid) }
  }
  return n
}

export function readIdentity(lib: Library, pid: number): Identity[] {
  const r = lib.db.prepare('SELECT identity FROM photo_editorial WHERE photo_id = ?').get(pid) as { identity: string } | undefined
  try {
    return r ? cleanIdentity(JSON.parse(r.identity)) : []
  } catch {
    return []
  }
}
