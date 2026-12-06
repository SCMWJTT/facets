// Series: editorial collections (requirements section 11).
// A Series is independent of Shoots: it never stores a shoot link, and changing its members
// never changes a Photo's Shoot or Photo ID. Series IDs are issued outside the undo log.
import type { Library, Tx } from '../db/library'
import { PART_MAX_DEPTH, type OverlapWarning, type Series, type SeriesPatch } from '@shared/types'
import { slugify } from '@shared/naming'
import { SHORT_MAX, suggestShortName } from '@shared/shortname'
import { assignNode, nodeDomain } from './catalog'

const nowIso = (): string => new Date().toISOString()
const b = (v: unknown): boolean => v === 1 || v === true

interface PartRow {
  id: number
  series_id: number
  part_no: number
  parent_id: number | null
  sort_order: number
  label: string
  summary: string
  writeup: string
  date_label: string
  notes: string
  primary_node_id: number | null
  cover_photo_id: number | null
  brief: string
  kind: string
  slug: string
}

/** Arrange Part rows as a tree: depth first, siblings by sort order (then number). */
function partTree(rows: PartRow[]): { row: PartRow; depth: number }[] {
  const kids = new Map<number | null, PartRow[]>()
  const ids = new Set(rows.map((r) => r.id))
  for (const r of rows) {
    const p = r.parent_id !== null && ids.has(r.parent_id) ? r.parent_id : null
    const a = kids.get(p) ?? []
    a.push(r)
    kids.set(p, a)
  }
  for (const a of kids.values()) a.sort((x, y) => x.sort_order - y.sort_order || x.part_no - y.part_no)
  const out: { row: PartRow; depth: number }[] = []
  const walk = (p: number | null, depth: number): void => {
    for (const r of kids.get(p) ?? []) {
      out.push({ row: r, depth })
      if (depth < 50) walk(r.id, depth + 1)
    }
  }
  walk(null, 1)
  return out
}

export function readSeriesFull(lib: Library, ids?: number[]): Series[] {
  const where = ids ? `WHERE retired = 0 AND deleted = 0 AND id IN (${ids.join(',') || '0'})` : 'WHERE retired = 0 AND deleted = 0'
  const rows = lib.db.prepare(`SELECT * FROM series ${where} ORDER BY public_id`).all() as Record<string, unknown>[]
  const group = (sql: string): Map<number, number[]> => {
    const m = new Map<number, number[]>()
    for (const r of lib.db.prepare(sql).all() as { s: number; v: number }[]) {
      let a = m.get(r.s)
      if (!a) m.set(r.s, (a = []))
      a.push(r.v)
    }
    return m
  }
  const members = group(
    `SELECT m.series_id AS s, m.photo_id AS v FROM series_members m JOIN photos p ON p.id = m.photo_id AND p.retired = 0
     ORDER BY m.series_id, m.position, p.captured, p.raw_key`
  )
  const partsBySeries = new Map<number, PartRow[]>()
  for (const r of lib.db.prepare('SELECT * FROM series_parts WHERE deleted = 0').all() as PartRow[]) {
    const a = partsBySeries.get(r.series_id) ?? []
    a.push(r)
    partsBySeries.set(r.series_id, a)
  }
  const partMembers = group(
    `SELECT pm.part_id AS s, pm.photo_id AS v FROM series_part_members pm JOIN photos p ON p.id = pm.photo_id AND p.retired = 0
     ORDER BY pm.part_id, pm.sort_order, pm.id`
  )
  const keyMembers = group('SELECT part_id AS s, photo_id AS v FROM series_part_members WHERE is_key = 1 ORDER BY sort_order, id')
  const secondary = group("SELECT series_id AS s, node_id AS v FROM series_nodes WHERE role = 'secondary' ORDER BY id")
  const featured = group('SELECT series_id AS s, photo_id AS v FROM series_featured ORDER BY series_id, position')
  const supporting = group("SELECT series_id AS s, node_id AS v FROM series_nodes WHERE role IN ('supporting', 'secondary') ORDER BY id")
  const places = group('SELECT series_id AS s, node_id AS v FROM series_places ORDER BY id')
  const sites = group('SELECT series_id AS s, site_id AS v FROM series_sites WHERE ticked = 1 ORDER BY site_id')
  const sitesLive = group("SELECT series_id AS s, site_id AS v FROM series_sites WHERE state = 'published' ORDER BY site_id")
  return rows.map((r) => {
    const id = r.id as number
    const mem = members.get(id) ?? []
    const inSeries = new Set(mem)
    const tree = partTree(partsBySeries.get(id) ?? [])
    // Own photos of each Part (only Series members count), then the totals including sub-parts.
    const own = new Map<number, number[]>()
    for (const { row } of tree) own.set(row.id, (partMembers.get(row.id) ?? []).filter((p) => inSeries.has(p)))
    const childrenOf = new Map<number, number[]>()
    for (const { row } of tree) if (row.parent_id !== null) childrenOf.set(row.parent_id, [...(childrenOf.get(row.parent_id) ?? []), row.id])
    const all = (pid: number): number[] => {
      const out = [...(own.get(pid) ?? [])]
      const seen = new Set(out)
      for (const c of childrenOf.get(pid) ?? []) for (const p of all(c)) if (!seen.has(p)) { seen.add(p); out.push(p) }
      return out
    }
    const parts = tree.map(({ row, depth }) => {
      const photos = all(row.id)
      const chosen = row.cover_photo_id !== null && photos.includes(row.cover_photo_id) ? row.cover_photo_id : null
      return {
        id: row.id,
        no: row.part_no,
        parentId: row.parent_id,
        depth,
        order: row.sort_order,
        name: row.label,
        label: row.label,
        summary: row.summary ?? '',
        writeup: row.writeup ?? '',
        dateLabel: row.date_label ?? '',
        notes: row.notes ?? '',
        primaryNodeId: row.primary_node_id ?? null,
        brief: row.brief ?? '',
        kind: (row.kind === 'feature' ? 'feature' : 'part') as 'part' | 'feature',
        slug: row.slug ?? '',
        keyPhotos: (keyMembers.get(row.id) ?? []).filter((p) => inSeries.has(p)),
        coverPhotoId: chosen,
        cover: chosen ?? photos[0] ?? null,
        members: own.get(row.id) ?? [],
        count: photos.length
      }
    })
    const partsOf = new Map<number, number[]>()
    for (const p of parts) for (const ph of p.members) partsOf.set(ph, [...(partsOf.get(ph) ?? []), p.id])
    return {
      id,
      publicId: r.public_id as string,
      title: r.title as string,
      shortName: (r.short_name as string) || '',
      brief: (r.brief as string) ?? '',
      slug: r.slug as string,
      slugFrozen: b(r.slug_frozen),
      summary: r.summary as string,
      narrative: r.narrative as string,
      primaryNodeId: (r.primary_node_id as number) ?? null,
      themeRationale: r.theme_rationale as string,
      privacy: r.privacy as Series['privacy'],
      coverPhotoId: (r.cover_photo_id as number) ?? null,
      memberOrder: r.member_order as Series['memberOrder'],
      anchorLat: (r.anchor_lat as number) ?? null,
      anchorLon: (r.anchor_lon as number) ?? null,
      anchorMode: r.anchor_mode as Series['anchorMode'],
      dateLabel: r.date_label as string,
      writeup: r.writeup as string,
      sources: r.sources as string,
      status: r.status as Series['status'],
      verified: b(r.verified),
      provenance: r.provenance as string,
      createdAt: r.created_at as string,
      members: mem,
      memberParts: mem.map((p) => partsOf.get(p) ?? []),
      parts,
      secondary: secondary.get(id) ?? [],
      featured: featured.get(id) ?? [],
      supporting: supporting.get(id) ?? [],
      places: places.get(id) ?? [],
      sites: sites.get(id) ?? [],
      sitesLive: sitesLive.get(id) ?? []
    }
  })
}

