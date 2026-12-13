import { create } from 'zustand'
import type { Delta, TNode, Tree, ImportRecord, PasteSpec, PhotoRow, PhotoSet, Series, SeriesPart, Settings, Shoot, Site, Feature, Snapshot, WorkingGroup } from '@shared/types'
import { GROUP_PALETTE } from '@shared/types'
import type { ImageObject } from '@shared/io-types'
import { DEFAULT_PROFILES, PRESETS, applyPreset, cleanProfile, profileFromOld, type Place, type Profile } from './tiles'
import { pushSelection, loadBuffer, saveBuffer, type BufferEntry } from './buffer'
import { tabsFor, type ModuleKey } from './inspectors'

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

/** 0.9: thumbnail presets (tiles.ts); kept under this name for the menus. */
export const THUMB_PRESETS: Record<string, { label: string }> = Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, { label: v.label }]))

export interface UiPrefs {
  thumbSize: number // 0..6 (0.9: the Library profile's size, kept in step)
  footer: string[] // 0.8 footer lines (read once into the Library profile in 0.9)
  tiles: Record<Place, Profile> // 0.9: what thumbnails show, per place (Settings › Thumbnails)
  inspTabs: Partial<Record<ModuleKey, string[]>> // 0.9: Inspector tabs chosen per module (else the module defaults)
  inspCur: Partial<Record<ModuleKey, string>> // 0.9: the Inspector tab open in each module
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
  hierLeft: string[] // 0.9: what the Hierarchies left pane shows: 'facets', 'keywords', 'geo' (one or more)
  hierDetailW: number // 0.7.0: Hierarchies module, width of the Detail pane
  prefsVer: number
}

const DEFAULT_PREFS: UiPrefs = {
  thumbSize: 3,
  footer: ['title', 'publicId', 'seriesLine'],
  tiles: DEFAULT_PROFILES,
  inspTabs: {},
  inspCur: {},
  stripH: 190,
  icons: [],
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
  hierLeft: ['facets'],
  hierDetailW: 380,
  prefsVer: 9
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
    if ((stored.prefsVer ?? 0) < 7) {
      // 0.9: one footer and icon list for the whole app becomes the Library profile; other places get their own.
      ui.tiles = { ...DEFAULT_PROFILES, library: profileFromOld(stored.footer, stored.icons, stored.thumbSize) }
    }
    if ((stored.prefsVer ?? 0) < 8 && ui.inspTabs?.series?.length) {
      // 0.10: the Collections module gains the Story, Text, Editorial and Milestones tabs (all kept, the owner hides what he wants).
      const cur = ui.inspTabs.series
      ui.inspTabs = { ...ui.inspTabs, series: [...cur.slice(0, 1), ...['story', 'text', 'editorial', 'milestones'].filter((k) => !cur.includes(k)), ...cur.slice(1)] }
    }
    if ((stored.prefsVer ?? 0) < 9 && ui.inspTabs?.series?.length && !ui.inspTabs.series.includes('sites')) {
      // 0.14: the Collections module gains the Sites tab ("Where is it").
      const cur = ui.inspTabs.series
      const at = Math.max(cur.indexOf('imageObjects') + 1, 1)
      ui.inspTabs = { ...ui.inspTabs, series: [...cur.slice(0, at), 'sites', ...cur.slice(at)] }
    }
    const t = (ui.tiles ?? {}) as Partial<Record<Place, Profile>>
    ui.tiles = { library: cleanProfile(t.library, DEFAULT_PROFILES.library), collections: cleanProfile(t.collections, DEFAULT_PROFILES.collections), strip: cleanProfile(t.strip, DEFAULT_PROFILES.strip), map: cleanProfile(t.map, DEFAULT_PROFILES.map) }
    ui.thumbSize = ui.tiles.library.size
    ui.prefsVer = 9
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
  imageObjects: ImageObject[] // 0.12
  ioEdit: number | null // 0.12: the Image Object open in the editor (row id)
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
  /** 0.9.1: what the Collection/Story tab edits, set by clicking in the middle pane: a Story id, 'collection', or null
   *  (= follow partFocus). Cleared whenever the Collection or the left-pane focus changes. */
  storyEdit: number | 'collection' | null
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
  /** 0.9: the last selections (Overhaul 2 §6.2), kept per library. */
  buffer: BufferEntry[]
  /** 0.9: the last ten messages and changes, for the status bar (newest first). */
  lastActions: { text: string; kind: 'ok' | 'warn' | 'error'; at: number; undo: boolean }[]

  setLibraryState: (s: { library: { path: string; name: string } | null; recent: string[]; version: string }) => void
  loadSnapshot: (s: Snapshot) => void
  applyDelta: (d: Delta) => void
  setThumbs: (ups: { id: number; ver: number }[]) => void
  set: (p: Partial<LibState>) => void
  setUi: (p: Partial<UiPrefs>) => void
  setFilters: (p: Partial<Filters>) => void
  setSource: (s: Source) => void
  select: (ids: Iterable<number>, focus?: number | null) => void
  toast: (text: string, kind?: Toast['kind'], undo?: boolean) => void
  openDialog: (kind: string, props?: Record<string, unknown>) => void
  closeDialog: () => void
  /** 0.9: change one place's thumbnail profile (a preset key, or changes). */
  setTile: (place: Place, p: Partial<Profile> | string) => void
  /** 0.9: open an Inspector tab in the current module (adds it to the module's tabs when hidden). */
  openInspector: (key: string, focus?: string) => void
  /** 0.9: put the current selection into the buffer (pinned when asked: "Remember this selection"). */
  remember: (pinned?: boolean) => void
  setBuffer: (b: BufferEntry[]) => void
  noteAction: (text: string, kind?: 'ok' | 'warn' | 'error', undo?: boolean) => void
}

