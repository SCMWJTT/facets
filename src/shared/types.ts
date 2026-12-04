// Types shared by the main process (database side) and the interface.

export type Status = 'draft' | 'ready' | 'published' | 'withdrawn'
export type Precision = 'exact' | 'rounded' | 'approximate' | 'hidden'
export type PosSource = 'camera' | 'hand' | 'node' | 'none'
export type Domain = 'public' | 'private' | 'internal'
export type Privacy = 'inherit' | 'public' | 'private' | 'internal'
export type LocationState =
  | 'known'
  | 'approximate'
  | 'unknown'
  | 'missing_gps'
  | 'hidden'
  | 'not_retained'
  | 'not_applicable'

export const LOCATION_STATES: [LocationState, string][] = [
  ['known', 'Known'],
  ['approximate', 'Approximate'],
  ['unknown', 'Unknown'],
  ['missing_gps', 'Missing GPS'],
  ['hidden', 'Hidden'],
  ['not_retained', 'Not retained'],
  ['not_applicable', 'Not applicable']
]

/** One node assignment on a photo. */
export interface PhotoNode {
  node: number
  domain: Domain
}

/** One photo as held in memory by the interface. */
export interface PhotoRow {
  id: number // Photo record ID (internal, permanent)
  rawKey: string
  variantNo: number
  publicId: string | null // Photo ID, e.g. ASHW-00001
  publishedName: string | null
  status: Status
  title: string
  caption: string
  note: string
  alt: string
  rating: number
  creator: string
  copyright: string
  licence: string
  credit: string
  shootId: number | null
  lat: number | null
  lon: number | null
  elevation: number | null
  camLat: number | null
  camLon: number | null
  camEle: number | null
  posSource: PosSource
  showElevation: boolean
  precision: Precision
  locationState: LocationState
  people: boolean
  privatePlace: boolean
  privacy: Privacy
  captured: string | null // local time as recorded by the camera, "YYYY-MM-DDTHH:mm:ss"
  width: number
  height: number
  cameraBody: string
  lens: string
  focal: number | null
  aperture: number | null
  shutter: string
  iso: number | null
  filePath: string
  fileOffline: boolean
  filterBatch: string
  thumbVer: number // 0 = no thumbnail yet
  importedAt: string
  modifiedAt: string
  exportedAt: string | null
  nodes: number[] // node ids assigned (only the chosen nodes, not ancestors)
  internal: number[] // the subset of nodes assigned in the Internal domain
  privateNodes: number[] // the subset of nodes assigned in the Private domain
  sets: number[]
  series: number[]
  sites: number[] // sites the photo is live on (published there)
  siteTicks: number[] // 0.6.0: sites the photo is ticked for directly
  siteChanged: number[] // 0.6.0: live sites where the photo changed since it was published
  features: number[] // 0.6.0: Feature tags
}

/** Editable photo fields and their database columns. */
export const PHOTO_FIELDS = {
  title: 'title',
  caption: 'caption',
  note: 'note',
  alt: 'alt',
  rating: 'rating',
  creator: 'creator',
  copyright: 'copyright',
  licence: 'licence',
  credit: 'credit',
  status: 'status',
  lat: 'lat',
  lon: 'lon',
  elevation: 'elevation',
  posSource: 'pos_source',
  showElevation: 'show_elevation',
  precision: 'precision',
  locationState: 'location_state',
  people: 'people',
  privatePlace: 'private_place',
  privacy: 'privacy'
} as const
export type EditableField = keyof typeof PHOTO_FIELDS

export type TreeKind = 'facet' | 'location' | 'legacy'

/** A classification tree: one of the five Facets, the Location tree, or a legacy tree. */
export interface Tree {
  id: number
  key: string
  name: string
  kind: TreeKind
  icon: string
  definition: string
  multi: boolean
  levels: string[]
  hasPosition: boolean
  domainDefault: Domain
  sortOrder: number
  archived: boolean
  hidden: boolean
}

export interface TNode {
  id: number
  treeId: number
  parentId: number | null
  publicId: string
  label: string
  aliases: string[]
  shortCode: string
  description: string
  coverPhotoId: number | null
  sortOrder: number
  refs: Record<string, string>
  lat: number | null
  lon: number | null
  zoom: number | null
  domain: Domain | '' // '' = the tree's default
  hidden: boolean
  retired: boolean
  xrefs: number[] // cross-references to nodes in other trees (both directions)
}

export interface Shoot {
  id: number
  code: string
  name: string
  description: string
  coverPhotoId: number | null
  timeZone: string
  clockOffsetMin: number
  privacy: Privacy
  archived: boolean
  nextNumber: number
}

