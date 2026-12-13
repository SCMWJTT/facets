// Catalogue operations: reading photos, editing, trees and nodes, shoots, sets, naming.
import type {
  Delta,
  FieldEdit,
  TNode,
  Tree,
  HistoryEntry,
  ImportRecord,
  PasteSpec,
  PhotoRow,
  PhotoSet,
  Settings,
  Series,
  Shoot,
  Snapshot,
  Domain,
  Identity
} from '@shared/types'
import { PHOTO_FIELDS, type EditableField } from '@shared/types'
import { isPath, parsePath } from '@shared/kwpath'
import { Library, Tx, nowIso, type ActionOutcome } from '../db/library'
import { publishedName } from '@shared/naming'
import { readSeriesFull } from './series'
import { readSites } from './sites'
import { readFeatures } from './features'
import { readGroups } from './groups'
import { readImageObjects } from './imageobjects'

const b = (v: unknown): boolean => v === 1 || v === true

// ---------------------------------------------------------------- reading

export interface PhotoLinks {
  nodes: number[]
  internal: number[]
  privateNodes: number[]
  sets: number[]
  series: number[]
  sites: number[]
  siteTicks: number[]
  siteChanged: number[]
  features: number[]
  groups: number[]
  brief: string
  identity: Identity[]
}

const NO_ID: Identity[] = []
function parseIdentity(t: string): Identity[] {
  try {
    const v = JSON.parse(t)
    return Array.isArray(v) ? v : NO_ID
  } catch {
    return NO_ID
  }
}

export function mapPhoto(r: Record<string, unknown>, l: PhotoLinks): PhotoRow {
  return {
    id: r.id as number,
    rawKey: r.raw_key as string,
    variantNo: r.variant_no as number,
    publicId: (r.public_id as string) ?? null,
    publishedName: (r.published_name as string) ?? null,
    status: r.status as PhotoRow['status'],
    title: r.title as string,
    caption: r.caption as string,
    note: r.note as string,
    alt: r.alt as string,
    rating: r.rating as number,
    creator: r.creator as string,
    copyright: r.copyright as string,
    licence: r.licence as string,
    credit: r.credit as string,
    shootId: (r.shoot_id as number) ?? null,
    lat: (r.lat as number) ?? null,
    lon: (r.lon as number) ?? null,
    elevation: (r.elevation as number) ?? null,
    camLat: (r.cam_lat as number) ?? null,
    camLon: (r.cam_lon as number) ?? null,
    camEle: (r.cam_ele as number) ?? null,
    posSource: r.pos_source as PhotoRow['posSource'],
    showElevation: b(r.show_elevation),
    precision: r.precision as PhotoRow['precision'],
    locationState: r.location_state as PhotoRow['locationState'],
    people: b(r.people),
    privatePlace: b(r.private_place),
    privacy: r.privacy as PhotoRow['privacy'],
    captured: (r.captured as string) ?? null,
    width: r.width as number,
    height: r.height as number,
    cameraBody: r.camera_body as string,
    lens: r.lens as string,
    focal: (r.focal as number) ?? null,
    aperture: (r.aperture as number) ?? null,
    shutter: r.shutter as string,
    iso: (r.iso as number) ?? null,
    filePath: r.file_path as string,
    fileOffline: b(r.file_offline),
    filterBatch: r.filter_batch as string,
    thumbVer: r.thumb_ver as number,
    importedAt: r.imported_at as string,
    modifiedAt: r.modified_at as string,
    exportedAt: (r.exported_at as string) ?? null,
    ...l
  }
}

function groupLinks(lib: Library, sql: string, ids?: number[]): Map<number, number[]> {
  const m = new Map<number, number[]>()
  const rows = (
    ids ? lib.db.prepare(sql + ` AND photo_id IN (${ids.join(',')})`).all() : lib.db.prepare(sql).all()
  ) as { photo_id: number; v: number }[]
  for (const r of rows) {
    let a = m.get(r.photo_id)
    if (!a) m.set(r.photo_id, (a = []))
    a.push(r.v)
  }
  return m
}

const NONE: number[] = []

export function readPhotos(lib: Library, ids?: number[]): PhotoRow[] {
  if (ids && ids.length === 0) return []
  const out: PhotoRow[] = []
  const chunks: (number[] | undefined)[] = []
  if (ids) for (let i = 0; i < ids.length; i += 5000) chunks.push(ids.slice(i, i + 5000))
  else chunks.push(undefined)
  for (const chunk of chunks) {
    const where = chunk ? `WHERE retired = 0 AND id IN (${chunk.join(',')})` : 'WHERE retired = 0'
    const rows = lib.db.prepare(`SELECT * FROM photos ${where}`).all() as Record<string, unknown>[]
    const nodes = groupLinks(lib, 'SELECT photo_id, node_id AS v FROM photo_nodes WHERE 1=1', chunk)
    const internal = groupLinks(lib, "SELECT photo_id, node_id AS v FROM photo_nodes WHERE domain = 'internal'", chunk)
    const priv = groupLinks(lib, "SELECT photo_id, node_id AS v FROM photo_nodes WHERE domain = 'private'", chunk)
    const sets = groupLinks(lib, 'SELECT photo_id, set_id AS v FROM set_members WHERE 1=1', chunk)
    const series = groupLinks(
      lib,
      'SELECT m.photo_id, m.series_id AS v FROM series_members m JOIN series s ON s.id = m.series_id WHERE s.retired = 0 AND s.deleted = 0',
      chunk
    )
    const sites = groupLinks(lib, "SELECT photo_id, site_id AS v FROM photo_sites WHERE state = 'published'", chunk)
    const ticks = groupLinks(lib, 'SELECT photo_id, site_id AS v FROM photo_sites WHERE ticked = 1', chunk)
    const feats = groupLinks(lib, 'SELECT photo_id, feature_id AS v FROM photo_features WHERE 1 = 1', chunk)
    const groups = groupLinks(lib, 'SELECT photo_id, group_id AS v FROM working_group_members WHERE 1 = 1', chunk)
    const ed = new Map<number, { brief: string; identity: string }>()
    for (const r of lib.db.prepare(`SELECT photo_id, brief, identity FROM photo_editorial${chunk ? ` WHERE photo_id IN (${chunk.join(',')})` : ''}`).all() as { photo_id: number; brief: string; identity: string }[]) ed.set(r.photo_id, r)
    const changed = groupLinks(
      lib,
      `SELECT ps.photo_id, ps.site_id AS v FROM photo_sites ps JOIN photos ph ON ph.id = ps.photo_id
       WHERE ps.state = 'published' AND ps.published_at IS NOT NULL AND ph.modified_at > ps.published_at`,
      chunk
    )
    for (const r of rows) {
      const id = r.id as number
      out.push(
        mapPhoto(r, {
          nodes: nodes.get(id) ?? [],
          internal: internal.get(id) ?? NONE,
          privateNodes: priv.get(id) ?? NONE,
          sets: sets.get(id) ?? [],
          series: series.get(id) ?? NONE,
          sites: sites.get(id) ?? NONE,
          siteTicks: ticks.get(id) ?? NONE,
          siteChanged: changed.get(id) ?? NONE,
          features: feats.get(id) ?? NONE,
          groups: groups.get(id) ?? NONE,
          brief: ed.get(id)?.brief ?? '',
          identity: ed.has(id) ? parseIdentity(ed.get(id)!.identity) : NO_ID
        })
      )
    }
  }
  return out
}

export function readTrees(lib: Library): Tree[] {
  return (lib.db.prepare('SELECT * FROM trees ORDER BY sort_order, id').all() as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    key: r.key as string,
    name: r.name as string,
    kind: r.kind as Tree['kind'],
    icon: r.icon as string,
    definition: r.definition as string,
    multi: b(r.multi),
    levels: JSON.parse(r.levels as string),
    hasPosition: b(r.has_position),
    domainDefault: r.domain_default as Domain,
    sortOrder: r.sort_order as number,
    archived: b(r.archived),
    hidden: b(r.hidden)
  }))
}

function readXrefs(lib: Library): Map<number, number[]> {
  const m = new Map<number, number[]>()
  for (const r of lib.db.prepare('SELECT node_id AS a, other_node_id AS b FROM node_xrefs').all() as { a: number; b: number }[]) {
    m.set(r.a, [...(m.get(r.a) ?? []), r.b])
    m.set(r.b, [...(m.get(r.b) ?? []), r.a])
  }
  return m
}

