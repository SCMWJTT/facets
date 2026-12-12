// 0.11: a delivery = the site's last published records + the ordered changes only (spec §6.2, §11).
// Pure functions over records: no library, no network. `fresh` is what the library would send now; `pub` is what the
// site holds (the last records Facets published); `plan` says which items change. Everything not ordered is sent exactly
// as last published; derived parts (memberships, counts, Album numbers, Shoot dates) are worked out again from the result.
// Two invariants are tested: with every item ordered the result equals `fresh`; with nothing ordered it equals `pub`.
import type { FeatureRecord, LocationRecord, NodeRecord, PartRecord, PhotoRecord, Records, SeriesRecord, ShootRecord } from './build'
import { fitIO, type IORecord } from './io'

export type Action = 'publish' | 'update' | 'remove'

export interface Published {
  publishId: string | null
  photos: Map<string, PhotoRecord>
  series: Map<string, SeriesRecord>
  features: Map<string, FeatureRecord>
  nodes: Map<string, NodeRecord>
  locations: Map<string, LocationRecord>
  shoots: Map<string, ShootRecord>
  articles: Map<string, string> // Feature slug → hash of its package as sent
  imageObjects: Map<string, IORecord> // 0.12: IO-… → record as sent
}

export const emptyPublished = (): Published => ({ publishId: null, photos: new Map(), series: new Map(), features: new Map(), nodes: new Map(), locations: new Map(), shoots: new Map(), articles: new Map(), imageObjects: new Map() })

export interface Plan {
  collections: Map<string, Action> // SER-… → action
  stories: Map<string, Action> // SER-…/p3 → action
  photos: Map<string, Action> // Photo ID → action
  albums: Set<string> // node public ids whose own record goes fresh
  ios: Map<string, Action> // 0.12: IO-… → action
  keep?: Set<string> // live photos held only for a missing file or Photo ID: they stay in their Stories as they are
}

/** The Story as it would go: its fresh record with live photos that are only held for a missing file kept in. */
export function withKept(fp: PartRecord | undefined, pp: PartRecord | undefined, keep: Set<string> | undefined): PartRecord | undefined {
  if (!fp || !pp || !keep?.size) return fp
  const extra = pp.members.filter((m) => keep.has(m) && !fp.members.includes(m))
  if (!extra.length) return fp
  const members = [...fp.members]
  for (const m of extra) { const i = pp.members.indexOf(m); const before = pp.members.slice(0, i).reverse().find((x) => members.includes(x)); members.splice(before ? members.indexOf(before) + 1 : 0, 0, m) }
  return { ...fp, members }
}

export const emptyPlan = (): Plan => ({ collections: new Map(), stories: new Map(), photos: new Map(), albums: new Set(), ios: new Map() })

export interface Merged {
  records: Records
  freshPhotos: Set<string> // Photo IDs whose record goes fresh (images made, privacy checked)
  freshFeatures: Set<string> // Feature slugs whose package goes fresh
  freshParts: Set<string> // SER-…/pN taken from the library now
  notes: string[] // plain notes for the job log
}

const day = (iso: string | null): string | null => (iso ? iso.slice(0, 10) : null)
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Insert the ids of `b` missing from `a` after their predecessor in `b` (keeps both orders as far as possible). */
function weave(a: string[], b: string[]): string[] {
  const out = [...a]
  const seen = new Set(a)
  let last: string | null = null
  for (const id of b) {
    if (seen.has(id)) { last = id; continue }
    const at = last === null ? 0 : out.indexOf(last) + 1
    out.splice(at, 0, id)
    seen.add(id)
    last = id
  }
  return out
}

