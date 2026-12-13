// Filtering, sorting, grouping and facet counting, all in memory for instant response.
import { useMemo } from 'react'
import type { TNode, Tree, PhotoRow, Shoot, Series, SeriesPart, Site } from '@shared/types'
import { LOCATION_STATES } from '@shared/types'
import { seriesLabel } from '@shared/shortname'
import { useStore, type Filters, type Source, type SortKey, type SiteView } from './store'

export interface Ctx {
  nodeById: Map<number, TNode>
  children: Map<string, TNode[]>
  trees: Tree[]
  hByKey: Map<string, Tree>
  shoots: Map<number, Shoot>
  series: Map<number, Series>
  groups: Map<string, Set<number>>
  sites: Site[] // 0.6.0: active (not retired) websites
}

export function useCtx(): Ctx {
  const nodeById = useStore((s) => s.nodeById)
  const children = useStore((s) => s.children)
  const trees = useStore((s) => s.trees)
  const shoots = useStore((s) => s.shoots)
  const series = useStore((s) => s.series)
  const groups = useStore((s) => s.groups)
  const allSites = useStore((s) => s.sites)
  return useMemo(
    () => ({
      nodeById,
      children,
      trees,
      hByKey: new Map(trees.map((h) => [h.key, h])),
      shoots: new Map(shoots.map((s) => [s.id, s])),
      series: new Map(series.map((s) => [s.id, s])),
      groups: new Map(groups.map((g) => [g.code, new Set(g.ids)])),
      sites: allSites.filter((x) => !x.retired)
    }),
    [nodeById, children, trees, shoots, series, groups, allSites]
  )
}

export function ancestors(nodeId: number, nodeById: Map<number, TNode>): TNode[] {
  const out: TNode[] = []
  let n = nodeById.get(nodeId)
  let guard = 0
  while (n && guard++ < 64) {
    out.unshift(n)
    n = n.parentId ? nodeById.get(n.parentId) : undefined
  }
  return out
}

export function pathLabel(nodeId: number, nodeById: Map<number, TNode>, sep = ' › '): string {
  return ancestors(nodeId, nodeById)
    .map((n) => n.label)
    .join(sep)
}

export function descendants(nodeId: number, ctx: Pick<Ctx, 'children' | 'nodeById'>): Set<number> {
  const out = new Set<number>([nodeId])
  const n = ctx.nodeById.get(nodeId)
  if (!n) return out
  const stack = [nodeId]
  while (stack.length) {
    const id = stack.pop()!
    for (const c of ctx.children.get(`${n.treeId}:${id}`) ?? []) {
      out.add(c.id)
      stack.push(c.id)
    }
  }
  return out
}

export function kidsOf(ctx: Pick<Ctx, 'children'>, treeId: number, parentId: number | null): TNode[] {
  return ctx.children.get(`${treeId}:${parentId ?? 0}`) ?? []
}

