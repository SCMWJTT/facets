// 0.11: orders and the publishing queue (spec §2–§5). An order is one request for one site: publish, update or remove one
// Collection, Story (or Feature Story), photo or Album. Orders are worked out from the library itself (syncOrders):
//   - a Story or Collection ticked to publish that is not on the site yet → Publish;
//   - a live one unticked (or deleted, or made Private) → Remove (a Private photo: Remove, marked Urgent);
//   - any edit to live content (anything that would change what the site shows) → Update, Ready by default.
// Because they are worked out, Undo of a tick or an edit takes its order away again. A cancelled order stays cancelled
// until its item changes again (its fingerprint). Each order is checked when it is made and whenever it is worked out
// again: Ready, Ready with warnings, Blocked, or Needs review (rule PUB-060). Only Ready orders go.
import type { Library } from '../../db/library'
import type { PhotoRow, Series, SeriesPart, Site } from '@shared/types'
import { readSeriesFull } from '../series'
import { forSite, recordHash, storyBranch, storyPath, type Content, type FeatureRecord, type NodeRecord, type PartRecord, type PhotoRecord, type Records, type SeriesRecord } from './build'
import { emptyPlan, withKept, type Action, type Plan, type Published } from './merge'
import { ruleOf, type Rules } from './rules'
import { readImageObjects } from '../imageobjects'
import { ioLabel } from './io'
import { SLOT_NAMES } from '@shared/io-types'

export type OrderKind = 'story' | 'feature' | 'collection' | 'photo' | 'album' | 'io'
export type OrderStatus = 'ready' | 'warn' | 'blocked' | 'review' | 'cancelled' | 'sent'

export type Target =
  | { kind: 'story'; seriesId: number; partId: number; field?: string; photoId?: number }
  | { kind: 'collection'; seriesId: number; field?: string }
  | { kind: 'photo'; photoId: number; field?: string }
  | { kind: 'album'; nodeId: number }
  | { kind: 'feature'; seriesId: number; partId: number }
  | { kind: 'site'; siteId: number; tab?: string }
  | { kind: 'io'; ioId: string } // 0.12: an Image Object (IO-…)

export interface Check {
  code: string
  level: 'block' | 'warn' | 'held' // held = one photo stays behind (or as it is on the site); the rest goes
  text: string
  target?: Target
  fix?: { label: string; storyId: number; siteId: number } // 0.14: PUB-070 "Publish its Story on <site> too"
}

export interface Order {
  id: number
  siteId: number
  kind: OrderKind
  action: Action
  itemKey: string
  seriesId: number | null
  partId: number | null
  photoId: number | null
  nodeId: number | null
  label: string
  source: string
  changes: string[]
  affects: string[]
  photos: number // photos it affects
  status: OrderStatus
  checks: Check[]
  fingerprint: string
  reviewed: boolean
  urgent: boolean
  created: string
  updated: string
  jobId: number | null
  result: string
  resultCode: string
  jobNo: number | null
  publishId: string | null
}

const J = <T>(t: string, d: T): T => { try { const v = JSON.parse(t); return v ?? d } catch { return d } }

export function readOrders(lib: Library, siteId: number, opts: { queue?: boolean; jobId?: number } = {}): Order[] {
  const where = opts.jobId !== undefined ? 'o.job_id = ?' : opts.queue ? "o.job_id IS NULL AND o.status NOT IN ('cancelled','sent')" : '1=1'
  const args: unknown[] = [siteId]
  if (opts.jobId !== undefined) args.push(opts.jobId)
  const rows = lib.db.prepare(`SELECT o.*, p.job_no, p.publish_id FROM publish_orders o LEFT JOIN publishes p ON p.id = o.job_id WHERE o.site_id = ? AND ${where} ORDER BY o.urgent DESC, o.id`).all(...args) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: r.id as number, siteId: r.site_id as number, kind: r.kind as OrderKind, action: r.action as Action, itemKey: r.item_key as string,
    seriesId: (r.series_id as number) ?? null, partId: (r.part_id as number) ?? null, photoId: (r.photo_id as number) ?? null, nodeId: (r.node_id as number) ?? null,
    label: r.label as string, source: r.source as string, changes: J(r.changes as string, []), affects: J(r.affects as string, []), photos: (r.photos as number) ?? 0, status: r.status as OrderStatus,
    checks: J(r.checks as string, []), fingerprint: r.fingerprint as string, reviewed: !!r.reviewed, urgent: !!r.urgent, created: r.created as string, updated: r.updated as string,
    jobId: (r.job_id as number) ?? null, result: r.result as string, resultCode: r.result_code as string, jobNo: (r.job_no as number) ?? null, publishId: (r.publish_id as string) ?? null
  }))
}

// ---------------------------------------------------------------- what changed (plain words)

