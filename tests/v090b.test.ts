// 0.9 Build 2 (the interface): pure rules from Overhaul 2 §10 and spec §8.
import { describe, expect, it } from 'vitest'
import { parsePosition, isShortMapLink } from '../src/renderer/src/position'
import { dropAction, dropBadge, dropPlan } from '../src/renderer/src/dragrules'
import { pushSelection, pinEntry, BUFFER_SIZE, type BufferEntry } from '../src/renderer/src/buffer'
import { TILE_ITEMS, PRESETS, DEFAULT_PROFILES, applyPreset, cleanProfile, profileFromOld, FOOTER_MAX, type Profile } from '../src/renderer/src/tiles'
import { tileModel, hoverLines, willPublishIds } from '../src/renderer/src/tilemodel'
import { INSPECTORS, MODULE_TABS, FIELD_HOME, tabsFor, toggleTab, moveTab } from '../src/renderer/src/inspectors'
import { assemblePhotoMenu, capMenu, topCount, MENU_MAX, ALWAYS_LABELS } from '../src/renderer/src/menus'
import { allStrings } from '../src/renderer/src/strings'
import type { Ctx } from '../src/renderer/src/logic'
import type { PhotoRow, Series, SeriesPart, TNode, Tree } from '../src/shared/types'
import type { MenuItem } from '../src/renderer/src/components/ui'

const near = (a: { lat: number; lon: number } | null, lat: number, lon: number): void => {
  expect(a).not.toBeNull()
  expect(a!.lat).toBeCloseTo(lat, 3)
  expect(a!.lon).toBeCloseTo(lon, 3)
}

describe('positions pasted from Google Maps (Overhaul 2 §8.1)', () => {
  it('reads every format', () => {
    near(parsePosition('10.652, -61.441'), 10.652, -61.441)
    near(parsePosition('10.652,-61.441'), 10.652, -61.441)
    near(parsePosition('https://www.google.com/maps/@10.6521,-61.4410,17z'), 10.6521, -61.441)
    near(parsePosition('https://www.google.com/maps/place/X/@10.7,-61.5,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d10.6521!4d-61.4410'), 10.6521, -61.441)
    near(parsePosition('https://maps.google.com/?q=10.6521,-61.4410'), 10.6521, -61.441)
    near(parsePosition('https://www.google.com/maps/search/?api=1&query=10.6521%2C-61.4410'), 10.6521, -61.441)
    near(parsePosition(`10°39'07.6"N 61°26'27.6"W`), 10.65211, -61.441)
    near(parsePosition('10°39′07.6″N, 61°26′27.6″W'), 10.65211, -61.441)
    near(parsePosition('10.652 N 61.441 W'), 10.652, -61.441)
    expect(isShortMapLink('https://maps.app.goo.gl/abc123')).toBe(true)
    expect(isShortMapLink('10.6, -61.4')).toBe(false)
  })
  it('refuses text that is not a position', () => {
    expect(parsePosition('')).toBeNull()
    expect(parsePosition('Hummingbirds')).toBeNull()
    expect(parsePosition('95, 200')).toBeNull()
  })
})

describe('move and copy (Overhaul 2 §4.4)', () => {
  it('follows Windows conventions', () => {
    expect(dropAction({})).toBe('move')
    expect(dropAction({ ctrl: true })).toBe('copy')
    expect(dropAction({ shift: true, ctrl: true })).toBe('move')
    expect(dropAction({ right: true })).toBe('ask')
    expect(dropAction({ fromOutside: true, ctrl: true })).toBe('add')
    expect(dropBadge('copy', 12)).toBe('Copy 12')
    expect(dropBadge('ask', 3)).toBe('3…')
  })
  it('plans the change', () => {
    expect(dropPlan('move', 4, 5)).toEqual({ kind: 'moveTo', from: 4, to: 5 })
    expect(dropPlan('move', 4, null)).toEqual({ kind: 'moveTo', from: 4, to: null })
    expect(dropPlan('copy', 4, 5)).toEqual({ kind: 'copyTo', to: 5 })
    expect(dropPlan('copy', 4, null)).toEqual({ kind: 'none' })
    expect(dropPlan('move', 5, 5)).toEqual({ kind: 'none' })
    expect(dropPlan('add', null, 7)).toEqual({ kind: 'addTo', to: 7 })
  })
})

