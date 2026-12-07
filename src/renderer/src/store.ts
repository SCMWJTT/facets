import { create } from 'zustand'
import type { Delta, TNode, Tree, ImportRecord, PasteSpec, PhotoRow, PhotoSet, Series, Settings, Shoot, Site, Feature, Snapshot, WorkingGroup } from '@shared/types'
import { GROUP_PALETTE } from '@shared/types'

export type Source =
  | { kind: 'all' }
  | { kind: 'set'; id: number }
  | { kind: 'shoot'; id: number }
  | { kind: 'series'; id: number }
  | { kind: 'noShoot' }
  | { kind: 'locUnknown' }
  | { kind: 'pending' }
  | { kind: 'node'; id: number }
  | { kind: 'saved'; name: string }
  | { kind: 'selection'; ids: number[] }
  | { kind: 'group'; code: string }
  | { kind: 'site'; id: number; view: SiteView }

/** 0.6.0: the Websites section of the navigator. */
export type SiteView = 'all' | 'new' | 'changed' | 'remove' | 'live' | 'blocked'

/** A working group kept by 0.3–0.6 in this window's storage (moved into the library once in 0.7). */
export interface TempGroup {
  code: string
  name: string
  ids: number[]
}

/** The colour of a Working group (0.7.0: chosen per group from twelve, stored in the library). */
export const groupColor = (code: string): string => {
  const g = useStore.getState().groups.find((x) => x.code === code)
  return GROUP_PALETTE[(g?.color ?? 0) % GROUP_PALETTE.length]
}
export const colorOf = (g: WorkingGroup): string => GROUP_PALETTE[g.color % GROUP_PALETTE.length]

export interface MapPrefs {
  primary: string // 'view' (the current Library view), 'series' (every Series part), or a group code
  secondary: string[] // group codes shown as coloured pins
  showAll: boolean // every placed photo in the library as small dots
  seriesFacet?: string // Series view: only Series whose Primary Facet is this tree key ('' = all)
  showOthers?: boolean // Series view: Library-view photos outside the shown Series as small markers
}

export type View = 'grid' | 'table' | 'single'
export type Workspace = 'library' | 'map' | 'series' | 'editorial' | 'publish' | 'hierarchies' | 'registry' | 'history'
export type SortKey = string // captured | rawKey | publicId | title | rating | status | importedAt | modifiedAt | shoot | h:<key>

export interface Filters {
  text: string
  facets: Record<string, string[]> // dimension -> selected values
  missing: string[]
  flags: string[] // offline, people, private, variant, changed, noPosition
  minRating: number
}

export interface SavedFilter {
  name: string
  source: Source
  filters: Filters
}

/** Footer lines a thumbnail can show (up to three, in order). */
export const FOOTER_OPTIONS: [string, string][] = [
  ['title', 'Title'],
  ['publicId', 'Photo ID (or raw key)'],
  ['rawKey', 'Raw key'],
  ['date', 'Capture date'],
  ['shoot', 'Shoot'],
  ['seriesLine', 'Collections (SER numbers)'],
  ['series', 'Collection title'],
  ['location', 'Location'],
  ['status', 'Status'],
  ['camera', 'Camera settings']
]

/** Icons a thumbnail can show (requirements 23.5). Each can be switched on or off. */
export const ICON_OPTIONS: [string, string][] = [
  ['position', 'Position (pin)'],
  ['place', 'Has a Location entry'],
  ['shoot', 'Shoot code'],
  ['private', 'Private (lock)'],
  ['internal', 'Internal or unreviewed tags'],
  ['ai', 'AI proposals pending'],
  ['people', 'Shows people'],
  ['variant', 'Variant'],
  ['offline', 'File offline'],
  ['missing', 'Missing required fields'],
  ['published', 'Websites (globe)'],
  ['rating', 'Rating stars']
]

export const THUMB_PRESETS: Record<string, { label: string; footer: string[]; icons: string[] }> = {
  clean: { label: 'Clean', footer: ['title'], icons: ['rating'] },
  cataloguing: { label: 'Cataloguing', footer: ['title', 'publicId', 'seriesLine'], icons: ICON_OPTIONS.map((o) => o[0]) },
  locating: { label: 'Locating', footer: ['title', 'location'], icons: ['position', 'place', 'private', 'rating'] }
}