/** Issue the next Series ID. Written outside the undo log: an ID, once issued, is never issued again. */
function issueSeriesId(lib: Library, title: string): string {
  const r = lib.db.prepare("SELECT value FROM meta WHERE key = 'next_series'").get() as { value: string } | undefined
  let n = Number(r?.value ?? 1)
  let id = `SER-${String(n).padStart(6, '0')}`
  while (lib.db.prepare('SELECT 1 FROM series_registry WHERE public_id = ?').get(id)) id = `SER-${String(++n).padStart(6, '0')}`
  lib.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('next_series', ?)").run(String(n + 1))
  lib.db
    .prepare("INSERT INTO series_registry (public_id, number, title, state, issued_at) VALUES (?, ?, ?, 'active', ?)")
    .run(id, n, title, nowIso())
  return id
}

function facetKeyOfNode(lib: Library, nodeId: number): { key: string; kind: string } | null {
  return (
    (lib.db
      .prepare('SELECT t.key, t.kind FROM nodes n JOIN trees t ON t.id = n.tree_id WHERE n.id = ?')
      .get(nodeId) as { key: string; kind: string } | undefined) ?? null
  )
}

function checkTitle(lib: Library, title: string, exceptId: number | null): string {
  const t = title.trim()
  if (!t) throw new Error('A Series needs a title.')
  const clash = lib.db
    .prepare('SELECT public_id FROM series WHERE retired = 0 AND deleted = 0 AND title = ? COLLATE NOCASE AND id IS NOT ?')
    .get(t, exceptId) as { public_id: string } | undefined
  if (clash)
    throw new Error(`Another Series (${clash.public_id}) already has this title. Add a year or a place to tell them apart.`)
  return t
}

function takenShortNames(lib: Library, exceptId: number | null): string[] {
  return (lib.db.prepare('SELECT short_name FROM series WHERE retired = 0 AND deleted = 0 AND id IS NOT ?').all(exceptId) as { short_name: string }[]).map((r) => r.short_name).filter(Boolean)
}

function checkShortName(lib: Library, name: string, exceptId: number | null): string {
  const t = name.trim()
  if (!t) throw new Error('A Series needs a short name.')
  if (t.length > SHORT_MAX) throw new Error(`Short names can be at most ${SHORT_MAX} characters.`)
  const clash = lib.db
    .prepare('SELECT public_id FROM series WHERE retired = 0 AND deleted = 0 AND short_name = ? COLLATE NOCASE AND id IS NOT ?')
    .get(t, exceptId) as { public_id: string } | undefined
  if (clash) throw new Error(`Another Series (${clash.public_id}) already uses the short name "${t}".`)
  return t
}

/** A free short name suggested from a title. */
export function suggestSeriesShortName(lib: Library, title: string, exceptId: number | null = null): string {
  return suggestShortName(title, takenShortNames(lib, exceptId))
}

/** The Primary Facet must come from a Facet tree. A Theme Primary without a rationale is only a warning (0.7.0). */
function checkPrimary(lib: Library, nodeId: number | null): void {
  if (nodeId === null) return
  const f = facetKeyOfNode(lib, nodeId)
  if (!f || f.kind !== 'facet') throw new Error('The primary keyword must come from one of the Facets.')
}

/** 0.7.0: a Theme Primary without a rationale is a warning, not a block. [test] */
export function themeRationaleMissing(lib: Library, s: { primaryNodeId: number | null; themeRationale: string }): boolean {
  if (s.primaryNodeId === null) return false
  return facetKeyOfNode(lib, s.primaryNodeId)?.key === 'theme' && !s.themeRationale.trim()
}

