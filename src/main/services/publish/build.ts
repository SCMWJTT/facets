// Building a delivery (Web Content Standard 1.2, sections 4–6): what is eligible, the data records,
// the checks, the differences against the site's ledger, the withdrawals and the privacy audit.
// Pure functions over the library; no network, no image work (images.ts makes the pictures).
import crypto from 'crypto'
import path from 'path'
import type { Library } from '../../db/library'
import type { PhotoRow, Series, SeriesPart, Site, TNode, Tree } from '@shared/types'
import { slugify } from '@shared/naming'
import { seriesNumber } from '@shared/shortname'
import { readPhotos, readNodes, readTrees, readShoots } from '../catalog'
import { readSeriesFull } from '../series'
import { updateNotes } from '../story'
import { checkPackage, readArticle, type Article } from '../articles'
import { readV7Report, readV12Report } from '../../db/library'
import { holdsPhoto, type Rules } from './rules'
import { buildIORecords, takesIO, type IOCheck, type IORecord } from './io'

export const STANDARD = '1.6'
export const FORMAT = 'facets-export/1'

// ---------------------------------------------------------------- the site's ledger (standard 10.3)

export interface Ledger {
  site?: string
  latest?: string
  publishedAt?: string
  images?: Record<string, string>
  records?: Record<string, string>
  history?: { id: string; at?: string; commit?: string; added?: number; changed?: number; removed?: number; rollbackOf?: string | null }[]
}

// ---------------------------------------------------------------- records (standard 6.2–6.8)

export interface Position {
  lat: number
  lon: number
}
export interface PhotoRecord {
  id: string
  name: string
  previousNames: string[]
  title: string
  caption: string
  note: string
  alt: string
  rating: number
  captured: string | null
  year: number | null
  width: number
  height: number
  aspect: number
  camera: { body: string; lens: string; focal: number | null; aperture: number | null; shutter: string; iso: number | null }
  rights: { creator: string; copyright: string; licence: string; credit: string }
  position: { lat: number; lon: number; precision: 'site' | 'approximate'; elevation: number | null } | null
  shoot: string | null
  facets: Record<string, string[]>
  location: string | null
  series: { id: string; part: number; parts: string[]; order: number }[]
  features: string[]
  sortKey: string
  imageHash: string
}
export interface SeriesRecord {
  id: string
  label: string
  shortName: string
  slug: string
  previousSlugs: string[]
  address?: string // 1.5: /collections/<slug>/
  title: string
  summary: string
  narrative: string
  primary: string
  secondary: string[]
  supporting: string[]
  themeRationale: string
  cover: string
  featured: string[]
  members: string[]
  parts: PartRecord[]
  places: string[]
  anchor: { lat: number; lon: number; mode: string } | null
  dates: { from: string | null; to: string | null; label: string }
  writeup: string
  sources: string
  sortKey: string
  origin?: string // 1.6: why the Collection was started
}
/**
 * A Part of a Series (standard 1.3). `id` "p<no>", `parent` a Part id or null, `depth` 1–3; `members` its own photos,
 * `count` including sub-parts. Photos in no Part come first as the entry `p0` (depth 0, no name) when there are any,
 * so a 1.2 site shows them as its part 1. `no`, `label`, `notes` (always empty: notes are private) are kept for 1.2 sites.
 */
export interface PartRecord {
  id: string
  parent: string | null
  name: string
  summary: string
  writeup: string
  order: number
  depth: number
  primary: string | null
  kind?: 'part' | 'feature' | 'story' // 1.4 (absent = part); 1.5: 'story' or 'feature'
  slug?: string // 1.4: a Feature Part's Feature slug; 1.5: every Story's slug
  key?: string[] // 1.4: key photos of the Part (own or sub-parts')
  previousSlugs?: string[] // 1.5
  path?: string[] // 1.5: slugs from the Collection down
  secondary?: string[] // 1.5
  keywords?: string[] // 1.5: supporting keywords (and the Secondary ones)
  published?: boolean // 1.5: always true in a delivery (only published Stories are sent)
  cover?: string // 1.5: required
  roles?: Record<string, 'cover' | 'key' | 'supporting'> // 1.5: Feature Stories only
  no: number
  label: string
  notes: string
  representative: string
  members: string[]
  count: number
  position: Position | null
  dates: { from: string | null; to: string | null }
  headline?: string // 1.6 (may be empty)
  perspective?: string // 1.6: "general"
  texts?: Record<string, { title: string; caption: string }> // 1.6: the Story's own titles and captions, by Photo ID
  sources?: { text: string; url: string }[] // 1.6
  updates?: { date: string; note: string }[] // 1.6: public notes of its milestones, newest first
}

export interface NodeRecord {
  id: string
  tree: string
  parent: string | null
  label: string
  slug: string
  path: string[]
  aliases: string[]
  shortCode: string
  description: string
  cover: string | null
  order: number
  crossRefs: string[]
  photoCount: number
  seriesCount: number
  stories?: { collection: string; story: string; role: 'primary' | 'secondary' }[] // 1.5: Stories whose Primary or Secondary Facet is this node
  storyCount?: number // 1.5: counted with sub-Albums, like photoCount
}
export interface LocationRecord extends NodeRecord {
  position: Position | null
  level: string
}
export interface TreeRecord {
  key: string
  name: string
  question: string
  icon: string
  levels: string[]
  order: number
}
export type ShootRecord = { code: string } | { code: string; name: string; slug: string; dates: { from: string | null; to: string | null }; photoCount: number }
export type WithdrawnRecord =
  | { type: 'photo'; id: string; names: string[]; redirect: string }
  | { type: 'series'; id: string; slugs: string[]; redirect: string }
  | { type: 'slug'; id: string; from: string; to: string }
  | { type: 'story'; id: string; from: string; to: string }
  | { type: 'node'; id: string; into: string }
export interface FeatureRecord {
  slug: string
  title: string
  photos: string[]
  /** 1.4: the Collection and Story a Feature Story belongs to; `key` its key photos. 1.5: always present. */
  series?: string
  part?: string
  key?: string[]
  roles?: Record<string, 'cover' | 'key' | 'supporting'> // 1.5
  published?: boolean // 1.5
  package?: boolean // 1.5: true when features/<slug>/ is in the delivery
  summary?: string // 1.5: the Story's summary
}

export interface ImageInfo {
  hash: string // sha256:… of the largest size as written
  width: number
  height: number
  cached: boolean // false = not made yet (dimensions estimated, hash from the ledger or empty)
}

// ---------------------------------------------------------------- choosing (standard 5.2)

export interface Blocked {
  photoId: number
  label: string // Photo ID or file name (the raw key never leaves, but this list is only shown in Facets)
  reason: string
  code?: string // 0.11: PUB-010 / 011 / 020 / 021
}
export interface BlockedSeries {
  seriesId: number
  publicId: string
  title: string
  reason: string
  storyId?: number // 0.9: set when one Story is blocked (the rest of its Collection may still publish)
  code?: string // 0.11: PUB-022 / 046 / 051 / 052
}

/** A note from the publishing rule (0.9): shown under Warnings, never stops a publish. */
export interface RuleNote {
  kind: 'notinstory' | 'noprimary' | 'parent' | 'direct' | 'noarticle' | 'migration' | 'nostories' | 'seed' | 'review' | 'nointention' | 'verify' | 'names' | 'cover' | 'article'
  text: string
  photos: number[]
  seriesId?: number // 0.10.3: the Collection (and Story) the note is about, for the job log
  storyId?: number
}

export interface Content {
  site: Site
  photos: PhotoRow[] // eligible, ordered by Photo ID
  series: Series[] // eligible Collections, ordered by ID
  members: Map<number, number[]> // Collection row id → delivered photo ids (in its published Stories), editorial order
  stories: Map<number, Set<number>> // Collection row id → ids of the Stories delivered (published, valid, with photos)
  blocked: Blocked[]
  blockedSeries: BlockedSeries[]
  notes: RuleNote[]
  articles: Map<number, Article> // Feature Story id → its stored article (delivered with the Story)
  trees: Tree[]
  nodes: Map<number, TNode>
  treeOf: Map<number, Tree>
  included: Set<number> // tree ids whose nodes are published as Albums
  locationTree: Tree | null
  isPublicNode: (id: number) => boolean
  primaryOf: Map<number, number> // 0.10.3: Collection row id → the Primary Facet node used (its own, or its first Story's)
  clean: (t: string, tally?: CleanTally) => string // 0.10.3: camera names → Photo IDs, [VERIFY…] removed
  held?: { series: SeriesRecord[]; photos: Set<string> } // 0.14: what the site holds (set by syncOrders): a page there counts for an Image Object
}

/**
 * 0.14: the Collections as one site sees them: a Story counts as published only where its own choice for that site is
 * Publish (object_sites); the Collection's tick (`sites`) is the permission. [test]
 */
export function forSite(all: Series[], siteId: number): Series[] {
  for (const s of all) for (const p of s.parts) p.published = (p.siteChoice ?? {})[siteId] === 'publish'
  return all
}

/** 0.10.3: what cleaning a text did (for the job log). */
export interface CleanTally { verify: string[]; swapped: number; removed: string[] }
export const newTally = (): CleanTally => ({ verify: [], swapped: 0, removed: [] })

/**
 * 0.10.3, warn instead of block: before anything leaves, every text has camera file names swapped for Photo IDs
 * (names of photos without one are taken out) and every [VERIFY …] marker removed. The tally says what was done.
 */