export function readNodes(lib: Library): TNode[] {
  const xrefs = readXrefs(lib)
  return (lib.db.prepare('SELECT * FROM nodes').all() as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    treeId: r.tree_id as number,
    parentId: (r.parent_id as number) ?? null,
    publicId: r.public_id as string,
    label: r.label as string,
    aliases: JSON.parse(r.aliases as string),
    shortCode: r.short_code as string,
    description: r.description as string,
    coverPhotoId: (r.cover_photo_id as number) ?? null,
    sortOrder: r.sort_order as number,
    refs: JSON.parse(r.refs as string),
    lat: (r.lat as number) ?? null,
    lon: (r.lon as number) ?? null,
    zoom: (r.zoom as number) ?? null,
    domain: r.domain as TNode['domain'],
    hidden: b(r.hidden),
    retired: b(r.retired),
    mergedInto: (r.merged_into as number) ?? null,
    brief: (r.brief as string) ?? '',
    xrefs: xrefs.get(r.id as number) ?? []
  }))
}

export function readShoots(lib: Library): Shoot[] {
  return (lib.db.prepare('SELECT * FROM shoots WHERE retired = 0 ORDER BY code').all() as Record<string, unknown>[]).map(
    (r) => ({
      id: r.id as number,
      code: r.code as string,
      name: r.name as string,
      description: r.description as string,
      coverPhotoId: (r.cover_photo_id as number) ?? null,
      timeZone: r.time_zone as string,
      clockOffsetMin: r.clock_offset_min as number,
      privacy: r.privacy as Shoot['privacy'],
      archived: b(r.archived),
      nextNumber: r.next_number as number
    })
  )
}

export function readSeries(lib: Library): Series[] {
  return readSeriesFull(lib)
}

export function readSets(lib: Library): PhotoSet[] {
  return (
    lib.db.prepare('SELECT * FROM sets WHERE retired = 0 ORDER BY created_at DESC').all() as Record<string, unknown>[]
  ).map((r) => ({
    id: r.id as number,
    name: r.name as string,
    kind: r.kind as PhotoSet['kind'],
    createdAt: r.created_at as string,
    archived: b(r.archived),
    state: JSON.parse((r.state as string) || '{}')
  }))
}

export function readImports(lib: Library): ImportRecord[] {
  return (lib.db.prepare('SELECT * FROM imports ORDER BY id DESC').all() as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    at: r.at as string,
    folder: r.folder as string,
    scanned: r.scanned as number,
    added: r.added as number,
    known: r.known as number,
    changed: r.changed as number,
    variants: r.variants as number,
    skipped: r.skipped as number,
    setId: (r.set_id as number) ?? null,
    report: JSON.parse(r.report as string)
  }))
}

export function snapshot(lib: Library): Snapshot {
  return {
    photos: readPhotos(lib),
    trees: readTrees(lib),
    nodes: readNodes(lib),
    shoots: readShoots(lib),
    series: readSeries(lib),
    sets: readSets(lib),
    imports: readImports(lib),
    settings: lib.getSettings(),
    sites: readSites(lib),
    features: readFeatures(lib),
    groups: readGroups(lib),
    imageObjects: readImageObjects(lib),
    canUndo: lib.undoLabel(),
    canRedo: lib.redoLabel()
  }
}

/** Build the update the interface needs after an action. */
export function deltaFor(lib: Library, out: Pick<ActionOutcome<unknown>, 'touchedPhotos' | 'touchedTables'>, message?: string): Delta {
  const t = out.touchedTables
  const d: Delta = { canUndo: lib.undoLabel(), canRedo: lib.redoLabel(), message }
  if (t.has('nodes') || t.has('trees') || t.has('node_xrefs')) {
    rebuildClosure(lib)
    d.nodes = readNodes(lib)
    d.trees = readTrees(lib)
  }
  if (t.has('shoots') || t.has('id_registry')) d.shoots = readShoots(lib)
  if ([...t].some((x) => x.startsWith('series')) || t.has('object_sites')) d.series = readSeries(lib)
  if (t.has('sets') || t.has('set_members')) d.sets = readSets(lib)
  if (t.has('sites')) d.sites = readSites(lib)
  if (t.has('features') || t.has('photo_features')) d.features = readFeatures(lib)
  if (t.has('working_groups') || t.has('working_group_members')) d.groups = readGroups(lib)
  if (t.has('image_objects') || t.has('series_parts') || t.has('series') || t.has('sites') || t.has('object_sites')) d.imageObjects = readImageObjects(lib)
  if (out.touchedPhotos.size) {
    const ids = [...out.touchedPhotos]
    d.photos = readPhotos(lib, ids)
    const live = new Set(d.photos.map((p) => p.id))
    d.removedPhotos = ids.filter((id) => !live.has(id))
  }
  return d
}

// ---------------------------------------------------------------- editing photo fields

export function applyEdits(tx: Tx, ids: number[], edits: FieldEdit[]): number {
  const changed = new Set<number>()
  const lib = tx.lib
  for (const e of edits) {
    const col = PHOTO_FIELDS[e.field]
    if (!col) throw new Error(`Unknown field ${e.field}`)
    for (const id of ids) {
      let v = e.value
      if (e.mode && e.mode !== 'replace' && typeof v === 'string') {
        const cur = (lib.db.prepare(`SELECT ${col} AS v FROM photos WHERE id = ?`).get(id) as { v: string }).v ?? ''
        if (e.mode === 'prepend') v = joinText(v, cur)
        else if (e.mode === 'append') v = joinText(cur, v)
        else if (e.mode === 'findReplace') v = e.find ? cur.split(e.find).join(v) : cur
      }
      if (e.field === 'rating') v = Math.max(0, Math.min(5, Math.round(Number(v) || 0)))
      if (tx.set('photos', id, col, v)) changed.add(id)
      if (e.field === 'privatePlace' && v) tx.set('photos', id, 'precision', 'hidden')
    }
  }
  return changed.size
}

/** Different values for different photos in one step (the editing table and paste from a spreadsheet). */
export function applyRowEdits(tx: Tx, rows: { id: number; field: EditableField; value: unknown }[]): number {
  const changed = new Set<number>()
  for (const r of rows) {
    const col = PHOTO_FIELDS[r.field]
    if (!col) throw new Error(`Unknown field ${r.field}`)
    let v = r.value
    if (r.field === 'rating') v = Math.max(0, Math.min(5, Math.round(Number(v) || 0)))
    else if (r.field === 'lat' || r.field === 'lon' || r.field === 'elevation') v = v === '' || v === null || v === undefined ? null : Number(v)
    else if (r.field === 'people' || r.field === 'privatePlace' || r.field === 'showElevation') v = v === true || v === 1 || /^(1|y|yes|true)$/i.test(String(v)) ? 1 : 0
    else if (typeof v !== 'string') v = v === null || v === undefined ? '' : String(v)
    if ((r.field === 'lat' || r.field === 'lon' || r.field === 'elevation') && v !== null && !Number.isFinite(v as number)) throw new Error(`"${r.value}" is not a number`)
    if (tx.set('photos', r.id, col, v)) changed.add(r.id)
  }
  return changed.size
}

/**
 * Title maker (0.7.0): "Base 1", "Base 2"… in the order given (the grid's order), or the same title for all.
 * Existing titles are replaced. One undo step when run in one action. Returns how many titles changed. [test]
 */
export function makeTitles(tx: Tx, ids: number[], base: string, numbered: boolean): number {
  const t = base.trim()
  if (!t) throw new Error('Type a title first.')
  return applyRowEdits(tx, ids.map((id, i) => ({ id, field: 'title' as const, value: numbered ? `${t} ${i + 1}` : t })))
}

function joinText(a: string, c: string): string {
  if (!a) return c
  if (!c) return a
  return /\s$/.test(a) || /^\s/.test(c) ? a + c : a + ' ' + c
}

export function setPosition(tx: Tx, ids: number[], lat: number | null, lon: number | null): number {
  let n = 0
  for (const id of ids) {
    const a = tx.set('photos', id, 'lat', lat)
    const c = tx.set('photos', id, 'lon', lon)
    tx.set('photos', id, 'pos_source', lat === null ? 'none' : 'hand')
    syncLocationState(tx, id, lat !== null)
    if (a || c) n++
  }
  return n
}

