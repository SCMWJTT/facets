import { create } from 'zustand'
import type { Delta, TNode, Tree, ImportRecord, PasteSpec, PhotoRow, PhotoSet, Series, Settings, Shoot, Site, Feature, Snapshot } from '@shared/types'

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

/** A temporary working group (T001, T002…): a quick, throwaway selection kept until you delete it. */
export interface TempGroup {
  code: string
  name: string
  ids: number[]
}

/** Colours for working groups on the map, in order. */
export const GROUP_COLORS = ['#7aa7e0', '#e07a9b', '#8fd18a', '#c79be8', '#e0c45e', '#6fd1cc', '#e0925e', '#a0a8b8']
export const groupColor = (code: string): string => GROUP_COLORS[(Number(code.replace(/\D/g, '')) - 1 + GROUP_COLORS.length * 100) % GROUP_COLORS.length]

export interface MapPrefs {
  primary: string // 'view' (the current Library view), 'series' (every Series part), or a group code
  secondary: string[] // group codes shown as coloured pins
  showAll: boolean // every placed photo in the library as small dots
  seriesFacet?: string // Series view: only Series whose Primary Facet is this tree key ('' = all)
  showOthers?: boolean // Series view: Library-view photos outside the shown Series as small markers
}

export type View = 'grid' | 'table' | 'single'
export type Workspace = 'library' | 'map' | 'series' | 'publish' | 'hierarchies' | 'registry' | 'history'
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
  ['seriesLine', 'Series (SER numbers)'],
  ['series', 'Series title'],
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
  prefsVer: 5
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
    ui.prefsVer = 5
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
  anchorId: number | null
  ui: UiPrefs
  toasts: Toast[]
  progress: Progress
  clipboard: number | null
  dialog: { kind: string; props?: Record<string, unknown> } | null
  groups: TempGroup[]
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
  setGroups: (g: TempGroup[]) => void
}

const groupKey = (): string => 'facets.groups.' + (useStore.getState().library?.path ?? '')
export function loadGroups(): TempGroup[] {
  try {
    return JSON.parse(localStorage.getItem(groupKey()) ?? '[]')
  } catch {
    return []
  }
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
      settings: s.settings,
      canUndo: s.canUndo,
      canRedo: s.canRedo,
      selected: new Set(),
      focusId: null,
      seriesTarget: null,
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
  closeDialog: () => set({ dialog: null }),
  setGroups: (groups) => {
    set({ groups })
    try { localStorage.setItem(groupKey(), JSON.stringify(groups)) } catch { /* ignore */ }
  }
}))

export const sel = (): number[] => [...useStore.getState().selected]