export function makeCleaner(lib: Library): (t: string, tally?: CleanTally) => string {
  const toPub = new Map<string, string>()
  const norm = (k: string): string => { const t = k.toLowerCase().replace(/\.jpe?g$/, ''); const m = /^(\d{8})-\1-(.+)$/.exec(t); return m ? `${m[1]}-${m[2]}` : t }
  for (const r of lib.db.prepare('SELECT raw_key, public_id FROM photos WHERE public_id IS NOT NULL AND retired = 0').all() as { raw_key: string; public_id: string }[]) toPub.set(norm(r.raw_key), r.public_id)
  return (t, tally) => {
    if (!t || typeof t !== 'string') return t
    let out = t
    if (out.includes('[VERIFY')) out = out.replace(/ ?\[VERIFY[^\]]*\]/g, (m0) => { tally?.verify.push(m0.trim().slice(0, 120)); return '' })
    out = out.replace(/\b\d{8}-(?:\d{8}-)?[A-Za-z0-9]{4}\d{4}(?:\.jpe?g)?\b/g, (m0) => {
      const id = toPub.get(norm(m0))
      if (id) { if (tally) tally.swapped++; return id }
      tally?.removed.push(m0)
      return '\u0000'
    })
    // 0.10.4: tidy only where a name was taken out ("(name)" or " name"). 0.10.3 tidied spaces in the whole text, which
    // flattened the indentation of a Feature article's front matter and broke the site's build.
    if (out.includes('\u0000')) out = out.replace(/ ?\(\s*\u0000\s*\)/g, '').replace(/ ?\u0000/g, '')
    return out
  }
}

const NO_POSITION = new Set(['hidden', 'not_retained', 'unknown', 'missing_gps', 'not_applicable'])

/** Why a photo cannot be published (standard 5.2), or null. Its own privacy counts; a Private Shoot or Collection does not block it. */
export function photoBlock(p: PhotoRow, fileExists: (f: string) => boolean = () => true, rules?: Rules): string | null {
  return photoHold(p, fileExists, rules)?.reason ?? null
}

/** 0.11: why a photo is held, with its rule code (Private and Internal follow the site's rules PUB-020 / PUB-021). */
export function photoHold(p: PhotoRow, fileExists: (f: string) => boolean = () => true, rules?: Rules): { code: string; reason: string } | null {
  if (p.privacy === 'private' && holdsPhoto(rules, 'PUB-020')) return { code: 'PUB-020', reason: 'The photo is Private' }
  if (p.privacy === 'internal' && holdsPhoto(rules, 'PUB-021')) return { code: 'PUB-021', reason: 'The photo is Internal' }
  if (!p.publicId) return { code: 'PUB-011', reason: 'No Photo ID yet (put it in a Shoot, then Organise › Assign Photo IDs)' }
  if (p.fileOffline || !fileExists(p.filePath)) return { code: 'PUB-010', reason: 'The file is missing (drive not connected?)' }
  return null // 0.10.3: a [VERIFY] marker no longer blocks a photo; it is removed from what is sent and logged
}

/** Editorial Exchange 8.5: a field with "[VERIFY" is never published. */
export const hasVerify = (t: string | null | undefined): boolean => !!t && t.includes('[VERIFY')

/** A Story's photos with its sub-Stories' (each once), own first. */
export function storyBranch(s: Series, partId: number, onlyIds?: Set<number>): number[] {
  const out: number[] = []
  const walk = (id: number): void => {
    const p = s.parts.find((x) => x.id === id)
    if (!p) return
    for (const m of p.members) if (!out.includes(m) && (!onlyIds || onlyIds.has(m))) out.push(m)
    for (const k of s.parts.filter((x) => x.parentId === id)) walk(k.id)
  }
  walk(partId)
  return out
}

/** "Collection › Story › Story" for messages. */
export function storyPath(s: Series, partId: number): string {
  const names: string[] = []
  let p = s.parts.find((x) => x.id === partId)
  let guard = 0
  while (p && guard++ < 10) { names.unshift(p.name); p = p.parentId !== null ? s.parts.find((x) => x.id === p!.parentId) : undefined }
  return [s.title, ...names].join(' › ')
}

/**
 * What a site receives (0.9, spec §3.1): a photo publishes only when it is in at least one published Story of a
 * published (ticked, Public) Collection. "Not in a Story" never publishes. A Story publishes when it and every Story
 * above it are published, its texts have no [VERIFY], its cover is one of its delivered photos and (for a Feature
 * Story) its stored article passes the checks. A Collection needs a Primary Facet and a cover in one of its delivered
 * Stories (spec D1). [test]
 */