/** Keep the location state consistent when a position is set or cleared by hand. */
function syncLocationState(tx: Tx, id: number, hasPosition: boolean): void {
  const cur = (tx.lib.db.prepare('SELECT location_state AS s FROM photos WHERE id = ?').get(id) as { s: string }).s
  if (hasPosition && (cur === 'missing_gps' || cur === 'unknown' || cur === 'not_applicable')) tx.set('photos', id, 'location_state', 'known')
  if (!hasPosition && (cur === 'known' || cur === 'approximate')) tx.set('photos', id, 'location_state', 'unknown')
}

export function resetToCamera(tx: Tx, lib: Library, ids: number[]): number {
  let n = 0
  for (const id of ids) {
    const r = lib.db.prepare('SELECT cam_lat, cam_lon, cam_ele FROM photos WHERE id = ?').get(id) as {
      cam_lat: number | null
      cam_lon: number | null
      cam_ele: number | null
    }
    const a = tx.set('photos', id, 'lat', r.cam_lat)
    const c = tx.set('photos', id, 'lon', r.cam_lon)
    tx.set('photos', id, 'elevation', r.cam_ele)
    tx.set('photos', id, 'pos_source', r.cam_lat === null ? 'none' : 'camera')
    syncLocationState(tx, id, r.cam_lat !== null)
    if (a || c) n++
  }
  return n
}

export function useNodePosition(tx: Tx, lib: Library, ids: number[]): number {
  let n = 0
  for (const id of ids) {
    const r = lib.db
      .prepare(
        `SELECT n.lat, n.lon FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id
         JOIN trees h ON h.id = n.tree_id
         WHERE pn.photo_id = ? AND h.has_position = 1 AND n.lat IS NOT NULL LIMIT 1`
      )
      .get(id) as { lat: number; lon: number } | undefined
    if (!r) continue
    tx.set('photos', id, 'lat', r.lat)
    tx.set('photos', id, 'lon', r.lon)
    tx.set('photos', id, 'pos_source', 'node')
    syncLocationState(tx, id, true)
    n++
  }
  return n
}

export function pasteFields(tx: Tx, lib: Library, sourceId: number, ids: number[], spec: PasteSpec): number {
  const src = readPhotos(lib, [sourceId])[0]
  if (!src) throw new Error('The copied photo no longer exists.')
  const targets = ids.filter((i) => i !== sourceId)
  const before = tx.touchedPhotos.size
  if (spec.fields.length) {
    applyEdits(
      tx,
      targets,
      spec.fields.map((f) => ({ field: f, value: (src as unknown as Record<string, unknown>)[f] }))
    )
  }
  if (spec.fields.includes('lat')) {
    for (const id of targets) tx.set('photos', id, 'pos_source', src.posSource)
  }
  const nodeH = new Map<number, number>()
  for (const n of readNodes(lib)) nodeH.set(n.id, n.treeId)
  for (const h of spec.trees) {
    const srcNodes = src.nodes.filter((n) => nodeH.get(n) === h.id)
    if (h.mode === 'replace') clearTree(tx, lib, targets, h.id)
    for (const n of srcNodes) {
      const domain: Domain = src.internal.includes(n) ? 'internal' : src.privateNodes.includes(n) ? 'private' : 'public'
      assignNode(tx, lib, targets, n, { domain })
    }
  }
  if (spec.shoot && src.shootId) setShoot(tx, lib, targets, src.shootId)
  return Math.max(tx.touchedPhotos.size - before, 0) || tx.touchedPhotos.size
}

// ---------------------------------------------------------------- trees

const PREFIXES: Record<string, string> = {
  subject: 'subj',
  place: 'plc',
  activity: 'act',
  event: 'evt',
  people: 'ppl',
  theme: 'thm',
  location: 'loc'
}

export interface TreeSpec {
  key: string
  name: string
  multi: boolean
  kind?: Tree['kind']
  icon?: string
  definition?: string
  levels?: string[]
  hasPosition?: boolean
  domainDefault?: Domain
  hidden?: boolean
}

export function createTree(tx: Tx, lib: Library, h: TreeSpec): number {
  const key = h.key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  if (!key) throw new Error('A tree needs a key.')
  if (lib.db.prepare('SELECT 1 FROM trees WHERE key = ?').get(key)) throw new Error(`The key "${key}" is already used.`)
  let prefix = PREFIXES[key] ?? key.replace(/-/g, '').slice(0, 4)
  let i = 2
  while (lib.db.prepare('SELECT 1 FROM trees WHERE id_prefix = ?').get(prefix)) prefix = prefix.slice(0, 4) + i++
  const order = (lib.db.prepare('SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM trees').get() as { n: number }).n
  return tx.insert('trees', {
    key,
    name: h.name,
    kind: h.kind ?? 'legacy',
    icon: h.icon ?? '',
    definition: h.definition ?? '',
    multi: h.multi,
    levels: JSON.stringify(h.levels ?? []),
    has_position: !!h.hasPosition,
    domain_default: h.domainDefault ?? 'public',
    hidden: h.hidden ?? (h.kind ?? 'legacy') === 'legacy',
    sort_order: order,
    id_prefix: prefix
  })
}

/** The five Facets and the Location tree (requirements 12.1 and 12.3). */
export const FACET_TREES: (TreeSpec & { top: (string | [string, string[]])[] })[] = [
  {
    key: 'subject', name: 'Subject', kind: 'facet', icon: 'subject', multi: true,
    definition: 'What is the main thing shown?',
    top: [['Living things', ['Plants', 'Animals', 'Fungi']], 'Landscapes', 'Water', 'Sky and weather', 'Built environment', 'Objects', 'Food']
  },
  {
    key: 'activity', name: 'Activity', kind: 'facet', icon: 'activity', multi: true,
    definition: 'What is being done?',
    top: ['Agriculture', 'Fishing', 'Work and industry', 'Food preparation', 'Recreation', 'Sport', 'Travel and sightseeing', 'Daily life']
  },
  {
    key: 'event', name: 'Event', kind: 'facet', icon: 'event', multi: true,
    definition: 'Which specific occasion?',
    top: ['Cultural events', 'Celebrations', 'Exhibitions', 'Competitions', 'Religious observances']
  },
  {
    key: 'people', name: 'People', kind: 'facet', icon: 'people', multi: true,
    definition: 'Who is the focus?',
    top: ['Occupations', 'Groups', 'Portraits', 'Family']
  },
  {
    key: 'theme', name: 'Theme', kind: 'facet', icon: 'theme', multi: true,
    definition: 'Which larger idea?',
    top: ['Environment', 'Heritage', 'Society', 'Economy']
  },
  {
    key: 'place', name: 'Place', kind: 'facet', icon: 'place', multi: true,
    definition: 'Which place is this about? The named place of interest, not its map position.',
    top: ['Beaches and coast', 'Parks and reserves', 'Rivers and waterfalls', 'Towns and villages', 'Estates and farms', 'Landmarks and heritage sites', 'Markets and public spaces']
  },
  {
    key: 'location', name: 'Location', kind: 'location', icon: 'pin', multi: false, hasPosition: true,
    definition: 'Where was it taken? Separate from the Facets and optional.',
    levels: ['Country', 'Island or Region', 'Area', 'Locality', 'Site'],
    top: [['Trinidad and Tobago', ['Trinidad', 'Tobago']]]
  }
]

/** A new library gets the five Facets and the Location tree with their starter top levels. */
export function ensureDefaultTrees(lib: Library): void {
  const n = (lib.db.prepare('SELECT COUNT(*) AS n FROM trees').get() as { n: number }).n
  if (n > 0) {
    addMissingFacets(lib)
    return
  }
  lib.action(
    'Create Facet and Location trees',
    (tx) => {
      for (const spec of FACET_TREES) {
        const tid = createTree(tx, lib, spec)
        for (const t of spec.top) {
          const [label, kids] = typeof t === 'string' ? [t, []] : t
          const id = createNode(tx, lib, tid, null, label)
          if (spec.key === 'people' && label === 'Family') tx.set('nodes', id, 'domain', 'private')
          for (const k of kids) createNode(tx, lib, tid, id, k)
        }
      }
    },
    { undoable: false, source: 'system' }
  )
}

export function updateTree(tx: Tx, id: number, patch: Partial<Tree>): void {
  const map: Record<string, string> = {
    name: 'name',
    multi: 'multi',
    hasPosition: 'has_position',
    archived: 'archived',
    hidden: 'hidden',
    sortOrder: 'sort_order',
    domainDefault: 'domain_default',
    definition: 'definition'
  }
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'levels') tx.set('trees', id, 'levels', JSON.stringify(v))
    else if (map[k]) tx.set('trees', id, map[k], v)
  }
}