export interface UiPrefs {
  thumbSize: number // 0..6
  footer: string[] // up to three, in order
  stripH: number // height of the thumbnails area in single view
  icons: string[]
  facetColumns: string[]
  showFacets: boolean
  tableColumns: string[]
  tableLayouts: Record<string, string[]>
  navWidth: number
  inspWidth: number
  navOpen: boolean
  inspOpen: boolean
  sort: { key: SortKey; dir: 1 | -1 }
  groupBy: string
  inspTab: string
  mapLayer: 'street' | 'satellite'
  pasteSpec: PasteSpec | null
  savedFilters: Record<string, SavedFilter[]> // by library path
  navCollapsed: Record<string, boolean>
  iconBar: boolean // the row of thumbnail icons above the grid
  locMapH: number // height of the small Locate map
  locMapPinned: boolean // when on, the small map stays where you put it
  map: MapPrefs
  theme: 'dark' | 'light' // 0.5.0: light grey theme option
  colWidths: Record<string, number> // 0.5.0: editing-table column widths chosen by dragging
  stripMode: 'rows' | 'film' // 0.5.0: single view thumbnails as rows (scroll up) or one long filmstrip
  showPreview: boolean // 0.5.0: large photo preview at the top of Details
  previewH: number // height of that preview
  seriesListW: number // Series module: width of the list pane
  seriesPhotosW: number // Series module: width of the photos pane
  seriesOpen: Record<string, boolean> // Series module: which Facet groups are expanded
  seriesTreeH: number // 0.7.0: Series module, height of the Structure pane
  seriesInclSub: boolean // 0.7.0: Series module, a Part's photos include its sub-parts'
  hierW: number[] // 0.7.0: Hierarchies module, widths of the Facets and Keywords columns
  hierDetailW: number // 0.7.0: Hierarchies module, width of the Detail pane
  prefsVer: number
}

const DEFAULT_PREFS: UiPrefs = {
  thumbSize: 3,
  footer: ['title', 'publicId', 'seriesLine'],
  stripH: 190,
  icons: ICON_OPTIONS.map((o) => o[0]),
  facetColumns: ['h:subject', 'h:activity', 'h:location', 'shoot'],
  showFacets: false,
  tableColumns: ['thumb', 'title', 'caption', 'note', 'rating', 'h:subject'],
  tableLayouts: {},
  navWidth: 260,
  inspWidth: 340,
  navOpen: true,
  inspOpen: true,
  sort: { key: 'captured', dir: 1 },
  groupBy: 'none',
  inspTab: 'details',
  mapLayer: 'street',
  pasteSpec: null,
  savedFilters: {},
  navCollapsed: {},
  iconBar: true,
  locMapH: 260,
  locMapPinned: false,
  map: { primary: 'view', secondary: [], showAll: false },
  theme: 'dark',
  colWidths: {},
  stripMode: 'rows',
  showPreview: true,
  previewH: 240,
  seriesListW: 380,
  seriesPhotosW: 520,
  seriesOpen: {},
  seriesTreeH: 260,
  seriesInclSub: false,
  hierW: [380, 340],
  hierDetailW: 380,
  prefsVer: 6
}

function loadPrefs(): UiPrefs {
  try {
    const stored = JSON.parse(localStorage.getItem('facets.ui') ?? '{}') as Partial<UiPrefs>
    const ui: UiPrefs = { ...DEFAULT_PREFS, ...stored }
    if ((stored.prefsVer ?? 0) < 4) {
      // 0.4.0: the table becomes an editing table with Filename first.
      ui.tableColumns = DEFAULT_PREFS.tableColumns
      if (ui.inspTab === 'describe' || ui.inspTab === 'classify' || ui.inspTab === 'history') ui.inspTab = 'details'
    }
    if ((stored.prefsVer ?? 0) < 3) {
      // 0.3.0: thumbnails gain a third line showing their Series.
      if (!ui.footer.includes('seriesLine') && ui.footer.length < 3) ui.footer = [...ui.footer, 'seriesLine']
    }
    ui.prefsVer = 6
    return ui
  } catch {
    return DEFAULT_PREFS
  }
}

export const EMPTY_FILTERS: Filters = { text: '', facets: {}, missing: [], flags: [], minRating: 0 }

export interface Toast {
  id: number
  text: string
  kind: 'ok' | 'warn' | 'error'
}