export function selectContent(lib: Library, site: Site, fileExists: (f: string) => boolean = () => true, rules?: Rules): Content {
  const relaxParent = !!rules && rules['PUB-051'] !== 'block'
  const trees = readTrees(lib)
  const allNodes = readNodes(lib)
  const nodes = new Map(allNodes.map((n) => [n.id, n]))
  const treeById = new Map(trees.map((t) => [t.id, t]))
  const treeOf = new Map(allNodes.map((n) => [n.id, treeById.get(n.treeId)!]))
  const facetTrees = trees.filter((t) => t.kind === 'facet' && !t.archived)
  const included = new Set(facetTrees.filter((t) => !site.trees.length || site.trees.includes(t.key)).map((t) => t.id))
  const locationTree = trees.find((t) => t.kind === 'location' && !t.archived) ?? null

  // A node is Public when it and every ancestor are Public and not retired. 0.7.0: Subject › Unsorted (quick keywords and
  // flat Lightroom keywords waiting to be sorted) is not part of the published structure.
  const subjTree = trees.find((t) => t.key === 'subject')
  const unsorted = subjTree ? allNodes.find((n) => n.treeId === subjTree.id && n.parentId === null && n.label.toLowerCase() === 'unsorted' && !n.mergedInto) : undefined
  const memo = new Map<number, boolean>()
  const isPublicNode = (id: number): boolean => {
    if (memo.has(id)) return memo.get(id)!
    const n = nodes.get(id)
    let ok = false
    if (n && !n.retired && n.id !== unsorted?.id) {
      const t = treeById.get(n.treeId)
      const dom = n.domain || t?.domainDefault || 'public'
      ok = dom === 'public' && !!t && !t.archived && (n.parentId === null || isPublicNode(n.parentId))
    }
    memo.set(id, ok)
    return ok
  }

  const all = readPhotos(lib).filter((p) => p.publicId || p.siteTicks.includes(site.id) || p.series.length)
  const byId = new Map(all.map((p) => [p.id, p]))
  const allSeries = forSite(readSeriesFull(lib), site.id)
  const chosenSeries = allSeries.filter((s) => s.sites.includes(site.id))
  const blocked: Blocked[] = []
  const blockedSeries: BlockedSeries[] = []
  const notes: RuleNote[] = []
  const articles = new Map<number, Article>()
  const primaryOf = new Map<number, number>()

  // 1. Collections that can publish at all, and the Stories inside them that are published (with every Story above).
  const candidates: { s: Series; stories: SeriesPart[] }[] = []
  for (const s of chosenSeries) {
    const base = { seriesId: s.id, publicId: s.publicId, title: s.title }
    if (s.privacy !== 'public') { blockedSeries.push({ ...base, reason: `The Collection is ${s.privacy === 'internal' ? 'Internal' : 'Private'}`, code: 'PUB-022' }); continue }
    // 0.10.3: the Collection's Primary Facet; when it has none usable, its first published Story's (noted), else held.
    const usable = (id: number | null): id is number => id !== null && isPublicNode(id) && included.has(nodes.get(id)!.treeId)
    if (usable(s.primaryNodeId)) primaryOf.set(s.id, s.primaryNodeId)
    else {
      const alt = s.parts.find((p) => p.published && usable(p.primaryNodeId))?.primaryNodeId ?? null
      if (alt === null) { blockedSeries.push({ ...base, reason: 'It needs a Primary Facet (Collection tab) that is Public and in a tree this site shows; none of its published Stories has one to borrow', code: 'PUB-046' }); continue }
      primaryOf.set(s.id, alt)
      notes.push({ kind: 'noprimary', text: `${s.title}: its own Primary Facet ${s.primaryNodeId === null ? 'is not set' : 'is not Public or not shown on this site'}, so ${nodes.get(alt)?.label ?? 'its first Story\'s'} was used`, photos: [], seriesId: s.id })
    }
    const byPart = new Map(s.parts.map((p) => [p.id, p]))
    const live = (p: SeriesPart): boolean => { let cur: SeriesPart | undefined = p; let g = 0; while (cur && g++ < 10) { if (!cur.published) return false; cur = cur.parentId !== null ? byPart.get(cur.parentId) : undefined } return true }
    const stories: SeriesPart[] = []
    for (const p of s.parts) {
      if (!p.published) continue
      if (!live(p)) {
        // 0.11: rule PUB-051 set to Warn or Off: the Story goes under its nearest published Story (or at the top).
        if (relaxParent) { notes.push({ kind: 'parent', text: `${storyPath(s, p.id)}: a Story above it is not published; it goes under the nearest published one (PUB-051 relaxed)`, photos: [], seriesId: s.id, storyId: p.id }); stories.push(p); continue }
        notes.push({ kind: 'parent', text: `${storyPath(s, p.id)} is ticked to publish, but a Story above it is not, so it did not go`, photos: [], seriesId: s.id, storyId: p.id }); blockedSeries.push({ ...base, title: storyPath(s, p.id), reason: 'A Story above it is not ticked to publish', storyId: p.id, code: 'PUB-051' }); continue
      }
      stories.push(p)
    }
    if (!stories.length) { blockedSeries.push({ ...base, reason: 'None of its Stories is published (only photos in a published Story are sent)', code: 'PUB-052' }); continue }
    candidates.push({ s, stories })
  }

  // 2. Photos: only those in a published Story of such a Collection.
  const inStory = new Set<number>()
  for (const { stories } of candidates) for (const p of stories) for (const m of p.members) inStory.add(m)
  const ok = new Set<number>()
  for (const id of inStory) {
    const p = byId.get(id)
    if (!p) continue
    const why = photoHold(p, fileExists, rules)
    if (why) blocked.push({ photoId: p.id, label: p.publicId ?? path.basename(p.filePath), reason: why.reason, code: why.code })
    else ok.add(id)
  }
  const direct = all.filter((p) => p.siteTicks.includes(site.id) && !inStory.has(p.id)).map((p) => p.id)
  if (direct.length) notes.push({ kind: 'direct', text: `${direct.length} photo${direct.length > 1 ? 's are' : ' is'} ticked for this site but in no published Story, so ${direct.length > 1 ? 'they' : 'it'} will not publish`, photos: direct })

  // 3. Each Story: texts, Feature article, cover among its delivered photos. A blocked Story takes its sub-Stories with it.
  const series: Series[] = []
  const members = new Map<number, number[]>()
  const storiesOut = new Map<number, Set<number>>()
  for (const { s, stories } of candidates) {
    const base = { seriesId: s.id, publicId: s.publicId, title: s.title }
    const okStories = new Set<number>()
    const dead = new Set<number>()
    for (const p of stories) {
      if (p.parentId !== null && (dead.has(p.parentId) || !okStories.has(p.parentId)) && !(relaxParent && !stories.some((x) => x.id === p.parentId))) { dead.add(p.id); continue }
      const why = storyBlock(lib, s, p, ok, articles, byId, notes)
      if (why) { blockedSeries.push({ ...base, title: storyPath(s, p.id), reason: why, storyId: p.id, code: 'PUB-052' }); dead.add(p.id); continue }
      okStories.add(p.id)
    }
    // Delivered photos: own photos of the delivered Stories, in Collection order.
    const delivered = new Set<number>()
    for (const p of s.parts) if (okStories.has(p.id)) for (const m of p.members) if (ok.has(m)) delivered.add(m)
    const m = s.members.filter((id) => delivered.has(id))
    if (!m.length) {
      const held = stories.flatMap((p) => p.members).map((id) => blocked.find((b) => b.photoId === id)?.reason).filter((x): x is string => !!x)
      const why = [...new Set(held)].map((r) => `${held.filter((x) => x === r).length} × ${r}`).join('; ')
      blockedSeries.push({ ...base, reason: `No photo in its published Stories can go${why ? ` (${why})` : ''}`, code: 'PUB-052' }); continue
    }
    // 0.10.3: no cover among what is sent: the first photo sent is used (noted).
    if (s.coverPhotoId === null || !delivered.has(s.coverPhotoId)) notes.push({ kind: 'cover', text: `${s.title}: its cover ${s.coverPhotoId === null ? 'is not set' : 'is not in a published Story'}, so the first photo sent was used`, photos: [], seriesId: s.id })
    // Notes: photos left in "Not in a Story", Stories without a Primary Facet, Feature Stories without an article.
    const inAnyStory = new Set(s.parts.flatMap((p) => p.members))
    const loose = s.members.filter((id) => !inAnyStory.has(id))
    if (loose.length) notes.push({ kind: 'notinstory', text: `${s.title}: ${loose.length} photo${loose.length > 1 ? 's are' : ' is'} in the Collection pool (not in a Story) and will not publish`, photos: loose, seriesId: s.id })
    if (s.reviewChanges > 0) notes.push({ kind: 'review', text: `${s.title}: ${s.reviewChanges} change${s.reviewChanges > 1 ? 's' : ''} to its Stories since its Scope was written (needs review)`, photos: [], seriesId: s.id })
    for (const p of s.parts) {
      if (!okStories.has(p.id)) continue
      if (p.primaryNodeId === null) notes.push({ kind: 'noprimary', text: `${storyPath(s, p.id)} has no Primary Facet: it publishes but appears in no Album`, photos: [], seriesId: s.id, storyId: p.id })
      if (!p.intention.trim()) notes.push({ kind: 'nointention', text: `${storyPath(s, p.id)} has no Intention ("This Story shows ___")`, photos: [], seriesId: s.id, storyId: p.id })
      if (p.reviewChanges > 0) notes.push({ kind: 'review', text: `${storyPath(s, p.id)}: ${p.reviewChanges} change${p.reviewChanges > 1 ? 's' : ''} below since its narrative was written (needs review)`, photos: [], seriesId: s.id, storyId: p.id })
      if (p.kind === 'feature' && !articles.has(p.id)) notes.push({ kind: 'noarticle', text: `${storyPath(s, p.id)} is a Feature Story with no article yet: its photos publish, the article page does not`, photos: [], seriesId: s.id, storyId: p.id })
    }
    series.push(s)
    members.set(s.id, m)
    storiesOut.set(s.id, okStories)
  }
  // Only photos of the Collections that publish are delivered.
  const sent = new Set<number>()
  for (const m of members.values()) m.forEach((id) => sent.add(id))
  const eligible = [...sent].map((id) => byId.get(id)!).sort((a, b) => a.publicId!.localeCompare(b.publicId!))
  series.sort((a, b) => a.publicId.localeCompare(b.publicId))
  const rep = readV7Report(lib)
  if (rep) {
    for (const c of rep.coversChanged) notes.push({ kind: 'migration', text: `Upgrade to 0.9: the cover of ${c.title} was changed to a photo in one of its Stories`, photos: [] })
    for (const f of rep.features) if (f.listed.length) notes.push({ kind: 'migration', text: `Upgrade to 0.9: the Feature "${f.title}" uses ${f.listed.length} photo${f.listed.length > 1 ? 's' : ''} from other Collections (${f.listed.slice(0, 6).join(', ')}${f.listed.length > 6 ? '…' : ''}); add them to its Feature Story`, photos: [] })
  }
  const rep12 = readV12Report(lib)
  if (rep12) {
    for (const x of rep12.stories) if (x.site === site.name && x.state === 'hold') notes.push({ kind: 'migration', text: `Upgrade to 0.14: ${x.story} is Held on this site (its Collection is no longer allowed here); nothing new is sent and nothing is removed`, photos: [] })
    for (const x of rep12.cancelled) if (x.site === site.name) notes.push({ kind: 'migration', text: `Upgrade to 0.14: ${x.label}: not removed (a Collection tick is now permission only; choose Remove on the Story if you want it off this site)`, photos: [] })
  }
  return { site, photos: eligible, series, members, stories: storiesOut, blocked, blockedSeries, notes, articles, trees, nodes, treeOf, included, locationTree, isPublicNode, primaryOf, clean: makeCleaner(lib) }
}

/** Why one published Story cannot be sent, or null (texts, Feature article, cover). */
function storyBlock(lib: Library, s: Series, p: SeriesPart, ok: Set<number>, articles: Map<number, Article>, byId: Map<number, PhotoRow>, notes: RuleNote[]): string | null {
  // 0.10.3: [VERIFY] markers no longer block (removed from what is sent and logged); a Feature article with problems
  // stays behind while its Story goes; the Story and Collection covers fall back to the first photo sent.
  if (p.kind === 'feature') {
    const a = readArticle(lib, p.id)
    if (a) {
      // Checked again now (read only): photos may have left the Story since the article came in.
      const members = storyBranch(s, p.id).map((id) => byId.get(id)).filter((x): x is PhotoRow => !!x).map((x) => ({ ref: x.variantNo > 1 ? `${x.rawKey}-v${x.variantNo}` : x.rawKey, rawKey: x.rawKey, publicId: x.publicId }))
      const hard = checkPackage(a.folder, members).problems.filter((x) => !x.includes('[VERIFY]')) // markers are removed when sent
      if (hard.length) notes.push({ kind: 'article', text: `${storyPath(s, p.id)}: its Feature article stayed behind (the Story went): ${hard.slice(0, 3).join('; ')}`, photos: [], seriesId: s.id, storyId: p.id })
      else articles.set(p.id, a)
    }
  }
  const branch = storyBranch(s, p.id).filter((id) => ok.has(id))
  if (!branch.length) {
    const all = storyBranch(s, p.id).map((id) => byId.get(id)).filter((x): x is PhotoRow => !!x)
    if (!all.length) return 'It has no photos yet'
    const noId = all.filter((x) => !x.publicId).length
    if (noId && noId === all.length) return `None of its ${all.length} photos has a Photo ID yet. In the Library, select them, Organise › New Shoot from Selection (if they have no Shoot), then Organise › Assign Photo IDs`
    return 'None of its photos can be published (see the photos in Blocked for why)'
  }
  return null
}

// ---------------------------------------------------------------- positions (standard 4)

export const round = (x: number, d: number): number => Number(x.toFixed(d))