/** A part of a Series: usually a return visit. Parts need not share a place. */
export interface SeriesPart {
  no: number
  label: string
  coverPhotoId: number | null // the representative photo shown on the map
  notes: string
  count: number
}

/** An editorial collection: independent of Shoots, one Primary Facet, its own permanent Series ID. */
export interface Series {
  id: number
  publicId: string // SER-000014
  title: string
  shortName: string // unique, up to 10 characters; shown as "SER-14: Short"
  slug: string
  slugFrozen: boolean
  summary: string
  narrative: string
  primaryNodeId: number | null
  themeRationale: string
  privacy: Privacy
  coverPhotoId: number | null
  memberOrder: 'capture' | 'manual'
  anchorLat: number | null
  anchorLon: number | null
  anchorMode: 'exact' | 'approximate' | 'hidden'
  dateLabel: string
  writeup: string
  sources: string
  status: Status
  verified: boolean
  provenance: string
  createdAt: string
  members: number[] // Photo record IDs in editorial order
  featured: number[] // ordered shortlist, up to 12
  supporting: number[] // supporting node IDs (any Facet)
  places: number[] // Location node IDs
  secondary: number[] // up to two Secondary Facet keywords, ranked below the Primary
  memberParts: number[] // part number of each member, in the same order as members
  parts: SeriesPart[] // always at least part 1
  sites: number[] // 0.6.0: sites the Series is ticked for
  sitesLive: number[] // 0.6.0: sites the Series is live on
}

/** Fields of a Series the editor can change. */
export type SeriesPatch = Partial<
  Pick<Series, 'title' | 'shortName' | 'slug' | 'summary' | 'narrative' | 'primaryNodeId' | 'themeRationale' | 'privacy' | 'coverPhotoId' |
    'memberOrder' | 'anchorLat' | 'anchorLon' | 'anchorMode' | 'dateLabel' | 'writeup' | 'sources' | 'status' | 'verified'>
>

/** A warning that a Series would largely repeat another (requirements 11.3). */
export interface OverlapWarning {
  seriesId: number
  publicId: string
  title: string
  shared: number
  pct: number
  reason: 'same primary keyword' | 'similar title'
}

/** A proposed Shoot from time gaps and position jumps. Nothing is created until accepted. */
export interface ShootProposal {
  ids: number[]
  start: string | null
  end: string | null
  withGps: number
  noTime: number
  suggestedName: string
}

/** Preview of importing a tree file, shown before anything changes. */
export interface TaxonomyPreview {
  trees: { key: string; name: string; exists: boolean; newNodes: number; matched: number; updated: number }[]
  xrefs: number
  problems: string[]
}

export interface TidyReport {
  unused: { id: number; path: string }[]
  similar: { ids: number[]; paths: string[] }[]
}

export interface PhotoSet {
  id: number
  name: string
  kind: 'import' | 'manual'
  createdAt: string
  archived: boolean
  state: Record<string, unknown> // remembered view state (filters, sort, view) for reopening exactly as left
}

export interface ImportRecord {
  id: number
  at: string
  folder: string
  scanned: number
  added: number
  known: number
  changed: number
  variants: number
  skipped: number
  setId: number | null
  report: ImportReport
}

export interface ImportReport {
  added: string[]
  known: string[]
  changed: string[]
  variants: string[]
  replaced: string[]
  relinked: string[]
  skipped: { file: string; reason: string }[]
  flags: { file: string; message: string }[]
  locationRetained?: boolean
  setCreated?: boolean
}

/** Two files in one import with the same raw key. */
export interface DuplicateGroup {
  rawKey: string
  files: string[]
}
export type DuplicateChoice = 'variant' | 'replace'

export interface Settings {
  creator: string
  copyright: string
  licence: string
  credit: string
  rawKeyPattern: string // regex with one capture group, or '' for the plain file name
  keywordRoots: Record<string, string> // Lightroom top-level keyword -> tree key ('' root mapping = unmapped)
  unmappedRootsTo: string // tree key for hierarchical keywords whose root is not mapped
  seedLocationFromIptc: boolean
  nameTemplate: string
  defaultTimeZone: string
  suggestDistanceM: number
  tiles: {
    street: { url: string; attribution: string }
    satellite: { url: string; attribution: string }
  }
  mapCenter: { lat: number; lon: number; zoom: number }
}

export interface LibraryInfo {
  path: string
  name: string
  schemaVersion: number
  photoCount: number
}

// ---------------------------------------------------------------- websites (0.6.0)

