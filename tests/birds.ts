// The owner's sample Collection "Birds of Trinidad and Tobago" (samples/birdsoftt): 190 small JPEGs exported from
// Facets, one folder per Story (Snowy Egret with two child Stories), each with the photos.csv Facets exported.
// Used by the 0.10 end-to-end test and to make the screenshot library.
import fs from 'fs'
import path from 'path'
import type { Library, Tx } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import { parseCsv } from '../src/main/services/editorial/response'

export const SAMPLE = path.resolve(__dirname, '..', 'samples', 'birdsoftt')

export interface BirdFolder { name: string; dir: string; refs: string[]; children: BirdFolder[] }

/** The Story folders: "Mot Mot (10)" → "Mot Mot"; "Sub Part Snowy Egret Fishing (5)" → "Fishing". */
export function readFolders(root = SAMPLE): BirdFolder[] {
  const clean = (n: string, parent?: string): string => {
    let t = n.replace(/\s*\([^)]*\)\s*$/, '').replace(/^Sub Part\s+/i, '').trim()
    if (parent && t.toLowerCase().startsWith(parent.toLowerCase())) t = t.slice(parent.length).trim()
    return t.charAt(0).toUpperCase() + t.slice(1)
  }
  const walk = (dir: string, parent?: string): BirdFolder[] =>
    fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).map((d) => {
      const full = path.join(dir, d.name)
      const name = clean(d.name, parent)
      return { name, dir: full, refs: fs.readdirSync(full).filter((f) => /\.jpe?g$/i.test(f)).map((f) => f.replace(/\.jpe?g$/i, '')).sort(), children: walk(full, name) }
    })
  return walk(root)
}

/** Insert the sample photos (data from each folder's photos.csv) into a library. Returns raw name → photo id. */
export function addSamplePhotos(lib: Library, root = SAMPLE): Map<string, number> {
  const st = lib.db.prepare(`INSERT INTO photos (raw_key, public_id, title, alt, caption, captured, file_path, imported_at, modified_at, lat, lon, elevation, location_state, width, height, camera_body, lens) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const out = new Map<string, number>()
  let n = 0
  const visit = (dir: string): void => {
    const csv = path.join(dir, 'photos.csv')
    const rows = fs.existsSync(csv) ? parseCsv(fs.readFileSync(csv, 'utf8')) : []
    const byRef = new Map(rows.map((r) => [r.ref, r]))
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) { visit(path.join(dir, f.name)); continue }
      if (!/\.jpe?g$/i.test(f.name)) continue
      const ref = f.name.replace(/\.jpe?g$/i, '')
      if (out.has(ref)) continue
      const r = byRef.get(ref) ?? ({} as Record<string, string>)
      const cap = r.captured || `${ref.slice(0, 4)}-${ref.slice(4, 6)}-${ref.slice(6, 8)}T12:00:00`
      const lat = r.lat ? Number(r.lat) : null
      const lon = r.lon ? Number(r.lon) : null
      const [body, lens] = (r.camera || 'Canon EOS 5D Mark III').split(/,\s*/)
      n++
      out.set(ref, Number(st.run(ref, `BIRD-${String(n).padStart(5, '0')}`, r.title ?? '', r.alt ?? '', r.caption ?? '', cap, path.join(dir, f.name), cap, cap, lat, lon, r.elevation ? Number(r.elevation) : null, lat !== null ? 'known' : 'unknown', 683, 1024, body, lens ?? '').lastInsertRowid))
    }
  }
  visit(root)
  return out
}

/** The Collection "Birds of Trinidad and Tobago" with one Story per folder (Primary Facet: Birds › the Story). */
export function buildBirdsCollection(lib: Library, ids: Map<string, number>, root = SAMPLE): { sid: number; stories: Map<string, number> } {
  const folders = readFolders(root)
  const stories = new Map<string, number>()
  const v = lib.action('Birds of Trinidad and Tobago', (tx: Tx) => {
    const subj = C.readTrees(lib).find((t) => t.key === 'subject')!.id
    const birds = C.findOrCreatePath(tx, lib, subj, ['Birds'])!
    const all = [...ids.values()]
    const sid = S.createSeries(tx, lib, { title: 'Birds of Trinidad and Tobago', primaryNodeId: birds, photoIds: all })
    tx.set('series', sid, 'privacy', 'public')
    const make = (f: BirdFolder, parent: number | null): void => {
      const pid = S.createPart(tx, lib, sid, parent, f.name)
      stories.set(f.name, pid)
      const own = f.refs.map((r) => ids.get(r)).filter((x): x is number => x !== undefined)
      if (own.length) S.addToPart(tx, lib, sid, pid, own)
      const node = C.findOrCreatePath(tx, lib, subj, ['Birds', parent === null ? f.name : `${[...stories.entries()].find(([, id]) => id === parent)![0]} ${f.name}`])
      if (node) S.updatePart(tx, lib, sid, pid, { primaryNodeId: node })
      for (const c of [...f.children].reverse()) make(c, pid)
    }
    // createPart puts a new Story at the top of its level: make them last-first so they read in folder order.
    for (const f of [...folders].reverse()) make(f, null)
    return sid
  })
  return { sid: v.value, stories }
}