function locationOf(c: Content, p: PhotoRow): TNode | null {
  if (!c.locationTree) return null
  const priv = new Set([...p.internal, ...p.privateNodes])
  let best: TNode | null = null
  let bestDepth = -1
  for (const id of p.nodes) {
    const n = c.nodes.get(id)
    if (!n || n.treeId !== c.locationTree.id || priv.has(id) || !c.isPublicNode(id)) continue
    const d = depthOf(c, n)
    if (d > bestDepth) (best = n), (bestDepth = d)
  }
  if (best && p.privatePlace) {
    // A private place keeps only the region level (Country › Island or Region).
    let n: TNode | undefined = best
    while (n && depthOf(c, n) > 1) n = n.parentId !== null ? c.nodes.get(n.parentId) : undefined
    best = n ?? null
  }
  return best
}

function depthOf(c: Content, n: TNode): number {
  let d = 0
  let cur = n
  while (cur.parentId !== null && d < 50) {
    const up = c.nodes.get(cur.parentId)
    if (!up) break
    cur = up
    d++
  }
  return d
}

export function publishedPosition(c: Content, p: PhotoRow): PhotoRecord['position'] {
  const d = c.site.decimals
  if (p.privatePlace || NO_POSITION.has(p.locationState) || p.precision === 'hidden') return null
  if (p.precision === 'approximate') {
    const loc = locationOf(c, p)
    if (!loc || loc.lat === null || loc.lon === null) return null
    return { lat: round(loc.lat, d), lon: round(loc.lon, d), precision: 'approximate', elevation: null }
  }
  if (p.lat === null || p.lon === null) return null
  const elevation = c.site.config.elevation && p.elevation !== null ? round(p.elevation, 1) : null
  return { lat: round(p.lat, d), lon: round(p.lon, d), precision: 'site', elevation }
}

// ---------------------------------------------------------------- building the records

export interface Records {
  photos: PhotoRecord[]
  series: SeriesRecord[]
  facets: { trees: TreeRecord[]; nodes: NodeRecord[] }
  locations: LocationRecord[]
  shoots: ShootRecord[]
  features: FeatureRecord[]
  /** photo row id → record, for the checks */
  photoByRow: Map<number, PhotoRecord>
  seriesByRow: Map<number, SeriesRecord>
  /** 0.12: the site's Image Objects (undefined = the site does not take them) and their checks. */
  imageObjects?: IORecord[]
  ioChecks?: Map<string, IOCheck[]>
}

/** A Feature Story with what a delivery needs (0.9; tags were migrated to Feature Stories in format 7). */
export interface FeatureTag {
  slug: string
  title: string
  photos: number[] // photo row ids in order (the Story's with its sub-Stories')
  series?: number
  partNo?: number
  partId?: number
  key?: number[]
}

/** The library's Feature Stories (kept under the old name for callers). */
export function readFeatureTags(lib: Library): FeatureTag[] {
  const out: FeatureTag[] = []
  for (const s of readSeriesFull(lib))
    for (const p of s.parts) if (p.kind === 'feature' && p.slug) out.push({ slug: p.slug, title: p.name, photos: storyBranch(s, p.id), series: s.id, partNo: p.no, partId: p.id, key: p.keyPhotos })
  return out.sort((a, b) => a.slug.localeCompare(b.slug))
}

const day = (iso: string | null): string | null => (iso ? iso.slice(0, 10) : null)

/** Dimensions of the largest size, never enlarged. */
export function sizeFor(p: PhotoRow, longEdge: number): { width: number; height: number } {
  const w = p.width || longEdge
  const h = p.height || Math.round(longEdge * 2 / 3)
  const s = Math.min(1, longEdge / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) }
}