export function mergeRecords(fresh: Records, pub: Published, plan: Plan): Merged {
  const notes: string[] = []
  const freshSeries = new Map(fresh.series.map((s) => [s.id, s]))
  const freshPhotos = new Map(fresh.photos.map((p) => [p.id, p]))
  const freshParts = new Set<string>()

  // 1. Collections and their Stories: which version of each.
  type Draft = { header: SeriesRecord; parts: PartRecord[]; headerFresh: boolean }
  const drafts: Draft[] = []
  for (const sid of [...new Set([...freshSeries.keys(), ...pub.series.keys()])].sort()) {
    const F = freshSeries.get(sid)
    const P = pub.series.get(sid)
    const ca = plan.collections.get(sid)
    if (ca === 'remove') continue
    const storyActs = [...plan.stories].filter(([k, a]) => k.startsWith(`${sid}/`) && a !== 'remove')
    const headerFresh = !!F && (ca === 'publish' || ca === 'update' || (!P && storyActs.length > 0))
    if (!P && !headerFresh) continue // not on the site and not ordered
    if (!P && !F) continue
    if (!P && ca !== 'publish' && F) notes.push(`${F.title}: not on the site yet, so it goes with its ordered Story`)
    const header = headerFresh ? F! : P!
    const allFresh = !!F && (ca === 'publish' || !P) // the first time: the Collection goes with all its Stories as they are now
    const ids = weave((F?.parts ?? []).map((x) => x.id), (P?.parts ?? []).map((x) => x.id))
    const parts: PartRecord[] = []
    for (const pid of ids) {
      const key = `${sid}/${pid}`
      const act = plan.stories.get(key)
      const fp = F?.parts.find((x) => x.id === pid)
      const pp = P?.parts.find((x) => x.id === pid)
      if (act === 'remove') continue
      if (act === 'publish' || act === 'update' || allFresh) {
        if (fp) { parts.push(withKept(fp, pp, plan.keep)!); freshParts.add(key) } else if (pp) parts.push(pp)
      } else if (pp) parts.push(pp)
    }
    drafts.push({ header, parts, headerFresh })
  }

  // 2. Photos: the ordered ones fresh, the others as last published, new ones (of a fresh Story) fresh.
  const wanted = new Set<string>()
  for (const d of drafts) for (const p of d.parts) for (const m of p.members) wanted.add(m)
  const photoRec = new Map<string, PhotoRecord>()
  const freshSet = new Set<string>()
  for (const id of wanted) {
    const act = plan.photos.get(id)
    if (act === 'remove') continue
    const FP = freshPhotos.get(id)
    const PP = pub.photos.get(id)
    if ((act === 'publish' || act === 'update') && FP) { photoRec.set(id, FP); freshSet.add(id) } else if (PP) photoRec.set(id, PP)
    else if (FP) { photoRec.set(id, FP); freshSet.add(id) }
  }

  // 3. Stories again: only photos that go; Stories with nothing left, or whose Story above is gone, stay out.
  const series: SeriesRecord[] = []
  for (const d of drafts) {
    const captured = (id: string): string | null => day(photoRec.get(id)?.captured ?? null)
    const dates = (ids: string[]): { from: string | null; to: string | null } => {
      const ds = ids.map(captured).filter((x): x is string => !!x).sort()
      return { from: ds[0] ?? null, to: ds.at(-1) ?? null }
    }
    // Members of the Collection, in the order of the version used for its header.
    const own = new Map(d.parts.map((p) => [p.id, p.members.filter((m) => photoRec.has(m))]))
    const other = d.headerFresh ? pub.series.get(d.header.id) : freshSeries.get(d.header.id)
    const order = weave(d.header.members, other?.members ?? [])
    const rank = new Map(order.map((id, i) => [id, i]))
    let present = new Set(d.parts.map((p) => p.id))
    // A Story whose parent is not in the delivery cannot go (repeat until nothing changes).
    for (let guard = 0; guard < 10; guard++) {
      const before = present.size
      const kids = new Map<string, string[]>()
      for (const p of d.parts) if (present.has(p.id) && p.parent) kids.set(p.parent, [...(kids.get(p.parent) ?? []), p.id])
      const all = (id: string, seen = new Set<string>()): string[] => {
        if (seen.has(id)) return []
        seen.add(id)
        const out = new Set(own.get(id) ?? [])
        for (const k of kids.get(id) ?? []) for (const x of all(k, seen)) out.add(x)
        return [...out]
      }
      present = new Set(d.parts.filter((p) => present.has(p.id) && (p.parent === null || present.has(p.parent)) && all(p.id).length > 0).map((p) => p.id))
      if (present.size === before) break
    }
    const kids = new Map<string, string[]>()
    for (const p of d.parts) if (present.has(p.id) && p.parent) kids.set(p.parent, [...(kids.get(p.parent) ?? []), p.id])
    const allOf = (id: string): string[] => {
      const o = own.get(id) ?? []
      const out = new Set(o)
      const walk = (x: string): void => { for (const k of kids.get(x) ?? []) { for (const m of own.get(k) ?? []) out.add(m); walk(k) } }
      walk(id)
      return [...o, ...[...out].filter((x) => !o.includes(x)).sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9))]
    }
    for (const p of d.parts) if (!present.has(p.id)) notes.push(`${d.header.title} › ${p.name}: left out (nothing in it can go, or the Story above it is not on the site)`)
    const parts: PartRecord[] = d.parts.filter((p) => present.has(p.id)).map((p0) => {
      const p = clone(p0)
      const all = allOf(p.id)
      const rep = p.cover && all.includes(p.cover) ? p.cover : all[0]
      p.members = own.get(p.id) ?? []
      p.count = all.length
      if (p.cover !== undefined) p.cover = rep
      p.representative = rep
      if (p.key) p.key = p.key.filter((x) => all.includes(x))
      if (p.roles) { const r: Record<string, 'cover' | 'key' | 'supporting'> = {}; for (const id of all) r[id] = id === rep ? 'cover' : (p.key ?? []).includes(id) ? 'key' : 'supporting'; p.roles = r }
      if (p.texts) p.texts = Object.fromEntries(Object.entries(p.texts).filter(([k]) => all.includes(k)))
      p.dates = dates(all)
      return p
    })
    const members = order.filter((id) => parts.some((p) => p.members.includes(id)))
    if (!members.length) { notes.push(`${d.header.title}: left out (none of its Stories can go)`); continue }
    const h = clone(d.header)
    h.parts = parts
    h.members = members
    h.cover = members.includes(h.cover) ? h.cover : members[0]
    h.featured = h.featured.filter((x) => members.includes(x))
    h.dates = { ...dates(members), label: h.dates.label }
    series.push(h)
  }
  const inSeries = new Set(series.flatMap((s) => s.members))
  for (const id of [...photoRec.keys()]) if (!inSeries.has(id)) { photoRec.delete(id); freshSet.delete(id) }

  // 4. Feature Stories of the Stories that go.
  const featureKeys = new Set([...fresh.features.map((f) => f.slug), ...pub.features.keys()])
  const freshFeat = new Map(fresh.features.map((f) => [f.slug, f]))
  const features: FeatureRecord[] = []
  const freshFeatures = new Set<string>()
  for (const slug of [...featureKeys].sort()) {
    const FF = freshFeat.get(slug)
    const PF = pub.features.get(slug)
    const base = FF && freshParts.has(`${FF.series}/${FF.part}`) ? FF : PF ?? FF
    if (!base) continue
    const s = series.find((x) => x.id === base.series)
    const part = s?.parts.find((x) => x.id === base.part)
    if (!s || !part) continue
    const all = [part.members, ...s.parts.filter((x) => x.path && part.path && x.path.length > part.path.length && part.path.every((seg, i) => x.path![i] === seg)).map((x) => x.members)].flat()
    const f = clone(base)
    f.photos = f.photos.filter((x) => photoRec.has(x) && all.includes(x))
    for (const x of all) if (!f.photos.includes(x)) f.photos.push(x)
    if (!f.photos.length) continue
    if (f.key) f.key = f.key.filter((x) => f.photos.includes(x))
    if (f.roles) f.roles = Object.fromEntries(f.photos.map((x) => [x, f.roles![x] ?? 'supporting']))
    features.push(f)
    if (base === FF) freshFeatures.add(slug)
  }

  // 5. Photos: memberships worked out again from what goes.
  const photos: PhotoRecord[] = [...photoRec.keys()].sort().map((id) => {
    const p = clone(photoRec.get(id)!)
    const prior = new Map(p.series.map((x) => [x.id, x.part]))
    p.series = series.filter((s) => s.members.includes(id)).map((s) => {
      const mine = s.parts.filter((x) => x.members.includes(id))
      return { id: s.id, part: mine[0]?.no ?? prior.get(s.id) ?? 1, parts: mine.map((x) => x.id), order: s.members.indexOf(id) + 1 }
    })
    p.features = features.filter((f) => f.photos.includes(id)).map((f) => f.slug)
    return p
  })

  // 6. Albums and Locations: the ones used, with every Album above; numbers counted again.
  const freshNodes = new Map(fresh.facets.nodes.map((n) => [n.id, n]))
  const freshLocs = new Map(fresh.locations.map((n) => [n.id, n]))
  const pick = <T extends NodeRecord>(id: string, f: Map<string, T>, p: Map<string, T>): T | undefined => (plan.albums.has(id) && f.has(id) ? f.get(id) : p.get(id) ?? f.get(id))
  const collect = <T extends NodeRecord>(ids: Set<string>, f: Map<string, T>, p: Map<string, T>): Map<string, T> => {
    const out = new Map<string, T>()
    const add = (id: string): void => {
      if (out.has(id)) return
      const n = pick(id, f, p)
      if (!n) return
      out.set(id, clone(n))
      for (const a of n.path) if (a !== id) add(a)
    }
    ids.forEach(add)
    return out
  }
  const usedNodes = new Set<string>()
  for (const p of photos) for (const ids of Object.values(p.facets)) ids.forEach((x) => usedNodes.add(x))
  for (const s of series) {
    [s.primary, ...s.secondary, ...s.supporting].forEach((x) => x && usedNodes.add(x))
    for (const p of s.parts) [p.primary, ...(p.secondary ?? []), ...(p.keywords ?? [])].forEach((x) => x && usedNodes.add(x))
  }
  const usedLocs = new Set<string>()
  for (const p of photos) if (p.location) usedLocs.add(p.location)
  for (const s of series) s.places.forEach((x) => usedLocs.add(x))
  const nodes = collect(usedNodes, freshNodes, pub.nodes)
  const locs = collect(usedLocs, freshLocs, pub.locations)
  const allNodes = new Map<string, NodeRecord>([...nodes, ...locs])
  const up = (id: string): string[] => allNodes.get(id)?.path ?? [id]
  const photoSets = new Map<string, Set<string>>()
  const seriesSets = new Map<string, Set<string>>()
  const storySets = new Map<string, Set<string>>()
  const direct = new Map<string, { collection: string; story: string; role: 'primary' | 'secondary' }[]>()
  const addTo = (m: Map<string, Set<string>>, node: string, v: string): void => { for (const a of up(node)) { const s = m.get(a) ?? new Set<string>(); s.add(v); m.set(a, s) } }
  for (const p of photos) for (const ids of Object.values(p.facets)) for (const n of ids) addTo(photoSets, n, p.id)
  for (const s of series) {
    for (const n of [s.primary, ...s.secondary, ...s.supporting]) if (n) addTo(seriesSets, n, s.id)
    for (const p of s.parts) {
      const roles: [string | null, 'primary' | 'secondary'][] = [[p.primary, 'primary'], ...(p.secondary ?? []).map((x) => [x, 'secondary'] as [string, 'secondary'])]
      for (const [n, role] of roles) {
        if (!n) continue
        direct.set(n, [...(direct.get(n) ?? []), { collection: s.id, story: p.id, role }])
        addTo(storySets, n, `${s.id}/${p.id}`)
      }
    }
  }
  const published = new Set(allNodes.keys())
  const photoIds = new Set(photos.map((p) => p.id))
  const finish = <T extends NodeRecord>(n: T): T => {
    n.photoCount = photoSets.get(n.id)?.size ?? 0
    n.seriesCount = seriesSets.get(n.id)?.size ?? 0
    if ('stories' in n || direct.has(n.id)) n.stories = (direct.get(n.id) ?? []).slice().sort((a, b) => a.collection.localeCompare(b.collection) || a.story.localeCompare(b.story, undefined, { numeric: true }))
    if ('storyCount' in n || storySets.has(n.id)) n.storyCount = storySets.get(n.id)?.size ?? 0
    n.crossRefs = n.crossRefs.filter((x) => published.has(x))
    if (n.cover && !photoIds.has(n.cover)) n.cover = null
    return n
  }
  const treeRank = new Map(fresh.facets.trees.map((t, i) => [t.key, i]))
  const byTree = (a: NodeRecord, b: NodeRecord): number => ((treeRank.get(a.tree) ?? 999) - (treeRank.get(b.tree) ?? 999)) || a.id.localeCompare(b.id)
  const facetNodes = [...nodes.values()].map(finish).sort(byTree)
  const locations = [...locs.values()].map(finish).sort(byTree)

  // 7. Shoots of the photos that go.
  const freshShoots = new Map(fresh.shoots.map((s) => [s.code, s]))
  const byCode = new Map<string, PhotoRecord[]>()
  for (const p of photos) { const code = p.shoot ?? p.id.split('-')[0]; byCode.set(code, [...(byCode.get(code) ?? []), p]) }
  const shoots: ShootRecord[] = [...byCode.keys()].sort().map((code) => {
    const r = freshShoots.get(code) ?? pub.shoots.get(code) ?? { code }
    if (!('name' in r)) return { code }
    const ds = byCode.get(code)!.map((p) => day(p.captured)).filter((x): x is string => !!x).sort()
    return { ...r, dates: { from: ds[0] ?? null, to: ds.at(-1) ?? null }, photoCount: byCode.get(code)!.length }
  })

  // Row maps for the checks (only items the library knows).
  const photoByRow = new Map<number, PhotoRecord>()
  for (const [row, r] of fresh.photoByRow) { const m = photos.find((x) => x.id === r.id); if (m) photoByRow.set(row, m) }
  const seriesByRow = new Map<number, SeriesRecord>()
  for (const [row, r] of fresh.seriesByRow) { const m = series.find((x) => x.id === r.id); if (m) seriesByRow.set(row, m) }

  // 8. 0.12: Image Objects (only for a site that takes them): ordered ones fresh, the others as last sent, each fitted
  //   to the photos and pages that go.
  let imageObjects: IORecord[] | undefined
  if (fresh.imageObjects !== undefined) {
    const F = new Map(fresh.imageObjects.map((o) => [o.id, o]))
    const photoSet = new Set(photos.map((p) => p.id))
    imageObjects = []
    for (const id of [...new Set([...F.keys(), ...pub.imageObjects.keys()])].sort()) {
      const act = plan.ios?.get(id)
      if (act === 'remove') continue
      const rec = (act === 'publish' || act === 'update') && F.has(id) ? F.get(id) : pub.imageObjects.get(id)
      if (!rec) continue
      const fit = fitIO(rec, photoSet, series)
      if (fit) imageObjects.push(fit)
      else notes.push(`Image Object ${id}: left out (its page or its photos are not in this delivery)`)
    }
  }

  return {
    records: { photos, series, facets: { trees: fresh.facets.trees, nodes: facetNodes }, locations, shoots, features, photoByRow, seriesByRow, ...(imageObjects ? { imageObjects } : {}) },
    freshPhotos: freshSet,
    freshFeatures,
    freshParts,
    notes
  }
}