function nextPublicId(lib: Library, treeId: number): string {
  const h = lib.db.prepare('SELECT id_prefix, next_public FROM trees WHERE id = ?').get(treeId) as {
    id_prefix: string
    next_public: number
  }
  // Updated outside the undo log on purpose: public ids are never reused.
  lib.db.prepare('UPDATE trees SET next_public = next_public + 1 WHERE id = ?').run(treeId)
  return `${h.id_prefix}-${String(h.next_public).padStart(4, '0')}`
}

export function createNode(tx: Tx, lib: Library, treeId: number, parentId: number | null, label: string): number {
  const clean = label.trim()
  if (!clean) throw new Error('A node needs a label.')
  const order = (
    lib.db
      .prepare('SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM nodes WHERE tree_id = ? AND parent_id IS ?')
      .get(treeId, parentId) as { n: number }
  ).n
  const id = tx.insert('nodes', {
    tree_id: treeId,
    parent_id: parentId,
    public_id: nextPublicId(lib, treeId),
    label: clean,
    sort_order: order
  })
  // Keep the derived ancestor table current so later steps in the same action can use it.
  lib.db.prepare('INSERT OR IGNORE INTO node_closure VALUES (?, ?, 0)').run(id, id)
  if (parentId !== null)
    lib.db
      .prepare('INSERT OR IGNORE INTO node_closure SELECT ancestor, ?, depth + 1 FROM node_closure WHERE descendant = ?')
      .run(id, parentId)
  return id
}

/** Find a node by label path under a hierarchy, creating missing nodes. */
export function findOrCreatePath(tx: Tx, lib: Library, treeId: number, labels: string[], under: number | null = null): number | null {
  let parent: number | null = under
  for (const raw of labels) {
    const label = raw.trim()
    if (!label) continue
    const found = lib.db
      .prepare('SELECT id FROM nodes WHERE tree_id = ? AND parent_id IS ? AND label = ? COLLATE NOCASE AND retired = 0 LIMIT 1')
      .get(treeId, parent, label) as { id: number } | undefined
    parent = found ? found.id : createNode(tx, lib, treeId, parent, label)
  }
  return parent
}

/** Quick keywords (0.5.0): trimmed, empty ones dropped, duplicates (ignoring case) kept once. */
export function cleanKeywords(words: string[]): string[] {
  return [...new Map(words.map((w) => w.trim()).filter(Boolean).map((w) => [w.toLowerCase(), w] as [string, string])).values()]
}

/** Assign loose keywords under Subject › Unsorted, creating an entry only when none of that name exists there. Returns how many. */
export function addQuickKeywords(tx: Tx, lib: Library, ids: number[], words: string[]): number {
  const tree = lib.db.prepare("SELECT id FROM trees WHERE key = 'subject'").get() as { id: number } | undefined
  if (!tree) throw new Error('The Subject Facet is missing from this library.')
  let n = 0
  for (const w of cleanKeywords(words)) {
    const id = isPath(w) ? resolveKeywordPath(tx, lib, w) : findOrCreatePath(tx, lib, tree.id, ['Unsorted', w])
    if (id) { assignNode(tx, lib, ids, id); n++ }
  }
  return n
}

/**
 * Turn a typed path ("Birds > Hummingbirds > Copper-rumped") into a keyword, creating what is missing (0.8.0):
 * 1. "Tree: A > B" or a first label that is a tree's name: from the top of that tree;
 * 2. else, when a Facet keyword is labelled like the first label (or has it as an alternate name), continue under
 *    it (Subject first when several);
 * 3. else the whole path goes under Subject › Unsorted, keeping its structure, ready to be placed in Hierarchies.
 * Returns the last keyword's id. [test]
 */
export function resolveKeywordPath(tx: Tx, lib: Library, text: string): number | null {
  const { tree: tname, labels: raw } = parsePath(text)
  let labels = raw
  if (!labels.length) return null
  const trees = lib.db.prepare('SELECT id, key, name, kind FROM trees WHERE archived = 0').all() as { id: number; key: string; name: string; kind: string }[]
  const byName = (n: string) => trees.find((t) => t.name.toLowerCase() === n.toLowerCase() || t.key.toLowerCase() === n.toLowerCase())
  let t = tname ? byName(tname) : undefined
  if (!t && !tname && labels.length > 1 && byName(labels[0])) {
    t = byName(labels[0])
    labels = labels.slice(1)
  }
  if (t) return findOrCreatePath(tx, lib, t.id, labels)
  const facetIds = trees.filter((x) => x.kind === 'facet').map((x) => x.id)
  const cands = (lib.db.prepare(`SELECT id, tree_id, aliases, label FROM nodes WHERE retired = 0 AND tree_id IN (${facetIds.join(',') || 0})`).all() as { id: number; tree_id: number; aliases: string; label: string }[])
    .filter((n) => n.label.toLowerCase() === labels[0].toLowerCase() || (JSON.parse(n.aliases || '[]') as string[]).some((a) => a.toLowerCase() === labels[0].toLowerCase()))
  const subj = trees.find((x) => x.key === 'subject')
  if (cands.length) {
    const pick = cands.find((c) => c.tree_id === subj?.id) ?? cands[0]
    return labels.length > 1 ? findOrCreatePath(tx, lib, pick.tree_id, labels.slice(1), pick.id) : pick.id
  }
  if (!subj) throw new Error('The Subject Facet is missing from this library.')
  return findOrCreatePath(tx, lib, subj.id, ['Unsorted', ...labels])
}

export function updateNode(tx: Tx, id: number, patch: Partial<TNode>): void {
  const map: Record<string, string> = {
    label: 'label',
    shortCode: 'short_code',
    domain: 'domain',
    hidden: 'hidden',
    description: 'description',
    brief: 'brief',
    coverPhotoId: 'cover_photo_id',
    sortOrder: 'sort_order',
    lat: 'lat',
    lon: 'lon',
    zoom: 'zoom',
    retired: 'retired'
  }
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'aliases') tx.set('nodes', id, 'aliases', JSON.stringify(v))
    else if (k === 'shortCode' && v) {
      const code = String(v).trim().toUpperCase()
      const tree = (tx.lib.db.prepare('SELECT tree_id FROM nodes WHERE id = ?').get(id) as { tree_id: number }).tree_id
      if (tx.lib.db.prepare('SELECT 1 FROM nodes WHERE tree_id = ? AND short_code = ? AND id != ?').get(tree, code, id))
        throw new Error(`The short code ${code} is already used in this tree.`)
      tx.set('nodes', id, 'short_code', code)
    }
    else if (k === 'refs') tx.set('nodes', id, 'refs', JSON.stringify(v))
    else if (map[k]) tx.set('nodes', id, map[k], k === 'label' ? String(v).trim() : v)
  }
}

/** All descendants of a node (any depth), not including itself. */
function nodeDescendants(lib: Library, id: number): number[] {
  const st = lib.db.prepare('SELECT id FROM nodes WHERE parent_id = ?')
  const out: number[] = []
  const walk = (x: number): void => {
    for (const r of st.all(x) as { id: number }[]) {
      out.push(r.id)
      if (out.length < 100000) walk(r.id)
    }
  }
  walk(id)
  return out
}

function treeInfo(lib: Library, treeId: number): { kind: string; key: string } {
  return lib.db.prepare('SELECT kind, key FROM trees WHERE id = ?').get(treeId) as { kind: string; key: string }
}

/**
 * Move a keyword (with its sub-keywords and all its photo and Series assignments) under `newParent` (or to the top
 * of `targetTree`), placed before `beforeId` or last. Works across trees (0.7.0): that is how imported keywords are
 * sorted into the Facets. The Location tree only takes Location entries, and its entries stay in it. Public IDs
 * never change. Moving out of a keyword tree into a Facet makes its Internal (Lightroom) tags Public. [test]
 */
