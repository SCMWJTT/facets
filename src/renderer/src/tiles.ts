// Thumbnail display (0.9, Overhaul 2 §2, Interface principle 5): one tile design everywhere; what it shows is chosen per
// place in Settings › Thumbnails (display profiles), with built-in presets. The icon legend and the icon bar are built
// from the same list. Pure data: tests check that every item is drawn by the tile (tests/v090b.test.ts).

export type Zone = 'icons' | 'corner' | 'roles' | 'footer' | 'indicators'

export interface TileItem {
  key: string
  zone: Zone
  label: string
  help: string
  group: 'Identity' | 'Description' | 'Classification' | 'Location' | 'Membership' | 'Roles' | 'Publishing' | 'Problems' | 'Camera and file'
}

/** Everything a tile can show, by zone (Overhaul 2 §2.2–2.3). */
export const TILE_ITEMS: TileItem[] = [
  // Top-left icon row, always in this order.
  { key: 'position', zone: 'icons', label: 'Position', help: 'Pin: placed on the map; crossed pin: needs a position; plain pin: withheld on purpose', group: 'Location' },
  { key: 'place', zone: 'icons', label: 'Has a Location entry', help: 'Pin with a tick: has an entry in the Location tree (not the Place Facet)', group: 'Location' },
  { key: 'shoot', zone: 'icons', label: 'Shoot code', help: 'The code of its Shoot', group: 'Membership' },
  { key: 'private', zone: 'icons', label: 'Private (lock)', help: 'Private: the photo, its Shoot or a Private Collection', group: 'Publishing' },
  { key: 'internal', zone: 'icons', label: 'Unreviewed tags', help: 'Has Internal or unreviewed tags (dashed tag)', group: 'Classification' },
  { key: 'people', zone: 'icons', label: 'Shows people', help: 'Shows identifiable people', group: 'Classification' },
  { key: 'facetDots', zone: 'icons', label: 'Facet dots', help: 'One small dot per Facet the photo has a keyword in, in that Facet’s colour', group: 'Classification' },
  { key: 'alt', zone: 'icons', label: 'Alt text', help: '“ALT” mark: has alt text; red when it is missing', group: 'Description' },
  { key: 'writers', zone: 'icons', label: 'For writers', help: 'Has a brief or “What’s in it” entries for writers', group: 'Description' },
  { key: 'variant', zone: 'icons', label: 'Variant', help: 'Another edit of the same RAW', group: 'Identity' },
  { key: 'published', zone: 'icons', label: 'Websites (globe)', help: 'Live on a website (filled), changed since publish (amber dot), to be removed (red)', group: 'Publishing' },
  { key: 'willPublish', zone: 'icons', label: 'Will publish', help: 'Tick: in a published Story of a Collection ticked for a website', group: 'Publishing' },
  { key: 'offline', zone: 'icons', label: 'File offline', help: 'The file is not found (drive not connected)', group: 'Problems' },
  { key: 'missing', zone: 'icons', label: 'Missing fields', help: 'Orange ring: required fields are missing', group: 'Problems' },
  // Top-right corner.
  { key: 'groups', zone: 'corner', label: 'Working groups', help: 'Small triangles in each Working group’s colour', group: 'Membership' },
  { key: 'buffer', zone: 'corner', label: 'In a saved selection', help: 'Small mark when the photo is in a selection kept in the buffer', group: 'Membership' },
  // Bottom-right of the image: roles in the Collection or Story in view.
  { key: 'roles', zone: 'roles', label: 'Roles in the Collection or Story', help: 'Cover, Story cover, Key, Featured, and ×n when in several Stories; in a Feature Story its roles', group: 'Roles' },
  // Footer lines (up to four).
  { key: 'title', zone: 'footer', label: 'Title', help: 'Title, or “Untitled”', group: 'Identity' },
  { key: 'publicId', zone: 'footer', label: 'Photo ID', help: 'Photo ID (or raw key when it has none)', group: 'Identity' },
  { key: 'rawKey', zone: 'footer', label: 'Raw key', help: 'Camera file name, with variant', group: 'Identity' },
  { key: 'publishedName', zone: 'footer', label: 'Published name', help: 'The file name used on websites', group: 'Identity' },
  { key: 'caption', zone: 'footer', label: 'Caption', help: 'First line of the caption', group: 'Description' },
  { key: 'date', zone: 'footer', label: 'Capture date', help: 'Date and time taken', group: 'Camera and file' },
  { key: 'camera', zone: 'footer', label: 'Camera settings', help: 'Focal length, aperture, shutter, ISO', group: 'Camera and file' },
  { key: 'lens', zone: 'footer', label: 'Camera and lens', help: 'Body and lens names', group: 'Camera and file' },
  { key: 'size', zone: 'footer', label: 'Size', help: 'Pixel size', group: 'Camera and file' },
  { key: 'shootLine', zone: 'footer', label: 'Shoot', help: 'Shoot code and name', group: 'Membership' },
  { key: 'seriesLine', zone: 'footer', label: 'Collections (numbers)', help: '“Collection: COL-12: Short”', group: 'Membership' },
  { key: 'series', zone: 'footer', label: 'Collection titles', help: 'Titles of its Collections', group: 'Membership' },
  { key: 'stories', zone: 'footer', label: 'Stories', help: 'The Stories it is in (“Birds › Hummingbirds”), or “Not in a Story”', group: 'Membership' },
  { key: 'location', zone: 'footer', label: 'Location path', help: 'Its Location entries', group: 'Location' },
  { key: 'elevation', zone: 'footer', label: 'Elevation', help: 'Recorded elevation in metres', group: 'Location' },
  { key: 'status', zone: 'footer', label: 'Status', help: 'Draft, ready, published, withdrawn', group: 'Publishing' },
  { key: 'h:subject', zone: 'footer', label: 'Subject keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  { key: 'h:activity', zone: 'footer', label: 'Activity keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  { key: 'h:event', zone: 'footer', label: 'Event keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  { key: 'h:people', zone: 'footer', label: 'People keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  { key: 'h:theme', zone: 'footer', label: 'Theme keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  { key: 'h:place', zone: 'footer', label: 'Place keywords', help: 'Its keywords in that Facet', group: 'Classification' },
  // Indicators on the footer's right.
  { key: 'rating', zone: 'indicators', label: 'Rating stars', help: 'Stars; click to set', group: 'Description' },
  { key: 'keywords', zone: 'indicators', label: 'Keyword count', help: '(n) keywords, not counting Location; yellow when none. Click to open Keywords', group: 'Classification' },
  { key: 'sets', zone: 'indicators', label: 'Sets', help: '≡n: in n Sets; click to show one', group: 'Membership' },
  { key: 'statusDot', zone: 'indicators', label: 'Status dot', help: 'Draft, ready, published, withdrawn', group: 'Publishing' }
]

export const FOOTER_MAX = 4

/** Places that draw thumbnails, each with its own profile (Overhaul 2 §2.4). */
export const PLACES: [Place, string][] = [
  ['library', 'Library grid'],
  ['collections', 'Collections module'],
  ['strip', 'Single view strip and filmstrip'],
  ['map', 'Map strip']
]
export type Place = 'library' | 'collections' | 'strip' | 'map'

export interface Profile {
  size: number // 0..6
  items: string[] // keys of TILE_ITEMS shown (icons, corner, roles, indicators)
  footer: string[] // up to four footer keys, in order
  hover: boolean // hover card with everything not shown on the tile
  preset?: string // the preset it was made from (shown in the menu); edits keep it but mark it changed
}

const ICONS_ALL = TILE_ITEMS.filter((i) => i.zone === 'icons').map((i) => i.key)
const IND_ALL = TILE_ITEMS.filter((i) => i.zone === 'indicators').map((i) => i.key)

/** Built-in presets (copied, then edited freely). */
export const PRESETS: Record<string, { label: string; items: string[]; footer: string[] }> = {
  clean: { label: 'Clean', items: ['rating'], footer: ['title'] },
  cataloguing: { label: 'Cataloguing', items: ['position', 'place', 'shoot', 'private', 'internal', 'people', 'variant', 'published', 'offline', 'missing', 'groups', 'roles', ...IND_ALL], footer: ['title', 'publicId', 'seriesLine'] },
  locating: { label: 'Locating', items: ['position', 'place', 'private', 'rating', 'groups'], footer: ['title', 'location', 'elevation'] },
  editorial: { label: 'Editorial', items: ['alt', 'writers', 'facetDots', 'private', 'roles', 'rating', 'keywords'], footer: ['title', 'caption', 'stories'] },
  publishing: { label: 'Publishing', items: ['published', 'willPublish', 'statusDot', 'missing', 'private', 'roles'], footer: ['title', 'publicId', 'status'] },
  everything: { label: 'Everything', items: TILE_ITEMS.filter((i) => i.zone !== 'footer').map((i) => i.key), footer: ['title', 'publicId', 'stories', 'location'] }
}

export const DEFAULT_PROFILES: Record<Place, Profile> = {
  library: { size: 3, items: PRESETS.cataloguing.items, footer: PRESETS.cataloguing.footer, hover: true, preset: 'cataloguing' },
  // The owner's note on 0.9.0-a: Working-group marks are not needed in the Collections module.
  collections: { size: 2, items: [...PRESETS.cataloguing.items.filter((k) => k !== 'groups'), 'facetDots'], footer: ['title', 'stories'], hover: true, preset: 'cataloguing' },
  strip: { size: 2, items: ['rating', 'missing', 'roles'], footer: [], hover: true, preset: 'clean' },
  map: { size: 1, items: ['private'], footer: [], hover: true, preset: 'clean' }
}

/** A profile from a preset (keeps the profile's size and hover choice). */
export function applyPreset(p: Profile, preset: string): Profile {
  const x = PRESETS[preset]
  return x ? { ...p, items: [...x.items], footer: x.footer.slice(0, FOOTER_MAX), preset } : p
}

/** A stored profile cleaned up: unknown keys dropped, at most four footer lines. */
export function cleanProfile(p: Partial<Profile> | undefined, fallback: Profile): Profile {
  const known = new Set(TILE_ITEMS.map((i) => i.key))
  if (!p) return { ...fallback }
  return {
    size: typeof p.size === 'number' ? Math.max(0, Math.min(6, p.size)) : fallback.size,
    items: (Array.isArray(p.items) ? p.items : fallback.items).filter((k) => known.has(k) && TILE_ITEMS.find((i) => i.key === k)!.zone !== 'footer'),
    footer: (Array.isArray(p.footer) ? p.footer : fallback.footer).filter((k) => known.has(k) && TILE_ITEMS.find((i) => i.key === k)!.zone === 'footer').slice(0, FOOTER_MAX),
    hover: typeof p.hover === 'boolean' ? p.hover : fallback.hover,
    preset: p.preset ?? fallback.preset
  }
}

/** 0.8 settings (one footer list and icon list for the whole app) become the Library profile. */
export function profileFromOld(footer: string[] | undefined, icons: string[] | undefined, size: number | undefined): Profile {
  const map: Record<string, string> = { shoot: 'shootLine' }
  const iconMap: Record<string, string> = { position: 'position', place: 'place', shoot: 'shoot', private: 'private', internal: 'internal', people: 'people', variant: 'variant', offline: 'offline', missing: 'missing', published: 'published', rating: 'rating' }
  return cleanProfile({
    size,
    footer: (footer ?? []).map((k) => map[k] ?? k),
    items: [...(icons ?? []).map((k) => iconMap[k]).filter(Boolean), 'groups', 'roles', 'keywords', 'sets', 'statusDot'],
    hover: true,
    preset: 'cataloguing'
  }, DEFAULT_PROFILES.library)
}

export { ICONS_ALL }