/** "New Series", "New Series 2"… : the first title no live Series uses. */
export function freeTitle(lib: Library, base: string): string {
  const b0 = base.trim() || 'New Series'
  const taken = new Set((lib.db.prepare('SELECT title FROM series WHERE retired = 0 AND deleted = 0').all() as { title: string }[]).map((r) => r.title.toLowerCase()))
  if (!taken.has(b0.toLowerCase())) return b0
  for (let i = 2; ; i++) if (!taken.has(`${b0} ${i}`.toLowerCase())) return `${b0} ${i}`
}

/** Photos sorted by capture time, then raw key. */
function captureOrder(lib: Library, ids: number[]): number[] {
  if (!ids.length) return []
  return (
    lib.db
      .prepare(`SELECT id FROM photos WHERE id IN (${ids.join(',')}) ORDER BY captured IS NULL, captured, raw_key, variant_no`)
      .all() as { id: number }[]
  ).map((r) => r.id)
}

export interface NewSeries {
  title: string
  primaryNodeId: number | null
  shortName?: string
  themeRationale?: string
  summary?: string
  photoIds: number[]
  provenance?: string
}

/** Create a Series. It may be empty and have no Primary Facet yet (0.7.0); it cannot be published until it has one. */
export function createSeries(tx: Tx, lib: Library, s: NewSeries): number {
  const title = checkTitle(lib, s.title, null)
  checkPrimary(lib, s.primaryNodeId)
  const shortName = s.shortName ? checkShortName(lib, s.shortName, null) : suggestSeriesShortName(lib, title)
  const publicId = issueSeriesId(lib, title)
  const id = tx.insert('series', {
    public_id: publicId,
    title,
    short_name: shortName,
    slug: slugify(title),
    summary: s.summary ?? '',
    primary_node_id: s.primaryNodeId,
    theme_rationale: s.themeRationale ?? '',
    provenance: s.provenance ?? 'user',
    created_at: nowIso()
  })
  lib.db.prepare('UPDATE series_registry SET series_row_id = ? WHERE public_id = ?').run(id, publicId)
  addMembers(tx, lib, id, s.photoIds)
  const first = captureOrder(lib, s.photoIds)[0]
  if (first) tx.set('series', id, 'cover_photo_id', first)
  tx.touchedTables.add('series')
  return id
}

const SERIES_FIELDS: Record<string, string> = {
  title: 'title',
  shortName: 'short_name',
  slug: 'slug',
  summary: 'summary',
  narrative: 'narrative',
  primaryNodeId: 'primary_node_id',
  themeRationale: 'theme_rationale',
  privacy: 'privacy',
  coverPhotoId: 'cover_photo_id',
  memberOrder: 'member_order',
  anchorLat: 'anchor_lat',
  anchorLon: 'anchor_lon',
  anchorMode: 'anchor_mode',
  dateLabel: 'date_label',
  writeup: 'writeup',
  sources: 'sources',
  status: 'status',
  verified: 'verified',
  brief: 'brief'
}

