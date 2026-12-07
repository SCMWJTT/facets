// Pure helpers for the editing table: column definitions, Excel clipboard parsing and the paste plan.
// No interface code here, so it can be tested on its own.
import type { EditableField, PhotoRow } from '@shared/types'
import { LOCATION_STATES } from '@shared/types'
import { seriesLabel } from '@shared/shortname'
import type { Ctx } from './logic'

export type Kind = 'text' | 'long' | 'number' | 'rating' | 'yesno'

export interface Field {
  label: string
  w: number
  edit?: EditableField
  kind?: Kind
  get: (p: PhotoRow, ctx: Ctx) => string
  sort?: string
}

const base = (f: string): string => f.split(/[\\/]/).pop() ?? f

/** Every column the table can show. Keys starting "h:" are keyword trees (read-only here; use Details to change). */
export const FIELDS: Record<string, Field> = {
  filename: { label: 'Filename', w: 190, get: (p) => base(p.filePath), sort: 'rawKey' },
  thumb: { label: '', w: 52, get: () => '' },
  publicId: { label: 'Photo ID', w: 110, get: (p) => p.publicId ?? '', sort: 'publicId' },
  title: { label: 'Title', w: 220, edit: 'title', get: (p) => p.title, sort: 'title' },
  caption: { label: 'Caption', w: 280, edit: 'caption', kind: 'long', get: (p) => p.caption },
  note: { label: 'Description', w: 300, edit: 'note', kind: 'long', get: (p) => p.note },
  alt: { label: 'Alt text', w: 220, edit: 'alt', get: (p) => p.alt },
  rating: { label: 'Rating', w: 64, edit: 'rating', kind: 'rating', get: (p) => String(p.rating), sort: 'rating' },
  people: { label: 'People', w: 64, edit: 'people', kind: 'yesno', get: (p) => (p.people ? 'Yes' : 'No') },
  creator: { label: 'Creator', w: 150, edit: 'creator', get: (p) => p.creator },
  copyright: { label: 'Copyright', w: 170, edit: 'copyright', get: (p) => p.copyright },
  licence: { label: 'Licence', w: 140, edit: 'licence', get: (p) => p.licence },
  credit: { label: 'Credit line', w: 160, edit: 'credit', get: (p) => p.credit },
  lat: { label: 'Latitude', w: 100, edit: 'lat', kind: 'number', get: (p) => (p.lat === null ? '' : String(p.lat)) },
  lon: { label: 'Longitude', w: 100, edit: 'lon', kind: 'number', get: (p) => (p.lon === null ? '' : String(p.lon)) },
  captured: { label: 'Captured', w: 140, get: (p) => (p.captured ?? '').replace('T', ' '), sort: 'captured' },
  shoot: { label: 'Shoot', w: 90, get: (p, c) => (p.shootId ? c.shoots.get(p.shootId)?.code ?? '' : ''), sort: 'shoot' },
  series: { label: 'Collection', w: 170, get: (p, c) => p.series.map((id) => c.series.get(id)).filter(Boolean).map((x) => seriesLabel(x!)).join('; ') },
  locstate: { label: 'Location state', w: 120, get: (p) => LOCATION_STATES.find((x) => x[0] === p.locationState)?.[1] ?? '' },
  status: { label: 'Status', w: 80, get: (p) => p.status, sort: 'status' },
  file: { label: 'Full path', w: 320, get: (p) => p.filePath }
}

export function fieldOf(key: string, ctx: Ctx): Field | null {
  if (FIELDS[key]) return FIELDS[key]
  if (key.startsWith('h:')) {
    const h = ctx.hByKey.get(key.slice(2))
    if (!h) return null
    return {
      label: h.name,
      w: 180,
      get: (p) => p.nodes.map((id) => ctx.nodeById.get(id)).filter((n) => n?.treeId === h.id).map((n) => n!.label).join('; ')
    }
  }
  return null
}

export const LAYOUTS: Record<string, string[]> = {
  Editorial: ['thumb', 'title', 'caption', 'note', 'rating'],
  'Alt text and people': ['thumb', 'title', 'alt', 'people'],
  Rights: ['title', 'creator', 'copyright', 'licence', 'credit'],
  Position: ['thumb', 'title', 'lat', 'lon', 'locstate', 'h:location'],
  Keywords: ['thumb', 'title', 'h:subject', 'h:activity', 'h:event', 'h:people', 'h:theme', 'h:place']
}

// ---------------------------------------------------------------- clipboard (Excel uses tab-separated text)

