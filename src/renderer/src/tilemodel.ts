// What one tile shows, worked out without drawing (0.9, Overhaul 2 §2). The Tile component draws this model, so the
// test "every Thumbnail display option draws something" runs on it (tests/v090b.test.ts).
import type { PhotoRow, Series, SeriesPart } from '@shared/types'
import { type Ctx, globeState, isPrivate, missingRequired, fmtCaptured, publishBlock } from './logic'
import { seriesLabel, seriesNumber } from '@shared/shortname'
import { TILE_ITEMS, type Profile } from './tiles'

export interface Bit {
  key: string
  icon?: string // an icon name (Icon.tsx)
  text?: string
  cls: string
  title: string
  colors?: string[] // dots and triangles
  fill?: boolean
  dot?: boolean // the small amber dot on the globe
  n?: number
}

export interface TileModel {
  icons: Bit[]
  ring: Bit | null // the orange "missing" ring around the image
  corner: Bit[]
  roles: Bit[]
  footer: { key: string; text: string; cls: string }[]
  indicators: Bit[]
}

/** What the tile needs beyond the photo: the place it is drawn in decides the roles. */
export interface TileExtras {
  groups?: { code: string; name: string; color: string }[] // the photo's Working groups
  sets?: { id: number; name: string }[] // the photo's Sets
  activeSet?: boolean
  roles?: { collectionCover?: boolean; storyCover?: boolean; key?: boolean; featured?: boolean; stories?: number; feature?: boolean; note?: string }
  willPublish?: boolean
  inBuffer?: boolean
  facetKeys?: string[] // tree keys of the Facets it has keywords in
}

const STATUS: Record<string, string> = { draft: 'Draft', ready: 'Ready to publish', published: 'Published', withdrawn: 'Withdrawn' }

/** The Stories a photo is in, across its Collections: "Birds › Hummingbirds". */
export function storyNames(p: PhotoRow, ctx: Pick<Ctx, 'series'>): string[] {
  const out: string[] = []
  for (const sid of p.series) {
    const s = ctx.series.get(sid)
    if (!s) continue
    const i = s.members.indexOf(p.id)
    const ids = i >= 0 ? s.memberParts[i] ?? [] : []
    for (const id of ids) {
      const by = new Map(s.parts.map((x) => [x.id, x]))
      const path: string[] = []
      let x = by.get(id)
      while (x && path.length < 5) { path.unshift(x.name); x = x.parentId !== null ? by.get(x.parentId) : undefined }
      out.push(path.join(' › '))
    }
  }
  return out
}

/**
 * The photos that will publish (0.9 rule): in a Story that is published, with every Story above it published, of a
 * Public Collection ticked for a website, and not blocked (Private, no Photo ID, offline).
 */
export function willPublishIds(series: Iterable<Series>, photos: Map<number, PhotoRow>): Set<number> {
  const out = new Set<number>()
  for (const s of series) {
    if (s.privacy !== 'public' || !s.sites.length) continue
    const by = new Map(s.parts.map((x) => [x.id, x]))
    const open = (id: number): boolean => {
      let x = by.get(id)
      while (x) { if (!Object.entries(x.siteChoice ?? {}).some(([k, v]) => v === 'publish' && s.sites.includes(Number(k)))) return false; x = x.parentId !== null ? by.get(x.parentId) : undefined }
      return true
    }
    s.members.forEach((m, i) => {
      if (!(s.memberParts[i] ?? []).some(open)) return
      const p = photos.get(m)
      if (p && !publishBlock(p)) out.add(m)
    })
  }
  return out
}