export function moveNode(tx: Tx, lib: Library, id: number, newParent: number | null, beforeId?: number | null, targetTree?: number): void {
  const me = lib.db.prepare('SELECT tree_id FROM nodes WHERE id = ?').get(id) as { tree_id: number } | undefined
  if (!me) throw new Error('That keyword no longer exists.')
  let treeId = targetTree ?? me.tree_id
  if (newParent !== null) {
    const cyc = lib.db.prepare('SELECT 1 FROM node_closure WHERE ancestor = ? AND descendant = ?').get(id, newParent)
    if (cyc || newParent === id || nodeDescendants(lib, id).includes(newParent)) throw new Error('A keyword cannot be moved inside itself.')
    treeId = (lib.db.prepare('SELECT tree_id FROM nodes WHERE id = ?').get(newParent) as { tree_id: number }).tree_id
  }
  if (treeId !== me.tree_id) {
    const from = treeInfo(lib, me.tree_id)
    const to = treeInfo(lib, treeId)
    if (from.kind === 'location' || to.kind === 'location')
      throw new Error(from.kind === 'location' ? 'Location entries stay in the Location tree.' : 'The Location tree only takes places on the map.')
    const moving = [id, ...nodeDescendants(lib, id)]
    for (const n of moving) tx.set('nodes', n, 'tree_id', treeId)
    if (from.kind !== 'facet' && to.kind === 'facet') {
      const st = lib.db.prepare("SELECT id FROM photo_nodes WHERE node_id = ? AND domain = 'internal'")
      for (const n of moving) {
        const own = (lib.db.prepare('SELECT domain FROM nodes WHERE id = ?').get(n) as { domain: string }).domain
        if (own === 'private' || own === 'internal') continue
        for (const r of st.all(n) as { id: number }[]) tx.set('photo_nodes', r.id, 'domain', 'public')
      }
    }
  }
  tx.set('nodes', id, 'parent_id', newParent)
  // Renumber siblings so the node sits before `beforeId` (or at the end).
  const sibs = (
    lib.db
      .prepare('SELECT id FROM nodes WHERE tree_id = ? AND parent_id IS ? AND id != ? ORDER BY sort_order, id')
      .all(treeId, newParent, id) as { id: number }[]
  ).map((r) => r.id)
  const at = beforeId ? sibs.indexOf(beforeId) : -1
  if (at >= 0) sibs.splice(at, 0, id)
  else sibs.push(id)
  sibs.forEach((sid, i) => tx.set('nodes', sid, 'sort_order', i + 1))
  rebuildClosure(lib)
}

/** True when a keyword is in use now: on photos, on Series or Parts, or it has sub-keywords. */
export function nodeHasUse(lib: Library, id: number): boolean {
  return !!(
    lib.db.prepare('SELECT 1 FROM photo_nodes WHERE node_id = ? LIMIT 1').get(id) ||
    lib.db.prepare('SELECT 1 FROM series_nodes WHERE node_id = ? LIMIT 1').get(id) ||
    lib.db.prepare('SELECT 1 FROM series_places WHERE node_id = ? LIMIT 1').get(id) ||
    lib.db.prepare('SELECT 1 FROM series WHERE primary_node_id = ? AND deleted = 0 LIMIT 1').get(id) ||
    lib.db.prepare('SELECT 1 FROM series_parts WHERE primary_node_id = ? AND deleted = 0 LIMIT 1').get(id) ||
    lib.db.prepare('SELECT 1 FROM nodes WHERE parent_id = ? LIMIT 1').get(id)
  )
}

/**
 * Delete a keyword that nothing uses (no photos, no Series, no sub-keywords). With `branch`, a whole branch is
 * deleted when nothing in it is used. Otherwise the interface offers Retire or Merge. [test]
 */
export function deleteNode(tx: Tx, lib: Library, id: number, branch = false): number {
  const all = branch ? [...nodeDescendants(lib, id).reverse(), id] : [id]
  const used = (n: number): boolean =>
    !!(lib.db.prepare('SELECT 1 FROM photo_nodes WHERE node_id = ? LIMIT 1').get(n) ||
      lib.db.prepare('SELECT 1 FROM series_nodes WHERE node_id = ? LIMIT 1').get(n) ||
      lib.db.prepare('SELECT 1 FROM series_places WHERE node_id = ? LIMIT 1').get(n) ||
      lib.db.prepare('SELECT 1 FROM series WHERE primary_node_id = ? AND deleted = 0 LIMIT 1').get(n) ||
      lib.db.prepare('SELECT 1 FROM series_parts WHERE primary_node_id = ? AND deleted = 0 LIMIT 1').get(n))
  if (all.some(used)) throw new Error('This keyword is in use (photos or Collections). Retire it, or merge it into another keyword.')
  if (!branch && lib.db.prepare('SELECT 1 FROM nodes WHERE parent_id = ? LIMIT 1').get(id)) throw new Error('This keyword has sub-keywords. Delete the whole branch, or move them first.')
  for (const n of all) {
    for (const x of lib.db.prepare('SELECT id FROM node_xrefs WHERE node_id = ? OR other_node_id = ?').all(n, n) as { id: number }[]) tx.delete('node_xrefs', x.id)
    tx.delete('nodes', n)
  }
  rebuildClosure(lib)
  return all.length
}

/**
 * Merge `fromId` into `intoId`: its photos, Series references and sub-keywords move to the target; its label
 * becomes an alias of the target; it is retired and remembers where it went (merged_into), so the website can
 * redirect its Album address (standard 1.3). Works across trees except into or out of Location. [test]
 */
export function mergeNodes(tx: Tx, lib: Library, fromId: number, intoId: number): number {
  if (fromId === intoId) throw new Error('Choose two different keywords.')
  const a = lib.db.prepare('SELECT tree_id, label, aliases FROM nodes WHERE id = ?').get(fromId) as { tree_id: number; label: string; aliases: string } | undefined
  const c = lib.db.prepare('SELECT tree_id, aliases FROM nodes WHERE id = ?').get(intoId) as { tree_id: number; aliases: string } | undefined
  if (!a || !c) throw new Error('That keyword no longer exists.')
  if (a.tree_id !== c.tree_id && (treeInfo(lib, a.tree_id).kind === 'location' || treeInfo(lib, c.tree_id).kind === 'location'))
    throw new Error('Location entries can only be merged with other Location entries.')
  if (nodeDescendants(lib, fromId).includes(intoId)) throw new Error('A keyword cannot be merged into one of its own sub-keywords.')
  const toFacet = treeInfo(lib, c.tree_id).kind === 'facet' && treeInfo(lib, a.tree_id).kind !== 'facet'
  const links = lib.db.prepare('SELECT id, photo_id, domain, provenance, confidence FROM photo_nodes WHERE node_id = ?').all(fromId) as {
    id: number
    photo_id: number
    domain: string
    provenance: string
    confidence: number | null
  }[]
  for (const l of links) {
    tx.delete('photo_nodes', l.id)
    if (!lib.db.prepare('SELECT 1 FROM photo_nodes WHERE photo_id = ? AND node_id = ?').get(l.photo_id, intoId))
      tx.insert('photo_nodes', { photo_id: l.photo_id, node_id: intoId, domain: toFacet && l.domain === 'internal' ? 'public' : l.domain, provenance: l.provenance, confidence: l.confidence })
  }
  // Series references follow.
  for (const r of lib.db.prepare('SELECT id, series_id FROM series_nodes WHERE node_id = ?').all(fromId) as { id: number; series_id: number }[]) {
    if (lib.db.prepare('SELECT 1 FROM series_nodes WHERE series_id = ? AND node_id = ?').get(r.series_id, intoId)) tx.delete('series_nodes', r.id)
    else tx.set('series_nodes', r.id, 'node_id', intoId)
  }
  for (const r of lib.db.prepare('SELECT id, series_id FROM series_places WHERE node_id = ?').all(fromId) as { id: number; series_id: number }[]) {
    if (lib.db.prepare('SELECT 1 FROM series_places WHERE series_id = ? AND node_id = ?').get(r.series_id, intoId)) tx.delete('series_places', r.id)
    else tx.set('series_places', r.id, 'node_id', intoId)
  }
  for (const r of lib.db.prepare('SELECT id FROM series WHERE primary_node_id = ?').all(fromId) as { id: number }[]) tx.set('series', r.id, 'primary_node_id', intoId)
  for (const r of lib.db.prepare('SELECT id FROM series_parts WHERE primary_node_id = ?').all(fromId) as { id: number }[]) tx.set('series_parts', r.id, 'primary_node_id', intoId)
  const kids = lib.db.prepare('SELECT id FROM nodes WHERE parent_id = ?').all(fromId) as { id: number }[]
  for (const k of kids) {
    if (c.tree_id !== a.tree_id) for (const n of [k.id, ...nodeDescendants(lib, k.id)]) tx.set('nodes', n, 'tree_id', c.tree_id)
    tx.set('nodes', k.id, 'parent_id', intoId)
  }
  const alts = new Set<string>([...JSON.parse(c.aliases), a.label, ...JSON.parse(a.aliases)])
  tx.set('nodes', intoId, 'aliases', JSON.stringify([...alts]))
  tx.set('nodes', fromId, 'retired', 1)
  tx.set('nodes', fromId, 'parent_id', null)
  tx.set('nodes', fromId, 'merged_into', intoId)
  tx.set('nodes', fromId, 'merged_at', nowIso())
  rebuildClosure(lib)
  tx.touchedTables.add('series')
  return links.length
}