const PHOTO_FIELDS: [keyof PhotoRecord, string][] = [
  ['title', 'title'], ['caption', 'caption'], ['alt', 'alt text'], ['note', 'note'], ['rating', 'rating'], ['captured', 'date taken'], ['position', 'map position'],
  ['facets', 'Facets and keywords'], ['location', 'location'], ['rights', 'rights'], ['camera', 'camera details'], ['name', 'published name'], ['shoot', 'Shoot'], ['imageHash', 'the picture (a new export)']
]
const PART_FIELDS: [keyof PartRecord, string][] = [
  ['name', 'name'], ['headline', 'headline'], ['summary', 'summary'], ['writeup', 'narrative'], ['primary', 'Primary Facet'], ['secondary', 'Secondary Facets'], ['keywords', 'keywords'],
  ['cover', 'cover'], ['key', 'key photos'], ['members', 'photos in the Story'], ['order', 'order'], ['slug', 'web address'], ['parent', 'place in the tree'], ['texts', 'photo titles and captions in the Story'],
  ['sources', 'sources'], ['updates', 'update notes'], ['position', 'map position'], ['roles', 'photo roles'], ['kind', 'kind (Story or Feature)']
]
const SERIES_FIELDS: [keyof SeriesRecord, string][] = [
  ['title', 'title'], ['shortName', 'short name'], ['slug', 'web address'], ['summary', 'summary'], ['narrative', 'narrative'], ['writeup', 'write-up'], ['primary', 'Primary Facet'],
  ['secondary', 'Secondary Facets'], ['supporting', 'keywords'], ['themeRationale', 'theme rationale'], ['cover', 'cover'], ['featured', 'featured photos'], ['places', 'places'],
  ['anchor', 'map position'], ['sources', 'sources'], ['origin', 'origin']
]
const NODE_FIELDS: [keyof NodeRecord, string][] = [['label', 'name'], ['slug', 'web address'], ['description', 'description'], ['cover', 'cover'], ['order', 'order'], ['aliases', 'other names'], ['shortCode', 'short code'], ['parent', 'place in the tree'], ['crossRefs', 'see-also links']]

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function diffFields<T>(a: T | undefined, b: T | undefined, fields: [keyof T, string][]): string[] {
  if (!a || !b) return []
  return fields.filter(([k]) => !same(a[k], b[k])).map(([, w]) => w)
}

function memberChange(a: string[] = [], b: string[] = []): string | null {
  const add = a.filter((x) => !b.includes(x)).length
  const rem = b.filter((x) => !a.includes(x)).length
  if (!add && !rem) return same(a, b) ? null : 'photo order in the Story'
  return `photos in the Story (${[add && `${add} added`, rem && `${rem} removed`].filter(Boolean).join(', ')})`
}

/** The fields of a Story that are its own (not counts worked out from what goes). */
const partOwn = (p: PartRecord | undefined): unknown => p && Object.fromEntries(PART_FIELDS.map(([k]) => [k, p[k] ?? null]))
const seriesOwn = (s: SeriesRecord | undefined): unknown => s && { ...Object.fromEntries(SERIES_FIELDS.map(([k]) => [k, s[k] ?? null])), dateLabel: s.dates.label }
const photoOwn = (p: PhotoRecord | undefined): unknown => p && Object.fromEntries(PHOTO_FIELDS.map(([k]) => [k, p[k] ?? null]))
const nodeOwn = (n: NodeRecord | undefined): unknown => n && { ...Object.fromEntries(NODE_FIELDS.map(([k]) => [k, n[k] ?? null])), position: (n as { position?: unknown }).position ?? null }
const featureOwn = (f: FeatureRecord | undefined): unknown => f && { title: f.title, summary: f.summary ?? '', key: f.key ?? [], roles: f.roles ?? {}, package: !!f.package }

// ---------------------------------------------------------------- checks

