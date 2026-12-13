// 0.12: Image Objects (docs/Facets_0.12_IO_Build_1.md §1–§4). An IO is one editorial use of photos on one page: a lead
// image, an inset, a card, a poster, a grid, a sequence, an annotated detail or a small map. Stored in library row ids;
// every change goes through Tx, so it is one undoable step like any other edit.
import crypto from 'crypto'
import type { Library, Tx } from '../db/library'
import { copyChoices, readChoices, setChoice, startSites } from './objectsites'
import { clampBox, cleanMark, cleanOptions, cleanTextBox, ioType, type Box, type ImageObject, type IOData, type IOItem, type IOMark, type IOOwnerKind, type IORef, type IOSlot, type IOType } from '@shared/io-types'

const nowIso = (): string => new Date().toISOString()

interface Row {
  id: number; io_id: string; type: string; owner_kind: string; series_id: number | null; part_id: number | null; site_id: number | null
  slot: string; ord: number; status: string; revision: number; data: string; created_at: string; updated_at: string
}

const EMPTY: IOData = { items: [], text: {}, destination: null, source: null, anchor: null, options: {} }

/** Tidy stored or incoming data: known shapes only, boxes inside the photo. */
export function cleanData(d: Partial<IOData> | null | undefined, type?: string): IOData {
  const box = (b: unknown): Box | undefined => (Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number') ? clampBox(b as Box) : undefined)
  const pt = (p: unknown): [number, number] | undefined => (Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number') ? [Math.max(0, Math.min(1, p[0])), Math.max(0, Math.min(1, p[1]))] : undefined)
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  const items: IOItem[] = (Array.isArray(d?.items) ? d!.items : []).filter((i) => i && typeof i.photo === 'number').map((i) => {
    const o: IOItem = { photo: i.photo }
    const c = box(i.crop); if (c) o.crop = c
    const k = box(i.keep); if (k) o.keep = k
    if (Array.isArray(i.marks) && i.marks.length) {
      // 0.13: five shapes (IO Standard 0.2 §2.2), colour and label-on-photo; coordinates clamped to 0–1.
      const marks = i.marks.map(cleanMark).filter((m): m is IOMark => !!m)
      if (marks.length) o.marks = marks
    }
    for (const f of ['title', 'caption', 'alt'] as const) if (typeof i[f] === 'string' && i[f]!.trim()) o[f] = i[f]
    return o
  })
  const ref = (r: unknown): IORef | null => {
    const x = r as IORef | null
    if (x?.kind === 'story' && typeof x.seriesId === 'number' && typeof x.partId === 'number') return { kind: 'story', seriesId: x.seriesId, partId: x.partId }
    if (x?.kind === 'collection' && typeof x.seriesId === 'number') return { kind: 'collection', seriesId: x.seriesId }
    return null
  }
  const text: Record<string, string> = {}
  for (const [k, v] of Object.entries(d?.text ?? {})) if (typeof v === 'string') text[k] = v
  const options = cleanOptions(d?.options, type)
  const a = d?.anchor
  const anchor = a && typeof a.quote === 'string' ? { quote: a.quote, para: typeof a.para === 'number' ? a.para : 0, side: a.side === 'before' ? ('before' as const) : ('after' as const) } : null
  const out: IOData = { items, text, destination: ref(d?.destination), source: ref(d?.source), anchor, options }
  const tb = cleanTextBox(d?.textBox) // 0.14 (IO Standard 0.3)
  if (tb) out.textBox = tb
  return out
}

const toIO = (r: Row, live: Map<string, number[]>, waiting: Map<string, number[]>, choices: Map<string, Record<number, 'publish' | 'hold' | 'remove'>> = new Map()): ImageObject => {
  let data: IOData = EMPTY
  try { data = cleanData(JSON.parse(r.data), r.type) } catch { /* keep empty */ }
  return {
    id: r.id, ioId: r.io_id, type: r.type as IOType, ownerKind: r.owner_kind as IOOwnerKind, seriesId: r.series_id, partId: r.part_id, siteId: r.site_id,
    slot: r.slot as IOSlot, order: r.ord, status: r.status === 'ready' ? 'ready' : r.status === 'kept' ? 'kept' : 'draft', revision: r.revision, created: r.created_at, updated: r.updated_at,
    siteChoice: choices.get(`io:${r.id}`) ?? {}, live: live.get(r.io_id) ?? [], waiting: waiting.get(r.io_id) ?? [], ...data
  }
}

/** Every IO whose owner still exists (a deleted Story's or Collection's IOs are left out). */
export function readImageObjects(lib: Library): ImageObject[] {
  const rows = lib.db.prepare(`
    SELECT io.* FROM image_objects io
    LEFT JOIN series s ON s.id = io.series_id
    LEFT JOIN series_parts sp ON sp.id = io.part_id
    LEFT JOIN sites st ON st.id = io.site_id
    WHERE (io.owner_kind = 'site' AND st.id IS NOT NULL)
       OR (io.owner_kind = 'collection' AND s.id IS NOT NULL AND COALESCE(s.deleted, 0) = 0)
       OR (io.owner_kind = 'story' AND sp.id IS NOT NULL AND COALESCE(sp.deleted, 0) = 0 AND COALESCE(s.deleted, 0) = 0)
    ORDER BY io.slot, io.ord, io.io_id`).all() as Row[]
  const live = new Map<string, number[]>()
  for (const r of lib.db.prepare("SELECT site_id AS s, public_id AS id FROM published_records WHERE kind = 'io'").all() as { s: number; id: string }[]) live.set(r.id, [...(live.get(r.id) ?? []), r.s])
  const waiting = new Map<string, number[]>()
  for (const r of lib.db.prepare("SELECT site_id AS s, item_key AS k FROM publish_orders WHERE job_id IS NULL AND status NOT IN ('cancelled','sent') AND item_key LIKE 'io:%'").all() as { s: number; k: string }[]) {
    const id = r.k.slice(3)
    waiting.set(id, [...(waiting.get(id) ?? []), r.s])
  }
  const choices = readChoices(lib)
  return rows.map((r) => toIO(r, live, waiting, choices))
}

export function readImageObject(lib: Library, id: number): ImageObject | null {
  return readImageObjects(lib).find((o) => o.id === id) ?? null
}

export interface IOCreate {
  type: IOType
  ownerKind: IOOwnerKind
  seriesId?: number | null
  partId?: number | null
  siteId?: number | null
  slot?: IOSlot
  photos?: number[]
}

/** Defaults when created (build spec §3): covers, headlines and links taken from the owner or the linked Story. */
function defaults(lib: Library, c: IOCreate): IOData {
  const d = ioType(c.type)!
  const data: IOData = { ...EMPTY, items: [], text: {}, options: Object.fromEntries(d.options.filter((o) => !o.style).map((o) => [o.key, String(o.default)])) }
  const coverOf = (ref: IORef | null): number | null => {
    if (!ref) return null
    if (ref.kind === 'story') {
      const r = lib.db.prepare('SELECT cover_photo_id AS c FROM series_parts WHERE id = ?').get(ref.partId) as { c: number | null } | undefined
      if (r?.c) return r.c
      const m = lib.db.prepare('SELECT photo_id AS p FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id LIMIT 1').get(ref.partId) as { p: number } | undefined
      return m?.p ?? null
    }
    const r = lib.db.prepare('SELECT cover_photo_id AS c FROM series WHERE id = ?').get(ref.seriesId) as { c: number | null } | undefined
    return r?.c ?? null
  }
  const nameOf = (ref: IORef): string => {
    if (ref.kind === 'story') { const r = lib.db.prepare('SELECT label FROM series_parts WHERE id = ?').get(ref.partId) as { label: string } | undefined; return r?.label ?? '' }
    return (lib.db.prepare('SELECT title FROM series WHERE id = ?').get(ref.seriesId) as { title: string } | undefined)?.title ?? ''
  }
  const owner: IORef | null = c.ownerKind === 'story' && c.seriesId && c.partId ? { kind: 'story', seriesId: c.seriesId, partId: c.partId } : c.ownerKind === 'collection' && c.seriesId ? { kind: 'collection', seriesId: c.seriesId } : null
  const photos = (c.photos ?? []).slice(0, d.maxPhotos || undefined)
  if (photos.length) data.items = photos.map((photo) => ({ photo }))
  if (c.type === 'story-card') {
    let dest: IORef | null = owner?.kind === 'story' ? owner : null
    if (!dest && c.seriesId) {
      const p = lib.db.prepare('SELECT id FROM series_parts WHERE series_id = ? AND deleted = 0 ORDER BY published DESC, parent_id IS NOT NULL, sort_order, id LIMIT 1').get(c.seriesId) as { id: number } | undefined
      if (p) dest = { kind: 'story', seriesId: c.seriesId, partId: p.id }
    }
    data.destination = dest
    if (dest) {
      data.text.headline = nameOf(dest)
      const cv = coverOf(dest)
      if (!data.items.length && cv) data.items = [{ photo: cv }]
    }
  }
  if (c.type === 'gallery-poster') {
    data.destination = owner
    if (owner) data.text.headline = nameOf(owner)
  }
  if ((c.type === 'full-width' || c.type === 'gallery-poster') && !data.items.length) {
    const cv = coverOf(owner)
    if (cv) data.items = [{ photo: cv }]
  }
  if (c.type === 'gallery-grid' && !data.items.length && owner) data.source = owner
  return data
}

export function createIO(tx: Tx, lib: Library, c: IOCreate): { id: number; ioId: string } {
  const d = ioType(c.type)
  if (!d) throw new Error(`Unknown Image Object type ${c.type}.`)
  if (!d.owners.includes(c.ownerKind)) throw new Error(`A ${d.name} cannot belong to a ${c.ownerKind === 'site' ? 'home page' : c.ownerKind === 'story' ? 'Story' : 'Collection'}.`)
  if (c.ownerKind === 'story' && (!c.seriesId || !c.partId)) throw new Error('Choose a Story first.')
  if (c.ownerKind === 'collection' && !c.seriesId) throw new Error('Choose a Collection first.')
  if (c.ownerKind === 'site' && !c.siteId) throw new Error('Choose a site first.')
  const slot = c.slot && d.slots.includes(c.slot) ? c.slot : d.slots.includes('end') ? 'end' : d.slots[0]
  const where = c.ownerKind === 'site' ? 'owner_kind = ? AND site_id = ?' : c.ownerKind === 'story' ? 'owner_kind = ? AND part_id = ?' : 'owner_kind = ? AND series_id = ?'
  const key = c.ownerKind === 'site' ? c.siteId : c.ownerKind === 'story' ? c.partId : c.seriesId
  const max = (lib.db.prepare(`SELECT MAX(ord) AS m FROM image_objects WHERE ${where} AND slot = ?`).get(c.ownerKind, key, slot) as { m: number | null }).m
  const ioId = `IO-${crypto.randomUUID()}`
  const now = nowIso()
  const id = tx.insert('image_objects', {
    io_id: ioId, type: c.type, owner_kind: c.ownerKind,
    series_id: c.ownerKind === 'site' ? null : c.seriesId ?? null, part_id: c.ownerKind === 'story' ? c.partId ?? null : null, site_id: c.ownerKind === 'site' ? c.siteId ?? null : null,
    slot, ord: max === null ? 0 : max + 1, status: 'draft', revision: 0, data: JSON.stringify(defaults(lib, c)), created_at: now, updated_at: now
  })
  startSites(tx, lib, 'io', id) // 0.14: no sites, or (Settings › Sites) the sites its Collection is allowed on
  return { id, ioId }
}

export interface IOPatch {
  slot?: IOSlot
  order?: number
  data?: Partial<IOData>
}

export function updateIO(tx: Tx, lib: Library, id: number, p: IOPatch): boolean {
  const r = lib.db.prepare('SELECT * FROM image_objects WHERE id = ?').get(id) as Row | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  const d = ioType(r.type)!
  let changed = false
  if (p.slot !== undefined) {
    if (!d.slots.includes(p.slot)) throw new Error(`A ${d.name} cannot go there.`)
    changed = tx.set('image_objects', id, 'slot', p.slot) || changed
  }
  if (p.order !== undefined) changed = tx.set('image_objects', id, 'ord', Math.max(0, Math.round(p.order))) || changed
  if (p.data) {
    let cur: IOData = EMPTY
    try { cur = cleanData(JSON.parse(r.data), r.type) } catch { /* empty */ }
    const next = cleanData({ ...cur, ...p.data }, r.type)
    if (d.maxPhotos && next.items.length > d.maxPhotos) next.items = next.items.slice(0, d.maxPhotos)
    changed = tx.set('image_objects', id, 'data', JSON.stringify(next)) || changed
  }
  if (changed) tx.set('image_objects', id, 'updated_at', nowIso())
  return changed
}

/**
 * Ready = publishable (the revision goes up by one); Draft = never sent (the last published version stays on the site);
 * 0.14: Kept = stays with its Story, sent nowhere. Turning a published one to Kept: `kept` says what happens on its
 * sites: 'remove' (Remove orders) or 'hold' (the published version stays there).
 */
export function setIOStatus(tx: Tx, lib: Library, id: number, status: 'ready' | 'draft' | 'kept', kept: 'remove' | 'hold' = 'hold'): void {
  const r = lib.db.prepare('SELECT status, revision FROM image_objects WHERE id = ?').get(id) as { status: string; revision: number } | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  if (r.status === status) return
  tx.set('image_objects', id, 'status', status)
  if (status === 'ready') tx.set('image_objects', id, 'revision', r.revision + 1)
  tx.set('image_objects', id, 'updated_at', nowIso())
  if (status === 'kept') {
    // Its site choices: the ones holding it get Remove or Hold (as answered); the rest are cleared (sent nowhere).
    const live = new Set((lib.db.prepare("SELECT p.site_id AS s FROM published_records p JOIN image_objects io ON io.io_id = p.public_id WHERE p.kind = 'io' AND io.id = ?").all(id) as { s: number }[]).map((x) => x.s))
    const rows = lib.db.prepare("SELECT site_id AS s FROM object_sites WHERE obj_kind = 'io' AND obj_id = ?").all(id) as { s: number }[]
    for (const s of new Set([...live, ...rows.map((x) => x.s)])) setChoice(tx, lib, 'io', [id], s, live.has(s) ? kept : null)
  }
}

export function duplicateIO(tx: Tx, lib: Library, id: number): { id: number; ioId: string } {
  const r = lib.db.prepare('SELECT * FROM image_objects WHERE id = ?').get(id) as Row | undefined
  if (!r) throw new Error('That Image Object no longer exists.')
  const ioId = `IO-${crypto.randomUUID()}`
  const now = nowIso()
  const nid = tx.insert('image_objects', { io_id: ioId, type: r.type, owner_kind: r.owner_kind, series_id: r.series_id, part_id: r.part_id, site_id: r.site_id, slot: r.slot, ord: r.ord + 1, status: 'draft', revision: 0, data: r.data, created_at: now, updated_at: now })
  copyChoices(tx, lib, 'io', id, nid)
  return { id: nid, ioId }
}

export function deleteIO(tx: Tx, ids: number[], lib?: Library): number {
  let n = 0
  for (const id of ids) {
    if (lib) for (const r of lib.db.prepare("SELECT id FROM object_sites WHERE obj_kind = 'io' AND obj_id = ?").all(id) as { id: number }[]) tx.delete('object_sites', r.id)
    if (tx.delete('image_objects', id)) n++
  }
  return n
}

/** Put IOs in this order (their `ord` = position). */
export function reorderIO(tx: Tx, ids: number[]): void {
  ids.forEach((id, i) => tx.set('image_objects', id, 'ord', i))
}