export function tsvCell(v: string): string {
  return /[\t\n\r"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function parseTsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  const t = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"' && cell === '') q = true
    else if (c === '\t') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

export function normalise(f: Field, raw: string): { ok: boolean; value: unknown; show: string } {
  const v = raw.trim()
  switch (f.kind) {
    case 'rating': {
      const n = v === '' ? 0 : Number(v.replace(/★/g, '').trim() || (v.match(/★/g)?.length ?? NaN))
      const stars = (v.match(/★/g) ?? []).length
      const r = stars ? stars : n
      return Number.isFinite(r) && r >= 0 && r <= 5 ? { ok: true, value: Math.round(r), show: String(Math.round(r)) } : { ok: false, value: null, show: raw }
    }
    case 'number':
      if (v === '') return { ok: true, value: null, show: '' }
      return Number.isFinite(Number(v)) ? { ok: true, value: Number(v), show: v } : { ok: false, value: null, show: raw }
    case 'yesno':
      return { ok: true, value: /^(1|y|yes|true)$/i.test(v), show: /^(1|y|yes|true)$/i.test(v) ? 'Yes' : 'No' }
    default:
      return { ok: true, value: raw, show: raw }
  }
}

export interface PasteChange {
  id: number
  file: string
  field: EditableField
  label: string
  old: string
  value: unknown
  show: string
}

/** Work out what a paste would change. Nothing is written here. */
export function planPaste(
  text: string,
  rows: PhotoRow[],
  cols: string[],
  ctx: Ctx,
  at: { row: number; col: number } | null,
  selectedIds: Set<number>,
  pool: PhotoRow[]
): { changes: PasteChange[]; unmatched: string[]; bad: string[]; ignored: string[]; how: string } {
  const grid = parseTsv(text).filter((r) => r.some((c) => c.trim() !== ''))
  const out = { changes: [] as PasteChange[], unmatched: [] as string[], bad: [] as string[], ignored: [] as string[], how: '' }
  if (!grid.length) return out
  const byLabel = new Map<string, string>()
  const all = [...Object.keys(FIELDS), ...ctx.trees.map((h) => `h:${h.key}`)]
  for (const k of all) {
    const f = fieldOf(k, ctx)
    if (f) { byLabel.set(f.label.toLowerCase(), k); byLabel.set(k.toLowerCase(), k) }
  }
  byLabel.set('raw key', 'rawKey')
  byLabel.set('file name', 'filename')
  byLabel.set('photo id', 'publicId')
  const head = grid[0].map((h) => byLabel.get(h.trim().toLowerCase()) ?? null)
  const add = (p: PhotoRow, key: string, raw: string): void => {
    const f = fieldOf(key, ctx)
    if (!f?.edit) return
    const n = normalise(f, raw)
    const file = base(p.filePath)
    if (!n.ok) { out.bad.push(`${file}: "${raw}" is not a valid ${f.label.toLowerCase()}`); return }
    const old = f.get(p, ctx)
    if (n.show === old || (f.kind === 'number' && Number(old) === n.value && old !== '')) return
    out.changes.push({ id: p.id, file, field: f.edit, label: f.label, old, value: n.value, show: n.show })
  }
  if (head.filter(Boolean).length >= 1 && head.some((k) => k && fieldOf(k, ctx)?.edit) ) {
    // A header row: match rows by Filename (or Photo ID / raw key) when that column is present.
    const keyCol = ['filename', 'publicId', 'rawKey'].map((k) => head.indexOf(k)).find((i) => i >= 0) ?? -1
    out.ignored = grid[0].filter((_, i) => !head[i] || !(fieldOf(head[i]!, ctx)?.edit || ['filename', 'publicId', 'rawKey'].includes(head[i]!))).filter(Boolean)
    const index = new Map<string, PhotoRow>()
    for (const p of pool) {
      index.set(base(p.filePath).toLowerCase(), p)
      index.set(base(p.filePath).replace(/\.[^.]+$/, '').toLowerCase(), p)
      index.set(p.rawKey.toLowerCase(), p)
      if (p.publicId) index.set(p.publicId.toLowerCase(), p)
    }
    grid.slice(1).forEach((r, i) => {
      const p = keyCol >= 0 ? index.get((r[keyCol] ?? '').trim().toLowerCase()) : rows[i]
      if (!p) { out.unmatched.push(keyCol >= 0 ? r[keyCol] || `(row ${i + 2}, blank)` : `row ${i + 2}`); return }
      head.forEach((k, ci) => { if (k && ci !== keyCol && r[ci] !== undefined) add(p, k, r[ci]) })
    })
    out.how = keyCol >= 0 ? `Rows matched by ${fieldOf(head[keyCol]!, ctx)?.label ?? 'Filename'}.` : 'No Filename column, so rows were matched by order, from the top of the table.'
  } else if (grid.length === 1 && grid[0].length === 1 && at) {
    // One value: fill the active column for every selected row (or just the active cell).
    const key = cols[at.col]
    const targets = rows.filter((p) => selectedIds.has(p.id))
    for (const p of targets.length > 1 ? targets : [rows[at.row]]) add(p, key, grid[0][0])
    out.how = targets.length > 1 ? `One value filled into ${targets.length} selected rows.` : 'One value pasted into the active cell.'
  } else if (at) {
    grid.forEach((r, ri) => {
      const p = rows[at.row + ri]
      if (!p) { out.unmatched.push(`row ${ri + 1} (past the end of the table)`); return }
      r.forEach((v, ci) => { const key = cols[at.col + ci]; if (key) add(p, key, v) })
    })
    out.how = 'No header row, so values were placed from the active cell down and across. Include a header row with Filename to match rows safely.'
  } else out.how = 'Click a cell first, or include a header row with Filename.'
  return out
}