const VERIFY = /\[VERIFY/
const RAW = /\b\d{8}-(?:\d{8}-)?[A-Za-z0-9]{4}\d{4}\b/
const PART_TEXT: [keyof SeriesPart, string][] = [['summary', 'summary'], ['writeup', 'narrative'], ['headline', 'headline'], ['name', 'name']]
const SERIES_TEXT: [keyof Series, string][] = [['summary', 'summary'], ['narrative', 'narrative'], ['writeup', 'write-up'], ['title', 'title'], ['origin', 'origin'], ['sources', 'sources']]
const PHOTO_TEXT: [keyof PhotoRow, string][] = [['title', 'title'], ['caption', 'caption'], ['alt', 'alt text'], ['note', 'note']]

/** Apply the site's rule to a raw check: Off drops it; locked rules keep their setting. Photo rules hold the photo. */
function rule(rules: Rules, code: string, text: string, target?: Target): Check | null {
  const r = ruleOf(code)
  const setting = r?.locked ? r.default : rules[code] ?? r?.default ?? 'warn'
  if (setting === 'off') return null
  const level: Check['level'] = setting === 'warn' ? 'warn' : r?.scope === 'photo' ? 'held' : 'block'
  return { code, level, text, target }
}

function textChecks(rules: Rules, where: string, fields: [string, string, string][], target: (field: string) => Target): Check[] {
  const out: Check[] = []
  for (const [field, word, value] of fields) {
    if (!value) continue
    if (VERIFY.test(value)) { const c = rule(rules, 'PUB-030', `${where}: the ${word} has a [VERIFY] marker (removed when sent)`, target(field)); if (c) out.push(c) }
    if (RAW.test(value)) { const c = rule(rules, 'PUB-031', `${where}: the ${word} names a camera file (${RAW.exec(value)![0]}; swapped for its Photo ID when sent)`, target(field)); if (c) out.push(c) }
  }
  return out
}

function photoChecks(rules: Rules, c: Content, ids: number[], ctx: (photoId: number) => Target, live: Set<string>): Check[] {
  const out: Check[] = []
  const byId = new Map(c.photos.map((p) => [p.id, p]))
  for (const b of c.blocked) {
    if (!ids.includes(b.photoId)) continue
    const onSite = live.has(b.label)
    const ch = rule(rules, b.code ?? 'PUB-010', `${b.label}: ${b.reason}${b.code === 'PUB-010' || b.code === 'PUB-011' ? (onSite ? ' — it stays as it is on the site' : ' — held, the rest goes') : ' — held, the rest goes'}`, ctx(b.photoId))
    if (ch) out.push(ch)
  }
  // Private or Internal photos the rules let go (PUB-020 / 021 at Warn).
  for (const id of ids) {
    const p = byId.get(id)
    if (!p || (p.privacy !== 'private' && p.privacy !== 'internal')) continue
    const code = p.privacy === 'private' ? 'PUB-020' : 'PUB-021'
    if (rules[code] === 'warn') out.push({ code, level: 'warn', text: `${p.publicId}: the photo is ${p.privacy === 'private' ? 'Private' : 'Internal'}, and it goes (${code} is Warn)`, target: ctx(id) })
  }
  const miss = (code: string, key: 'alt' | 'caption', word: string): void => {
    const none = ids.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p && !p[key].trim())
    if (!none.length) return
    const ch = rule(rules, code, `${none.length} photo${none.length === 1 ? ' has' : 's have'} no ${word}${none.length <= 4 ? `: ${none.map((p) => p.publicId).join(', ')}` : ''}`, ctx(none[0].id))
    if (ch) out.push(ch)
  }
  miss('PUB-043', 'alt', 'alt text')
  miss('PUB-044', 'caption', 'caption')
  return out
}

function statusOf(checks: Check[], needsReview: boolean): OrderStatus {
  if (checks.some((c) => c.level === 'block')) return 'blocked'
  if (needsReview) return 'review'
  return checks.length ? 'warn' : 'ready'
}

// ---------------------------------------------------------------- working the orders out

interface Candidate {
  kind: OrderKind
  action: Action
  itemKey: string
  seriesId: number | null
  partId: number | null
  photoId: number | null
  nodeId: number | null
  label: string
  source: string
  changes: string[]
  affects: string[]
  photos?: number
  checks: Check[]
  fingerprint: string
  urgent: boolean
  auto: boolean // an edit to live content (rule PUB-060 can make it wait for review)
}

export interface SyncInput {
  site: Site
  content: Content
  fresh: Records // what the library would send now (image details of photos not made yet taken from what was published)
  pub: Published
  rules: Rules
  articles: Map<string, string> // Feature slug → hash of its package now
  keep: Set<string> // live photos held for a missing file or Photo ID: they stay on the site as they are
}

function storyLabel(s: Series, p: SeriesPart): string {
  const names: string[] = []
  let cur: SeriesPart | undefined = p
  let g = 0
  while (cur && g++ < 10) { names.unshift(cur.name); cur = cur.parentId !== null ? s.parts.find((x) => x.id === cur!.parentId) : undefined }
  return `${names.join(' › ')} · ${s.title}`
}