describe('selection buffer (Overhaul 2 §6.2)', () => {
  it('keeps five, ignores duplicates and single photos, keeps pinned entries', () => {
    let b: BufferEntry[] = []
    b = pushSelection(b, [1], 'x')
    expect(b).toHaveLength(0)
    b = pushSelection(b, [1, 2], 'a')
    b = pinEntry(b, 0, true)
    for (let i = 0; i < 8; i++) b = pushSelection(b, [10 + i, 20 + i], `s${i}`)
    expect(b.filter((e) => !e.pinned)).toHaveLength(BUFFER_SIZE)
    expect(b.some((e) => e.pinned && e.where === 'a')).toBe(true)
    // The same photos again move to the top, not listed twice.
    b = pushSelection(b, [27, 17], 'again')
    expect(b.filter((e) => e.ids.join() === '17,27')).toHaveLength(1)
    expect(b[0].where).toBe('again')
    // A pinned set made again stays pinned.
    b = pushSelection(b, [2, 1], 'again2')
    expect(b[0].pinned).toBe(true)
  })
})

// A small context with one Facet, Location, a Shoot, a Collection with a published Story.
const trees = [{ id: 1, key: 'subject', name: 'Subject' }, { id: 2, key: 'location', name: 'Location' }] as unknown as Tree[]
const nodes = [{ id: 11, treeId: 1, label: 'Birds' }, { id: 21, treeId: 2, label: 'Trinidad' }] as unknown as TNode[]
const part = { id: 5, parentId: null, name: 'Hummingbirds', published: true, siteChoice: { 1: 'publish' }, members: [100], keyPhotos: [], cover: 100 } as unknown as SeriesPart
const series = { id: 3, publicId: 'SER-000003', shortName: 'Birds', title: 'Birds', privacy: 'public', sites: [1], members: [100, 101], memberParts: [[5], []], parts: [part], featured: [100] } as unknown as Series
const ctx: Ctx = {
  nodeById: new Map(nodes.map((n) => [n.id, n])), children: new Map(), trees, hByKey: new Map(trees.map((t) => [t.key, t])),
  shoots: new Map([[7, { id: 7, code: 'TT01', name: 'Asa Wright', privacy: 'public' } as never]]), series: new Map([[3, series]]), groups: new Map(),
  sites: [{ id: 1, name: 'Fotografia' } as never]
}
const full = {
  id: 100, rawKey: 'IMG_1', variantNo: 1, creator: '', copyright: '', licence: '', credit: '', note: '', posSource: 'gps', precision: 'exact', filePath: 'x.jpg', publicId: 'ASHW-00001', publishedName: 'hummingbird.jpg', status: 'draft', title: 'Hummingbird', caption: 'A bird', alt: '', rating: 3,
  shootId: 7, lat: 10.6, lon: -61.4, elevation: 120, locationState: 'known', people: true, privacy: 'private', captured: '2026-01-02T10:00:00', width: 6000, height: 4000,
  cameraBody: 'R5', lens: '100-500', focal: 500, aperture: 7.1, shutter: '1/2000', iso: 800, fileOffline: true, nodes: [11, 21], internal: [11], privateNodes: [], sets: [1], series: [3],
  sites: [1], siteTicks: [], siteChanged: [1], features: [], groups: [1], brief: 'Notes', identity: []
} as unknown as PhotoRow

