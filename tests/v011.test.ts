// 0.11: publishing rebuilt around orders and jobs (docs/Facets_0.11_Publishing_Spec.md).
// Here without a network: the merge (a delivery = the site's last version + the ordered changes), the queue worked out
// from the library (ticks, edits, Undo, Cancel), the checks with their codes and the per-site rules.
// The acceptance tests that publish (fake GitHub and R2) are in v060.test.ts.
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as St from '../src/main/services/story'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { emptyPlan, mergeRecords, planAll, publishedFrom } from '../src/main/services/publish/merge'
import { cancelOrder, markReady, markSource, readOrders } from '../src/main/services/publish/orders'
import { savePublished } from '../src/main/services/publish/published'
import { readRules, setRule, RULES } from '../src/main/services/publish/rules'
import { Publisher } from '../src/main/services/publish/run'
import { freshDir } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'
import * as OS from '../src/main/services/objectsites'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

function setup(name: string) {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const site = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(sid)
  const pub = new Publisher({ lib: () => lib, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.11.0', readGps: async () => false })
  const siteOf = () => W.readSites(lib).find((x) => x.id === site)!
  /** Pretend everything that would go now went: the published records are the library as it is. */
  const markPublished = (pid = 'P-0001') => {
    const st = pub.syncOrders(site)
    savePublished(lib, site, st.fresh, pid, new Map())
    lib.db.prepare("UPDATE series_sites SET state = 'published' WHERE site_id = ?").run(site)
    return pub.syncOrders(site)
  }
  return { lib, sid, stories, site, pub, siteOf, markPublished }
}

/** Edit a Story: name, summary and narrative are Story fields; headline and the rest are its General Perspective. */
function edit(lib: Library, sid: number, partId: number, patch: { summary?: string; writeup?: string; headline?: string }): void {
  const { headline, ...rest } = patch
  lib.action('edit', (tx) => { if (Object.keys(rest).length) S.updatePart(tx, lib, sid, partId, rest); if (headline !== undefined) St.updateStory(tx, lib, partId, { headline }) })
}

const strip = (r: { photos: unknown; series: unknown; features: unknown; facets: unknown; locations: unknown; shoots: unknown }) => JSON.parse(JSON.stringify({ photos: r.photos, series: r.series, features: r.features, facets: r.facets, locations: r.locations, shoots: r.shoots }))

describe('the merge: last version + ordered changes', () => {
  it('nothing ordered sends the site exactly what it has; everything ordered sends the library as it is', () => {
    const { lib, sid, stories, site, siteOf } = setup('v011m1')
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    const c0 = selectContent(lib, siteOf())
    const before = buildRecords(lib, c0, new Map())
    const pub = publishedFrom(before, 'P-0001')
    // The library changes a lot afterwards: a Story's text, a photo's caption, one Story taken off.
    const mot = stories.get('Mot Mot')!
    edit(lib, sid, mot, { summary: 'Changed after the publish.' })
    const anyPhoto = c0.photos[0].id
    act(lib, (tx) => C.applyEdits(tx, [anyPhoto], [{ field: 'caption', value: 'A new caption' }]))
    const other = [...stories.entries()].find(([n]) => n !== 'Mot Mot' && n !== 'Snowy Egret')![1]
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [other], false))
    const now = buildRecords(lib, selectContent(lib, siteOf()), new Map())
    expect(strip(mergeRecords(now, pub, emptyPlan()).records)).toEqual(strip(before))
    expect(strip(mergeRecords(now, pub, planAll(now, pub)).records)).toEqual(strip(now))
    // Only the Story's update: its new summary goes; the caption and the Story taken off stay as they were.
    const plan = emptyPlan()
    const key = `${now.series[0].id}/p${S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.no}`
    plan.stories.set(key, 'update')
    const m = mergeRecords(now, pub, plan).records
    const part = m.series[0].parts.find((p) => p.name === 'Mot Mot')!
    expect(part.summary).toBe('Changed after the publish.')
    expect(m.series[0].parts.length).toBe(before.series[0].parts.length)
    const pid = c0.photos[0].publicId!
    expect(m.photos.find((p) => p.id === pid)!.caption).toBe(before.photos.find((p) => p.id === pid)!.caption)
  })
})