export function candidates(lib: Library, x: SyncInput): Candidate[] {
  const { site, content: c, fresh, pub, rules, keep } = x
  const out: Candidate[] = []
  const all = forSite(readSeriesFull(lib), site.id) // 0.14: p.published = its own choice for this site is Publish
  const byPub = new Map(all.map((s) => [s.publicId, s]))
  const choice = (p: SeriesPart): string | undefined => (p.siteChoice ?? {})[site.id]
  const freshS = new Map(fresh.series.map((s) => [s.id, s]))
  const freshP = new Map(fresh.photos.map((p) => [p.id, p]))
  const freshF = new Map(fresh.features.map((f) => [f.slug, f]))
  const nodeLabel = new Map([...c.nodes.values()].map((n) => [n.publicId, n.label]))
  const live = new Set(pub.photos.keys())
  const blockedS = (sid: number): typeof c.blockedSeries => c.blockedSeries.filter((b) => b.seriesId === sid && b.storyId === undefined)
  const blockedP = (sid: number, pid: number): typeof c.blockedSeries => c.blockedSeries.filter((b) => b.seriesId === sid && b.storyId === pid)
  const noteFor = (sid: number, pid?: number) => c.notes.filter((n) => n.seriesId === sid && n.storyId === pid)
  const base = { photoId: null, nodeId: null, urgent: false, auto: false }

  for (const s of all) {
    const sid = s.publicId
    const F = freshS.get(sid)
    const P = pub.series.get(sid)
    const ticked = s.sites.includes(site.id) // 0.14: "Allowed on" (permission only)
    if (!ticked && !P) continue
    const col = { kind: 'collection' as const, itemKey: `series:${sid}`, seriesId: s.id, partId: null, label: s.title, ...base }
    const affectsCol = [`Collection page: ${s.title}`, ...(F?.primary || P?.primary ? [`Album: ${nodeLabel.get((F ?? P)!.primary) ?? (F ?? P)!.primary}`] : [])]
    const colPhotos = (F ?? P)?.members.length ?? 0
    if (P && (s as { deleted?: boolean }).deleted) { out.push({ ...col, action: 'remove', source: 'collection', photos: P.members.length, changes: ['remove the Collection and all its Stories from the site'], affects: affectsCol, checks: [], fingerprint: 'remove' }); continue }
    if (P && s.privacy !== 'public') { out.push({ ...col, action: 'remove', source: 'collection', urgent: true, photos: P.members.length, changes: [`the Collection is ${s.privacy === 'internal' ? 'Internal' : 'Private'} now: remove it from the site`], affects: affectsCol, checks: [], fingerprint: 'remove' }); continue }
    // 0.14: the Collection page leaves a site only when its last Story there is removed (each by its own choice).
    if (P) {
      const partOf = (id: string): SeriesPart | undefined => s.parts.find((p) => `p${p.no}` === id)
      const goneAll = P.parts.length > 0 && P.parts.every((pp) => { const lp = partOf(pp.id); return !lp || choice(lp) === 'remove' }) && !s.parts.some((p) => choice(p) === 'publish' && ticked)
      if (goneAll) { out.push({ ...col, action: 'remove', source: 'story sites', photos: P.members.length, changes: ['every Story of it on this site is set to Remove: take the Collection off the site'], affects: affectsCol, checks: [], fingerprint: 'remove' }); continue }
      if (!ticked) {
        // No permission any more: nothing is sent and nothing removed, except what the owner chose to remove (spec §A.3).
        for (const pp of P.parts) {
          const lp = partOf(pp.id)
          if (!lp || choice(lp) !== 'remove') continue
          out.push({ kind: lp.kind === 'feature' ? 'feature' : 'story', itemKey: `story:${sid}/${pp.id}`, seriesId: s.id, partId: lp.id, label: storyLabel(s, lp), ...base, action: 'remove', source: 'story sites', photos: pp.count ?? 0, changes: ['take the Story (and any Story under it) off the site'], affects: [`Story page: ${lp.name}`, `Collection page: ${s.title}`], checks: [], fingerprint: 'remove' })
        }
        continue
      }
    }
    const colChecks = (): Check[] => {
      const ch: Check[] = []
      for (const b of blockedS(s.id)) { const r0 = rule(rules, b.code ?? 'PUB-052', `${s.title}: ${b.reason}`, { kind: 'collection', seriesId: s.id }); if (r0) ch.push(r0) }
      for (const n of noteFor(s.id)) {
        const code = n.kind === 'noprimary' ? 'PUB-041' : n.kind === 'cover' ? 'PUB-040' : null
        if (code) { const r0 = rule(rules, code, n.text, { kind: 'collection', seriesId: s.id, field: code === 'PUB-040' ? 'cover' : 'primary' }); if (r0) ch.push(r0) }
      }
      ch.push(...textChecks(rules, s.title, SERIES_TEXT.map(([k, w]) => [String(k), w, String(s[k] ?? '')]), (field) => ({ kind: 'collection', seriesId: s.id, field })))
      return ch
    }
    if (!P) {
      // Not on the site yet: one order publishes the Collection with every Story set to Publish on this site. Allowing
      // the Collection sends nothing by itself (0.14).
      if (!s.parts.some((p) => p.published)) continue
      const ch = colChecks()
      for (const p of s.parts) {
        if (!p.published) continue
        for (const b of blockedP(s.id, p.id)) { const r0 = rule(rules, b.code ?? 'PUB-052', `${storyPath(s, p.id)}: ${b.reason}`, { kind: 'story', seriesId: s.id, partId: p.id }); if (r0) ch.push(r0.level === 'block' ? { ...r0, level: 'warn', text: `${r0.text} (the Story stays behind; the rest goes)` } : r0) }
        ch.push(...storyChecks(s, p))
      }
      if (F) ch.push(...photoChecks(rules, c, s.parts.filter((p) => p.published).flatMap((p) => p.members), (id) => ({ kind: 'photo', photoId: id }), live))
      const n = F ? F.parts.length : 0
      out.push({ ...col, action: 'publish', source: 'story sites', photos: colPhotos, changes: [F ? `put the Collection on the site with ${n} Stor${n === 1 ? 'y' : 'ies'} and ${F.members.length} photo${F.members.length === 1 ? '' : 's'}` : 'put the Collection on the site'], affects: affectsCol, checks: ch, fingerprint: F ? recordHash(F) : 'held' })
      continue
    }
    if (F) {
      const words = diffFields(F, P, SERIES_FIELDS)
      if (F.dates.label !== P.dates.label) words.push('date label')
      if (words.length) out.push({ ...col, action: 'update', source: 'auto', auto: true, photos: colPhotos, changes: words, affects: affectsCol, checks: colChecks(), fingerprint: recordHash(seriesOwn(F)) })
    }
    // Stories of a live Collection.
    const seen = new Set<string>()
    for (const p of s.parts) {
      const pidKey = `p${p.no}`
      seen.add(pidKey)
      const key = `${sid}/${pidKey}`
      const fp0 = F?.parts.find((x) => x.id === pidKey)
      const pp = P.parts.find((x) => x.id === pidKey)
      const fp = withKept(fp0, pp, keep)
      const story = { kind: (p.kind === 'feature' ? 'feature' : 'story') as OrderKind, itemKey: `story:${key}`, seriesId: s.id, partId: p.id, label: storyLabel(s, p), ...base }
      const affects = [`Story page: ${p.name}`, `Collection page: ${s.title}`, ...[fp?.primary ?? pp?.primary, ...(fp?.secondary ?? pp?.secondary ?? [])].filter((n): n is string => !!n).map((n) => `Album: ${nodeLabel.get(n) ?? n}`)]
      const checks = (): Check[] => {
        const ch: Check[] = []
        for (const b of blockedP(s.id, p.id)) { const r0 = rule(rules, b.code ?? 'PUB-052', `${storyPath(s, p.id)}: ${b.reason}`, { kind: 'story', seriesId: s.id, partId: p.id }); if (r0) ch.push(r0) }
        ch.push(...storyChecks(s, p))
        ch.push(...photoChecks(rules, c, storyBranch(s, p.id), (id) => ({ kind: 'story', seriesId: s.id, partId: p.id, photoId: id }), live))
        return ch
      }
      const nPhotos = fp?.count ?? pp?.count ?? 0
      // 0.14: its own choice for this site: Remove → a Remove order; Hold or none → nothing (the site keeps its version).
      if (pp && choice(p) === 'remove') { out.push({ ...story, action: 'remove', source: 'story sites', photos: nPhotos, changes: ['take the Story (and any Story under it) off the site'], affects, checks: [], fingerprint: 'remove' }); continue }
      if (pp && !p.published) continue
      if (!pp && p.published) {
        const ch = checks()
        if (fp || ch.length) out.push({ ...story, action: 'publish', source: 'story sites', photos: nPhotos, changes: [fp ? `put the Story on the site with ${fp.count} photo${fp.count === 1 ? '' : 's'}` : 'put the Story on the site'], affects, checks: ch, fingerprint: fp ? recordHash(fp) : 'held' })
        continue
      }
      if (pp && fp) {
        const words = diffFields(fp, pp, PART_FIELDS.filter(([k]) => k !== 'members'))
        const mc = memberChange(fp.members, pp.members)
        if (mc) words.push(mc)
        let fh = recordHash(partOwn(fp))
        if (p.kind === 'feature' && fp.slug) {
          const ff = freshF.get(fp.slug)
          const pf = pub.features.get(fp.slug)
          if (ff && !same(featureOwn(ff), featureOwn(pf))) words.push('Feature details')
          const ah = x.articles.get(fp.slug) ?? ''
          if (ah !== (pub.articles.get(fp.slug) ?? '')) words.push(ah ? 'Feature article' : 'Feature article taken off')
          fh = recordHash([fh, featureOwn(ff), ah])
        }
        if (words.length) out.push({ ...story, action: 'update', source: 'auto', auto: true, photos: nPhotos, changes: [...new Set(words)], affects, checks: checks(), fingerprint: fh })
      }
    }
    // Stories on the site that the library no longer has (deleted).
    for (const pp of P.parts) {
      if (seen.has(pp.id)) continue
      out.push({ kind: 'story', itemKey: `story:${sid}/${pp.id}`, seriesId: s.id, partId: null, label: `${pp.name} · ${s.title}`, ...base, action: 'remove', source: 'story', changes: ['the Story was deleted: take it off the site'], affects: [`Story page: ${pp.name}`], checks: [], fingerprint: 'remove' })
    }
  }
  // Collections on the site that the library no longer has.
  for (const [sid, P] of pub.series) {
    if (byPub.has(sid)) continue
    out.push({ kind: 'collection', itemKey: `series:${sid}`, seriesId: null, partId: null, label: P.title, ...base, action: 'remove', source: 'collection', changes: ['the Collection was deleted: take it off the site'], affects: [`Collection page: ${P.title}`], checks: [], fingerprint: 'remove' })
  }

  // Photos on the site: an edit to the photo itself (title, caption, Facets, a new export…), or made Private.
  const rowByPub = new Map((lib.db.prepare('SELECT id, public_id, privacy, retired, title FROM photos WHERE public_id IS NOT NULL').all() as { id: number; public_id: string; privacy: string; retired: number; title: string }[]).map((r) => [r.public_id, r]))
  const holds = (code: string): boolean => (ruleOf(code)?.locked ? true : rules[code] === 'block')
  const photoRow = new Map(c.photos.map((p) => [p.publicId!, p]))
  for (const [id, PP] of pub.photos) {
    const row = rowByPub.get(id)
    const label = `${id}${(row?.title ?? PP.title) ? ` ${row?.title ?? PP.title}` : ''}`
    const ph = { kind: 'photo' as const, itemKey: `photo:${id}`, seriesId: null, partId: null, photoId: row?.id ?? null, nodeId: null, label, auto: false, photos: 1 }
    const affects = [`Photo page: ${id}`, ...[...pub.series.values()].flatMap((s) => s.parts.filter((p) => p.members.includes(id)).map((p) => `Story page: ${p.name}`))]
    if (!row || row.retired) { out.push({ ...ph, action: 'remove', source: 'library', urgent: false, changes: ['the photo was removed from the library: take it off the site'], affects, checks: [], fingerprint: 'remove' }); continue }
    if ((row.privacy === 'private' && holds('PUB-020')) || (row.privacy === 'internal' && holds('PUB-021'))) {
      out.push({ ...ph, action: 'remove', source: 'library', urgent: true, changes: [`the photo is ${row.privacy === 'private' ? 'Private' : 'Internal'} now: take it off the site`], affects, checks: [], fingerprint: 'remove' })
      continue
    }
    const FP = freshP.get(id)
    if (!FP) continue
    const words = diffFields(FP, PP, PHOTO_FIELDS)
    if (!words.length) continue
    const p = photoRow.get(id)!
    const ch = [...textChecks(rules, id, PHOTO_TEXT.map(([k, w]) => [String(k), w, String(p[k] ?? '')]), (field) => ({ kind: 'photo', photoId: p.id, field })), ...photoChecks(rules, c, [p.id], () => ({ kind: 'photo', photoId: p.id }), live)]
    out.push({ ...ph, action: 'update', source: 'auto', urgent: false, auto: true, changes: words, affects, checks: ch, fingerprint: recordHash(photoOwn(FP)) })
  }

  // Albums and Locations on the site: their own text (name, description, cover…).
  const freshNodes = new Map([...fresh.facets.nodes, ...fresh.locations].map((n) => [n.id, n]))
  const nodeRow = new Map([...c.nodes.values()].map((n) => [n.publicId, n]))
  for (const [id, PN] of [...pub.nodes, ...pub.locations]) {
    const FN = freshNodes.get(id)
    if (!FN) continue
    const words = diffFields(FN, PN, NODE_FIELDS)
    if ('position' in FN && !same((FN as { position: unknown }).position, (PN as { position?: unknown }).position)) words.push('map position')
    if (!words.length) continue
    const n = nodeRow.get(id)
    const ch: Check[] = []
    if (n && VERIFY.test(n.description)) { const r0 = rule(rules, 'PUB-030', `Album ${n.label}: the description has a [VERIFY] marker, so it goes without a description`, { kind: 'album', nodeId: n.id }); if (r0) ch.push(r0) }
    out.push({ kind: 'album', action: 'update', itemKey: `node:${id}`, seriesId: null, partId: null, photoId: null, nodeId: n?.id ?? null, label: `Album: ${FN.label}`, source: 'auto', auto: true, urgent: false, changes: words, affects: [`Album page: ${FN.label}`], checks: ch, fingerprint: recordHash(nodeOwn(FN)) })
  }

  // 0.12: Image Objects (sites that take them). Ready and new → Publish; Ready and changed → Update; deleted (or its page
  // deleted) → Remove. Back to Draft leaves the version on the site as it is. Held ones show as Blocked.
  if (fresh.imageObjects !== undefined) {
    const F = new Map(fresh.imageObjects.map((o) => [o.id, o]))
    const ios = readImageObjects(lib)
    const byIo = new Map(ios.map((o) => [o.ioId, o]))
    const page = (o: (typeof ios)[number]): string => (o.ownerKind === 'site' ? 'Home page' : o.ownerKind === 'story' ? 'Story page' : 'Collection page')
    for (const io of ios) {
      const f = F.get(io.ioId)
      const P = pub.imageObjects.get(io.ioId)
      const own = fresh.ioChecks?.get(io.ioId) ?? []
      // 0.14: its own choice for this site: Remove → a Remove order (when the site has it).
      if ((io.siteChoice ?? {})[site.id] === 'remove') {
        if (P) out.push({ kind: 'io', action: 'remove', itemKey: `io:${io.ioId}`, seriesId: io.seriesId, partId: io.partId, photoId: null, nodeId: null, label: ioLabel(lib, io), source: 'image object sites', urgent: false, auto: false, photos: io.items.length, changes: ['take the Image Object off the site'], affects: [page(io)], checks: [], fingerprint: 'remove' })
        continue
      }
      if (!f && !own.some((x) => x.held)) continue // not Ready, not set to Publish here, or no permission
      const checks: Check[] = []
      for (const x of own) {
        const r0 = rule(rules, x.code, `${ioLabel(lib, io)}: ${x.text}`, { kind: 'io', ioId: io.ioId })
        if (x.held) checks.push({ code: x.code, level: 'block', text: `${ioLabel(lib, io)}: ${x.text}`, target: { kind: 'io', ioId: io.ioId }, ...(x.storyToPublish ? { fix: { label: `Publish its Story on ${site.name} too`, storyId: x.storyToPublish, siteId: site.id } } : {}) })
        else if (r0) checks.push(r0)
      }
      if (f && P && recordHash(f) === recordHash(P)) continue
      const base = { kind: 'io' as const, itemKey: `io:${io.ioId}`, seriesId: io.seriesId, partId: io.partId, photoId: null, nodeId: null, label: ioLabel(lib, io), source: 'image object sites', urgent: false, auto: false, photos: io.items.length }
      out.push({ ...base, action: P ? 'update' : 'publish', changes: [P ? `Image Object changed (revision ${io.revision})` : `new Image Object: ${SLOT_NAMES[io.slot].toLowerCase()}`], affects: [page(io)], checks, fingerprint: f ? recordHash(f) : `held:${recordHash(own)}` })
    }
    for (const [id] of pub.imageObjects) {
      const io = byIo.get(id)
      if (io) continue // still in the library (Ready, Draft or held): it stays or goes as above
      out.push({ kind: 'io', action: 'remove', itemKey: `io:${id}`, seriesId: null, partId: null, photoId: null, nodeId: null, label: `Image Object ${id.slice(0, 11)}…`, source: 'image objects', urgent: false, auto: false, changes: ['the Image Object was deleted: take it off the site'], affects: ['its page'], checks: [], fingerprint: 'remove' })
    }
  }
  return out

  function storyChecks(s: Series, p: SeriesPart): Check[] {
    const ch: Check[] = []
    const where = storyPath(s, p.id)
    for (const n of noteFor(s.id, p.id)) {
      const code = n.kind === 'noprimary' ? 'PUB-042' : n.kind === 'article' || n.kind === 'noarticle' ? 'PUB-050' : null
      if (!code) continue
      const r0 = rule(rules, code, n.text, code === 'PUB-050' ? { kind: 'feature', seriesId: s.id, partId: p.id } : { kind: 'story', seriesId: s.id, partId: p.id, field: 'primary' })
      if (r0) ch.push(r0)
    }
    const fields: [string, string, string][] = PART_TEXT.map(([k, w]) => [String(k), w, String(p[k] ?? '')])
    for (const [pid, t] of Object.entries(p.texts ?? {})) { fields.push([`caption:${pid}`, 'caption of one of its photos', t.caption]); fields.push([`title:${pid}`, 'title of one of its photos', t.title]) }
    ch.push(...textChecks(rules, where, fields, (field) => ({ kind: 'story', seriesId: s.id, partId: p.id, field })))
    const branch = storyBranch(s, p.id)
    if (p.coverPhotoId === null || !branch.includes(p.coverPhotoId)) { const r0 = rule(rules, 'PUB-040', `${where}: no cover chosen (the first photo is used)`, { kind: 'story', seriesId: s.id, partId: p.id, field: 'cover' }); if (r0) ch.push(r0) }
    return ch
  }
}