export function buildRecords(lib: Library, c: Content, images: Map<number, ImageInfo>, features: FeatureTag[] = readFeatureTags(lib)): Records {
  const site = c.site
  const okPhoto = new Map(c.photos.map((p) => [p.id, p]))
  const pid = (id: number): string | null => okPhoto.get(id)?.publicId ?? null
  const includedTrees = c.trees.filter((t) => c.included.has(t.id)).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  // 0.10.1/0.10.3: raw names become Photo IDs and [VERIFY] markers go: done (and logged) over whole records below.
  const pub = (t: string): string => t

  // Previous names and slugs.
  const hist = (kind: string): Map<number, string[]> => {
    const m = new Map<number, string[]>()
    for (const r of lib.db.prepare('SELECT row_id, old_name FROM name_history WHERE kind = ? ORDER BY id').all(kind) as { row_id: number; old_name: string }[]) {
      if (!r.old_name) continue
      const a = m.get(r.row_id) ?? []
      if (!a.includes(r.old_name)) a.push(r.old_name)
      m.set(r.row_id, a)
    }
    return m
  }
  const prevNames = hist('photo')
  const prevSlugs = hist('series_slug')
  const prevStorySlugs = hist('story_slug')

  // Collection membership of each delivered photo. 1.3: `parts` lists every delivered Story the photo is in;
  // `part` (1.2) is the first of them by tree order.
  const photoSeries = new Map<number, { id: string; part: number; parts: string[]; order: number }[]>()
  for (const s of c.series) {
    const m = c.members.get(s.id)!
    const lay = partLayout(s, new Set(m), c.stories.get(s.id))
    m.forEach((id, i) => {
      const a = photoSeries.get(id) ?? []
      const mine = lay.parts.filter((p) => p.own.includes(id))
      a.push({ id: s.publicId, part: mine[0]?.part.no ?? lay.restNo, parts: mine.map((p) => `p${p.part.no}`), order: i + 1 })
      photoSeries.set(id, a)
    })
  }

  // Feature Stories (1.5): only those delivered; photos are the delivered photos of the Story and its sub-Stories.
  const featureRecs: FeatureRecord[] = []
  const photoFeatures = new Map<number, string[]>()
  for (const f of features) {
    const ser = f.series !== undefined ? c.series.find((x) => x.id === f.series) : undefined
    if (!ser || f.partId === undefined || !c.stories.get(ser.id)?.has(f.partId)) continue
    const part = ser.parts.find((x) => x.id === f.partId)!
    const photos = f.photos.filter((id) => okPhoto.has(id))
    if (!photos.length) continue
    const roles: Record<string, 'cover' | 'key' | 'supporting'> = {}
    for (const id of photos) roles[pid(id)!] = id === part.coverPhotoId ? 'cover' : part.keyPhotos.includes(id) ? 'key' : 'supporting'
    featureRecs.push({
      slug: f.slug,
      title: f.title,
      photos: photos.map((id) => pid(id)!),
      series: ser.publicId,
      part: `p${f.partNo}`,
      key: (f.key ?? []).filter((id) => okPhoto.has(id)).map((id) => pid(id)!),
      roles,
      published: true,
      package: c.articles.has(part.id),
      summary: pub(part.summary)
    })
    for (const id of photos) photoFeatures.set(id, [...(photoFeatures.get(id) ?? []), f.slug])
  }

  // Public facet nodes of one photo, by tree key (Place dropped for a private place).
  const placeTree = c.trees.find((t) => t.key === 'place')
  const photoFacetNodes = (p: PhotoRow): TNode[] => {
    const priv = new Set([...p.internal, ...p.privateNodes])
    const out: TNode[] = []
    for (const id of p.nodes) {
      if (priv.has(id) || !c.isPublicNode(id)) continue
      const n = c.nodes.get(id)!
      if (!c.included.has(n.treeId)) continue
      if (p.privatePlace && placeTree && n.treeId === placeTree.id) continue
      out.push(n)
    }
    return out
  }

  const usedNodes = new Set<number>()
  const usedLocations = new Set<number>()
  const nodePhotos = new Map<number, Set<number>>() // direct assignments
  const photos: PhotoRecord[] = []
  const photoByRow = new Map<number, PhotoRecord>()
  const shoots = new Map(readShoots(lib).map((s) => [s.id, s]))
  for (const p of c.photos) {
    const facets: Record<string, string[]> = {}
    for (const t of includedTrees) facets[t.key] = []
    for (const n of photoFacetNodes(p)) {
      facets[c.treeOf.get(n.id)!.key].push(n.publicId)
      usedNodes.add(n.id)
      const s = nodePhotos.get(n.id) ?? new Set<number>()
      s.add(p.id)
      nodePhotos.set(n.id, s)
    }
    for (const k of Object.keys(facets)) facets[k].sort()
    const loc = locationOf(c, p)
    if (loc) usedLocations.add(loc.id)
    const img = images.get(p.id)
    const dims = img ? { width: img.width, height: img.height } : sizeFor(p, site.config.sizes[0])
    const shoot = p.shootId !== null ? shoots.get(p.shootId) : undefined
    const rec: PhotoRecord = {
      id: p.publicId!,
      name: p.publishedName || p.publicId!,
      previousNames: (prevNames.get(p.id) ?? []).filter((n) => n !== p.publishedName),
      title: p.title,
      caption: p.caption,
      note: p.note,
      alt: p.alt,
      rating: p.rating,
      captured: p.captured,
      year: p.captured ? Number(p.captured.slice(0, 4)) : null,
      width: dims.width,
      height: dims.height,
      aspect: round(dims.width / dims.height, 4),
      camera: { body: p.cameraBody, lens: p.lens, focal: p.focal, aperture: p.aperture, shutter: p.shutter, iso: p.iso },
      rights: { creator: p.creator, copyright: p.copyright, licence: p.licence, credit: p.credit },
      position: publishedPosition(c, p),
      shoot: shoot?.code ?? (p.publicId ? p.publicId.split('-')[0] : null),
      facets,
      location: loc?.publicId ?? null,
      series: photoSeries.get(p.id) ?? [],
      features: photoFeatures.get(p.id) ?? [],
      sortKey: `${p.captured ?? ''}|${p.publicId}`,
      imageHash: img?.hash ?? ''
    }
    photos.push(rec)
    photoByRow.set(p.id, rec)
  }

  // Series.
  const seriesRecs: SeriesRecord[] = []
  const seriesByRow = new Map<number, SeriesRecord>()
  const seriesNodes = new Map<number, Set<number>>() // node → series row ids
  const storyNodes = new Map<number, { collection: string; story: string; role: 'primary' | 'secondary' }[]>() // 1.5: node → Stories
  const sNodeDomain = new Map<string, string>()
  for (const r of lib.db.prepare('SELECT series_id, node_id, domain FROM series_nodes').all() as { series_id: number; node_id: number; domain: string }[])
    sNodeDomain.set(`${r.series_id}:${r.node_id}`, r.domain)
  const pubSeriesNode = (sid: number, id: number): boolean => c.isPublicNode(id) && c.included.has(c.nodes.get(id)!.treeId) && (sNodeDomain.get(`${sid}:${id}`) ?? 'public') === 'public'
  for (const s of c.series) {
    const m = c.members.get(s.id)!
    const nodeIds = [s.primaryNodeId!, ...s.secondary.filter((id) => pubSeriesNode(s.id, id)), ...s.supporting.filter((id) => pubSeriesNode(s.id, id))]
    for (const id of nodeIds) {
      usedNodes.add(id)
      const set = seriesNodes.get(id) ?? new Set<number>()
      set.add(s.id)
      seriesNodes.set(id, set)
    }
    const places = s.places.filter((id) => c.isPublicNode(id))
    for (const id of places) usedLocations.add(id)
    const d = site.decimals
    const anchor = s.anchorMode !== 'hidden' && s.anchorLat !== null && s.anchorLon !== null ? { lat: round(s.anchorLat, d), lon: round(s.anchorLon, d), mode: s.anchorMode } : null
    const dates = (ids: number[]): { from: string | null; to: string | null } => {
      const ds = ids.map((id) => day(okPhoto.get(id)!.captured)).filter((x): x is string => !!x).sort()
      return { from: ds[0] ?? null, to: ds.at(-1) ?? null }
    }
    const lay = partLayout(s, new Set(m), c.stories.get(s.id))
    const posOfPhoto = (id: number): Position | null => { const rp = photoByRow.get(id)?.position; return rp ? { lat: rp.lat, lon: rp.lon } : null }
    /** 1.5: a Story's position is its cover's, else the centre of its photos with positions, else none. */
    const storyPos = (rep: number, ids: number[]): Position | null => {
      const own = posOfPhoto(rep)
      if (own) return own
      const ps = ids.map(posOfPhoto).filter((x): x is Position => !!x)
      if (!ps.length) return null
      return { lat: round(ps.reduce((t, x) => t + x.lat, 0) / ps.length, d), lon: round(ps.reduce((t, x) => t + x.lon, 0) / ps.length, d) }
    }
    const pubStoryNode = (id: number): boolean => c.isPublicNode(id) && c.included.has(c.nodes.get(id)!.treeId)
    // 0.11: a Story's parent is its nearest delivered Story above it (the same as its own parent unless rule PUB-051 is relaxed).
    const sent = c.stories.get(s.id)
    const upOf = (part: SeriesPart): SeriesPart | undefined => {
      let cur = part.parentId !== null ? s.parts.find((x) => x.id === part.parentId) : undefined
      let g = 0
      while (cur && sent && !sent.has(cur.id) && g++ < 10) cur = cur.parentId !== null ? s.parts.find((x) => x.id === cur!.parentId) : undefined
      return cur
    }
    const depthIn = (part: SeriesPart): number => { let d = 1; let cur = upOf(part); let g = 0; while (cur && g++ < 10) { d++; cur = upOf(cur) } return d }
    const slugPath = (part: SeriesPart): string[] => {
      const out: string[] = []
      let cur: SeriesPart | undefined = part
      let g = 0
      while (cur && g++ < 10) { out.unshift(cur.slug || slugify(cur.name)); cur = upOf(cur) }
      return [s.slug || slugify(s.title), ...out]
    }
    const parts: PartRecord[] = []
    for (const { part, own, all } of lay.parts) {
      const rep = part.coverPhotoId !== null && all.includes(part.coverPhotoId) ? part.coverPhotoId : all[0]
      const parent = upOf(part)
      const primary = part.primaryNodeId !== null && pubStoryNode(part.primaryNodeId) ? c.nodes.get(part.primaryNodeId)!.publicId : null
      const sec = part.secondary.filter(pubStoryNode)
      const kw = part.supporting.filter((id) => pubStoryNode(id) && !part.secondary.includes(id) && id !== part.primaryNodeId)
      const roles: Record<string, 'cover' | 'key' | 'supporting'> = {}
      if (part.kind === 'feature') for (const id of all) roles[pid(id)!] = id === rep ? 'cover' : part.keyPhotos.includes(id) ? 'key' : 'supporting'
      parts.push({
        id: `p${part.no}`,
        parent: parent ? `p${parent.no}` : null,
        name: part.name,
        summary: pub(part.summary),
        writeup: pub(part.writeup),
        order: part.order,
        depth: parent?.id === part.parentId ? part.depth : depthIn(part),
        primary,
        kind: part.kind === 'feature' ? 'feature' : 'story',
        slug: part.slug || slugify(part.name),
        previousSlugs: (prevStorySlugs.get(part.id) ?? []).filter((x) => x !== part.slug),
        path: slugPath(part),
        secondary: sec.map((id) => c.nodes.get(id)!.publicId),
        keywords: [...sec, ...kw].map((id) => c.nodes.get(id)!.publicId),
        published: true,
        cover: pid(rep)!,
        key: part.keyPhotos.filter((id) => all.includes(id)).map((id) => pid(id)!),
        ...(part.kind === 'feature' ? { roles } : {}),
        no: part.no,
        label: part.name,
        notes: '',
        representative: pid(rep)!,
        members: own.map((id) => pid(id)!),
        count: all.length,
        // 1.6: the Story's own map position when set, else as 1.5.
        position: part.lat !== null && part.lon !== null ? { lat: round(part.lat, d), lon: round(part.lon, d) } : storyPos(rep, all),
        dates: dates(all),
        headline: part.headline,
        perspective: 'general',
        texts: Object.fromEntries(all.filter((id) => part.texts[id]).map((id) => [pid(id)!, { title: part.texts[id].title, caption: pub(part.texts[id].caption) }])),
        sources: part.sources,
        updates: updateNotes(lib, part.id)
      })
      for (const id of [part.primaryNodeId, ...sec, ...kw]) {
        if (id === null || !pubStoryNode(id)) continue
        usedNodes.add(id)
        if (id === part.primaryNodeId || sec.includes(id)) {
          const a = storyNodes.get(id) ?? []
          a.push({ collection: s.publicId, story: `p${part.no}`, role: id === part.primaryNodeId ? 'primary' : 'secondary' })
          storyNodes.set(id, a)
        }
      }
    }
    const cover = s.coverPhotoId !== null && m.includes(s.coverPhotoId) ? s.coverPhotoId : m[0]
    const rec: SeriesRecord = {
      id: s.publicId,
      label: `COL-${seriesNumber(s.publicId)}: ${s.shortName}`,
      shortName: s.shortName,
      slug: s.slug || slugify(s.title),
      previousSlugs: (prevSlugs.get(s.id) ?? []).filter((x) => x !== s.slug),
      address: `/collections/${s.slug || slugify(s.title)}/`,
      title: s.title,
      summary: pub(s.summary),
      narrative: pub(s.narrative),
      primary: c.nodes.get(c.primaryOf.get(s.id) ?? s.primaryNodeId!)!.publicId,
      secondary: s.secondary.filter((id) => pubSeriesNode(s.id, id)).map((id) => c.nodes.get(id)!.publicId),
      supporting: s.supporting.filter((id) => pubSeriesNode(s.id, id)).map((id) => c.nodes.get(id)!.publicId),
      themeRationale: s.themeRationale,
      cover: pid(cover)!,
      featured: s.featured.filter((id) => m.includes(id)).map((id) => pid(id)!),
      members: m.map((id) => pid(id)!),
      parts,
      places: places.map((id) => c.nodes.get(id)!.publicId),
      anchor,
      dates: { ...dates(m), label: s.dateLabel },
      writeup: s.writeup,
      sources: s.sources,
      sortKey: s.publicId,
      origin: s.origin
    }
    seriesRecs.push(rec)
    seriesByRow.set(s.id, rec)
  }

  // Ancestors of used nodes (all Public by construction).
  const withAncestors = (ids: Set<number>): Set<number> => {
    const out = new Set<number>()
    for (const id of ids) {
      let n = c.nodes.get(id)
      let guard = 0
      while (n && guard++ < 50) {
        out.add(n.id)
        n = n.parentId !== null ? c.nodes.get(n.parentId) : undefined
      }
    }
    return out
  }
  const facetNodeIds = withAncestors(usedNodes)
  const locNodeIds = withAncestors(usedLocations)
  const published = new Set([...facetNodeIds, ...locNodeIds])

  // Counts include descendants: an Album shows the photos of its sub-albums too.
  const descPhotos = new Map<number, Set<number>>()
  const descSeries = new Map<number, Set<number>>()
  const descStories = new Map<number, Set<string>>()
  for (const [nid, list] of storyNodes) for (const a of withAncestors(new Set([nid]))) { const s = descStories.get(a) ?? new Set<string>(); list.forEach((x) => s.add(`${x.collection}/${x.story}`)); descStories.set(a, s) }
  for (const [nid, set] of nodePhotos) for (const a of withAncestors(new Set([nid]))) { const s = descPhotos.get(a) ?? new Set<number>(); set.forEach((x) => s.add(x)); descPhotos.set(a, s) }
  for (const [nid, set] of seriesNodes) for (const a of withAncestors(new Set([nid]))) { const s = descSeries.get(a) ?? new Set<number>(); set.forEach((x) => s.add(x)); descSeries.set(a, s) }

  const nodeRecord = (n: TNode): NodeRecord => {
    const chain: string[] = []
    let cur: TNode | undefined = n
    let guard = 0
    while (cur && guard++ < 50) {
      chain.unshift(cur.publicId)
      cur = cur.parentId !== null ? c.nodes.get(cur.parentId) : undefined
    }
    return {
      id: n.publicId,
      tree: c.treeOf.get(n.id)!.key,
      parent: n.parentId !== null ? c.nodes.get(n.parentId)?.publicId ?? null : null,
      label: n.label,
      slug: slugify(n.label) || n.publicId,
      path: chain,
      aliases: n.aliases,
      shortCode: n.shortCode,
      description: hasVerify(n.description) ? '' : n.description,
      cover: n.coverPhotoId !== null ? pid(n.coverPhotoId) : null,
      order: n.sortOrder,
      crossRefs: n.xrefs.filter((x) => published.has(x)).map((x) => c.nodes.get(x)!.publicId).sort(),
      photoCount: descPhotos.get(n.id)?.size ?? 0,
      seriesCount: descSeries.get(n.id)?.size ?? 0,
      stories: (storyNodes.get(n.id) ?? []).slice().sort((a, b) => a.collection.localeCompare(b.collection) || a.story.localeCompare(b.story, undefined, { numeric: true })),
      storyCount: descStories.get(n.id)?.size ?? 0
    }
  }
  const treeRank = new Map(c.trees.map((t) => [t.id, t.sortOrder * 100000 + t.id]))
  const byTreeThenId = (a: TNode, b: TNode): number => (treeRank.get(a.treeId)! - treeRank.get(b.treeId)!) || a.publicId.localeCompare(b.publicId)
  const facetNodes = [...facetNodeIds].map((id) => c.nodes.get(id)!).sort(byTreeThenId).map(nodeRecord)
  const levels = c.locationTree?.levels ?? []
  const locations: LocationRecord[] = [...locNodeIds]
    .map((id) => c.nodes.get(id)!)
    .sort(byTreeThenId)
    .map((n) => ({
      ...nodeRecord(n),
      position: n.lat !== null && n.lon !== null ? { lat: round(n.lat, site.decimals), lon: round(n.lon, site.decimals) } : null,
      level: levels[depthOf(c, n)] ?? ''
    }))

  // Shoots of eligible photos (a Private Shoot publishes only its code).
  const shootPhotos = new Map<string, PhotoRow[]>()
  for (const p of c.photos) {
    const s = p.shootId !== null ? shoots.get(p.shootId) : undefined
    const code = s?.code ?? p.publicId!.split('-')[0]
    shootPhotos.set(code, [...(shootPhotos.get(code) ?? []), p])
  }
  const shootByCode = new Map([...shoots.values()].map((s) => [s.code, s]))
  const shootRecs: ShootRecord[] = [...shootPhotos.keys()].sort().map((code) => {
    const s = shootByCode.get(code)
    const ps = shootPhotos.get(code)!
    if (!s || s.privacy !== 'public') return { code }
    const ds = ps.map((p) => day(p.captured)).filter((x): x is string => !!x).sort()
    return { code, name: s.name, slug: slugify(s.name) || code.toLowerCase(), dates: { from: ds[0] ?? null, to: ds.at(-1) ?? null }, photoCount: ps.length }
  })

  // 0.10.2/0.10.3: every text that leaves (Collections, Stories, Features and photo texts) is cleaned: raw names of photos
  // become their Photo IDs (names of photos without one are taken out) and [VERIFY] markers are removed. Each is logged
  // as a note on the job of the Collection it belongs to.
  const rowOf = new Map([...seriesByRow].map(([row, r]) => [r.id, row]))
  const logTally = (t: CleanTally, where: string, seriesId?: number): void => {
    if (t.verify.length) c.notes.push({ kind: 'verify', text: `${where}: ${t.verify.length} [VERIFY] marker${t.verify.length === 1 ? '' : 's'} removed from the published text (${t.verify.slice(0, 2).join(' · ')})`, photos: [], seriesId })
    if (t.swapped) c.notes.push({ kind: 'names', text: `${where}: ${t.swapped} camera file name${t.swapped === 1 ? '' : 's'} replaced by Photo IDs`, photos: [], seriesId })
    if (t.removed.length) c.notes.push({ kind: 'names', text: `${where}: camera file name${t.removed.length === 1 ? '' : 's'} of photos without a Photo ID taken out (${[...new Set(t.removed)].slice(0, 3).join(', ')})`, photos: [], seriesId })
  }
  const deep = <T>(v: T, t: CleanTally): T => (typeof v === 'string' ? (c.clean(v, t) as unknown as T) : Array.isArray(v) ? (v.map((x) => deep(x, t)) as unknown as T) : v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, t)])) as T) : v)
  for (let i = 0; i < seriesRecs.length; i++) { const t = newTally(); seriesRecs[i] = deep(seriesRecs[i], t); logTally(t, seriesRecs[i].title, rowOf.get(seriesRecs[i].id)) }
  for (let i = 0; i < featureRecs.length; i++) { const t = newTally(); featureRecs[i] = deep(featureRecs[i], t); logTally(t, `Feature ${featureRecs[i].title}`) }
  for (const ph of photos) {
    const t = newTally()
    ph.title = c.clean(ph.title, t); ph.caption = c.clean(ph.caption, t); ph.alt = c.clean(ph.alt, t); ph.note = c.clean(ph.note, t)
    if (!t.verify.length && !t.removed.length && !t.swapped) continue
    const owners = seriesRecs.filter((r) => r.members.includes(ph.id))
    if (!owners.length) logTally(t, `Photo ${ph.id}`)
    for (const o of owners) logTally(t, `Photo ${ph.id}`, rowOf.get(o.id))
  }
  for (const [k, v] of seriesByRow) seriesByRow.set(k, seriesRecs.find((x) => x.id === v.id) ?? v)

  const out: Records = {
    photos,
    series: seriesRecs,
    facets: {
      trees: includedTrees.map((t) => ({ key: t.key, name: t.name, question: t.definition, icon: t.icon, levels: t.levels, order: t.sortOrder })),
      nodes: facetNodes
    },
    locations,
    shoots: shootRecs,
    features: featureRecs,
    photoByRow,
    seriesByRow
  }
  // 0.12: Image Objects, only for sites that take them (absent otherwise: the delivery is exactly as before).
  if (takesIO(c)) {
    const io = buildIORecords(lib, c, out)
    out.imageObjects = io.records
    out.ioChecks = io.checks
  }
  return out
}