describe('thumbnail display (Overhaul 2 §2)', () => {
  it('every Thumbnail display option draws something', () => {
    const everything: Profile = { size: 3, items: TILE_ITEMS.filter((i) => i.zone !== 'footer').map((i) => i.key), footer: [], hover: true }
    const m = tileModel(full, everything, ctx, {
      groups: [{ code: 'G1', name: 'Birds', color: '#f00' }], sets: [{ id: 1, name: 'Best' }], willPublish: true, inBuffer: true,
      roles: { collectionCover: true, storyCover: true, key: true, featured: true, stories: 2 }
    })
    const drawn = new Set([...m.icons, ...m.corner, ...m.roles, ...m.indicators, ...(m.ring ? [m.ring] : [])].map((b) => b.key))
    for (const it of TILE_ITEMS.filter((i) => i.zone !== 'footer')) expect(drawn.has(it.key), it.key).toBe(true)
    for (const it of TILE_ITEMS.filter((i) => i.zone === 'footer')) {
      const f = tileModel(full, { ...everything, items: [], footer: [it.key] }, ctx).footer
      expect(f[0].text.length, it.key).toBeGreaterThan(0)
    }
    // Withheld and missing positions draw too.
    expect(tileModel({ ...full, lat: null, locationState: 'missing_gps' } as PhotoRow, everything, ctx).icons.find((b) => b.key === 'position')?.icon).toBe('pinOff')
  })
  it('profiles: presets, at most four footer lines, Collections without Working-group marks', () => {
    for (const p of Object.values(PRESETS)) expect(p.footer.length).toBeLessThanOrEqual(FOOTER_MAX)
    expect(DEFAULT_PROFILES.collections.items).not.toContain('groups')
    expect(DEFAULT_PROFILES.library.items).toContain('groups')
    const p = applyPreset(DEFAULT_PROFILES.library, 'editorial')
    expect(p.items).toContain('alt')
    expect(p.size).toBe(DEFAULT_PROFILES.library.size)
    const c = cleanProfile({ footer: ['title', 'publicId', 'date', 'camera', 'size', 'rawKey'], items: ['nonsense', 'rating'] }, DEFAULT_PROFILES.library)
    expect(c.footer).toHaveLength(FOOTER_MAX)
    expect(c.items).toEqual(['rating'])
    // 0.8 settings carry over into the Library profile.
    const old = profileFromOld(['title', 'shoot'], ['position', 'rating'], 2)
    expect(old.footer).toEqual(['title', 'shootLine'])
    expect(old.items).toContain('position')
    expect(old.size).toBe(2)
  })
  it('the hover card lists what the tile does not show', () => {
    const lines = hoverLines(full, DEFAULT_PROFILES.strip, ctx)
    expect(lines.some(([k]) => k === 'Photo ID')).toBe(true)
    expect(lines.some(([k]) => k === 'Shoot code')).toBe(true)
  })
  it('“will publish” follows the Story rule', () => {
    const p101 = { ...full, id: 101, privacy: 'public', fileOffline: false } as PhotoRow
    const p100 = { ...full, privacy: 'public', fileOffline: false } as PhotoRow
    const ids = willPublishIds([series], new Map([[100, p100], [101, p101]]))
    expect([...ids]).toEqual([100]) // 101 is "Not in a Story"
    const unpub = { ...series, parts: [{ ...part, published: false, siteChoice: { 1: 'hold' } }] } as Series
    expect(willPublishIds([unpub], new Map([[100, p100]])).size).toBe(0)
  })
})

describe('Inspectors (Overhaul 2 §5)', () => {
  // Every field of the 0.8 tabs (Details, Locate, Shoot, Collection).
  const OLD = ['title', 'titleMaker', 'caption', 'description', 'alt', 'rating', 'flags', 'creator', 'copyright', 'licence', 'credit', 'siteTicks', 'liveState',
    'quickKeywords', 'classify', 'keywordPaths', 'brief', 'identity', 'marks', 'bigPreview', 'map', 'coordinates', 'pastePosition', 'elevation', 'locationState',
    'locationEntry', 'positionOnWebsites', 'shootChoice', 'photoId', 'shootDetails', 'photoCollections', 'collectionEditor', 'storyEditor', 'featureNote']
  it('every field of the old tabs is in exactly one Inspector', () => {
    const keys = new Set(INSPECTORS.map((i) => i.key))
    for (const f of OLD) expect(keys.has(FIELD_HOME[f]), f).toBe(true)
    // Every photo Inspector has something in it.
    for (const i of INSPECTORS.filter((x) => x.works.startsWith('photos'))) expect(Object.values(FIELD_HOME), i.key).toContain(i.key)
  })
  it('module defaults and remembered choices', () => {
    expect(tabsFor('library', {})).toEqual(['describe', 'keywords', 'locate', 'collection'])
    expect(tabsFor('series', {})[0]).toBe('collection')
    expect(tabsFor('map', {})).toEqual(MODULE_TABS.map)
    expect(tabsFor('hierarchies', {})).toEqual(['keyword', 'describe'])
    expect(tabsFor('registry', {})).toEqual(['idRecord'])
    let c = toggleTab('library', {}, 'shoot')
    expect(tabsFor('library', c)).toContain('shoot')
    expect(tabsFor('map', c)).toEqual(MODULE_TABS.map)
    c = moveTab('library', c, 'shoot', -1)
    expect(tabsFor('library', c).indexOf('shoot')).toBe(3)
    let one = { registry: ['idRecord'] }
    one = toggleTab('registry', one, 'idRecord') as typeof one
    expect(tabsFor('registry', one)).toEqual(['idRecord'])
  })
})