/** Where a selection was made, for the buffer ("Collection: Birds › Hummingbirds", "Working group G3"). */
export function placeLabel(st: Pick<LibState, 'workspace' | 'source' | 'series' | 'seriesTarget' | 'partFocus' | 'sets' | 'shoots' | 'groups'>): string {
  if (st.workspace === 'series' && st.seriesTarget !== null) {
    const x = st.series.find((y) => y.id === st.seriesTarget)
    const p = typeof st.partFocus === 'number' ? x?.parts.find((y) => y.id === st.partFocus) : null
    return x ? `Collection: ${x.title}${p ? ` › ${p.name}` : st.partFocus === 'none' ? ' › Not in a Story' : ''}` : 'Collections'
  }
  const src = st.source
  switch (src.kind) {
    case 'set': return `Set: ${st.sets.find((x) => x.id === src.id)?.name ?? ''}`
    case 'shoot': return `Shoot: ${st.shoots.find((x) => x.id === src.id)?.code ?? ''}`
    case 'series': return `Collection: ${st.series.find((x) => x.id === src.id)?.title ?? ''}`
    case 'group': return `Working group ${src.code}`
    case 'node': return 'Keyword'
    case 'site': return 'Website'
  }
  return st.workspace === 'map' ? 'Map' : 'Library'
}