function footerText(p: PhotoRow, key: string, ctx: Ctx): { text: string; cls: string } {
  switch (key) {
    case 'title': return { text: p.title || 'Untitled', cls: 't1' + (p.title ? '' : ' muted') }
    case 'publicId': return { text: p.publicId ?? p.rawKey, cls: 't2' }
    case 'rawKey': return { text: p.rawKey + (p.variantNo ? ` · v${p.variantNo + 1}` : ''), cls: 't2' }
    case 'publishedName': return { text: p.publishedName || '—', cls: 't2' }
    case 'caption': return { text: p.caption.split('\n')[0] || '—', cls: 't2' }
    case 'date': return { text: fmtCaptured(p.captured) || '—', cls: 't2' }
    case 'status': return { text: STATUS[p.status] ?? p.status, cls: 't2' }
    case 'size': return { text: p.width ? `${p.width} × ${p.height}` : '—', cls: 't2' }
    case 'lens': return { text: [p.cameraBody, p.lens].filter(Boolean).join(' · ') || '—', cls: 't2' }
    case 'elevation': return { text: p.elevation !== null ? `${Math.round(p.elevation)} m` : '—', cls: 't2' }
    case 'shootLine': { const sh = p.shootId ? ctx.shoots.get(p.shootId) : null; return { text: sh ? `${sh.code} · ${sh.name}` : 'No Shoot', cls: 't2' } }
    case 'series': { const se = p.series.map((id) => ctx.series.get(id)?.title).filter(Boolean); return { text: se.join(', ') || '—', cls: 't2' } }
    case 'seriesLine': {
      const list = p.series.map((id) => ctx.series.get(id)).filter((x): x is Series => !!x).sort((a, b) => a.publicId.localeCompare(b.publicId))
      const text = !list.length ? 'Collection: None' : list.length === 1 ? `Collection: ${seriesLabel(list[0])}` : `Collection: ${list.map((x) => seriesNumber(x.publicId)).join(', ')}`
      return { text, cls: 't2 serline' + (list.length ? '' : ' none') }
    }
    case 'stories': { const n = storyNames(p, ctx); return { text: n.length ? n.join(' · ') : p.series.length ? 'Not in a Story' : '—', cls: 't2' + (n.length ? '' : ' muted') } }
    case 'camera': return { text: [p.focal ? `${p.focal} mm` : '', p.aperture ? `f/${p.aperture}` : '', p.shutter ? `${p.shutter} s` : '', p.iso ? `ISO ${p.iso}` : ''].filter(Boolean).join(' · ') || '—', cls: 't2' }
  }
  const tkey = key === 'location' ? 'location' : key.startsWith('h:') ? key.slice(2) : ''
  const h = tkey ? ctx.hByKey.get(tkey) : undefined
  const labels = h ? p.nodes.map((id) => ctx.nodeById.get(id)).filter((n) => n?.treeId === h.id).map((n) => n!.label) : []
  return { text: labels.join(', ') || '—', cls: 't2' }
}

/** Work out the tile: only the items switched on in the profile, and only those that apply to this photo. */
export function tileModel(p: PhotoRow, profile: Profile, ctx: Ctx, x: TileExtras = {}): TileModel {
  const on = new Set(profile.items)
  const m: TileModel = { icons: [], ring: null, corner: [], roles: [], footer: [], indicators: [] }
  const locTree = ctx.hByKey.get('location')?.id
  for (const it of TILE_ITEMS) {
    if (it.zone === 'footer' || !on.has(it.key)) continue
    const push = (b: Omit<Bit, 'key'>): void => { (it.zone === 'icons' ? m.icons : it.zone === 'corner' ? m.corner : it.zone === 'roles' ? m.roles : m.indicators).push({ key: it.key, ...b }) }
    switch (it.key) {
      case 'position':
        if (p.lat !== null) push({ icon: 'pinFill', fill: true, cls: '', title: 'Placed on the map' })
        else if (p.locationState === 'missing_gps' || p.locationState === 'known') push({ icon: 'pinOff', cls: 'warn', title: 'Needs a position' })
        else push({ icon: 'pin', cls: '', title: 'Location withheld on purpose' })
        break
      case 'place':
        if (locTree !== undefined && p.nodes.some((id) => ctx.nodeById.get(id)?.treeId === locTree)) push({ icon: 'placeTick', cls: '', title: it.help })
        break
      case 'shoot': { const sh = p.shootId ? ctx.shoots.get(p.shootId) : null; if (sh) push({ text: sh.code, cls: 'code', title: `In Shoot ${sh.code} · ${sh.name}` }); break }
      case 'private': if (isPrivate(p, ctx)) push({ icon: 'lock', cls: 'private', title: it.help }); break
      case 'internal': if (p.internal.length) push({ icon: 'tag', cls: 'dash', title: `${p.internal.length} Internal or unreviewed tag${p.internal.length > 1 ? 's' : ''}` }); break
      case 'people': if (p.people) push({ icon: 'people', cls: '', title: it.help }); break
      case 'facetDots': {
        const keys = x.facetKeys ?? [...new Set(p.nodes.map((id) => ctx.nodeById.get(id)?.treeId).filter((t) => t !== undefined && t !== locTree).map((t) => ctx.trees.find((tr) => tr.id === t)?.key).filter((k): k is string => !!k))]
        if (keys.length) push({ cls: 'fdots', title: 'Keywords in: ' + keys.join(', '), colors: keys })
        break
      }
      case 'alt': push({ text: 'ALT', cls: p.alt.trim() ? 'alt' : 'alt bad', title: p.alt.trim() ? `Alt text: ${p.alt}` : 'No alt text yet' }); break
      case 'writers': if (p.brief.trim() || p.identity.length) push({ icon: 'quill', cls: '', title: 'Has notes for writers' }); break
      case 'variant': if (p.variantNo > 0) push({ text: `v${p.variantNo + 1}`, cls: 'acc', title: it.help }); break
      case 'published': {
        const g = globeState(p, ctx)
        if (g.kind !== 'none') push({ icon: 'globe', fill: g.kind !== 'ticked', dot: g.kind === 'changed', cls: 'web web-' + g.kind, title: g.title })
        break
      }
      case 'willPublish': if (x.willPublish) push({ icon: 'globeTick', cls: 'web web-will', title: 'Will publish: in a published Story of a Collection ticked for a website' }); break
      case 'offline': if (p.fileOffline) push({ icon: 'offline', cls: 'bad', title: it.help }); break
      case 'missing': { const miss = missingRequired(p, ctx); if (miss.length) m.ring = { key: 'missing', cls: 'ring', title: `Missing: ${miss.join(', ')}` }; break }
      case 'groups': if (x.groups?.length) push({ cls: 'gtris', colors: x.groups.map((g) => g.color), title: 'Working groups: ' + x.groups.map((g) => g.code + (g.name && g.name !== g.code ? ` · ${g.name}` : '')).join(', '), n: x.groups.length }); break
      case 'buffer': if (x.inBuffer) push({ icon: 'history', cls: 'buf', title: 'In a selection kept in the buffer (bottom left)' }); break
      case 'roles': {
        const r = x.roles
        if (!r) break
        if (r.collectionCover) push({ text: 'Cover', cls: 'cover-mark', title: 'Collection cover' })
        if (r.storyCover) push({ text: r.feature ? 'Feature cover' : 'Story cover', cls: 'rep-mark', title: 'Cover of this Story' })
        if (r.key) push({ text: 'Key', cls: 'key-mark', title: r.feature ? 'Key photo of this Feature Story' : 'Key photo of this Story' })
        if (r.featured) push({ icon: 'star', fill: true, cls: 'feat-mark', title: 'Featured in the Collection' })
        if (r.note) push({ icon: 'pencil', cls: 'note-mark', title: `Note for this Feature: ${r.note}` })
        if ((r.stories ?? 0) > 1) push({ text: `×${r.stories}`, cls: 'multi-mark', title: `In ${r.stories} Stories` })
        break
      }
      case 'rating': push({ cls: 'stars', n: p.rating, title: `${p.rating} star${p.rating === 1 ? '' : 's'}` }); break
      case 'keywords': {
        const kw = p.nodes.filter((id) => ctx.nodeById.get(id)?.treeId !== locTree).length
        push({ text: String(kw), cls: 'kwc' + (kw ? '' : ' zero'), n: kw, title: `${kw} keyword${kw === 1 ? '' : 's'} (not counting Location). Click to open Keywords.` })
        break
      }
      case 'sets': if (x.sets?.length) push({ icon: 'set', text: String(x.sets.length), cls: 'setc' + (x.activeSet ? ' on' : ''), n: x.sets.length, title: `In ${x.sets.length} Set${x.sets.length === 1 ? '' : 's'}: ${x.sets.map((s) => s.name).join(', ')}` }); break
      case 'statusDot': push({ cls: 'stdot ' + p.status, title: `Status: ${STATUS[p.status] ?? p.status}` }); break
    }
  }
  m.footer = profile.footer.map((k) => ({ key: k, ...footerText(p, k, ctx) }))
  return m
}