export interface Progress {
  importDone: number
  importTotal: number
  importLabel: string
  thumbDone: number
  thumbTotal: number
  thumbPaused: boolean
}

export interface LibState {
  library: { path: string; name: string } | null
  recent: string[]
  version: string
  photos: PhotoRow[]
  byId: Map<number, PhotoRow>
  trees: Tree[]
  nodes: TNode[]
  nodeById: Map<number, TNode>
  children: Map<string, TNode[]> // key `${treeId}:${parentId ?? 0}`
  shoots: Shoot[]
  series: Series[]
  sets: PhotoSet[]
  imports: ImportRecord[]
  sites: Site[]
  features: Feature[]
  settings: Settings | null
  canUndo: string | null
  canRedo: string | null
  rev: number // bumps on any photo change

  workspace: Workspace
  view: View
  source: Source
  filters: Filters
  selected: Set<number>
  focusId: number | null
  /** The Series the inspector's Series tab edits. Stays put while photos are clicked (0.5.0). */
  seriesTarget: number | null
  /** 0.7.0: what the Series module's Structure has in focus: null = the whole Series, 'none' = Not in a part, or a Part id. */
  partFocus: number | 'none' | null
  /** 0.7.0: a Part just made, to be named in place in the Structure. */
  partRename: number | null
  /** 0.7.0: open the Publish module at this history entry. */
  publishFocus: { siteId: number; publishId: string } | null
  /** 0.7.0: after photos went from a group into a Series, a bar offers to take them out of the group (once). */
  takeOutOffer: { code: string; ids: number[] } | null
  anchorId: number | null
  ui: UiPrefs
  toasts: Toast[]
  progress: Progress
  clipboard: number | null
  dialog: { kind: string; props?: Record<string, unknown> } | null
  groups: WorkingGroup[]
  tableRows: number[] | null // the editing table lists just these photos (a snapshot of a selection)
  inspFocus: string | null // one-off request to scroll the inspector (e.g. 'keywords')
  explorerNode: number | null
  explorerTree: number | null

  setLibraryState: (s: { library: { path: string; name: string } | null; recent: string[]; version: string }) => void
  loadSnapshot: (s: Snapshot) => void
  applyDelta: (d: Delta) => void
  setThumbs: (ups: { id: number; ver: number }[]) => void
  set: (p: Partial<LibState>) => void
  setUi: (p: Partial<UiPrefs>) => void
  setFilters: (p: Partial<Filters>) => void
  setSource: (s: Source) => void
  select: (ids: Iterable<number>, focus?: number | null) => void
  toast: (text: string, kind?: Toast['kind']) => void
  openDialog: (kind: string, props?: Record<string, unknown>) => void
  closeDialog: () => void
}