/** Set who may see a keyword (Public / Private / Internal) and bring its photo assignments into line. */
export function setNodeVisibility(tx: Tx, lib: Library, ids: number[], domain: Domain): number {
  let n = 0
  for (const id of ids) {
    tx.set('nodes', id, 'domain', domain)
    for (const r of lib.db.prepare('SELECT id FROM photo_nodes WHERE node_id = ? AND domain != ?').all(id, domain) as { id: number }[])
      if (tx.set('photo_nodes', r.id, 'domain', domain)) n++
  }
  return n
}

/** Rebuild the ancestor table from parent links. Derived data, not part of undo. */
export function rebuildClosure(lib: Library): void {
  lib.db.transaction(() => {
    lib.db.exec('DELETE FROM node_closure')
    lib.db.exec(`
      WITH RECURSIVE c(ancestor, descendant, depth) AS (
        SELECT id, id, 0 FROM nodes
        UNION ALL
        SELECT n.parent_id, c.descendant, c.depth + 1 FROM c JOIN nodes n ON n.id = c.ancestor
        WHERE n.parent_id IS NOT NULL
      )
      INSERT OR IGNORE INTO node_closure SELECT ancestor, descendant, depth FROM c;
    `)
  })()
}

function treeOf(lib: Library, nodeId: number): { id: number; multi: boolean } {
  const r = lib.db
    .prepare('SELECT h.id, h.multi FROM nodes n JOIN trees h ON h.id = n.tree_id WHERE n.id = ?')
    .get(nodeId) as { id: number; multi: number } | undefined
  if (!r) throw new Error('That node no longer exists.')
  return { id: r.id, multi: r.multi === 1 }
}

export interface AssignOpts {
  domain?: Domain // default: the node's own domain, else its tree's default
  provenance?: string
  confidence?: number | null
}

/** The domain a node carries by default (its own, else its tree's). */
export function nodeDomain(lib: Library, nodeId: number): Domain {
  const r = lib.db
    .prepare('SELECT n.domain, t.domain_default FROM nodes n JOIN trees t ON t.id = n.tree_id WHERE n.id = ?')
    .get(nodeId) as { domain: string; domain_default: string } | undefined
  return ((r?.domain || r?.domain_default) ?? 'public') as Domain
}

/** Assign a node to photos. Single-entry trees replace the photo's existing entry. */
export function assignNode(tx: Tx, lib: Library, ids: number[], nodeId: number, opts: AssignOpts = {}): number {
  const h = treeOf(lib, nodeId)
  const own = nodeDomain(lib, nodeId)
  // The most restrictive constraint wins: a Private node is never assigned as Public.
  const domain: Domain = own === 'private' ? 'private' : opts.domain ?? own
  const existing = lib.db.prepare(
    `SELECT pn.id, pn.node_id FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id
     WHERE pn.photo_id = ? AND n.tree_id = ?`
  )
  const isAncestor = lib.db.prepare('SELECT 1 FROM node_closure WHERE ancestor = ? AND descendant = ? AND depth > 0')
  let n = 0
  for (const id of ids) {
    const cur = existing.all(id, h.id) as { id: number; node_id: number }[]
    if (cur.some((c) => c.node_id === nodeId)) continue
    if (h.multi && cur.some((c) => isAncestor.get(nodeId, c.node_id))) continue // a more specific entry already exists
    for (const c of cur) {
      if (!h.multi || isAncestor.get(c.node_id, nodeId)) tx.delete('photo_nodes', c.id)
    }
    tx.insert('photo_nodes', {
      photo_id: id,
      node_id: nodeId,
      domain,
      provenance: opts.provenance ?? 'user',
      confidence: opts.confidence ?? null
    })
    n++
  }
  return n
}

export function removeNode(tx: Tx, lib: Library, ids: number[], nodeId: number): number {
  let n = 0
  const st = lib.db.prepare('SELECT id FROM photo_nodes WHERE photo_id = ? AND node_id = ?')
  for (const id of ids) {
    const r = st.get(id, nodeId) as { id: number } | undefined
    if (r && tx.delete('photo_nodes', r.id)) n++
  }
  return n
}

export function clearTree(tx: Tx, lib: Library, ids: number[], treeId: number): void {
  const st = lib.db.prepare(
    'SELECT pn.id FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id WHERE pn.photo_id = ? AND n.tree_id = ?'
  )
  for (const id of ids) for (const r of st.all(id, treeId) as { id: number }[]) tx.delete('photo_nodes', r.id)
}

/** Tab-indented outline, one node per line. */
export function exportOutline(lib: Library, treeId: number): string {
  const nodes = readNodes(lib).filter((n) => n.treeId === treeId && !n.retired)
  const kids = new Map<number | null, TNode[]>()
  for (const n of nodes) {
    const a = kids.get(n.parentId) ?? []
    a.push(n)
    kids.set(n.parentId, a)
  }
  const lines: string[] = []
  const walk = (p: number | null, d: number): void => {
    for (const n of (kids.get(p) ?? []).sort((x, y) => x.sortOrder - y.sortOrder || x.label.localeCompare(y.label))) {
      lines.push('\t'.repeat(d) + n.label + (n.aliases.length ? ` {${n.aliases.join(', ')}}` : ''))
      walk(n.id, d + 1)
    }
  }
  walk(null, 0)
  return lines.join('\n') + '\n'
}

/** Import a tab-indented outline (also reads Lightroom's keyword export: [bracketed] labels and {synonyms}). */
export function importOutline(tx: Tx, lib: Library, treeId: number, text: string): number {
  const stack: { depth: number; id: number }[] = []
  let created = 0
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) continue
    const depth = (rawLine.match(/^\t*/) as RegExpMatchArray)[0].length
    let label = rawLine.trim()
    const alts: string[] = []
    label = label.replace(/\{([^}]*)\}/g, (_m, s: string) => {
      alts.push(...s.split(',').map((x) => x.trim()).filter(Boolean))
      return ''
    })
    label = label.replace(/^\[(.*)\]$/, '$1').trim()
    if (!label) continue
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop()
    const parent = stack.length ? stack[stack.length - 1].id : null
    const found = lib.db
      .prepare('SELECT id FROM nodes WHERE tree_id = ? AND parent_id IS ? AND label = ? COLLATE NOCASE')
      .get(treeId, parent, label) as { id: number } | undefined
    const id = found ? found.id : createNode(tx, lib, treeId, parent, label)
    if (!found) created++
    if (alts.length) tx.set('nodes', id, 'aliases', JSON.stringify(alts))
    stack.push({ depth, id })
  }
  return created
}

// ---------------------------------------------------------------- shoots

export function codeIsFree(lib: Library, code: string): boolean {
  if (lib.db.prepare('SELECT 1 FROM shoots WHERE code = ?').get(code)) return false
  if (lib.db.prepare('SELECT 1 FROM id_registry WHERE shoot_code = ? LIMIT 1').get(code)) return false
  // Codes of shoots removed by undo stay reserved.
  if (
    lib.db
      .prepare("SELECT 1 FROM changes WHERE tbl = 'shoots' AND op = 'insert' AND json_extract(new_value, '$.code') = ? LIMIT 1")
      .get(code)
  )
    return false
  return true
}

export function proposeCode(lib: Library, name: string): string {
  const words = name
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  let base = ''
  if (words.length === 0) base = 'SHOT'
  else if (words.length === 1) base = words[0].slice(0, 4)
  else if (words.length === 2) base = words[0].slice(0, 2) + words[1].slice(0, 2)
  else if (words.length === 3) base = words[0].slice(0, 2) + words[1][0] + words[2][0]
  else base = words.slice(0, 4).map((w) => w[0]).join('')
  base = (base + 'XXXX').slice(0, 4)
  if (codeIsFree(lib, base)) return base
  const alnum = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  for (const ch of alnum) {
    const c = base.slice(0, 3) + ch
    if (codeIsFree(lib, c)) return c
  }
  for (const a of alnum)
    for (const ch of alnum) {
      const c = base.slice(0, 2) + a + ch
      if (codeIsFree(lib, c)) return c
    }
  throw new Error('No free code found; type one in.')
}