export function updateSeries(tx: Tx, lib: Library, id: number, patch: SeriesPatch): number {
  const cur = lib.db.prepare('SELECT * FROM series WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!cur) throw new Error('That Series no longer exists.')
  let n = 0
  const p = { ...patch }
  if (p.title !== undefined) {
    p.title = checkTitle(lib, p.title, id)
    if (p.title !== cur.title) {
      tx.insert('name_history', { kind: 'series_title', row_id: id, old_name: cur.title, new_name: p.title, at: nowIso() })
      // The slug follows the title until the Series is first published; after that it is frozen.
      if (!cur.slug_frozen && p.slug === undefined) p.slug = slugify(p.title)
    }
  }
  if (p.shortName !== undefined) p.shortName = checkShortName(lib, p.shortName, id)
  if (p.slug !== undefined) {
    p.slug = slugify(p.slug)
    if (cur.slug_frozen && p.slug !== cur.slug)
      tx.insert('name_history', { kind: 'series_slug', row_id: id, old_name: cur.slug, new_name: p.slug, at: nowIso() })
  }
  if (p.primaryNodeId !== undefined) checkPrimary(lib, p.primaryNodeId)
  for (const [k, v] of Object.entries(p)) {
    const col = SERIES_FIELDS[k]
    if (!col) continue
    const val = typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'string' && k !== 'narrative' && k !== 'brief' ? v.trim() : v
    if (tx.set('series', id, col, val)) n++
  }
  if (p.memberOrder === 'capture') reorderByCapture(tx, lib, id)
  tx.touchedTables.add('series')
  return n
}

function reorderByCapture(tx: Tx, lib: Library, sid: number): void {
  const rows = lib.db.prepare('SELECT id, photo_id FROM series_members WHERE series_id = ?').all(sid) as { id: number; photo_id: number }[]
  const order = captureOrder(lib, rows.map((r) => r.photo_id))
  const byPhoto = new Map(rows.map((r) => [r.photo_id, r.id]))
  order.forEach((pid, i) => tx.set('series_members', byPhoto.get(pid)!, 'position', i + 1))
}

/**
 * Add photos to a Series. They land in the Series itself ("Not in a part"); with `partId` they are also put in
 * that Part. Returns how many photos are new to the Series.
 */
export function addMembers(tx: Tx, lib: Library, sid: number, ids: number[], partId: number | null = null): number {
  liveSeries(lib, sid)
  const have = new Set(
    (lib.db.prepare('SELECT photo_id FROM series_members WHERE series_id = ?').all(sid) as { photo_id: number }[]).map((r) => r.photo_id)
  )
  const fresh = captureOrder(lib, ids.filter((id) => !have.has(id)))
  if (fresh.length) {
    let pos = (lib.db.prepare('SELECT COALESCE(MAX(position), 0) AS n FROM series_members WHERE series_id = ?').get(sid) as { n: number }).n
    for (const pid of fresh) tx.insert('series_members', { series_id: sid, photo_id: pid, position: ++pos })
    const order = (lib.db.prepare('SELECT member_order FROM series WHERE id = ?').get(sid) as { member_order: string }).member_order
    if (order === 'capture') reorderByCapture(tx, lib, sid)
    const cover = (lib.db.prepare('SELECT cover_photo_id AS c FROM series WHERE id = ?').get(sid) as { c: number | null }).c
    if (cover === null) tx.set('series', sid, 'cover_photo_id', captureOrder(lib, fresh)[0])
  }
  if (partId !== null) addToPart(tx, lib, sid, partId, ids)
  tx.touchedTables.add('series')
  return fresh.length
}

export function removeMembers(tx: Tx, lib: Library, sid: number, ids: number[]): number {
  let n = 0
  const want = new Set(ids)
  for (const r of lib.db.prepare('SELECT id, photo_id FROM series_members WHERE series_id = ?').all(sid) as { id: number; photo_id: number }[]) {
    if (!want.has(r.photo_id)) continue
    tx.delete('series_members', r.id)
    n++
  }
  for (const r of lib.db.prepare('SELECT id, photo_id FROM series_featured WHERE series_id = ?').all(sid) as { id: number; photo_id: number }[])
    if (want.has(r.photo_id)) tx.delete('series_featured', r.id)
  // Out of the Series means out of every Part. [test]
  for (const r of lib.db
    .prepare('SELECT pm.id, pm.photo_id FROM series_part_members pm JOIN series_parts sp ON sp.id = pm.part_id WHERE sp.series_id = ?')
    .all(sid) as { id: number; photo_id: number }[])
    if (want.has(r.photo_id)) tx.delete('series_part_members', r.id)
  const cover = (lib.db.prepare('SELECT cover_photo_id AS c FROM series WHERE id = ?').get(sid) as { c: number | null }).c
  if (cover !== null && want.has(cover)) {
    const next = lib.db.prepare('SELECT photo_id FROM series_members WHERE series_id = ? ORDER BY position LIMIT 1').get(sid) as
      | { photo_id: number }
      | undefined
    tx.set('series', sid, 'cover_photo_id', next?.photo_id ?? null)
  }
  tx.touchedTables.add('series')
  return n
}

/** Put members in a manual editorial order (the order given; members not listed keep their place after). */
export function reorderMembers(tx: Tx, lib: Library, sid: number, ordered: number[]): void {
  const rows = lib.db.prepare('SELECT id, photo_id FROM series_members WHERE series_id = ? ORDER BY position').all(sid) as {
    id: number
    photo_id: number
  }[]
  const byPhoto = new Map(rows.map((r) => [r.photo_id, r.id]))
  const rest = rows.map((r) => r.photo_id).filter((p) => !ordered.includes(p))
  ;[...ordered.filter((p) => byPhoto.has(p)), ...rest].forEach((pid, i) => tx.set('series_members', byPhoto.get(pid)!, 'position', i + 1))
  tx.set('series', sid, 'member_order', 'manual')
  tx.touchedTables.add('series')
}

export function setFeatured(tx: Tx, lib: Library, sid: number, photoId: number, on: boolean): void {
  const row = lib.db.prepare('SELECT id FROM series_featured WHERE series_id = ? AND photo_id = ?').get(sid, photoId) as { id: number } | undefined
  if (on && !row) {
    const n = (lib.db.prepare('SELECT COUNT(*) AS n FROM series_featured WHERE series_id = ?').get(sid) as { n: number }).n
    if (n >= 12) throw new Error('A Series can feature at most 12 photos.')
    tx.insert('series_featured', { series_id: sid, photo_id: photoId, position: n + 1 })
  } else if (!on && row) tx.delete('series_featured', row.id)
  tx.touchedTables.add('series')
}

export function setSupporting(tx: Tx, lib: Library, sid: number, nodeId: number, on: boolean): void {
  const row = lib.db.prepare('SELECT id FROM series_nodes WHERE series_id = ? AND node_id = ?').get(sid, nodeId) as { id: number } | undefined
  if (on && !row) tx.insert('series_nodes', { series_id: sid, node_id: nodeId, role: 'supporting', domain: nodeDomain(lib, nodeId) })
  else if (!on && row) tx.delete('series_nodes', row.id)
  tx.touchedTables.add('series')
}

/** Mark a supporting keyword as a Secondary Facet (at most two), or back to supporting. */
export function setSecondary(tx: Tx, lib: Library, sid: number, nodeId: number, on: boolean): void {
  const row = lib.db.prepare('SELECT id, role FROM series_nodes WHERE series_id = ? AND node_id = ?').get(sid, nodeId) as { id: number; role: string } | undefined
  if (on) {
    const prim = (lib.db.prepare('SELECT primary_node_id AS p FROM series WHERE id = ?').get(sid) as { p: number | null }).p
    if (prim === nodeId) throw new Error('That keyword is already the Primary Facet.')
    const n = (lib.db.prepare("SELECT COUNT(*) AS n FROM series_nodes WHERE series_id = ? AND role = 'secondary' AND node_id != ?").get(sid, nodeId) as { n: number }).n
    if (n >= 2) throw new Error('A Series can have at most two Secondary Facets.')
    if (row) tx.set('series_nodes', row.id, 'role', 'secondary')
    else tx.insert('series_nodes', { series_id: sid, node_id: nodeId, role: 'secondary', domain: nodeDomain(lib, nodeId) })
  } else if (row) tx.delete('series_nodes', row.id)
  tx.touchedTables.add('series')
}

// ---------------------------------------------------------------- Parts (0.7.0)

function liveSeries(lib: Library, sid: number): void {
  const r = lib.db.prepare('SELECT retired, deleted FROM series WHERE id = ?').get(sid) as { retired: number; deleted: number } | undefined
  if (!r || r.deleted) throw new Error('That Series no longer exists.')
}

interface PartInfo {
  id: number
  series_id: number
  parent_id: number | null
  sort_order: number
  part_no: number
  label: string
}

function partRow(lib: Library, sid: number, partId: number): PartInfo {
  const r = lib.db.prepare('SELECT id, series_id, parent_id, sort_order, part_no, label FROM series_parts WHERE id = ? AND deleted = 0').get(partId) as PartInfo | undefined
  if (!r || r.series_id !== sid) throw new Error('That part no longer exists.')
  return r
}

/** Level of a Part below its Series (1 = top). */
function partDepth(lib: Library, partId: number | null): number {
  let d = 0
  let cur = partId
  const st = lib.db.prepare('SELECT parent_id FROM series_parts WHERE id = ?')
  while (cur !== null && d < 50) {
    d++
    cur = (st.get(cur) as { parent_id: number | null } | undefined)?.parent_id ?? null
  }
  return d
}

/** Ids of the live sub-parts of a Part, at any depth. */
function descendants(lib: Library, partId: number): number[] {
  const st = lib.db.prepare('SELECT id FROM series_parts WHERE parent_id = ? AND deleted = 0')
  const out: number[] = []
  const walk = (id: number): void => {
    for (const r of st.all(id) as { id: number }[]) {
      out.push(r.id)
      if (out.length < 10000) walk(r.id)
    }
  }
  walk(partId)
  return out
}

/** How many levels a Part and its sub-parts occupy (a Part with no sub-parts = 1). */
function height(lib: Library, partId: number): number {
  const st = lib.db.prepare('SELECT id FROM series_parts WHERE parent_id = ? AND deleted = 0')
  const h = (id: number, guard: number): number => 1 + Math.max(0, ...(guard > 50 ? [] : (st.all(id) as { id: number }[]).map((r) => h(r.id, guard + 1))))
  return h(partId, 0)
}

function siblings(lib: Library, sid: number, parentId: number | null, except: number | null = null): number[] {
  return (
    lib.db
      .prepare('SELECT id FROM series_parts WHERE series_id = ? AND parent_id IS ? AND deleted = 0 AND id IS NOT ? ORDER BY sort_order, part_no')
      .all(sid, parentId, except) as { id: number }[]
  ).map((r) => r.id)
}

/** The next Part number of a Series: never reused (deleted Parts keep theirs); new Parts start at 2. */
export function nextPartNo(lib: Library, sid: number): number {
  const a = (lib.db.prepare('SELECT COALESCE(MAX(part_no), 1) AS n FROM series_parts WHERE series_id = ?').get(sid) as { n: number }).n
  return Math.max(a, 1) + 1
}

const DEPTH_MSG = `Parts go at most ${PART_MAX_DEPTH} levels deep (Part › Sub-part › Sub-sub-part).`

/** Make a new Part, at the top of its level. `parentId` null = top level. Refuses a fourth level. [test] */
export function createPart(tx: Tx, lib: Library, sid: number, parentId: number | null, name = 'New part'): number {
  liveSeries(lib, sid)
  if (parentId !== null) partRow(lib, sid, parentId)
  if (partDepth(lib, parentId) + 1 > PART_MAX_DEPTH) throw new Error(DEPTH_MSG)
  const sibs = siblings(lib, sid, parentId)
  const id = tx.insert('series_parts', {
    series_id: sid,
    part_no: nextPartNo(lib, sid),
    label: name.trim() || 'New part',
    cover_photo_id: null,
    notes: '',
    parent_id: parentId,
    sort_order: 1
  })
  sibs.forEach((p, i) => tx.set('series_parts', p, 'sort_order', i + 2))
  tx.touchedTables.add('series')
  return id
}

export interface PartPatch {
  name?: string
  brief?: string
  kind?: 'part' | 'feature'
  slug?: string
  summary?: string
  writeup?: string
  dateLabel?: string
  notes?: string
  coverPhotoId?: number | null
  primaryNodeId?: number | null
}

/** Change a Part's name, texts, cover or Primary Facet. */
export function updatePart(tx: Tx, lib: Library, sid: number, partId: number, patch: PartPatch): void {
  partRow(lib, sid, partId)
  if (patch.name !== undefined) {
    const n = patch.name.trim()
    if (!n) throw new Error('A part needs a name.')
    tx.set('series_parts', partId, 'label', n)
  }
  if (patch.summary !== undefined) tx.set('series_parts', partId, 'summary', patch.summary.trim())
  if (patch.writeup !== undefined) tx.set('series_parts', partId, 'writeup', patch.writeup)
  if (patch.dateLabel !== undefined) tx.set('series_parts', partId, 'date_label', patch.dateLabel.trim())
  if (patch.notes !== undefined) tx.set('series_parts', partId, 'notes', patch.notes)
  if (patch.brief !== undefined) tx.set('series_parts', partId, 'brief', patch.brief)
  if (patch.kind !== undefined || patch.slug !== undefined) {
    const cur = lib.db.prepare('SELECT kind, slug, label FROM series_parts WHERE id = ?').get(partId) as { kind: string; slug: string; label: string }
    const kind = patch.kind ?? (cur.kind as 'part' | 'feature')
    let slug = patch.slug !== undefined ? slugify(patch.slug) : cur.slug
    if (kind === 'feature') {
      if (!slug) slug = slugify(patch.name ?? cur.label)
      slug = freeFeatureSlug(lib, slug, partId)
    }
    tx.set('series_parts', partId, 'kind', kind)
    tx.set('series_parts', partId, 'slug', kind === 'feature' ? slug : cur.slug)
  }
  if (patch.primaryNodeId !== undefined) {
    if (patch.primaryNodeId !== null) {
      const f = facetKeyOfNode(lib, patch.primaryNodeId)
      if (!f || f.kind !== 'facet') throw new Error('A part\'s Primary Facet must come from one of the Facets.')
    }
    tx.set('series_parts', partId, 'primary_node_id', patch.primaryNodeId)
  }
  if (patch.coverPhotoId !== undefined) {
    if (patch.coverPhotoId !== null) {
      const inside = [partId, ...descendants(lib, partId)]
      const ok = lib.db
        .prepare(`SELECT 1 FROM series_part_members WHERE photo_id = ? AND part_id IN (${inside.join(',')})`)
        .get(patch.coverPhotoId)
      if (!ok) throw new Error('The cover must be one of the part\'s photos.')
    }
    tx.set('series_parts', partId, 'cover_photo_id', patch.coverPhotoId)
  }
  tx.touchedTables.add('series')
}

/**
 * Move a Part: under another Part (or the top level, `parentId` null), placed before `beforeId` (or last).
 * Its sub-parts move with it. Refuses a cycle or more than three levels. [test]
 */
export function movePart(tx: Tx, lib: Library, sid: number, partId: number, parentId: number | null, beforeId: number | null = null): void {
  partRow(lib, sid, partId)
  if (parentId !== null) {
    partRow(lib, sid, parentId)
    if (parentId === partId || descendants(lib, partId).includes(parentId)) throw new Error('A part cannot be moved inside itself.')
  }
  if (partDepth(lib, parentId) + height(lib, partId) > PART_MAX_DEPTH) throw new Error(DEPTH_MSG)
  tx.set('series_parts', partId, 'parent_id', parentId)
  const sibs = siblings(lib, sid, parentId, partId)
  const at = beforeId !== null ? sibs.indexOf(beforeId) : -1
  if (at >= 0) sibs.splice(at, 0, partId)
  else sibs.push(partId)
  sibs.forEach((p, i) => tx.set('series_parts', p, 'sort_order', i + 1))
  tx.touchedTables.add('series')
}

/**
 * Delete a Part. Its own photos go to the parent level (they stay in the Series; under a parent Part they join
 * that Part), its sub-parts move up one level into its place. The row is kept (deleted) so its number is never
 * reused. [test]
 */
export function deletePart(tx: Tx, lib: Library, sid: number, partId: number): { photos: number; subparts: number } {
  const p = partRow(lib, sid, partId)
  const own = (lib.db.prepare('SELECT id, photo_id FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id').all(partId) as { id: number; photo_id: number }[])
  if (p.parent_id !== null) addToPart(tx, lib, sid, p.parent_id, own.map((r) => r.photo_id))
  for (const r of own) tx.delete('series_part_members', r.id)
  const kids = siblings(lib, sid, partId)
  const sibs = siblings(lib, sid, p.parent_id)
  const at = sibs.indexOf(partId)
  sibs.splice(at, 1, ...kids)
  for (const k of kids) tx.set('series_parts', k, 'parent_id', p.parent_id)
  sibs.forEach((x, i) => tx.set('series_parts', x, 'sort_order', i + 1))
  tx.set('series_parts', partId, 'deleted', 1)
  tx.touchedTables.add('series')
  return { photos: own.length, subparts: kids.length }
}

/** Put photos into a Part (copy: they stay in any other Part). Photos not yet in the Series are added to it. */
export function addToPart(tx: Tx, lib: Library, sid: number, partId: number, ids: number[]): number {
  partRow(lib, sid, partId)
  const inSeries = new Set((lib.db.prepare('SELECT photo_id FROM series_members WHERE series_id = ?').all(sid) as { photo_id: number }[]).map((r) => r.photo_id))
  const missing = ids.filter((id) => !inSeries.has(id))
  if (missing.length) addMembers(tx, lib, sid, missing)
  const have = new Set((lib.db.prepare('SELECT photo_id FROM series_part_members WHERE part_id = ?').all(partId) as { photo_id: number }[]).map((r) => r.photo_id))
  let pos = (lib.db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS n FROM series_part_members WHERE part_id = ?').get(partId) as { n: number }).n
  // New photos join in Series order.
  const order = new Map(
    (lib.db.prepare('SELECT photo_id, position FROM series_members WHERE series_id = ?').all(sid) as { photo_id: number; position: number }[]).map((r) => [r.photo_id, r.position])
  )
  const fresh = [...new Set(ids)].filter((id) => !have.has(id)).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
  for (const id of fresh) tx.insert('series_part_members', { part_id: partId, photo_id: id, sort_order: ++pos })
  tx.touchedTables.add('series')
  return fresh.length
}

/**
 * A Feature Part's web name (0.8.0): lower-case words joined by hyphens, unique among the library's Feature Parts
 * ("-2", "-3"… is added when taken). It may equal a Feature tag's slug: then the tag and the Part are one Feature. [test]
 */
export function freeFeatureSlug(lib: Library, want: string, exceptPart: number | null = null): string {
  const base = slugify(want) || 'feature'
  const taken = new Set((lib.db.prepare("SELECT slug FROM series_parts WHERE kind = 'feature' AND deleted = 0 AND id IS NOT ?").all(exceptPart) as { slug: string }[]).map((r) => r.slug))
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

/** Mark photos as key (important) in a Part, or not (0.8.0). Like a cover, but several can be key. [test] */
export function setKeyPhotos(tx: Tx, lib: Library, sid: number, partId: number, ids: number[], on: boolean): number {
  partRow(lib, sid, partId)
  const want = new Set(ids)
  let n = 0
  for (const r of lib.db.prepare('SELECT id, photo_id FROM series_part_members WHERE part_id = ?').all(partId) as { id: number; photo_id: number }[])
    if (want.has(r.photo_id) && tx.set('series_part_members', r.id, 'is_key', on ? 1 : 0)) n++
  tx.touchedTables.add('series')
  return n
}

/** Take photos out of one Part. They stay in the Series and in any other Part. [test] */
export function takeOutOfPart(tx: Tx, lib: Library, sid: number, partId: number, ids: number[]): number {
  partRow(lib, sid, partId)
  const want = new Set(ids)
  let n = 0
  for (const r of lib.db.prepare('SELECT id, photo_id FROM series_part_members WHERE part_id = ?').all(partId) as { id: number; photo_id: number }[])
    if (want.has(r.photo_id) && tx.delete('series_part_members', r.id)) n++
  tx.touchedTables.add('series')
  return n
}

/**
 * Move photos into a Part (`toPart`), or out to the Series itself (`toPart` null = "Not in a part").
 * `fromPart`: the Part they were shown in; they leave it. When they were shown for the whole Series or
 * "Not in a part" (`fromPart` null), a move takes them out of every other Part. [test]
 */
export function movePhotosToPart(tx: Tx, lib: Library, sid: number, ids: number[], fromPart: number | null, toPart: number | null): number {
  liveSeries(lib, sid)
  if (toPart !== null) addToPart(tx, lib, sid, toPart, ids)
  const want = new Set(ids)
  const rows = lib.db
    .prepare('SELECT pm.id, pm.photo_id, pm.part_id FROM series_part_members pm JOIN series_parts sp ON sp.id = pm.part_id WHERE sp.series_id = ?')
    .all(sid) as { id: number; photo_id: number; part_id: number }[]
  for (const r of rows) {
    if (!want.has(r.photo_id) || r.part_id === toPart) continue
    if (fromPart === null || r.part_id === fromPart) tx.delete('series_part_members', r.id)
  }
  tx.touchedTables.add('series')
  return ids.length
}

/** Put a Part's photos in a manual order (photos not listed keep their place after). */
export function reorderPart(tx: Tx, lib: Library, sid: number, partId: number, ordered: number[]): void {
  partRow(lib, sid, partId)
  const rows = lib.db.prepare('SELECT id, photo_id FROM series_part_members WHERE part_id = ? ORDER BY sort_order, id').all(partId) as { id: number; photo_id: number }[]
  const byPhoto = new Map(rows.map((r) => [r.photo_id, r.id]))
  const rest = rows.map((r) => r.photo_id).filter((p) => !ordered.includes(p))
  ;[...ordered.filter((p) => byPhoto.has(p)), ...rest].forEach((pid, i) => tx.set('series_part_members', byPhoto.get(pid)!, 'sort_order', i + 1))
  tx.touchedTables.add('series')
}

/**
 * Delete a Series permanently (0.7.0). Undo works until the library is closed; then its links are cleared
 * (Library.purgeDeletedSeries). The Series ID stays in the registry and is never reused. Photos are not affected. [test]
 */
export function deleteSeries(tx: Tx, lib: Library, sid: number): number {
  liveSeries(lib, sid)
  const n = (lib.db.prepare('SELECT COUNT(*) AS n FROM series_members WHERE series_id = ?').get(sid) as { n: number }).n
  tx.set('series', sid, 'deleted', 1)
  tx.set('series', sid, 'retired', 1)
  // Members are listed as changed so their tiles stop showing the Series.
  for (const r of lib.db.prepare('SELECT photo_id FROM series_members WHERE series_id = ?').all(sid) as { photo_id: number }[]) tx.touchedPhotos.add(r.photo_id)
  tx.touchedTables.add('series')
  return n
}

/** A new Series with the same Facets, keywords and Part tree (names only), and no photos. */
export function duplicateStructure(tx: Tx, lib: Library, sid: number): number {
  const src = readSeriesFull(lib, [sid])[0]
  if (!src) throw new Error('That Series no longer exists.')
  const id = createSeries(tx, lib, { title: freeTitle(lib, `${src.title} (copy)`), primaryNodeId: src.primaryNodeId, themeRationale: src.themeRationale, summary: src.summary, photoIds: [] })
  for (const n of src.supporting) if (!src.secondary.includes(n)) setSupporting(tx, lib, id, n, true)
  for (const n of src.secondary) setSecondary(tx, lib, id, n, true)
  const map = new Map<number, number>()
  for (const p of src.parts) {
    const nid = tx.insert('series_parts', {
      series_id: id,
      part_no: nextPartNo(lib, id),
      label: p.name,
      cover_photo_id: null,
      notes: '',
      summary: p.summary,
      date_label: p.dateLabel,
      primary_node_id: p.primaryNodeId,
      parent_id: p.parentId !== null ? map.get(p.parentId) ?? null : null,
      sort_order: p.order
    })
    map.set(p.id, nid)
  }
  return id
}

export function setPlace(tx: Tx, lib: Library, sid: number, nodeId: number, on: boolean): void {
  const row = lib.db.prepare('SELECT id FROM series_places WHERE series_id = ? AND node_id = ?').get(sid, nodeId) as { id: number } | undefined
  if (on && !row) tx.insert('series_places', { series_id: sid, node_id: nodeId })
  else if (!on && row) tx.delete('series_places', row.id)
  tx.touchedTables.add('series')
}

/** Soft retire. The Series ID is never reused. */
export function retireSeries(tx: Tx, sid: number): void {
  tx.set('series', sid, 'retired', 1)
  tx.touchedTables.add('series')
}

/**
 * "Apply Series keywords to member photos": an explicit, previewed, undoable action.
 * Series keywords never reach the photos silently.
 */
export function applySeriesKeywords(tx: Tx, lib: Library, sid: number, nodeIds: number[]): number {
  const members = (lib.db.prepare('SELECT photo_id FROM series_members WHERE series_id = ?').all(sid) as { photo_id: number }[]).map(
    (r) => r.photo_id
  )
  let n = 0
  for (const node of nodeIds) n += assignNode(tx, lib, members, node, { provenance: 'series' })
  return n
}

/**
 * Warn when a Series would largely repeat another: more than 80% of its photos are shared with a Series
 * that has the same primary keyword or a similar title. The user may proceed.
 */
export function overlapWarnings(
  lib: Library,
  q: { photoIds: number[]; primaryNodeId: number | null; title: string; excludeId?: number | null }
): OverlapWarning[] {
  if (!q.photoIds.length) return []
  const mine = new Set(q.photoIds)
  const norm = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const t = norm(q.title)
  const out: OverlapWarning[] = []
  for (const s of readSeriesFull(lib)) {
    if (s.id === q.excludeId) continue
    const shared = s.members.filter((m) => mine.has(m)).length
    const pct = shared / mine.size
    if (pct <= 0.8) continue
    const other = norm(s.title)
    const similar = !!t && !!other && (t === other || t.includes(other) || other.includes(t))
    const same = q.primaryNodeId !== null && s.primaryNodeId === q.primaryNodeId
    if (same || similar)
      out.push({ seriesId: s.id, publicId: s.publicId, title: s.title, shared, pct: Math.round(pct * 100), reason: same ? 'same primary keyword' : 'similar title' })
  }
  return out
}

export interface SeriesRegistryRow {
  publicId: string
  title: string
  state: 'active' | 'retired' | 'deleted'
  issuedAt: string
  titles: string[] // earlier titles, oldest first
  aliases: string[]
}

export function readSeriesRegistry(lib: Library): SeriesRegistryRow[] {
  const rows = lib.db
    .prepare(
      `SELECT r.public_id, r.title AS first_title, r.issued_at, r.state AS rstate, s.id, s.title, s.retired, s.deleted
       FROM series_registry r LEFT JOIN series s ON s.public_id = r.public_id ORDER BY r.public_id`
    )
    .all() as { public_id: string; first_title: string; issued_at: string; rstate: string; id: number | null; title: string | null; retired: number | null; deleted: number | null }[]
  return rows.map((r) => {
    const titles =
      r.id === null
        ? []
        : (lib.db.prepare("SELECT old_name FROM name_history WHERE kind = 'series_title' AND row_id = ? ORDER BY id").all(r.id) as { old_name: string }[]).map(
            (x) => x.old_name
          )
    const aliases =
      r.id === null
        ? []
        : (lib.db.prepare("SELECT alias FROM aliases WHERE target_kind = 'series' AND target_id = ?").all(r.id) as { alias: string }[]).map((x) => x.alias)
    return {
      publicId: r.public_id,
      title: r.title ?? r.first_title,
      state: r.deleted === 1 || r.rstate === 'deleted' ? 'deleted' : r.id !== null && r.retired === 0 ? 'active' : 'retired',
      issuedAt: r.issued_at,
      titles,
      aliases
    }
  })
}

/** Change history of one Series and its member, keyword, place and featured lists. */
export function seriesHistory(lib: Library, sid: number): { at: string; label: string; field: string; oldValue: unknown; newValue: unknown; undone: boolean }[] {
  const rows = lib.db
    .prepare(
      `SELECT o.at, o.label, o.undone, c.tbl, c.op, c.field, c.old_value, c.new_value FROM changes c JOIN operations o ON o.id = c.op_id
       WHERE (c.tbl = 'series' AND c.row_id = ?)
          OR (c.tbl IN ('series_members','series_featured','series_nodes','series_places','series_parts')
              AND COALESCE(json_extract(c.new_value, '$.series_id'), json_extract(c.old_value, '$.series_id')) = ?)
       ORDER BY c.id DESC LIMIT 400`
    )
    .all(sid, sid) as { at: string; label: string; undone: number; tbl: string; op: string; field: string | null; old_value: string | null; new_value: string | null }[]
  const parse = (v: string | null): unknown => {
    try {
      return v === null ? null : JSON.parse(v)
    } catch {
      return v
    }
  }
  const tblName: Record<string, string> = { series_members: 'members', series_featured: 'featured', series_nodes: 'supporting keywords', series_places: 'places', series_parts: 'parts' }
  return rows.map((r) => ({
    at: r.at,
    label: r.label,
    undone: r.undone === 1,
    field: r.tbl === 'series' ? r.field ?? (r.op === 'insert' ? 'created' : r.op) : `${tblName[r.tbl]} (${r.op === 'insert' ? 'added' : 'removed'})`,
    oldValue: r.tbl === 'series' ? parse(r.old_value) : null,
    newValue: r.tbl === 'series' ? parse(r.new_value) : null
  }))
}

/**
 * Publishing history of a Series per website (0.7.0, spec 2.6), from publishes and publish_items:
 * when it first went live and the last publish that changed it. Parts show the Series' history.
 */
export function seriesPublishHistory(lib: Library, sid: number): { siteId: number; since: string | null; lastChanged: string | null; removed: string | null }[] {
  const pub = lib.db.prepare('SELECT public_id FROM series WHERE id = ?').get(sid) as { public_id: string } | undefined
  if (!pub) return []
  const rows = lib.db
    .prepare(
      `SELECT p.site_id, p.publish_id, i.change FROM publish_items i JOIN publishes p ON p.id = i.publish_id
       WHERE i.kind = 'series' AND i.public_id = ? AND p.state IN ('live', 'by_hand') AND p.rollback_of IS NULL ORDER BY p.id`
    )
    .all(pub.public_id) as { site_id: number; publish_id: string; change: string }[]
  const out = new Map<number, { siteId: number; since: string | null; lastChanged: string | null; removed: string | null }>()
  for (const r of rows) {
    const h = out.get(r.site_id) ?? { siteId: r.site_id, since: null, lastChanged: null, removed: null }
    if (r.change === 'new') { h.since = r.publish_id; h.lastChanged = null; h.removed = null }
    else if (r.change === 'changed') h.lastChanged = r.publish_id
    else if (r.change === 'removed') h.removed = r.publish_id
    out.set(r.site_id, h)
  }
  return [...out.values()]
}