/** Where 0.3–0.6 kept a library's working groups on this computer. */
export const legacyGroupKey = (path: string): string => 'facets.groups.' + path
export function legacyGroups(path: string): TempGroup[] {
  try {
    const v = JSON.parse(localStorage.getItem(legacyGroupKey(path)) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Sticky selection (0.7.0): the selection survives changes of source, view and module; only photos that no longer exist leave it. */
export function pruneSelection(selected: Set<number>, exists: (id: number) => boolean): Set<number> | null {
  let gone = false
  for (const id of selected) if (!exists(id)) { gone = true; break }
  if (!gone) return null
  return new Set([...selected].filter(exists))
}

function indexNodes(nodes: TNode[]) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const children = new Map<string, TNode[]>()
  for (const n of nodes) {
    const k = `${n.treeId}:${n.parentId ?? 0}`
    const a = children.get(k) ?? []
    a.push(n)
    children.set(k, a)
  }
  for (const a of children.values()) a.sort((x, y) => x.sortOrder - y.sortOrder || x.label.localeCompare(y.label))
  return { nodeById, children }
}

let toastId = 0

export const useStore = create<LibState>((set, get) => ({
  library: null,
  recent: [],
  version: '',
  photos: [],
  byId: new Map(),
  trees: [],
  nodes: [],
  nodeById: new Map(),
  children: new Map(),
  shoots: [],
  series: [],
  sets: [],
  imports: [],
  sites: [],
  features: [],
  settings: null,
  canUndo: null,
  canRedo: null,
  rev: 0,

  workspace: 'library',
  view: 'grid',
  source: { kind: 'all' },
  filters: EMPTY_FILTERS,
  selected: new Set(),
  focusId: null,
  seriesTarget: null,
  partFocus: null,
  partRename: null,
  publishFocus: null,
  takeOutOffer: null,
  anchorId: null,
  ui: loadPrefs(),
  toasts: [],
  progress: { importDone: 0, importTotal: 0, importLabel: '', thumbDone: 0, thumbTotal: 0, thumbPaused: false },
  clipboard: null,
  dialog: null,
  groups: [],
  inspFocus: null,
  tableRows: null,
  explorerNode: null,
  explorerTree: null,

  setLibraryState: (s) => set({ library: s.library, recent: s.recent, version: s.version }),

  loadSnapshot: (s) => {
    const { nodeById, children } = indexNodes(s.nodes)
    set({
      photos: s.photos,
      byId: new Map(s.photos.map((p) => [p.id, p])),
      trees: s.trees,
      nodes: s.nodes,
      nodeById,
      children,
      shoots: s.shoots,
      series: s.series,
      sets: s.sets,
      imports: s.imports,
      sites: s.sites ?? [],
      features: s.features ?? [],
      groups: s.groups ?? [],
      settings: s.settings,
      canUndo: s.canUndo,
      canRedo: s.canRedo,
      selected: new Set(),
      focusId: null,
      seriesTarget: null,
      partFocus: null,
      anchorId: null,
      source: { kind: 'all' },
      filters: EMPTY_FILTERS,
      rev: get().rev + 1
    })
  },

  applyDelta: (d) => {
    const st = get()
    const patch: Partial<LibState> = { canUndo: d.canUndo, canRedo: d.canRedo }
    if (d.photos || d.removedPhotos) {
      const byId = new Map(st.byId)
      for (const p of d.photos ?? []) byId.set(p.id, p)
      for (const id of d.removedPhotos ?? []) byId.delete(id)
      patch.byId = byId
      patch.photos = [...byId.values()]
      patch.rev = st.rev + 1
      const kept = pruneSelection(st.selected, (id) => byId.has(id))
      if (kept) {
        patch.selected = kept
        if (st.focusId !== null && !kept.has(st.focusId)) patch.focusId = [...kept].pop() ?? null
      }
    }
    if (d.nodes) {
      Object.assign(patch, { nodes: d.nodes, ...indexNodes(d.nodes) })
      patch.rev = (patch.rev ?? st.rev) + 1
    }
    if (d.trees) patch.trees = d.trees
    if (d.shoots) patch.shoots = d.shoots
    if (d.series) patch.series = d.series
    if (d.sets) patch.sets = d.sets
    if (d.imports) patch.imports = d.imports
    if (d.sites) patch.sites = d.sites
    if (d.features) patch.features = d.features
    if (d.groups) patch.groups = d.groups
    if (d.settings) patch.settings = d.settings
    set(patch)
  },

  setThumbs: (ups) => {
    if (!ups.length) return
    const st = get()
    const byId = new Map(st.byId)
    for (const u of ups) {
      const p = byId.get(u.id)
      if (p) byId.set(u.id, { ...p, thumbVer: u.ver })
    }
    set({ byId, photos: [...byId.values()], rev: st.rev + 1 })
  },

  set: (p) => set(p),

  setUi: (p) => {
    const ui = { ...get().ui, ...p }
    localStorage.setItem('facets.ui', JSON.stringify(ui))
    set({ ui })
  },

  setFilters: (p) => set({ filters: { ...get().filters, ...p } }),

  setSource: (source) => set({ source, workspace: get().workspace === 'map' ? 'map' : 'library' }),

  select: (ids, focus) => {
    const s = new Set(ids)
    const f = focus === undefined ? (s.size ? [...s][s.size - 1] : null) : focus
    set({ selected: s, focusId: f, anchorId: f })
  },

  toast: (text, kind = 'ok') => {
    const id = ++toastId
    set({ toasts: [...get().toasts.slice(-3), { id, text, kind }] })
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), kind === 'error' ? 6000 : 3200)
  },

  openDialog: (kind, props) => set({ dialog: { kind, props } }),
  closeDialog: () => set({ dialog: null })
}))

export const sel = (): number[] => [...useStore.getState().selected]