export function createShoot(tx: Tx, lib: Library, name: string, code: string, ids: number[]): number {
  const c = code.toUpperCase().trim()
  if (!/^[A-Z0-9]{4}$/.test(c)) throw new Error('A shoot code is exactly four capital letters or digits.')
  if (!codeIsFree(lib, c)) throw new Error(`The code ${c} has already been used.`)
  if (!name.trim()) throw new Error('A shoot needs a name.')
  const id = tx.insert('shoots', {
    code: c,
    name: name.trim(),
    time_zone: lib.getSettings().defaultTimeZone,
    created_at: nowIso()
  })
  if (ids.length) setShoot(tx, lib, ids, id)
  return id
}

export function updateShoot(tx: Tx, lib: Library, id: number, patch: Partial<Shoot>): void {
  const map: Record<string, string> = {
    name: 'name',
    description: 'description',
    coverPhotoId: 'cover_photo_id',
    timeZone: 'time_zone',
    clockOffsetMin: 'clock_offset_min',
    privacy: 'privacy',
    archived: 'archived'
  }
  for (const [k, v] of Object.entries(patch)) if (map[k]) tx.set('shoots', id, map[k], v)
  if ('name' in patch) refreshPublishedNames(tx, lib, { shootId: id })
}

/** Put photos in a shoot. Named photos cannot change shoot until their ID is withdrawn. */
export function setShoot(tx: Tx, lib: Library, ids: number[], shootId: number | null): { moved: number; refused: number } {
  let moved = 0
  let refused = 0
  const st = lib.db.prepare('SELECT shoot_id, public_id FROM photos WHERE id = ?')
  for (const id of ids) {
    const r = st.get(id) as { shoot_id: number | null; public_id: string | null }
    if (r.shoot_id === shootId) continue
    if (r.public_id) {
      refused++
      continue
    }
    tx.set('photos', id, 'shoot_id', shootId)
    tx.set('photos', id, 'shoot_provenance', shootId === null ? '' : 'user')
    moved++
  }
  return { moved, refused }
}

/** Propose groups from pauses in capture time (used by Propose Shoots later). Nothing is written. */
export function splitByTimeGap(lib: Library, ids: number[], gapMinutes: number): number[][] {
  const rows = readPhotos(lib, ids)
    .filter((p) => p.captured)
    .sort((a, b2) => (a.captured! < b2.captured! ? -1 : 1))
  const groups: number[][] = []
  let last = 0
  for (const p of rows) {
    const t = Date.parse(p.captured! + 'Z')
    if (!groups.length || t - last > gapMinutes * 60000) groups.push([])
    groups[groups.length - 1].push(p.id)
    last = t
  }
  return groups
}

// ---------------------------------------------------------------- naming

export function refreshPublishedNames(tx: Tx, lib: Library, scope: { shootId?: number; ids?: number[] }): void {
  const settings = lib.getSettings()
  const where = scope.ids
    ? `id IN (${scope.ids.join(',') || '0'})`
    : `shoot_id = ${Number(scope.shootId)}`
  const rows = lib.db
    .prepare(`SELECT id FROM photos WHERE public_id IS NOT NULL AND exported_at IS NULL AND ${where}`)
    .all() as { id: number }[]
  if (!rows.length) return
  const photos = readPhotos(lib, rows.map((r) => r.id))
  const shoots = new Map(readShoots(lib).map((s) => [s.id, s]))
  const series = new Map(readSeries(lib).map((s) => [s.id, s]))
  for (const p of photos) {
    const first = p.series.map((id) => series.get(id)).find((x) => x && x.privacy === 'public')
    const name = publishedName(settings.nameTemplate, p, shoots.get(p.shootId!) ?? null, first?.title ?? null)
    tx.set('photos', p.id, 'published_name', name)
  }
}

/** Issue Photo IDs to unnamed photos of one shoot, in capture order. */
export function assignNames(tx: Tx, lib: Library, ids: number[]): { named: number; skipped: number } {
  const photos = readPhotos(lib, ids)
  const shootIds = new Set(photos.map((p) => p.shootId))
  if (shootIds.has(null)) throw new Error('Every photo must belong to a shoot before it can be named.')
  if (shootIds.size > 1) throw new Error('Assign names works on photos of one shoot at a time.')
  const todo = photos
    .filter((p) => !p.publicId)
    .sort((a, c) => (a.captured ?? '').localeCompare(c.captured ?? '') || a.rawKey.localeCompare(c.rawKey) || a.variantNo - c.variantNo)
  if (!todo.length) return { named: 0, skipped: photos.length }
  const shootId = todo[0].shootId!
  const shoot = lib.db.prepare('SELECT code, next_number FROM shoots WHERE id = ?').get(shootId) as {
    code: string
    next_number: number
  }
  let num = shoot.next_number
  const reg = lib.db.prepare(
    "INSERT INTO id_registry (public_id, shoot_code, number, photo_id, raw_key, state, issued_at) VALUES (?,?,?,?,?,'active',?)"
  )
  for (const p of todo) {
    let lid = `${shoot.code}-${String(num).padStart(5, '0')}`
    while (lib.db.prepare('SELECT 1 FROM id_registry WHERE public_id = ?').get(lid)) {
      num++
      lid = `${shoot.code}-${String(num).padStart(5, '0')}`
    }
    // The registry and the counter are written outside the undo log: an ID, once issued, is never issued again.
    reg.run(lid, shoot.code, num, p.id, p.rawKey, nowIso())
    tx.set('photos', p.id, 'public_id', lid)
    num++
  }
  lib.db.prepare('UPDATE shoots SET next_number = ? WHERE id = ?').run(num, shootId)
  tx.touchedTables.add('id_registry')
  refreshPublishedNames(tx, lib, { ids: todo.map((p) => p.id) })
  return { named: todo.length, skipped: photos.length - todo.length }
}

/** Withdraw IDs from photos never exported. The numbers are retired for ever. */
export function withdrawNames(tx: Tx, lib: Library, ids: number[]): { withdrawn: number; refused: number } {
  let withdrawn = 0
  let refused = 0
  for (const p of readPhotos(lib, ids)) {
    if (!p.publicId) continue
    if (p.exportedAt) {
      refused++
      continue
    }
    tx.set('photos', p.id, 'public_id', null)
    tx.set('photos', p.id, 'published_name', null)
    withdrawn++
  }
  reconcileRegistry(lib)
  tx.touchedTables.add('id_registry')
  return { withdrawn, refused }
}

/** Keep the registry state in line with photos (after withdraw, undo or redo). */
export function reconcileRegistry(lib: Library): void {
  lib.db
    .prepare(
      `UPDATE id_registry SET state = 'retired', retired_at = COALESCE(retired_at, ?)
       WHERE state = 'active' AND NOT EXISTS (SELECT 1 FROM photos p WHERE p.public_id = id_registry.public_id AND p.id = id_registry.photo_id)`
    )
    .run(nowIso())
  lib.db
    .prepare(
      `UPDATE id_registry SET state = 'active', retired_at = NULL
       WHERE state = 'retired' AND EXISTS (SELECT 1 FROM photos p WHERE p.public_id = id_registry.public_id AND p.id = id_registry.photo_id)`
    )
    .run()
}

export interface RegistryRow {
  publicId: string
  shootCode: string
  number: number
  rawKey: string
  state: string
  issuedAt: string
  publishedName: string | null
}
export function readRegistry(lib: Library): { codes: { code: string; name: string; archived: boolean; issued: number }[]; ids: RegistryRow[] } {
  const codes = lib.db
    .prepare(
      `SELECT s.code, s.name, s.archived, (SELECT COUNT(*) FROM id_registry r WHERE r.shoot_code = s.code) AS issued
       FROM shoots s ORDER BY s.code`
    )
    .all() as { code: string; name: string; archived: number; issued: number }[]
  const ids = lib.db
    .prepare(
      `SELECT r.public_id, r.shoot_code, r.number, r.raw_key, r.state, r.issued_at, p.published_name
       FROM id_registry r LEFT JOIN photos p ON p.id = r.photo_id AND p.public_id = r.public_id ORDER BY r.public_id`
    )
    .all() as Record<string, unknown>[]
  return {
    codes: codes.map((c) => ({ ...c, archived: c.archived === 1 })),
    ids: ids.map((r) => ({
      publicId: r.public_id as string,
      shootCode: r.shoot_code as string,
      number: r.number as number,
      rawKey: r.raw_key as string,
      state: r.state as string,
      issuedAt: r.issued_at as string,
      publishedName: (r.published_name as string) ?? null
    }))
  }
}

// ---------------------------------------------------------------- sets