export type ImageStore = 'r2' | 'repository'
export type SizesPreset = 'standard' | 'large' | 'custom'
export const SIZE_PRESETS: Record<Exclude<SizesPreset, 'custom'>, { label: string; sizes: number[] }> = {
  standard: { label: 'Standard (2000, 1200, 600 px)', sizes: [2000, 1200, 600] },
  large: { label: 'Large (3000, 1600, 800 px)', sizes: [3000, 1600, 800] }
}
/** Position accuracy choices: decimals of latitude and longitude. */
export const ACCURACY: [number, string][] = [
  [6, 'Full accuracy (as recorded)'],
  [3, 'About 100 m (3 decimals)'],
  [2, 'About 1 km (2 decimals)']
]

/** Everything a site needs except its keys (keys live encrypted on this computer, never in the library). */
export interface SiteConfig {
  url: string // https://fotografia.cynmark.app
  repo: string // SCMWJTT/photo
  branch: string // main
  localRepo: string // optional: the site's folder on this computer (default for Save to folder)
  imageStore: ImageStore
  bucket: string // cynmark-images
  folder: string // fotografia
  publicBase: string // https://img.cynmark.app/fotografia
  endpoint: string // https://<account>.r2.cloudflarestorage.com
  sizesPreset: SizesPreset
  sizes: number[]
  quality: number
  elevation: boolean
  askBeforeRemoving: boolean
}

export interface SiteKeyState {
  github: string | null // last four characters of the saved key, or null when none
  r2Id: string | null
  r2Secret: string | null
}

export interface Site {
  id: number
  key: string // fotografia
  name: string // Fotografia
  decimals: number // 6, 3 or 2
  trees: string[] // tree keys to publish; empty = all Facet trees
  retired: boolean
  config: SiteConfig
  keys: SiteKeyState
}

export type SitePatch = Partial<Pick<Site, 'key' | 'name' | 'decimals' | 'trees'>> & { config?: Partial<SiteConfig> }

export interface CheckLine {
  ok: boolean | null // null = not checked or not applicable
  text: string
}

/** What a site currently holds, read from its repository. */
export interface SiteContents {
  read: boolean // false when the site could not be read
  message: string
  latest: string | null
  publishedAt: string | null
  photos: number
  images: number
  series: { id: string; label: string; title: string; parts: { no: number; label: string; count: number }[]; count: number }[]
  albums: { tree: string; name: string; nodes: { id: string; label: string; depth: number; photoCount: number }[] }[]
  history: { id: string; at: string; added: number; changed: number; removed: number; rollbackOf: unknown }[]
}

/** A Feature tag (0.6.0): a long-form piece written in the site repository, folder features/<slug>/. */
export interface Feature {
  id: number
  slug: string
  title: string
  notes: string
  retired: boolean
  count: number
}

export interface Snapshot {
  photos: PhotoRow[]
  trees: Tree[]
  nodes: TNode[]
  shoots: Shoot[]
  series: Series[]
  sets: PhotoSet[]
  imports: ImportRecord[]
  settings: Settings
  sites: Site[]
  features: Feature[]
  canUndo: string | null
  canRedo: string | null
}

/** Partial update pushed to the interface after any change. */
export interface Delta {
  photos?: PhotoRow[]
  removedPhotos?: number[]
  trees?: Tree[]
  nodes?: TNode[]
  shoots?: Shoot[]
  series?: Series[]
  sets?: PhotoSet[]
  imports?: ImportRecord[]
  settings?: Settings
  sites?: Site[]
  features?: Feature[]
  full?: boolean // the interface should reload everything
  canUndo: string | null
  canRedo: string | null
  message?: string
}

export interface ActionResult {
  ok: boolean
  message: string
  delta?: Delta
  data?: unknown
}

export type TextMode = 'replace' | 'prepend' | 'append' | 'findReplace'

export interface FieldEdit {
  field: EditableField
  value: unknown
  mode?: TextMode
  find?: string
}

export interface HistoryEntry {
  at: string
  label: string
  field: string
  oldValue: unknown
  newValue: unknown
  undone: boolean
}

export interface ProgressEvent {
  task: 'import' | 'thumbs'
  done: number
  total: number
  label: string
  paused?: boolean
}

export interface PasteSpec {
  fields: EditableField[]
  trees: { id: number; mode: 'add' | 'replace' }[]
  shoot: boolean
}

export interface AppInfo {
  version: string
  buildDate: string
  libraryPath: string | null
  userData: string
  logFolder: string | null
  components: { name: string; version: string; licence: string }[]
}

/** What File › Write Sidecar Files did (0.5.0). */
export interface SidecarReport {
  asked: number
  written: number
  folders: { folder: string; count: number; sample: string }[]
  skipped: { file: string; reason: string }[]
}
