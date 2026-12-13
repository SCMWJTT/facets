// The Inspector (0.9, Overhaul 2 §5, Interface principle 3): small separate tabs, each doing one job; every field
// lives in exactly one tab; each module remembers its own tabs and order. Pure data, tested in tests/v090b.test.ts.

export type InspectorKey =
  | 'describe' | 'keywords' | 'locate' | 'collection' | 'shoot' | 'websites' | 'writers' | 'camera' | 'history' | 'preview'
  | 'keyword' | 'publishItem' | 'idRecord'
  | 'story' | 'text' | 'editorial' | 'milestones' | 'imageObjects' | 'sites'

export const INSPECTORS: { key: InspectorKey; label: string; works: string }[] = [
  { key: 'describe', label: 'Describe', works: 'photos' },
  { key: 'keywords', label: 'Keywords', works: 'photos' },
  { key: 'locate', label: 'Locate', works: 'photos' },
  { key: 'collection', label: 'Collection', works: 'photos, or the Collection shown' },
  { key: 'story', label: 'Story', works: 'the Story in focus (0.10)' },
  { key: 'text', label: 'Text', works: "the Story in focus: its headline, summary, narrative and its own photo titles and captions (0.10)" },
  { key: 'editorial', label: 'Editorial', works: 'the Story or Collection in focus: points, pins, requests (0.10)' },
  { key: 'milestones', label: 'Milestones', works: 'the Story or Collection in focus (0.10)' },
  { key: 'imageObjects', label: 'Image Objects', works: "the Story or Collection in focus: its Image Objects; or one photo's uses, or several photos to make one (0.12)" },
  { key: 'sites', label: 'Sites', works: 'the Collection in focus, its Stories and Image Objects: where each is, site by site (0.14)' },
  { key: 'shoot', label: 'Shoot', works: 'photos' },
  { key: 'websites', label: 'Websites', works: 'photos' },
  { key: 'writers', label: 'Writers', works: 'photos' },
  { key: 'camera', label: 'Camera', works: 'photos (read only)' },
  { key: 'history', label: 'History', works: 'photos' },
  { key: 'preview', label: 'Preview', works: 'photos' },
  { key: 'keyword', label: 'Keyword', works: 'the keyword in focus (Hierarchies)' },
  { key: 'publishItem', label: 'Details', works: 'the job or publish picked in Publish, with its log' },
  { key: 'idRecord', label: 'ID record', works: 'the ID picked in the Registry' }
]

export type ModuleKey = 'library' | 'map' | 'series' | 'editorial' | 'publish' | 'hierarchies' | 'registry' | 'history'

/** Each module's tabs when the owner has not chosen (spec §8.2, Overhaul 2 §5.3). */
export const MODULE_TABS: Record<ModuleKey, InspectorKey[]> = {
  library: ['describe', 'keywords', 'locate', 'collection'],
  map: ['locate', 'describe'],
  series: ['collection', 'story', 'text', 'imageObjects', 'sites', 'editorial', 'milestones', 'writers', 'describe', 'keywords', 'locate'],
  editorial: ['writers', 'describe', 'collection', 'text'],
  publish: ['publishItem', 'websites'],
  hierarchies: ['keyword', 'describe'],
  registry: ['idRecord'],
  history: ['history', 'describe']
}

/**
 * Where each field of the 0.8 tabs (Details, Locate, Shoot, Collection) lives now. Every field is in exactly one
 * Inspector (Overhaul 2 §5.2) [test].
 */
export const FIELD_HOME: Record<string, InspectorKey> = {
  // Details › Describe
  title: 'describe', titleMaker: 'describe', caption: 'describe', description: 'describe', alt: 'describe', rating: 'describe', flags: 'describe',
  creator: 'describe', copyright: 'describe', licence: 'describe', credit: 'describe',
  // Details › Websites (site ticks, live state)
  siteTicks: 'websites', liveState: 'websites',
  // Details › Keywords
  quickKeywords: 'keywords', classify: 'keywords', keywordPaths: 'keywords',
  // Details › For writers
  brief: 'writers', identity: 'writers', marks: 'writers',
  // Details › large preview
  bigPreview: 'preview',
  // Locate
  map: 'locate', coordinates: 'locate', pastePosition: 'locate', elevation: 'locate', locationState: 'locate', locationEntry: 'locate', positionOnWebsites: 'locate', mapSearch: 'locate',
  // Shoot
  shootChoice: 'shoot', photoId: 'shoot', shootDetails: 'shoot',
  // Collection (the old Series tab)
  photoCollections: 'collection', collectionEditor: 'collection', storyEditor: 'story', featureNote: 'story',
  // 0.10: the Living Story Tree
  intention: 'story', needs: 'story', stage: 'story', storySources: 'story', storyPosition: 'story',
  headline: 'text', storySummary: 'text', narrative: 'text', storyPhotoTexts: 'text', readerNote: 'text',
  points: 'editorial', pins: 'editorial', editorialRequest: 'editorial',
  milestoneList: 'milestones',
  // 0.12: Image Objects
  imageObjectList: 'imageObjects', imageObjectEditor: 'imageObjects',
  // New read-only and history views
  cameraBody: 'camera', lens: 'camera', exposure: 'camera', pixelSize: 'camera', filePath: 'camera', dates: 'camera', variant: 'camera',
  changes: 'history'
}

/** The tabs to show in a module: the owner's choice if any (only known keys), else the module default. */
export function tabsFor(module: ModuleKey, chosen: Partial<Record<ModuleKey, string[]>>): InspectorKey[] {
  const keys = new Set(INSPECTORS.map((i) => i.key))
  const c = chosen[module]?.filter((k): k is InspectorKey => keys.has(k as InspectorKey))
  return c && c.length ? c : MODULE_TABS[module]
}

/** Show or hide one tab in a module (hiding the last one is refused: one tab always stays). */
export function toggleTab(module: ModuleKey, chosen: Partial<Record<ModuleKey, string[]>>, key: InspectorKey): Partial<Record<ModuleKey, string[]>> {
  const cur = tabsFor(module, chosen)
  const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]
  return next.length ? { ...chosen, [module]: next } : chosen
}

/** Move a tab one place left (-1) or right (+1). */
export function moveTab(module: ModuleKey, chosen: Partial<Record<ModuleKey, string[]>>, key: InspectorKey, d: -1 | 1): Partial<Record<ModuleKey, string[]>> {
  const cur = [...tabsFor(module, chosen)]
  const i = cur.indexOf(key)
  const j = i + d
  if (i < 0 || j < 0 || j >= cur.length) return chosen
  ;[cur[i], cur[j]] = [cur[j], cur[i]]
  return { ...chosen, [module]: cur }
}