export function createSet(tx: Tx, name: string, ids: number[], kind: 'manual' | 'import' = 'manual'): number {
  const id = tx.insert('sets', { name: name.trim() || 'Untitled set', kind, created_at: nowIso() })
  for (const p of ids) tx.insert('set_members', { set_id: id, photo_id: p })
  return id
}

export function addToSet(tx: Tx, lib: Library, setId: number, ids: number[]): number {
  let n = 0
  const ex = lib.db.prepare('SELECT 1 FROM set_members WHERE set_id = ? AND photo_id = ?')
  for (const p of ids) {
    if (ex.get(setId, p)) continue
    tx.insert('set_members', { set_id: setId, photo_id: p })
    n++
  }
  return n
}

export function removeFromSet(tx: Tx, lib: Library, setId: number, ids: number[]): number {
  let n = 0
  const ex = lib.db.prepare('SELECT id FROM set_members WHERE set_id = ? AND photo_id = ?')
  for (const p of ids) {
    const r = ex.get(setId, p) as { id: number } | undefined
    if (r && tx.delete('set_members', r.id)) n++
  }
  return n
}

// ---------------------------------------------------------------- history

export function photoHistory(lib: Library, photoId: number): HistoryEntry[] {
  const rows = lib.db
    .prepare(
      `SELECT c.op, c.tbl, c.field, c.old_value, c.new_value, a.at, a.label, a.undone
       FROM changes c JOIN operations a ON a.id = c.op_id
       WHERE c.photo_id = ? ORDER BY c.id DESC LIMIT 500`
    )
    .all(photoId) as Record<string, unknown>[]
  const labels = new Map(readNodes(lib).map((n) => [n.id, n.label]))
  const sets = new Map((lib.db.prepare('SELECT id, name FROM sets').all() as { id: number; name: string }[]).map((s) => [s.id, s.name]))
  const fieldName = Object.fromEntries(Object.entries(PHOTO_FIELDS).map(([k, v]) => [v, k]))
  return rows.map((r) => {
    let field = (r.field as string) ?? ''
    let oldValue: unknown = r.old_value ? JSON.parse(r.old_value as string) : null
    let newValue: unknown = r.new_value ? JSON.parse(r.new_value as string) : null
    if (r.tbl === 'photo_nodes') {
      field = 'entry'
      const row = (newValue ?? oldValue) as { node_id: number }
      const label = labels.get(row.node_id) ?? `node ${row.node_id}`
      oldValue = r.op === 'delete' ? label : null
      newValue = r.op === 'insert' ? label : null
    } else if (r.tbl === 'set_members') {
      field = 'set'
      const row = (newValue ?? oldValue) as { set_id: number }
      const label = sets.get(row.set_id) ?? `set ${row.set_id}`
      oldValue = r.op === 'delete' ? label : null
      newValue = r.op === 'insert' ? label : null
    } else if (r.tbl === 'photos' && r.op === 'set') {
      field = fieldName[field] ?? field
    }
    return { at: r.at as string, label: r.label as string, field, oldValue, newValue, undone: r.undone === 1 }
  })
}

export type { Settings }

// ---------------------------------------------------------------- more Set commands

export function duplicateSet(tx: Tx, lib: Library, setId: number, name: string): number {
  const ids = (lib.db.prepare('SELECT photo_id FROM set_members WHERE set_id = ?').all(setId) as { photo_id: number }[]).map((r) => r.photo_id)
  return createSet(tx, name, ids)
}

/** Replace a Set's contents with the given photos (one undoable action). */
export function replaceSet(tx: Tx, lib: Library, setId: number, ids: number[]): number {
  const want = new Set(ids)
  const have = lib.db.prepare('SELECT id, photo_id FROM set_members WHERE set_id = ?').all(setId) as { id: number; photo_id: number }[]
  for (const r of have) if (!want.has(r.photo_id)) tx.delete('set_members', r.id)
  const had = new Set(have.map((r) => r.photo_id))
  let n = 0
  for (const p of ids) if (!had.has(p)) { tx.insert('set_members', { set_id: setId, photo_id: p }); n++ }
  tx.touchedTables.add('sets')
  return ids.length
}

export function archiveSet(tx: Tx, setId: number, archived: boolean): void {
  tx.set('sets', setId, 'archived', archived)
}

/** Remember how a Set was left (filters, sort, view). Interface state, so not an undo step. */
export function saveSetState(lib: Library, setId: number, state: Record<string, unknown>): void {
  lib.db.prepare('UPDATE sets SET state = ? WHERE id = ?').run(JSON.stringify(state), setId)
}

// ---------------------------------------------------------------- Shoot reconstruction (proposals only)

function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = (d: number): number => (d * Math.PI) / 180
  const dLat = r(bLat - aLat)
  const dLon = r(bLon - aLon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

/**
 * Propose Shoots for photos not yet in a Shoot: sort by capture time (then raw key) and split where the
 * gap exceeds gapHours or the position jumps more than jumpKm. Thresholds are suggestions; nothing is written.
 */
export function proposeShoots(lib: Library, ids: number[], gapHours: number, jumpKm: number): import('@shared/types').ShootProposal[] {
  const photos = readPhotos(lib, ids)
    .filter((p) => p.shootId === null)
    .sort((a, c) => (a.captured ?? '~').localeCompare(c.captured ?? '~') || a.rawKey.localeCompare(c.rawKey))
  const groups: PhotoRow[][] = []
  let cur: PhotoRow[] = []
  let lastPos: { lat: number; lon: number } | null = null
  for (const p of photos) {
    const prev = cur[cur.length - 1]
    let split = false
    if (prev) {
      if (p.captured && prev.captured) {
        const gap = (Date.parse(p.captured) - Date.parse(prev.captured)) / 3600000
        if (gap > gapHours) split = true
      } else if (!!p.captured !== !!prev.captured) split = true
      if (!split && jumpKm > 0 && lastPos && p.lat !== null && p.lon !== null && km(lastPos.lat, lastPos.lon, p.lat, p.lon) > jumpKm) split = true
    }
    if (split && cur.length) {
      groups.push(cur)
      cur = []
      lastPos = null
    }
    cur.push(p)
    if (p.lat !== null && p.lon !== null) lastPos = { lat: p.lat, lon: p.lon }
  }
  if (cur.length) groups.push(cur)
  return groups.map((g) => {
    const times = g.map((p) => p.captured).filter((x): x is string => !!x)
    const start = times[0] ?? null
    return {
      ids: g.map((p) => p.id),
      start,
      end: times[times.length - 1] ?? null,
      withGps: g.filter((p) => p.lat !== null).length,
      noTime: g.length - times.length,
      suggestedName: start ? new Date(start + 'Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Undated photos'
    }
  })
}

/** Shoot start and end, derived from its photos (with its clock correction). */
export function shootSpan(lib: Library, shootId: number): { start: string | null; end: string | null } {
  const r = lib.db.prepare('SELECT MIN(captured) AS a, MAX(captured) AS z FROM photos WHERE shoot_id = ? AND retired = 0').get(shootId) as {
    a: string | null
    z: string | null
  }
  return { start: r.a, end: r.z }
}

/** Libraries made before a Facet existed get it added (0.4.0: Place). Nothing else is changed. */
function addMissingFacets(lib: Library): void {
  const have = new Set((lib.db.prepare('SELECT key FROM trees').all() as { key: string }[]).map((r) => r.key))
  const missing = FACET_TREES.filter((s) => s.kind === 'facet' && !have.has(s.key))
  if (!missing.length) return
  lib.action(
    `Add the ${missing.map((m) => m.name).join(', ')} Facet`,
    (tx) => {
      for (const spec of missing) {
        // Place it after the last Facet, before Location and other trees.
        const last = lib.db.prepare("SELECT MAX(sort_order) AS m FROM trees WHERE kind = 'facet'").get() as { m: number | null }
        const at = (last.m ?? 0) + 1
        for (const r of lib.db.prepare('SELECT id, sort_order FROM trees WHERE sort_order >= ?').all(at) as { id: number; sort_order: number }[])
          tx.set('trees', r.id, 'sort_order', r.sort_order + 1)
        const tid = createTree(tx, lib, spec)
        tx.set('trees', tid, 'sort_order', at)
        for (const t of spec.top) {
          const [label, kids] = typeof t === 'string' ? [t, []] : t
          const id = createNode(tx, lib, tid, null, label)
          for (const k of kids) createNode(tx, lib, tid, id, k)
        }
      }
    },
    { undoable: false, source: 'system' }
  )
}