// ---------------------------------------------------------------- hashes and differences

export const sha256 = (data: string | Buffer): string => 'sha256:' + crypto.createHash('sha256').update(data).digest('hex')
export const recordHash = (r: unknown): string => sha256(JSON.stringify(r))

export interface Diff {
  newPhotos: string[]
  changedPhotos: string[]
  removedPhotos: string[]
  samePhotos: string[]
  newSeries: string[]
  changedSeries: string[]
  removedSeries: string[]
  imagesToSend: string[] // Photo IDs whose image the site does not have
  sidecarsFor: string[] // Photo IDs new or changed
  recordHashes: Record<string, string>
  imageHashes: Record<string, string>
}

export function diffAgainst(r: Records, ledger: Ledger | null): Diff {
  const recordHashes: Record<string, string> = {}
  const imageHashes: Record<string, string> = {}
  for (const p of r.photos) {
    recordHashes[`photo:${p.id}`] = recordHash(p)
    imageHashes[p.id] = p.imageHash
  }
  for (const s of r.series) recordHashes[`series:${s.id}`] = recordHash(s)
  for (const o of r.imageObjects ?? []) recordHashes[`io:${o.id}`] = recordHash(o)
  const lr = ledger?.records ?? {}
  const li = ledger?.images ?? {}
  const d: Diff = { newPhotos: [], changedPhotos: [], removedPhotos: [], samePhotos: [], newSeries: [], changedSeries: [], removedSeries: [], imagesToSend: [], sidecarsFor: [], recordHashes, imageHashes }
  for (const p of r.photos) {
    const k = `photo:${p.id}`
    if (!(k in lr) && !(p.id in li)) d.newPhotos.push(p.id)
    else if (lr[k] !== recordHashes[k]) d.changedPhotos.push(p.id)
    else d.samePhotos.push(p.id)
    if (li[p.id] !== p.imageHash || !p.imageHash) d.imagesToSend.push(p.id)
  }
  d.sidecarsFor = [...d.newPhotos, ...d.changedPhotos].sort()
  const cur = new Set(Object.keys(recordHashes))
  for (const k of Object.keys(lr).sort()) {
    if (cur.has(k)) continue
    if (k.startsWith('photo:')) d.removedPhotos.push(k.slice(6))
    else if (k.startsWith('series:')) d.removedSeries.push(k.slice(7))
  }
  for (const id of Object.keys(li).sort()) if (!cur.has(`photo:${id}`) && !d.removedPhotos.includes(id)) d.removedPhotos.push(id)
  for (const s of r.series) {
    const k = `series:${s.id}`
    if (!(k in lr)) d.newSeries.push(s.id)
    else if (lr[k] !== recordHashes[k]) d.changedSeries.push(s.id)
  }
  return d
}