/**
 * Bring the site's queue in line with the library: new orders for new candidates, updated ones for those still there,
 * waiting orders with no candidate any more removed (an Undo, or the change was taken back). Cancelled orders stay
 * cancelled while their fingerprint is the same.
 */
export function applyCandidates(lib: Library, siteId: number, cands: Candidate[], rules: Rules): { added: number; updated: number; removed: number } {
  const now = new Date().toISOString()
  const existing = lib.db.prepare("SELECT id, item_key, action, status, fingerprint, reviewed, source FROM publish_orders WHERE site_id = ? AND job_id IS NULL AND status <> 'sent'").all(siteId) as { id: number; item_key: string; action: string; status: string; fingerprint: string; reviewed: number; source: string }[]
  const byKey = new Map(existing.map((e) => [`${e.item_key}|${e.action}`, e]))
  const review = rules['PUB-060'] !== 'off'
  let added = 0
  let updated = 0
  let removed = 0
  const keep = new Set<number>()
  const ins = lib.db.prepare('INSERT INTO publish_orders (site_id, kind, action, item_key, series_id, part_id, photo_id, node_id, label, source, changes, affects, photos, status, checks, fingerprint, reviewed, urgent, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
  const upd = lib.db.prepare('UPDATE publish_orders SET kind = ?, series_id = ?, part_id = ?, photo_id = ?, node_id = ?, label = ?, changes = ?, affects = ?, photos = ?, status = ?, checks = ?, fingerprint = ?, reviewed = ?, urgent = ?, updated = ? WHERE id = ?')
  lib.db.transaction(() => {
    for (const x of cands) {
      const e = byKey.get(`${x.itemKey}|${x.action}`)
      if (e?.status === 'cancelled' && e.fingerprint === x.fingerprint) { keep.add(e.id); continue }
      const reviewed = e && e.status !== 'cancelled' && e.fingerprint === x.fingerprint ? !!e.reviewed : false
      const status = statusOf(x.checks, review && x.auto && !reviewed && e?.source !== 'editorial')
      if (e && e.status !== 'cancelled') {
        keep.add(e.id)
        upd.run(x.kind, x.seriesId, x.partId, x.photoId, x.nodeId, x.label, JSON.stringify(x.changes), JSON.stringify(x.affects), x.photos ?? 0, status, JSON.stringify(x.checks), x.fingerprint, reviewed ? 1 : 0, x.urgent ? 1 : 0, now, e.id)
        updated++
        continue
      }
      if (e) lib.db.prepare('DELETE FROM publish_orders WHERE id = ?').run(e.id) // cancelled, but its item changed again
      const id = Number(ins.run(siteId, x.kind, x.action, x.itemKey, x.seriesId, x.partId, x.photoId, x.nodeId, x.label, x.source, JSON.stringify(x.changes), JSON.stringify(x.affects), x.photos ?? 0, status, JSON.stringify(x.checks), x.fingerprint, 0, x.urgent ? 1 : 0, now, now).lastInsertRowid)
      keep.add(id)
      added++
    }
    for (const e of existing) if (!keep.has(e.id)) { lib.db.prepare('DELETE FROM publish_orders WHERE id = ?').run(e.id); removed++ }
  })()
  return { added, updated, removed }
}

/** Cancel an order: it leaves the queue and comes back only if its item changes again. */
export function cancelOrder(lib: Library, id: number): void {
  lib.db.prepare("UPDATE publish_orders SET status = 'cancelled', updated = ? WHERE id = ? AND job_id IS NULL").run(new Date().toISOString(), id)
}

/** Needs review → marked ready (it is checked again at once). */
export function markReady(lib: Library, id: number): void {
  lib.db.prepare("UPDATE publish_orders SET reviewed = 1, status = CASE WHEN status = 'review' THEN (CASE WHEN checks = '[]' THEN 'ready' ELSE 'warn' END) ELSE status END WHERE id = ?").run(id)
}

/** Editorial › Approve and queue: the Story's order comes from Editorial (and is reviewed). */
export function markSource(lib: Library, siteId: number, partId: number, source: string): number {
  return lib.db.prepare("UPDATE publish_orders SET source = ?, reviewed = 1, status = CASE WHEN status = 'review' THEN (CASE WHEN checks = '[]' THEN 'ready' ELSE 'warn' END) ELSE status END WHERE site_id = ? AND part_id = ? AND job_id IS NULL AND status NOT IN ('cancelled','sent')").run(source, siteId, partId).changes
}

/** 0.13: Editorial › Approve and queue for an Image Object: its waiting order comes from Editorial, reviewed. */
export function markIOSource(lib: Library, siteId: number, ioId: string, source: string): number {
  return lib.db.prepare("UPDATE publish_orders SET source = ?, reviewed = 1, status = CASE WHEN status = 'review' THEN (CASE WHEN checks = '[]' THEN 'ready' ELSE 'warn' END) ELSE status END WHERE site_id = ? AND item_key = ? AND job_id IS NULL AND status NOT IN ('cancelled','sent')").run(source, siteId, `io:${ioId}`).changes
}

/** The plan of a job: which items change, from the orders it carries. */
export function planOf(orders: Order[], keep: Set<string>): Plan & { keep: Set<string> } {
  const plan = emptyPlan()
  for (const o of orders) {
    const k = o.itemKey.slice(o.itemKey.indexOf(':') + 1)
    if (o.itemKey.startsWith('series:')) plan.collections.set(k, o.action)
    else if (o.itemKey.startsWith('story:')) plan.stories.set(k, o.action)
    else if (o.itemKey.startsWith('photo:')) plan.photos.set(k, o.action)
    else if (o.itemKey.startsWith('node:')) plan.albums.add(k)
    else if (o.itemKey.startsWith('io:')) plan.ios.set(k, o.action)
  }
  return { ...plan, keep }
}

/** Orders that go when Publish is pressed: Ready (with or without warnings). */
export const goes = (o: Order): boolean => o.jobId === null && (o.status === 'ready' || o.status === 'warn')

/** 0.11: upgrade: the old queue (publish_jobs) is not copied; its waiting jobs are worked out again as orders. */
export const QUEUE_NOTE = 'Orders are worked out from what is ticked and what changed since the last publish.'