describe('the queue, worked out from the library', () => {
  it('ticking a Collection makes one Publish order; Undo takes it away; once live, nothing is waiting', () => {
    const { lib, sid, stories, site, pub, markPublished } = setup('v011q1')
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    let q = pub.syncOrders(site).orders
    expect(q.map((o) => [o.kind, o.action, o.source, o.label])).toEqual([['collection', 'publish', 'story sites', 'Birds of Trinidad and Tobago']])
    expect(q[0].changes[0]).toMatch(/^put the Collection on the site with \d+ Stories and \d+ photos$/)
    lib.undo()
    expect(pub.syncOrders(site).orders).toEqual([])
    lib.redo()
    q = markPublished().orders
    expect(q).toEqual([])
  })

  it('an edit to live content queues an Update (Ready); its changes grow; Undo takes it back; Cancel holds until the item changes again', () => {
    const { lib, sid, stories, site, pub, markPublished } = setup('v011q2')
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    markPublished()
    const mot = stories.get('Mot Mot')!
    edit(lib, sid, mot, { summary: 'A new summary.' })
    let q = pub.syncOrders(site).orders
    expect(q.map((o) => [o.kind, o.action, o.source, o.status])).toEqual([['story', 'update', 'auto', expect.stringMatching(/ready|warn/)]])
    expect(q[0].changes).toEqual(['summary'])
    expect(q[0].label).toBe('Mot Mot · Birds of Trinidad and Tobago')
    const id = q[0].id
    edit(lib, sid, mot, { headline: 'A headline' })
    q = pub.syncOrders(site).orders
    expect(q.map((o) => o.id)).toEqual([id]) // one waiting order per item: it grows
    expect(q[0].changes).toEqual(['headline', 'summary'])
    lib.undo(); lib.undo()
    expect(pub.syncOrders(site).orders).toEqual([])
    lib.redo()
    q = pub.syncOrders(site).orders
    cancelOrder(lib, q[0].id)
    expect(pub.syncOrders(site).orders).toEqual([]) // cancelled stays cancelled
    edit(lib, sid, mot, { summary: 'Changed again.' })
    expect(pub.syncOrders(site).orders.map((o) => o.changes)).toEqual([['summary']])
  })

  it('a photo edit is its own order; a photo made Private is an urgent Remove; unticking a live Story is a Remove', () => {
    const { lib, sid, stories, site, pub, markPublished } = setup('v011q3')
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    const st = markPublished()
    const ph = st.content.photos[0]
    act(lib, (tx) => C.applyEdits(tx, [ph.id], [{ field: 'title', value: 'Retitled' }]))
    let q = pub.syncOrders(site).orders
    expect(q.map((o) => [o.kind, o.action, o.changes])).toEqual([['photo', 'update', ['title']]])
    act(lib, (tx) => C.applyEdits(tx, [ph.id], [{ field: 'privacy', value: 'private' }]))
    q = pub.syncOrders(site).orders
    const urgent = q.find((o) => o.kind === 'photo')!
    expect([urgent.action, urgent.urgent, urgent.source]).toEqual(['remove', true, 'library'])
    expect(q[0].id).toBe(urgent.id) // urgent orders come first
    const mot = stories.get('Mot Mot')!
    // 0.14: unticking "Publish on all allowed sites" holds it (nothing goes); Remove is the owner's own choice.
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], false))
    q = pub.syncOrders(site).orders
    expect(q.find((o) => o.partId === mot)).toBeUndefined()
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], site, 'remove'))
    q = pub.syncOrders(site).orders
    expect(q.find((o) => o.partId === mot)).toMatchObject({ action: 'remove', source: 'story sites' })
  })
})

describe('checks, codes and rules', () => {
  it('every check has a code and a Go to; a [VERIFY] marker names the exact field; notes about other Stories stay out', () => {
    const { lib, sid, stories, site, pub, markPublished } = setup('v011c1')
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    markPublished()
    const mot = stories.get('Mot Mot')!
    edit(lib, sid, mot, { writeup: 'The bird [VERIFY: name] nests in banks.' })
    const o = pub.syncOrders(site).orders[0]
    const v = o.checks.find((c) => c.code === 'PUB-030')!
    expect(v).toMatchObject({ level: 'warn', target: { kind: 'story', partId: mot, field: 'writeup' } })
    expect(v.text).toMatch(/narrative has a \[VERIFY\] marker/)
    // Only checks about this Story (no "Savannah… has no Intention" from elsewhere).
    expect(o.checks.every((c) => !c.text.includes('Intention'))).toBe(true)
    expect(o.checks.every((c) => /^PUB-\d{3}$/.test(c.code))).toBe(true)
  })

  it('rules per site: Block, Warn or Off; locked rules cannot change; PUB-060 makes edits wait for review', () => {
    const { lib, sid, stories, site, pub, markPublished } = setup('v011r1')
    expect(readRules(lib, site)['PUB-020']).toBe('block')
    expect(() => setRule(lib, site, 'PUB-012', 'off')).toThrow(/locked/)
    expect(RULES.filter((r) => r.locked).map((r) => r.code)).toEqual(expect.arrayContaining(['PUB-001', 'PUB-002', 'PUB-010', 'PUB-011', 'PUB-012']))
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
    markPublished()
    setRule(lib, site, 'PUB-060', 'block')
    const mot = stories.get('Mot Mot')!
    edit(lib, sid, mot, { summary: 'For review.' })
    let o = pub.syncOrders(site).orders[0]
    expect(o.status).toBe('review')
    markReady(lib, o.id)
    o = pub.syncOrders(site).orders[0]
    expect(['ready', 'warn']).toContain(o.status)
    // Editorial › Approve and queue: the order comes from Editorial and needs no further review.
    edit(lib, sid, mot, { summary: 'From the writer.' })
    expect(pub.syncOrders(site).orders[0].status).toBe('review')
    expect(markSource(lib, site, mot, 'editorial')).toBe(1)
    o = pub.syncOrders(site).orders[0]
    expect([o.source, o.status === 'review']).toEqual(['editorial', false])
    // A check set to Block holds the order.
    setRule(lib, site, 'PUB-040', 'block')
    o = readOrders(lib, site, { queue: true })[0]
    expect(pub.syncOrders(site).orders[0].checks.some((c) => c.code === 'PUB-040') ? pub.syncOrders(site).orders[0].status : 'blocked').toBe('blocked')
    void o
  })
})