// ---------------------------------------------------------------- withdrawals (standard 5.4, 6.7)

export function albumPath(r: Records, nodeId: string): string | null {
  const n = r.facets.nodes.find((x) => x.id === nodeId)
  if (!n) return null
  const slugs = n.path.map((id) => r.facets.nodes.find((x) => x.id === id)?.slug).filter(Boolean)
  return `/albums/${n.tree}/${slugs.join('/')}/`
}

/**
 * `since`: when the site was last published (the ledger's publishedAt). Keywords merged after that become
 * `node` entries (1.3) so their Album addresses redirect; with nothing published yet there is nothing to redirect.
 */
export function buildWithdrawn(lib: Library, r: Records, d: Diff, since: string | null = null): WithdrawnRecord[] {
  const out: WithdrawnRecord[] = []
  const photoRow = lib.db.prepare('SELECT id, published_name FROM photos WHERE public_id = ?')
  const histP = lib.db.prepare("SELECT old_name FROM name_history WHERE kind = 'photo' AND row_id = ? ORDER BY id")
  const seriesOfPhoto = lib.db.prepare('SELECT s.public_id FROM series_members m JOIN series s ON s.id = m.series_id WHERE m.photo_id = ? ORDER BY s.public_id')
  const nodesOfPhoto = lib.db.prepare("SELECT n.public_id FROM photo_nodes pn JOIN nodes n ON n.id = pn.node_id WHERE pn.photo_id = ? AND pn.domain = 'public' ORDER BY n.public_id")
  for (const id of d.removedPhotos) {
    const row = photoRow.get(id) as { id: number; published_name: string | null } | undefined
    const names = row ? [...new Set([row.published_name, ...(histP.all(row.id) as { old_name: string }[]).map((h) => h.old_name)].filter((x): x is string => !!x))] : []
    let redirect = '/'
    if (row) {
      const ser = (seriesOfPhoto.all(row.id) as { public_id: string }[]).map((x) => r.series.find((s) => s.id === x.public_id)).find(Boolean)
      if (ser) redirect = `/collections/${ser.slug}/`
      else {
        const alb = (nodesOfPhoto.all(row.id) as { public_id: string }[]).map((x) => albumPath(r, x.public_id)).find(Boolean)
        if (alb) redirect = alb
      }
    }
    out.push({ type: 'photo', id, names, redirect })
  }
  const seriesRow = lib.db.prepare('SELECT id, slug, primary_node_id FROM series WHERE public_id = ?')
  const histS = lib.db.prepare("SELECT old_name FROM name_history WHERE kind = 'series_slug' AND row_id = ? ORDER BY id")
  const nodePub = lib.db.prepare('SELECT public_id FROM nodes WHERE id = ?')
  for (const id of d.removedSeries) {
    const row = seriesRow.get(id) as { id: number; slug: string; primary_node_id: number | null } | undefined
    const slugs = row ? [...new Set([row.slug, ...(histS.all(row.id) as { old_name: string }[]).map((h) => h.old_name)].filter(Boolean))] : []
    const prim = row?.primary_node_id ? (nodePub.get(row.primary_node_id) as { public_id: string } | undefined)?.public_id : undefined
    out.push({ type: 'series', id, slugs, redirect: (prim && albumPath(r, prim)) || '/albums/' })
  }
  const changed = new Set(d.changedSeries)
  for (const s of r.series) if (changed.has(s.id)) for (const old of s.previousSlugs) out.push({ type: 'slug', id: s.id, from: `/collections/${old}/`, to: `/collections/${s.slug}/` })
  if (since) out.push(...mergedNodes(lib, since))
  return out
}

/** Keywords merged since `since`, each pointing at the keyword it now lives in (following merges of merges). [test] */
export function mergedNodes(lib: Library, since: string): { type: 'node'; id: string; into: string }[] {
  const rows = lib.db.prepare('SELECT id, public_id, merged_into FROM nodes WHERE merged_into IS NOT NULL AND merged_at > ? ORDER BY public_id').all(since) as { id: number; public_id: string; merged_into: number }[]
  const next = lib.db.prepare('SELECT id, public_id, merged_into FROM nodes WHERE id = ?')
  const out: { type: 'node'; id: string; into: string }[] = []
  for (const r of rows) {
    let t = next.get(r.merged_into) as { id: number; public_id: string; merged_into: number | null } | undefined
    let guard = 0
    while (t && t.merged_into !== null && guard++ < 20) t = next.get(t.merged_into) as typeof t
    if (t && t.public_id !== r.public_id) out.push({ type: 'node', id: r.public_id, into: t.public_id })
  }
  return out
}

/**
 * 1.5: every redirect the site should keep, complete in each delivery (redirects.json): the old /series/ address of
 * every Collection (and of its earlier slugs), earlier Collection slugs under /collections/, and earlier Story slugs. [test]
 */
export function buildRedirects(r: Records): { from: string; to: string }[] {
  const out = new Map<string, string>()
  for (const s of r.series) {
    const to = `/collections/${s.slug}/`
    for (const old of [s.slug, ...s.previousSlugs]) out.set(`/series/${old}/`, to)
    for (const old of s.previousSlugs) out.set(`/collections/${old}/`, to)
    for (const p of s.parts) {
      if (!p.path || !p.previousSlugs?.length) continue
      const at = `/collections/${p.path.join('/')}/`
      for (const old of p.previousSlugs) out.set(`/collections/${[...p.path.slice(0, -1), old].join('/')}/`, at)
    }
  }
  return [...out].filter(([f, t]) => f !== t).sort(([a], [b]) => a.localeCompare(b)).map(([from, to]) => ({ from, to }))
}

// ---------------------------------------------------------------- Website view (0.7.0)

/**
 * The Album structure as a site would show it: every node a delivery would publish, with its publishable photo and
 * Series counts. Uses the same selectContent and buildRecords as Publish (not a second copy of the rules). [test]
 */
export function websiteView(lib: Library, site: Site): { nodes: { nodeId: number; id: string; tree: string; parent: string | null; label: string; photoCount: number; seriesCount: number; storyCount: number; hasDescription: boolean }[]; photos: number; series: number; stories: number } {
  const c = selectContent(lib, site)
  const r = buildRecords(lib, c, new Map())
  const byPub = new Map([...c.nodes.values()].map((n) => [n.publicId, n.id]))
  return {
    nodes: r.facets.nodes.map((n) => ({ nodeId: byPub.get(n.id)!, id: n.id, tree: n.tree, parent: n.parent, label: n.label, photoCount: n.photoCount, seriesCount: n.seriesCount, storyCount: n.storyCount ?? 0, hasDescription: !!n.description.trim() })),
    photos: r.photos.length,
    series: r.series.length,
    stories: r.series.reduce((t, s) => t + s.parts.length, 0)
  }
}

// ---------------------------------------------------------------- Parts in a delivery (standard 1.3)

/**
 * The Stories of a Collection as published (1.5): only the delivered Stories (`storyIds`; all Stories when absent) and
 * only delivered photos count; Stories with no delivered photo (also in their sub-Stories) are left out. `rest`: delivered
 * members in no delivered Story (always empty in 0.9 deliveries, kept for older callers). `restNo` is kept for 1.2 sites.
 */
export function partLayout(s: Series, eligible: Set<number>, storyIds?: Set<number>): { parts: { part: SeriesPart; own: number[]; all: number[] }[]; rest: number[]; restNo: number } {
  const use = s.parts.filter((p) => !storyIds || storyIds.has(p.id))
  const order = new Map(s.members.map((id, i) => [id, i]))
  const own = new Map(use.map((p) => [p.id, p.members.filter((id) => eligible.has(id))]))
  const kids = new Map<number, number[]>()
  for (const p of use) if (p.parentId !== null) kids.set(p.parentId, [...(kids.get(p.parentId) ?? []), p.id])
  const all = (id: number): number[] => {
    const out = new Set(own.get(id) ?? [])
    for (const k of kids.get(id) ?? []) for (const x of all(k)) out.add(x)
    return [...out]
  }
  const parts = use.map((part) => {
    const a = all(part.id)
    const o = own.get(part.id) ?? []
    // Own photos first in Story order, then sub-Stories' photos in Collection order.
    return { part, own: o, all: [...o, ...a.filter((x) => !o.includes(x)).sort((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))] }
  }).filter((x) => x.all.length > 0)
  const inPart = new Set(parts.flatMap((p) => p.own))
  const rest = s.members.filter((id) => eligible.has(id) && !inPart.has(id))
  return { parts, rest, restNo: s.parts.some((p) => p.no === 1) ? 0 : 1 }
}

function themeNoRationale(c: Content, s: Series): boolean {
  return s.primaryNodeId !== null && c.treeOf.get(s.primaryNodeId)?.key === 'theme' && !s.themeRationale.trim()
}

// ---------------------------------------------------------------- checks (standard 5.3)

export interface Warning {
  kind: 'alt' | 'title' | 'caption' | 'description' | 'cover' | 'representative' | 'duplicate' | 'rationale' | RuleNote['kind']
  text: string
  photos: number[] // photo row ids to show
  pairs?: [number, number | null, string][] // duplicates: photo, other photo (or null when the other is only on the site), why
}