/** The hover card: every item not already on the tile, as label: value lines. */
export function hoverLines(p: PhotoRow, profile: Profile, ctx: Ctx, x: TileExtras = {}): [string, string][] {
  const all: Profile = { ...profile, items: TILE_ITEMS.filter((i) => i.zone !== 'footer').map((i) => i.key), footer: [] }
  const model = tileModel(p, all, ctx, x)
  const out: [string, string][] = []
  for (const k of ['title', 'publicId', 'caption', 'date', 'shootLine', 'stories', 'location', 'camera']) {
    if (profile.footer.includes(k)) continue
    const t = footerText(p, k, ctx).text
    if (t && t !== '—') out.push([TILE_ITEMS.find((i) => i.key === k)!.label, t])
  }
  for (const b of [...model.icons, ...model.corner, ...model.roles, ...(model.ring ? [model.ring] : [])]) {
    if (profile.items.includes(b.key) || b.key === 'alt') continue
    out.push([TILE_ITEMS.find((i) => i.key === b.key)?.label ?? b.key, b.title])
  }
  return out
}

/** A photo's roles in the Collection (and Story) in view: covers, Key, Featured, how many Stories. */
export function rolesIn(p: PhotoRow, s: Series, part?: SeriesPart | null): TileExtras['roles'] {
  const i = s.members.indexOf(p.id)
  const stories = i >= 0 ? (s.memberParts[i] ?? []).length : 0
  return {
    collectionCover: s.coverPhotoId === p.id,
    storyCover: !!part && part.cover === p.id,
    key: part ? part.keyPhotos.includes(p.id) : s.parts.some((x) => x.keyPhotos.includes(p.id)),
    featured: s.featured.includes(p.id),
    stories,
    feature: part?.kind === 'feature',
    note: part ? part.featureNotes?.[p.id] : undefined
  }
}