/** Everything ordered: the plan that sends `fresh` whole (for the invariant test and a site's first publish). */
export function planAll(fresh: Records, pub: Published): Plan {
  const plan = emptyPlan()
  for (const s of fresh.series) { plan.collections.set(s.id, pub.series.has(s.id) ? 'update' : 'publish'); for (const p of s.parts) plan.stories.set(`${s.id}/${p.id}`, 'update') }
  for (const s of pub.series.keys()) if (!fresh.series.some((x) => x.id === s)) plan.collections.set(s, 'remove')
  for (const s of pub.series.values()) for (const p of s.parts) if (!plan.stories.has(`${s.id}/${p.id}`)) plan.stories.set(`${s.id}/${p.id}`, 'remove')
  for (const p of fresh.photos) plan.photos.set(p.id, 'update')
  for (const p of pub.photos.keys()) if (!fresh.photos.some((x) => x.id === p)) plan.photos.set(p, 'remove')
  for (const n of [...fresh.facets.nodes, ...fresh.locations]) plan.albums.add(n.id)
  for (const o of fresh.imageObjects ?? []) plan.ios.set(o.id, pub.imageObjects.has(o.id) ? 'update' : 'publish')
  for (const id of pub.imageObjects.keys()) if (!(fresh.imageObjects ?? []).some((x) => x.id === id)) plan.ios.set(id, 'remove')
  return plan
}

/** The published set as records (for loading and for the invariant test). */
export function publishedFrom(r: Pick<Records, 'photos' | 'series' | 'features' | 'facets' | 'locations' | 'shoots' | 'imageObjects'>, publishId: string | null, articles: Map<string, string> = new Map()): Published {
  return {
    publishId,
    photos: new Map(r.photos.map((x) => [x.id, x])),
    series: new Map(r.series.map((x) => [x.id, x])),
    features: new Map(r.features.map((x) => [x.slug, x])),
    nodes: new Map(r.facets.nodes.map((x) => [x.id, x])),
    locations: new Map(r.locations.map((x) => [x.id, x])),
    shoots: new Map(r.shoots.map((x) => [x.code, x])),
    articles,
    imageObjects: new Map((r.imageObjects ?? []).map((x) => [x.id, x]))
  }
}