/** A selection replaced by one that keeps less than half of it goes into the buffer (Overhaul 2 §6.2). */
export function losesSelection(old: Set<number>, next: Set<number>): boolean {
  if (old.size < 2) return false
  let kept = 0
  for (const id of old) if (next.has(id)) kept++
  return kept * 2 < old.size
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
  storyEdit: null,
  imageObjects: [],
  ioEdit: null,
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
  buffer: [],
  lastActions: [],

  setLibraryState: (s) => set({ library: s.library, recent: s.recent, version: s.version, buffer: s.library ? loadBuffer(s.library.path) : [] }),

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
      imageObjects: s.imageObjects ?? [],
      ioEdit: null,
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
    if (d.imageObjects) patch.imageObjects = d.imageObjects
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

  set: (p) => set(('partFocus' in p || 'seriesTarget' in p) && !('storyEdit' in p) ? { ...p, storyEdit: null } : p),

  setUi: (p) => {
    const ui = { ...get().ui, ...p }
    if (p.thumbSize !== undefined && !p.tiles) ui.tiles = { ...ui.tiles, library: { ...ui.tiles.library, size: p.thumbSize } }
    localStorage.setItem('facets.ui', JSON.stringify(ui))
    set({ ui })
  },

  setFilters: (p) => set({ filters: { ...get().filters, ...p } }),

  setSource: (source) => {
    // Moving to another place keeps the selection, and also puts it in the buffer (Overhaul 2 §6.2).
    if (get().selected.size >= 2) get().remember(false)
    set({ source, workspace: get().workspace === 'map' ? 'map' : 'library' })
  },

  select: (ids, focus) => {
    const s = new Set(ids)
    const f = focus === undefined ? (s.size ? [...s][s.size - 1] : null) : focus
    const st = get()
    if (losesSelection(st.selected, s)) {
      const buffer = pushSelection(st.buffer, [...st.selected], placeLabel(st))
      if (st.library) saveBuffer(st.library.path, buffer)
      set({ selected: s, focusId: f, anchorId: f, buffer })
    } else set({ selected: s, focusId: f, anchorId: f })
  },

  setTile: (place, p) => {
    const cur = get().ui.tiles[place]
    const next = typeof p === 'string' ? applyPreset(cur, p) : cleanProfile({ ...cur, ...p }, cur)
    get().setUi({ tiles: { ...get().ui.tiles, [place]: next }, ...(place === 'library' ? { thumbSize: next.size } : {}) })
  },

  openInspector: (key, focus) => {
    const st = get()
    const mod = st.workspace as ModuleKey
    const tabs = tabsFor(mod, st.ui.inspTabs)
    const inspTabs = tabs.includes(key as never) ? st.ui.inspTabs : { ...st.ui.inspTabs, [mod]: [...tabs, key] }
    st.setUi({ inspOpen: true, inspTabs, inspCur: { ...st.ui.inspCur, [mod]: key } })
    if (focus) set({ inspFocus: focus })
  },

  remember: (pinned = false) => {
    const st = get()
    if (st.selected.size < 2) return
    let buffer = pushSelection(st.buffer, [...st.selected], placeLabel(st))
    if (pinned) buffer = buffer.map((e, i) => (i === 0 ? { ...e, pinned: true } : e))
    if (st.library) saveBuffer(st.library.path, buffer)
    set({ buffer })
  },

  setBuffer: (buffer) => {
    const st = get()
    if (st.library) saveBuffer(st.library.path, buffer)
    set({ buffer })
  },

  noteAction: (text, kind = 'ok', undo = false) => set({ lastActions: [{ text, kind, at: Date.now(), undo }, ...get().lastActions].slice(0, 10) }),

  toast: (text, kind = 'ok', undo = false) => {
    get().noteAction(text, kind, undo)
    // 0.9: ordinary confirmations live in the status bar's Last action spot; only warnings and errors pop up.
    if (kind === 'ok') return
    const id = ++toastId
    set({ toasts: [...get().toasts.slice(-3), { id, text, kind }] })
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), kind === 'error' ? 6000 : 3200)
  },

  openDialog: (kind, props) => set({ dialog: { kind, props } }),
  closeDialog: () => set({ dialog: null })
}))

export const sel = (): number[] => [...useStore.getState().selected]

/** 0.9.1: the Story the Collection/Story tab edits in the Collections module (undefined = the Collection itself). */
export function editedStory(st: Pick<LibState, 'series' | 'seriesTarget' | 'partFocus' | 'storyEdit'>): { s: Series; part: SeriesPart | undefined } | null {
  const s = st.series.find((x) => x.id === st.seriesTarget)
  if (!s) return null
  if (st.storyEdit === 'collection') return { s, part: undefined }
  const id = typeof st.storyEdit === 'number' ? st.storyEdit : typeof st.partFocus === 'number' ? st.partFocus : null
  return { s, part: id !== null ? s.parts.find((p) => p.id === id) : undefined }
}