describe('menus (Overhaul 2 §3)', () => {
  const always: MenuItem[] = ALWAYS_LABELS.map((label) => ({ label, onClick: () => {} }))
  const item = (label: string): MenuItem => ({ label, onClick: () => {} })
  it('at most eight top-level items in every place; the always block is the same', () => {
    const places: [string, MenuItem[], MenuItem[]][] = [
      ['Library', [], []],
      ['Set', [item('Remove from this Set')], []],
      ['Working group', [item('Remove from this group')], []],
      ['Story', [item('Move to Story'), item('Copy to Story'), item('Take out of this Story'), item('Role in this Story'), item('Make cover')], [item('Remove from Collection…')]],
      ['Collection', [item('Move to Story'), item('Copy to Story'), item('Make cover')], [item('Remove from Collection…')]]
    ]
    for (const [name, place, remove] of places) {
      const m = assemblePhotoMenu('2 photos', `In this ${name}`, place, always, remove)
      expect(topCount(m), name).toBeLessThanOrEqual(MENU_MAX)
      expect(m.filter((i) => i.label && ALWAYS_LABELS.includes(i.label)).map((i) => i.label)).toEqual(ALWAYS_LABELS)
      if (remove.length) expect(m[m.length - 1].label).toBe(remove[0].label)
    }
  })
  it('long menus fold into More, with Delete last', () => {
    const m = capMenu(Array.from({ length: 11 }, (_, i) => item(`A${i}`)), [item('Delete…')])
    expect(topCount(m)).toBeLessThanOrEqual(MENU_MAX)
    expect(m[m.length - 1].label).toBe('Delete…')
    expect(m.find((i) => i.label === 'More')?.sub?.().length).toBe(5)
  })
})

describe('strings table (spec §8.6)', () => {
  it('has no old words', () => {
    for (const s of allStrings()) expect(s, s).not.toMatch(/\b(Series|Parts?)\b/)
  })
})

describe('selections that are not lost (Overhaul 2 §6)', () => {
  it('one selection across modules, views and filters; replaced selections go into the buffer, which survives a restart', async () => {
    const mem = new Map<string, string>()
    ;(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as Storage
    const { useStore, losesSelection } = await import('../src/renderer/src/store')
    const { loadBuffer } = await import('../src/renderer/src/buffer')
    const photo = (id: number): PhotoRow => ({ id } as unknown as PhotoRow)
    const st = useStore.getState()
    st.setLibraryState({ library: { path: '/x/Demo.facetslib', name: 'Demo' }, recent: [], version: '0.9.0' })
    st.set({ photos: [1, 2, 3, 4, 5].map(photo), byId: new Map([1, 2, 3, 4, 5].map((id) => [id, photo(id)])) })
    st.select([1, 2, 3])
    useStore.getState().set({ workspace: 'series' })
    useStore.getState().set({ view: 'table' })
    useStore.getState().setFilters({ text: 'nothing matches' })
    useStore.getState().setUi({ inspWidth: 500 })
    expect([...useStore.getState().selected]).toEqual([1, 2, 3])
    // Adding to it is not losing it; replacing it is.
    expect(losesSelection(new Set([1, 2, 3]), new Set([1, 2, 3, 4]))).toBe(false)
    useStore.getState().select([4, 5])
    expect(useStore.getState().buffer[0].ids).toEqual([1, 2, 3])
    // Clearing puts it in the buffer too.
    useStore.getState().select([])
    expect(useStore.getState().buffer[0].ids).toEqual([4, 5])
    expect(loadBuffer('/x/Demo.facetslib').map((e) => e.ids)).toEqual([[4, 5], [1, 2, 3]])
  })
})

describe('the Collections module uses the shared tile; Feature roles only in their Feature Story', () => {
  it('has no tile of its own', async () => {
    const fs = await import('fs')
    const src = fs.readFileSync('src/renderer/src/components/SeriesWorkspace.tsx', 'utf8')
    expect(src).toContain('PhotoTile')
    expect(src).not.toMatch(/function SeriesTile|className=\{?'stile/)
  })
  it('roles zone: Feature cover and Key only when that Feature Story is in view', async () => {
    const { rolesIn } = await import('../src/renderer/src/tilemodel')
    const feat = { ...part, kind: 'feature', cover: 100, keyPhotos: [100], featureNotes: { 100: 'Lead image' } } as unknown as SeriesPart
    const s = { ...series, parts: [feat] } as Series
    const inView = tileModel(full, DEFAULT_PROFILES.collections, ctx, { roles: rolesIn(full, s, feat) }).roles.map((b) => b.text ?? b.key)
    expect(inView).toContain('Feature cover')
    expect(inView).toContain('Key')
    const whole = tileModel(full, DEFAULT_PROFILES.collections, ctx, { roles: rolesIn(full, s, null) }).roles.map((b) => b.text ?? b.key)
    expect(whole).not.toContain('Feature cover')
  })
})