export function runChecks(c: Content, r: Records, ledger: Ledger | null, images: Map<number, ImageInfo>): Warning[] {
  const w: Warning[] = []
  const miss = (kind: 'alt' | 'title' | 'caption', label: string): void => {
    const ids = c.photos.filter((p) => !p[kind].trim()).map((p) => p.id)
    if (ids.length) w.push({ kind, text: `${ids.length} photo${ids.length > 1 ? 's' : ''} without ${label}`, photos: ids })
  }
  miss('alt', 'alt text')
  miss('title', 'a title')
  miss('caption', 'a caption')
  const verifyNodes = [...c.nodes.values()].filter((n) => hasVerify(n.description) && r.facets.nodes.some((x) => x.id === n.publicId))
  if (verifyNodes.length) w.push({ kind: 'description', text: `${verifyNodes.length} Album description${verifyNodes.length > 1 ? 's have' : ' has'} a [VERIFY] marker and ${verifyNodes.length > 1 ? 'are' : 'is'} left out: ${verifyNodes.slice(0, 6).map((n) => n.label).join(', ')}`, photos: [] })
  const noDesc = r.facets.nodes.filter((n) => !n.description.trim())
  if (noDesc.length) w.push({ kind: 'description', text: `${noDesc.length} Album${noDesc.length > 1 ? 's' : ''} without a description: ${noDesc.slice(0, 6).map((n) => n.label).join(', ')}${noDesc.length > 6 ? '…' : ''}`, photos: [] })
  // 0.9: the publishing rule's notes (photos not in a Story, Stories without a Primary Facet, …).
  for (const n of c.notes) w.push({ kind: n.kind, text: n.text, photos: n.photos })
  for (const s of c.series)
    if (themeNoRationale(c, s)) w.push({ kind: 'rationale', text: `${r.seriesByRow.get(s.id)!.label}: its Primary Facet is a Theme, and it has no rationale yet`, photos: [] })
  // Possible duplicates (1.2).
  const pairs: [number, number | null, string][] = []
  const group = (key: (p: PhotoRow) => string, why: string): void => {
    const m = new Map<string, PhotoRow[]>()
    for (const p of c.photos) {
      const k = key(p)
      if (!k) continue
      m.set(k, [...(m.get(k) ?? []), p])
    }
    for (const list of m.values()) for (let i = 1; i < list.length; i++) pairs.push([list[0].id, list[i].id, why])
  }
  group((p) => p.rawKey.toLowerCase(), 'same camera file')
  group((p) => path.basename(p.filePath).toLowerCase(), 'same file name')
  group((p) => images.get(p.id)?.cached ? images.get(p.id)!.hash : '', 'identical picture')
  if (ledger?.images) {
    const onSite = new Map<string, string>()
    for (const [id, h] of Object.entries(ledger.images)) onSite.set(h, id)
    for (const p of c.photos) {
      const h = images.get(p.id)
      if (!h?.cached) continue
      const other = onSite.get(h.hash)
      if (other && other !== p.publicId) pairs.push([p.id, null, `the same picture is already on the site as ${other}`])
    }
  }
  const seen = new Set<string>()
  const uniq = pairs.filter(([a, b]) => { const k = `${Math.min(a, b ?? a)}-${Math.max(a, b ?? a)}-${b === null}`; if (seen.has(k)) return false; seen.add(k); return true })
  if (uniq.length) w.push({ kind: 'duplicate', text: `${uniq.length} possible duplicate${uniq.length > 1 ? 's' : ''}`, photos: [...new Set(uniq.flatMap(([a, b]) => (b === null ? [a] : [a, b])))], pairs: uniq })
  return w
}

// ---------------------------------------------------------------- privacy audit (standard 4)

export interface Audit {
  passed: boolean
  problems: string[]
}

/** The last look before anything leaves: every data file and sidecar as text, checked for anything that must not leave. */
export function privacyAudit(lib: Library, c: Content, r: Records, files: { name: string; text: string }[], opts: { rules?: Rules; fresh?: Set<string> } = {}): Audit {
  const problems: string[] = []
  if (files.some((f) => /(^|\/)private\.json$/i.test(f.name))) problems.push('A file named private.json is in the delivery.')
  const keys = (lib.db.prepare('SELECT raw_key, file_path FROM photos').all() as { raw_key: string; file_path: string }[])
  const needles = new Set<string>()
  for (const k of keys) {
    // Only names distinctive enough not to occur in ordinary text: 8+ characters with a digit.
    const raw = k.raw_key.toLowerCase()
    if (raw.length >= 8 && /\d/.test(raw)) needles.add(raw)
    const base = path.parse(k.file_path).name.toLowerCase()
    if (base.length >= 8 && /\d/.test(base) && !/^[a-z0-9]{4}-\d{5,}$/.test(base)) needles.add(base)
  }
  const rawPattern = /\b\d{8}-[A-Z0-9]{4}\d{4}\b/
  // 0.10.2: say which name and where, so the owner can find it (e.g. in a Story's narrative or a photo caption).
  const where = (text: string, at: number): string => {
    const before = text.slice(0, at)
    const name = [...before.matchAll(/"name":\s*"([^"]{1,80})"/g)].at(-1)?.[1] ?? [...before.matchAll(/"title":\s*"([^"]{1,80})"/g)].at(-1)?.[1]
    const field = [...before.matchAll(/"([A-Za-z]+)":\s*"[^"]*$/g)].at(-1)?.[1]
    return `${name ? ` in "${name}"` : ''}${field ? ` (${field})` : ''}`
  }
  for (const f of files) {
    const low = f.text.toLowerCase()
    let found = false
    for (const n of needles) {
      const at = low.indexOf(n)
      if (at >= 0) { problems.push(`${f.name} contains a camera file name: ${f.text.slice(at, at + n.length)}${where(f.text, at)}. Give that photo a Photo ID (Shoot, then Assign Photo IDs) or take the name out of the text.`); found = true; break }
    }
    const m = rawPattern.exec(f.text)
    if (m && !found) problems.push(`${f.name} contains something that looks like a camera file name: ${m[0]}${where(f.text, m.index)}.`)
    if (/[A-Za-z]:\\|\/Users\/|\/home\//.test(f.text)) problems.push(`${f.name} contains a file path from this computer.`)
  }
  // Every node reference must be a published, Public node.
  const published = new Set([...r.facets.nodes.map((n) => n.id), ...r.locations.map((n) => n.id)])
  const check = (id: string | null, where: string): void => { if (id && !published.has(id)) problems.push(`${where} refers to ${id}, which is not published.`) }
  for (const p of r.photos) {
    for (const ids of Object.values(p.facets)) ids.forEach((id) => check(id, p.id))
    check(p.location, p.id)
  }
  for (const s of r.series) {
    [s.primary, ...s.secondary, ...s.supporting, ...s.places].forEach((id) => check(id, s.id))
    for (const p of s.parts) [p.primary, ...(p.secondary ?? []), ...(p.keywords ?? [])].forEach((id) => check(id, `${s.id} ${p.id}`))
  }
  const privNodes = new Set([...c.nodes.values()].filter((n) => !c.isPublicNode(n.id)).map((n) => n.publicId))
  for (const n of [...r.facets.nodes, ...r.locations]) if (privNodes.has(n.id)) problems.push(`${n.id} is not Public but is in the delivery.`)
  // Positions never finer than the site allows.
  const d = c.site.decimals
  const tooFine = (x: number): boolean => (x.toString().split('.')[1]?.length ?? 0) > d
  for (const p of r.photos) if (p.position && (tooFine(p.position.lat) || tooFine(p.position.lon))) problems.push(`${p.id} has a position finer than the site allows.`)
  // Nothing Private.
  // 0.11: only photos sent fresh are checked here (one carried from the last publish is already on the site; making it
  // Private queues an urgent removal), and rules PUB-020 / PUB-021 set to Warn or Off let a Private or Internal photo go.
  const privacy = new Map((lib.db.prepare("SELECT public_id, privacy FROM photos WHERE privacy IN ('private','internal') AND public_id IS NOT NULL").all() as { public_id: string; privacy: string }[]).map((x) => [x.public_id, x.privacy]))
  for (const p of r.photos) {
    const pv = privacy.get(p.id)
    if (!pv || (opts.fresh && !opts.fresh.has(p.id))) continue
    if (holdsPhoto(opts.rules, pv === 'private' ? 'PUB-020' : 'PUB-021')) problems.push(`${p.id} is ${pv === 'private' ? 'Private' : 'Internal'}.`)
  }
  const privS = new Set(lib.db.prepare("SELECT public_id FROM series WHERE privacy <> 'public'").all().map((x) => (x as { public_id: string }).public_id))
  for (const s of r.series) if (privS.has(s.id)) problems.push(`${s.id} is not Public.`)
  for (const p of r.photos) for (const s of p.series) if (privS.has(s.id)) problems.push(`${p.id} names ${s.id}, which is not Public.`)
  return { passed: problems.length === 0, problems: [...new Set(problems)] }
}

// ---------------------------------------------------------------- publish IDs

export function nextPublishId(...known: (string | null | undefined)[]): string {
  let max = 0
  for (const k of known) {
    const m = k ? /^P-(\d+)$/.exec(k) : null
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `P-${String(max + 1).padStart(4, '0')}`
}

/** Records keyed for reuse. */
export function jsonFile(v: unknown): string {
  return JSON.stringify(v, null, 2) + '\n'
}