const TOD = (c: string | null): string => {
  if (!c) return 'Unknown'
  const h = Number(c.slice(11, 13))
  if (h >= 5 && h < 12) return 'Morning'
  if (h >= 12 && h < 17) return 'Afternoon'
  if (h >= 17 && h < 20) return 'Evening'
  return 'Night'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ---------------------------------------------------------------- dimensions (facets and grouping)

export interface Dim {
  key: string
  label: string
  tree?: Tree
}

/** Trees offered in everyday pickers, filters and columns: the Facets, Location and visible custom trees. */
export function visibleTrees(ctx: Pick<Ctx, 'trees'>): Tree[] {
  return ctx.trees.filter((h) => !h.archived && !h.hidden)
}

export function dims(ctx: Ctx): Dim[] {
  const out: Dim[] = visibleTrees(ctx).map((h) => ({ key: `h:${h.key}`, label: h.name, tree: h }))
  out.push(
    { key: 'shoot', label: 'Shoot' },
    { key: 'series', label: 'Collection' },
    { key: 'locstate', label: 'Location state' },
    { key: 'privacy', label: 'Privacy' },
    { key: 'year', label: 'Year' },
    { key: 'month', label: 'Month' },
    { key: 'tod', label: 'Time of day' },
    { key: 'rating', label: 'Rating' },
    { key: 'status', label: 'Status' },
    { key: 'camera', label: 'Camera' },
    { key: 'lens', label: 'Lens' }
  )
  return out
}

/** Values a photo has for a dimension. For trees this includes every ancestor (counts "at or below"). */
export function valuesOf(p: PhotoRow, dim: string, ctx: Ctx): string[] {
  if (dim.startsWith('h:')) {
    const h = ctx.hByKey.get(dim.slice(2))
    if (!h) return []
    const out = new Set<string>()
    for (const id of p.nodes) {
      const n = ctx.nodeById.get(id)
      if (!n || n.treeId !== h.id) continue
      for (const a of ancestors(id, ctx.nodeById)) out.add(String(a.id))
    }
    return out.size ? [...out] : ['0']
  }
  switch (dim) {
    case 'shoot':
      return [String(p.shootId ?? 0)]
    case 'series':
      return p.series.length ? p.series.map(String) : ['0']
    case 'locstate':
      return [p.locationState]
    case 'privacy':
      return [p.privacy]
    case 'year':
      return [p.captured ? p.captured.slice(0, 4) : '0']
    case 'month':
      return [p.captured ? p.captured.slice(0, 7) : '0']
    case 'tod':
      return [TOD(p.captured)]
    case 'rating':
      return [String(p.rating)]
    case 'status':
      return [p.status]
    case 'camera':
      return [p.cameraBody || '0']
    case 'lens':
      return [p.lens || '0']
  }
  return []
}

export function valueLabel(dim: string, v: string, ctx: Ctx): string {
  if (v === '0') return dim.startsWith('h:') || dim === 'shoot' || dim === 'series' ? 'None' : dim === 'rating' ? 'No stars' : 'Unknown'
  if (dim.startsWith('h:')) return ctx.nodeById.get(Number(v))?.label ?? v
  switch (dim) {
    case 'shoot': {
      const s = ctx.shoots.get(Number(v))
      return s ? `${s.code} · ${s.name}` : v
    }
    case 'series':
      { const x = ctx.series.get(Number(v)); return x ? `${seriesLabel(x)} · ${x.title}` : v === '0' ? 'No Collection' : v }
    case 'locstate':
      return LOCATION_STATES.find((x) => x[0] === v)?.[1] ?? v
    case 'privacy':
      return v === 'inherit' ? 'Follows its Shoot' : v.charAt(0).toUpperCase() + v.slice(1)
    case 'month':
      return `${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`
    case 'rating':
      return '★'.repeat(Number(v))
    case 'status':
      return v.charAt(0).toUpperCase() + v.slice(1)
  }
  return v
}

// ---------------------------------------------------------------- missing fields

export function isMissing(p: PhotoRow, key: string, ctx: Ctx): boolean {
  switch (key) {
    case 'title':
      return !p.title.trim()
    case 'caption':
      return !p.caption.trim()
    case 'note':
      return !p.note.trim()
    case 'alt':
      return !p.alt.trim()
    case 'shoot':
      return p.shootId === null
    case 'series':
      return p.series.length === 0
    case 'publicId':
      return !p.publicId
    case 'position':
      return p.lat === null
    case 'locstate':
      return !locationDecided(p)
  }
  if (key.startsWith('h:')) {
    const h = ctx.hByKey.get(key.slice(2))
    return !!h && !p.nodes.some((id) => ctx.nodeById.get(id)?.treeId === h.id)
  }
  return false
}

/** A location state counts as decided unless the position is simply missing (requirements 13.2). */
export function locationDecided(p: PhotoRow): boolean {
  return p.locationState !== 'missing_gps' && !(p.locationState === 'known' && p.lat === null)
}

/** Required fields for Ready (the amber dot-ring marker on thumbnails lists them). */
/** 0.7.0: keywords not yet in the Facet structure (keyword trees and Subject › Unsorted), per ctx. */
const looseCache = new WeakMap<Ctx, Set<number>>()
export function looseNodes(ctx: Ctx): Set<number> {
  let s = looseCache.get(ctx)
  if (s) return s
  s = new Set<number>()
  const kw = new Set(ctx.trees.filter((t) => t.kind === 'legacy').map((t) => t.id))
  const subj = ctx.hByKey.get('subject')
  const uns = subj ? (ctx.children.get(`${subj.id}:0`) ?? []).find((n) => n.label.toLowerCase() === 'unsorted') : undefined
  const under = uns ? descendants(uns.id, ctx) : new Set<number>()
  for (const n of ctx.nodeById.values()) if (kw.has(n.treeId) || under.has(n.id)) s.add(n.id)
  looseCache.set(ctx, s)
  return s
}

export function missingRequired(p: PhotoRow, ctx?: Ctx): string[] {
  const out: string[] = []
  // A photo whose only keywords are not yet in a Facet counts as not classified (0.7.0).
  if (ctx && p.nodes.length) {
    const loose = looseNodes(ctx)
    const loc = ctx.hByKey.get('location')?.id
    const kws = p.nodes.filter((id) => ctx.nodeById.get(id)?.treeId !== loc)
    if (kws.length && kws.every((id) => loose.has(id))) out.push('a Facet keyword (only unsorted keywords)')
  }
  if (p.shootId === null) out.push('Shoot')
  if (!p.publicId) out.push('Photo ID')
  if (!p.title.trim()) out.push('title')
  if (!p.alt.trim()) out.push('alt text')
  if (!p.creator.trim()) out.push('creator')
  if (!p.copyright.trim()) out.push('copyright')
  if (!locationDecided(p)) out.push('location state')
  return out
}

/** Private: the photo itself, its Shoot, or a Private Series (requirements 14.2). */
export function isPrivate(p: PhotoRow, ctx: Pick<Ctx, 'shoots' | 'series'>): boolean {
  if (p.privacy === 'private') return true
  if (p.privacy === 'inherit' && p.shootId !== null && ctx.shoots.get(p.shootId)?.privacy === 'private') return true
  return p.series.some((id) => ctx.series.get(id)?.privacy === 'private')
}

export const MISSING_KEYS = [
  ['title', 'Title'],
  ['caption', 'Caption'],
  ['note', 'Note'],
  ['alt', 'Alt text'],
  ['shoot', 'Shoot'],
  ['series', 'Collection membership'],
  ['publicId', 'Photo ID'],
  ['position', 'Position'],
  ['locstate', 'Location state']
] as const

export const FLAG_KEYS = [
  ['needs', 'Needs attention'],
  ['offline', 'File offline'],
  ['people', 'Shows people'],
  ['private', 'Private place'],
  ['internal', 'Internal tags pending review'],
  ['filter', 'Picked in Filter'],
  ['variant', 'Variants'],
  ['changed', 'Changed since export'],
  ['thumbless', 'No thumbnail yet']
] as const

// ---------------------------------------------------------------- filtering

const selSets = new WeakMap<number[], Set<number>>()
function inSource(p: PhotoRow, s: Source, nodeSet: Set<number> | null, ctx: Ctx): boolean {
  switch (s.kind) {
    case 'all':
    case 'saved':
      return true
    case 'set':
      return p.sets.includes(s.id)
    case 'shoot':
      return p.shootId === s.id
    case 'series':
      return p.series.includes(s.id)
    case 'noShoot':
      return p.shootId === null
    case 'locUnknown':
      return !locationDecided(p) || p.locationState === 'unknown'
    case 'pending':
      return p.internal.length > 0
    case 'node':
      return p.nodes.some((n) => nodeSet!.has(n))
    case 'group':
      return !!ctx.groups.get(s.code)?.has(p.id)
    case 'site':
      return siteInView(p, s.id, s.view, ctx)
    case 'selection': {
      let set = selSets.get(s.ids)
      if (!set) selSets.set(s.ids, (set = new Set(s.ids)))
      return set.has(p.id)
    }
  }
}

function textHit(p: PhotoRow, q: string, ctx: Ctx): boolean {
  const hay = [p.title, p.caption, p.note, p.alt, p.rawKey, p.publicId ?? '', p.publishedName ?? '']
  for (const s of hay) if (s.toLowerCase().includes(q)) return true
  for (const id of p.nodes) {
    for (const a of ancestors(id, ctx.nodeById)) {
      if (a.label.toLowerCase().includes(q)) return true
      if (a.aliases.some((x) => x.toLowerCase().includes(q))) return true
    }
  }
  const sh = p.shootId ? ctx.shoots.get(p.shootId) : null
  if (sh && (sh.name.toLowerCase().includes(q) || sh.code.toLowerCase().includes(q) || sh.description.toLowerCase().includes(q))) return true
  for (const id of p.series) {
    const se = ctx.series.get(id)
    if (se && (se.title.toLowerCase().includes(q) || se.shortName.toLowerCase().includes(q) || se.publicId.toLowerCase().includes(q) || se.summary.toLowerCase().includes(q) || se.narrative.toLowerCase().includes(q))) return true
    if (se) for (const nid of se.supporting) { const n = ctx.nodeById.get(nid); if (n && (n.label.toLowerCase().includes(q) || n.aliases.some((a) => a.toLowerCase().includes(q)))) return true }
  }
  for (const id of p.nodes) {
    const n = ctx.nodeById.get(id)
    if (n?.shortCode && n.shortCode.toLowerCase() === q) return true
  }
  return false
}

function flagHit(p: PhotoRow, f: string, variantKeys: Set<string>): boolean {
  switch (f) {
    case 'offline':
      return p.fileOffline
    case 'people':
      return p.people
    case 'private':
      return p.privatePlace
    case 'internal':
      return p.internal.length > 0
    case 'filter':
      return !!p.filterBatch
    case 'variant':
      return variantKeys.has(p.rawKey.toLowerCase())
    case 'changed':
      return !!p.exportedAt && p.modifiedAt > p.exportedAt
    case 'thumbless':
      return p.thumbVer === 0
  }
  return true
}

/** The thumbnail icons (requirements 23.5), in the order they appear. Clicking one in the icon bar shows only photos that carry it. */
export const TILE_ICONS: { key: string; label: string; help: string; bar?: boolean }[] = [
  { key: 'pos', label: 'Placed', help: 'Has a map position' },
  { key: 'nopos', label: 'Needs position', help: 'No position and no location state chosen' },
  { key: 'locstate', label: 'Location withheld', help: 'Position intentionally unknown, hidden or not kept' },
  { key: 'place', label: 'Location entry', help: 'Has an entry in the Location tree' },
  { key: 'shoot', label: 'Shoot', help: 'Belongs to a Shoot (shows its code)' },
  { key: 'series', label: 'Collection', help: 'Belongs to one or more Collections (see the Collection line under the thumbnail)' },
  { key: 'priv', label: 'Private', help: 'Private: the photo, its Shoot or a Private Collection' },
  { key: 'int', label: 'Unreviewed tags', help: 'Has Internal or unreviewed tags (dashed tag)' },
  { key: 'people', label: 'People', help: 'Shows identifiable people' },
  { key: 'var', label: 'Variant', help: 'Another edit of the same RAW' },
  { key: 'off', label: 'Offline', help: 'File offline (drive not connected)' },
  { key: 'web', label: 'On a website', help: 'Ticked for a website or live on one (outline: not live yet; filled: live; amber dot: changed since publish; red: will be removed)' },
  { key: 'webnew', label: 'Not live yet', help: 'Ticked for a website but not published there yet', bar: true },
  { key: 'webchg', label: 'Changed since publish', help: 'Live on a website and changed since it was published', bar: true },
  { key: 'webdel', label: 'To remove', help: 'Live on a website but no longer chosen or allowed: removed at the next publish', bar: true },
  { key: 'missing', label: 'Missing fields', help: 'Missing required fields (orange ring)' }
]

export function iconHit(p: PhotoRow, key: string, ctx: Ctx): boolean {
  switch (key) {
    case 'pos': return p.lat !== null
    case 'nopos': return p.lat === null && (p.locationState === 'missing_gps' || p.locationState === 'known')
    case 'locstate': return p.lat === null && !(p.locationState === 'missing_gps' || p.locationState === 'known')
    case 'place': { const loc = ctx.hByKey.get('location'); return !!loc && p.nodes.some((id) => ctx.nodeById.get(id)?.treeId === loc.id) }
    case 'shoot': return !!p.shootId
    case 'series': return p.series.length > 0
    case 'priv': return isPrivate(p, ctx)
    case 'int': return p.internal.length > 0
    case 'people': return p.people
    case 'var': return p.variantNo > 0
    case 'off': return p.fileOffline
    case 'web': return ctx.sites.some((x) => { const st = siteState(p, x.id, ctx); return st.chosen || st.live })
    case 'webnew': return ctx.sites.some((x) => siteState(p, x.id, ctx).isNew)
    case 'webchg': return ctx.sites.some((x) => siteState(p, x.id, ctx).changed)
    case 'webdel': return ctx.sites.some((x) => siteState(p, x.id, ctx).remove)
    case 'missing': return missingRequired(p, ctx).length > 0
  }
  return false
}

export function filterPhotos(photos: PhotoRow[], source: Source, f: Filters, ctx: Ctx, skipFacet?: string): PhotoRow[] {
  const nodeSet = source.kind === 'node' ? descendants(source.id, ctx) : null
  const q = f.text.trim().toLowerCase()
  const facetEntries = Object.entries(f.facets).filter(([k, v]) => v.length && k !== skipFacet)
  let variantKeys = new Set<string>()
  if (f.flags.includes('variant')) {
    const count = new Map<string, number>()
    for (const p of photos) count.set(p.rawKey.toLowerCase(), (count.get(p.rawKey.toLowerCase()) ?? 0) + 1)
    variantKeys = new Set([...count].filter(([, n]) => n > 1).map(([k]) => k))
  }
  return photos.filter((p) => {
    if (!inSource(p, source, nodeSet, ctx)) return false
    if (f.minRating && p.rating < f.minRating) return false
    for (const m of f.missing) if (!isMissing(p, m, ctx)) return false
    for (const fl of f.flags) {
      if (fl === 'needs' ? !missingRequired(p, ctx).length : fl.startsWith('icon:') ? !iconHit(p, fl.slice(5), ctx) : !flagHit(p, fl, variantKeys)) return false
    }
    for (const [dim, vals] of facetEntries) {
      const have = valuesOf(p, dim, ctx)
      if (!vals.some((v) => have.includes(v))) return false
    }
    if (q && !textHit(p, q, ctx)) return false
    return true
  })
}

// ---------------------------------------------------------------- sorting and grouping

function firstEntry(p: PhotoRow, hKey: string, ctx: Ctx): TNode | null {
  const h = ctx.hByKey.get(hKey)
  if (!h) return null
  for (const id of p.nodes) {
    const n = ctx.nodeById.get(id)
    if (n?.treeId === h.id) return n
  }
  return null
}

export function sortPhotos(list: PhotoRow[], key: SortKey, dir: 1 | -1, ctx: Ctx): PhotoRow[] {
  const val = (p: PhotoRow): string | number => {
    switch (key) {
      case 'captured':
        return p.captured ?? ''
      case 'rawKey':
        return p.rawKey.toLowerCase() + '#' + String(p.variantNo).padStart(3, '0')
      case 'publicId':
        return p.publicId ?? '￿'
      case 'title':
        return p.title.toLowerCase() || '￿'
      case 'rating':
        return p.rating
      case 'status':
        return ['draft', 'ready', 'published', 'withdrawn'].indexOf(p.status)
      case 'importedAt':
        return p.importedAt
      case 'modifiedAt':
        return p.modifiedAt
      case 'shoot':
        return p.shootId ? ctx.shoots.get(p.shootId)?.code ?? '' : '￿'
    }
    if (key.startsWith('h:')) {
      const n = firstEntry(p, key.slice(2), ctx)
      return n ? pathLabel(n.id, ctx.nodeById).toLowerCase() : '￿'
    }
    return 0
  }
  const decorated = list.map((p) => ({ p, v: val(p), c: p.captured ?? '' }))
  decorated.sort((a, b) => (a.v < b.v ? -dir : a.v > b.v ? dir : a.c < b.c ? -1 : a.c > b.c ? 1 : a.p.id - b.p.id))
  return decorated.map((d) => d.p)
}

export interface Group {
  key: string
  label: string
  photos: PhotoRow[]
}

export function groupOptions(ctx: Ctx): { key: string; label: string }[] {
  const out = [
    { key: 'none', label: 'No grouping' },
    { key: 'shoot', label: 'Shoot' },
    { key: 'series', label: 'Collection' },
    { key: 'date', label: 'Capture date' },
    { key: 'month', label: 'Month' },
    { key: 'year', label: 'Year' }
  ]
  for (const h of visibleTrees(ctx)) {
    const depth = Math.max(h.levels.length, 2)
    for (let d = 1; d <= Math.min(depth, 4); d++) {
      const lvl = h.levels[d - 1] ?? `Level ${d}`
      out.push({ key: `h:${h.key}:${d}`, label: `${h.name} · ${lvl}` })
    }
  }
  return out
}

export function groupPhotos(list: PhotoRow[], by: string, ctx: Ctx): Group[] {
  if (by === 'none') return [{ key: 'all', label: '', photos: list }]
  const map = new Map<string, Group>()
  const add = (key: string, label: string, p: PhotoRow): void => {
    let g = map.get(key)
    if (!g) map.set(key, (g = { key, label, photos: [] }))
    g.photos.push(p)
  }
  for (const p of list) {
    if (by === 'shoot') {
      const s = p.shootId ? ctx.shoots.get(p.shootId) : null
      add(String(p.shootId ?? 0), s ? `${s.code} · ${s.name}` : 'No shoot', p)
    } else if (by === 'series') {
      const s = p.series.length ? ctx.series.get(p.series[0]) : null
      add(String(s?.id ?? 0), s ? `${s.title} · ${s.publicId}` : 'Not in a Collection', p)
    } else if (by === 'date') {
      const d = p.captured?.slice(0, 10) ?? ''
      add(d || 'none', d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' }) : 'Undated', p)
    } else if (by === 'month') {
      const m = p.captured?.slice(0, 7) ?? ''
      add(m || 'none', m ? valueLabel('month', m, ctx) : 'Undated', p)
    } else if (by === 'year') {
      const y = p.captured?.slice(0, 4) ?? ''
      add(y || 'none', y || 'Undated', p)
    } else if (by.startsWith('h:')) {
      const [, key, d] = by.split(':')
      const n = firstEntry(p, key, ctx)
      const chain = n ? ancestors(n.id, ctx.nodeById) : []
      const at = chain[Number(d) - 1]
      add(at ? String(at.id) : 'none', at ? chain.slice(0, Number(d)).map((x) => x.label).join(' › ') : 'None', p)
    }
  }
  const groups = [...map.values()]
  groups.sort((a, b) => (a.key === 'none' || a.key === '0' ? 1 : b.key === 'none' || b.key === '0' ? -1 : a.label.localeCompare(b.label)))
  return groups
}

/** The photos currently shown, in order, with their groups. */
export function useVisible(): { list: PhotoRow[]; groups: Group[]; ctx: Ctx } {
  const photos = useStore((s) => s.photos)
  const source = useStore((s) => s.source)
  const filters = useStore((s) => s.filters)
  const sort = useStore((s) => s.ui.sort)
  const groupBy = useStore((s) => s.ui.groupBy)
  const ctx = useCtx()
  return useMemo(() => {
    const filtered = filterPhotos(photos, source, filters, ctx)
    const sorted = sortPhotos(filtered, sort.key, sort.dir, ctx)
    const groups = groupPhotos(sorted, groupBy, ctx)
    const list = groups.flatMap((g) => g.photos)
    return { list, groups, ctx }
  }, [photos, source, filters, sort, groupBy, ctx])
}

export const sortOptions = (ctx: Ctx): { key: string; label: string }[] => [
  { key: 'captured', label: 'Capture time' },
  { key: 'rawKey', label: 'Raw key' },
  { key: 'publicId', label: 'Photo ID' },
  { key: 'title', label: 'Title' },
  { key: 'rating', label: 'Rating' },
  { key: 'status', label: 'Status' },
  { key: 'importedAt', label: 'Import date' },
  { key: 'modifiedAt', label: 'Last modified' },
  { key: 'shoot', label: 'Shoot' },
  ...visibleTrees(ctx).map((h) => ({ key: `h:${h.key}`, label: h.name }))
]

export function fmtCaptured(c: string | null): string {
  if (!c) return 'Undated'
  const d = new Date(c)
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ---------------------------------------------------------------- websites (0.6.0)

export interface SiteState {
  direct: boolean // ticked on the photo itself
  via: Series[] // ticked Public Series that bring it in
  chosen: boolean
  live: boolean
  blocked: string | null // why it cannot be published, if chosen
  isNew: boolean // chosen, allowed, not live yet
  changed: boolean // live, still chosen, changed since publish
  remove: boolean // live but no longer chosen or allowed
}

/** Why a photo cannot be published (standard 5.2), or null. Its own privacy counts; a Private Shoot or Series does not block it. */
export function publishBlock(p: PhotoRow): string | null {
  if (p.privacy === 'private') return 'The photo is Private'
  if (p.privacy === 'internal') return 'The photo is Internal'
  if (!p.publicId) return 'No Photo ID yet (Shoot, then Assign Photo IDs)'
  if (p.fileOffline) return 'The file is offline'
  return null
}

/** Is the photo in a published Story of this Collection whose parent Stories are all published (0.9)? */
export function inPublishedStory(s: Series, photoId: number, siteId?: number): boolean {
  const i = s.members.indexOf(photoId)
  if (i < 0) return false
  const by = new Map(s.parts.map((x) => [x.id, x]))
  // 0.14: on one site, a Story counts when its own choice for that site is Publish.
  const on = (x: Series['parts'][number]): boolean => (siteId === undefined ? x.published : (x.siteChoice ?? {})[siteId] === 'publish')
  return (s.memberParts[i] ?? []).some((id) => {
    let x = by.get(id)
    while (x) { if (!on(x)) return false; x = x.parentId !== null ? by.get(x.parentId) : undefined }
    return true
  })
}

export function siteState(p: PhotoRow, siteId: number, ctx: Pick<Ctx, 'series'>): SiteState {
  // 0.9: only photos in a published Story (with every Story above it published) of a Public Collection ticked for the
  // site are chosen. A photo's own tick (0.6–0.8) no longer sends it, so `direct` is shown only as a leftover.
  const direct = p.siteTicks.includes(siteId)
  const via: Series[] = []
  for (const id of p.series) {
    const x = ctx.series.get(id)
    if (x && x.privacy === 'public' && x.sites.includes(siteId) && inPublishedStory(x, p.id, siteId)) via.push(x)
  }
  const chosen = via.length > 0
  const live = p.sites.includes(siteId)
  const blocked = chosen ? publishBlock(p) : null
  return {
    direct,
    via,
    chosen,
    live,
    blocked,
    isNew: chosen && !blocked && !live,
    changed: live && chosen && !blocked && p.siteChanged.includes(siteId),
    remove: live && (!chosen || !!blocked)
  }
}

export function siteInView(p: PhotoRow, siteId: number, view: SiteView, ctx: Pick<Ctx, 'series'>): boolean {
  const st = siteState(p, siteId, ctx)
  switch (view) {
    case 'all': return st.chosen || st.live
    case 'new': return st.isNew
    case 'changed': return st.changed
    case 'remove': return st.remove
    case 'live': return st.live
    case 'blocked': return st.chosen && !!st.blocked
  }
}

/** Counts for the navigator's Websites section. */
export function siteCounts(photos: PhotoRow[], siteId: number, ctx: Pick<Ctx, 'series'>): Record<SiteView, number> {
  const c: Record<SiteView, number> = { all: 0, new: 0, changed: 0, remove: 0, live: 0, blocked: 0 }
  for (const p of photos) {
    if (!p.siteTicks.length && !p.sites.length && !p.series.length) continue
    const st = siteState(p, siteId, ctx)
    if (st.chosen || st.live) c.all++
    if (st.isNew) c.new++
    if (st.changed) c.changed++
    if (st.remove) c.remove++
    if (st.live) c.live++
    if (st.chosen && st.blocked) c.blocked++
  }
  return c
}

/** The globe on a thumbnail: the most important state across all sites. */
export function globeState(p: PhotoRow, ctx: Ctx): { kind: 'none' | 'ticked' | 'live' | 'changed' | 'remove'; title: string } {
  let kind: 'none' | 'ticked' | 'live' | 'changed' | 'remove' = 'none'
  const rank = { none: 0, ticked: 1, live: 2, changed: 3, remove: 4 }
  const lines: string[] = []
  for (const x of ctx.sites) {
    const st = siteState(p, x.id, ctx)
    if (!st.chosen && !st.live) continue
    const k = st.remove ? 'remove' : st.changed ? 'changed' : st.live ? 'live' : 'ticked'
    if (rank[k] > rank[kind]) kind = k
    const how = st.direct ? '' : st.via.length ? ` (via ${st.via.map((v) => seriesNumberLabel(v)).join(', ')})` : ''
    lines.push(`${x.name}: ${st.remove ? 'live, will be removed at the next publish' : st.changed ? 'live, changed since publish' : st.live ? 'live' : st.blocked ? `ticked, blocked: ${st.blocked}` : 'ticked, not live yet'}${how}`)
  }
  return { kind, title: lines.join('\n') || 'Not on a website' }
}

const seriesNumberLabel = (x: Series): string => `COL-${Number(x.publicId.replace(/\D/g, ''))}`

export const SITE_VIEW_LABEL: Record<SiteView, string> = {
  all: 'Everything ticked or live',
  new: 'New (not live yet)',
  changed: 'Changed since publish',
  remove: 'To remove',
  live: 'Live',
  blocked: 'Blocked'
}

// ---------------------------------------------------------------- Series Parts (0.7.0)

/** The Parts directly under `parentId` (null = top level), in order. */
export function partKids(s: Series, parentId: number | null): SeriesPart[] {
  return s.parts.filter((p) => p.parentId === parentId)
}

/** A Part and all its sub-parts' ids. */
export function partBranch(s: Series, partId: number): number[] {
  const out = [partId]
  for (let i = 0; i < out.length; i++) for (const k of partKids(s, out[i])) out.push(k.id)
  return out
}

/** Members in no Part ("Not in a part"), in Series order. */
export function notInPart(s: Series): number[] {
  return s.members.filter((_, i) => !(s.memberParts[i] ?? []).length)
}

/** The photos of a Part: its own in Part order; with `inclSub`, then its sub-parts' (each once) in Series order. */
export function partPhotos(s: Series, partId: number, inclSub: boolean): number[] {
  const p = s.parts.find((x) => x.id === partId)
  if (!p) return []
  if (!inclSub) return p.members
  const own = new Set(p.members)
  const rest = new Set<number>()
  for (const id of partBranch(s, partId).slice(1)) for (const m of s.parts.find((x) => x.id === id)?.members ?? []) if (!own.has(m)) rest.add(m)
  return [...p.members, ...s.members.filter((m) => rest.has(m))]
}

/** "Hummingbirds › In flight" */
export function partPath(s: Series, partId: number): string {
  const by = new Map(s.parts.map((p) => [p.id, p]))
  const out: string[] = []
  let p = by.get(partId)
  while (p && out.length < 5) { out.unshift(p.name); p = p.parentId !== null ? by.get(p.parentId) : undefined }
  return out.join(' › ')
}

/** The names of the Parts a member is in. */
export function partsOfPhoto(s: Series, photoId: number): SeriesPart[] {
  const i = s.members.indexOf(photoId)
  const ids = i >= 0 ? s.memberParts[i] ?? [] : []
  return s.parts.filter((p) => ids.includes(p.id))
}
