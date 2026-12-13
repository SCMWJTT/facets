// 0.15 (docs/Facets_0.15_Spec.md): Map Group, Story Icon, Story Bar, Map Inset → Map Group, Make the map set, the
// Comparison Pair, IO Standard 0.4, Editorial Exchange 1.5.
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as IO from '../src/main/services/imageobjects'
import * as OS from '../src/main/services/objectsites'
import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { ioCsvToResponse } from '../src/main/services/editorial/io'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { buildIORecords } from '../src/main/services/publish/io'
import { ioProblems, mapGroupPhotos, optSet } from '../src/shared/io-types'
import { freshDir } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value
const example = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../docs/io/v0.4.example.json'), 'utf8'))

function setup(name: string) {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const iosite = act(lib, (tx) => W.createSite(tx, lib, 'IO site', { config: { url: 'https://io.cynmark.app', repo: 'SCMWJTT/io', imageStore: 'repository', imageObjects: true } as never }))
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(sid)
  act(lib, (tx) => W.tickSeries(tx, lib, iosite, [sid], true))
  const egret = stories.get('Snowy Egret')!
  const full = () => S.readSeriesFull(lib, [sid])[0]
  const photosOf = (part: number) => full().parts.find((p) => p.id === part)!.members
  const kids = full().parts.filter((p) => p.parentId === egret)
  const site = () => W.readSites(lib).find((x) => x.id === iosite)!
  const recs = () => buildRecords(lib, selectContent(lib, site()), new Map()).imageObjects ?? []
  const checks = () => buildIORecords(lib, selectContent(lib, site()), buildRecords(lib, selectContent(lib, site()), new Map()) as never).checks
  return { dir, lib, sid, stories, egret, kids, photosOf, iosite, site, recs, checks, full }
}

/** Give the Map Group words, mark all Ready and Publish on the site. */
function ready(lib: Library, ids: number[], site: number) {
  act(lib, (tx) => { for (const id of ids) { IO.setIOStatus(tx, lib, id, 'ready'); OS.setChoice(tx, lib, 'io', [id], site, 'publish') } })
}
function words(lib: Library, mg: number) {
  const io = IO.readImageObject(lib, mg)!
  act(lib, (tx) => IO.updateIO(tx, lib, mg, { data: {
    items: [{ ...io.items[0], title: 'Snowy Egret', description: 'A white heron.' }],
    groups: io.groups!.map((g, i) => ({ ...g, representative: { ...g.representative, title: `Group ${i + 1}`, description: 'Words.' } }))
  } }))
}

describe('0.15 A, D: Map Group and Make the map set', () => {
  it('Make the map set on Snowy Egret: a Map Group with its two child Stories, a Story Icon and a Story Bar, linked, Draft; Undo removes all three', () => {
    const { lib, egret, kids } = setup('v015a1')
    expect(kids.map((k) => k.name).sort()).toEqual(['Fishing', 'In flight'])
    const r = lib.action('Make the map set', (tx) => IO.makeMapSet(tx, lib, egret))
    const all = IO.readImageObjects(lib)
    const mg = all.find((o) => o.id === r.value.mapGroup)!
    const bar = all.find((o) => o.id === r.value.bar)!
    const icon = all.find((o) => o.id === r.value.icon)!
    expect([mg.type, icon.type, bar.type]).toEqual(['map-group', 'story-icon', 'story-bar'])
    expect([mg.status, icon.status, bar.status]).toEqual(['draft', 'draft', 'draft'])
    expect(mg.groups!.map((g) => g.representative.title)).toEqual(kids.map((k) => k.name))
    expect(mg.links).toEqual({ storyBar: bar.id })
    expect(bar.links).toEqual({ mapGroup: mg.id })
    expect([icon.slot, bar.slot, mg.atlas]).toEqual(['atlas', 'atlas', true])
    // A photo once per Map Group; the Cover is the Story's cover.
    const ph = mapGroupPhotos(mg)
    expect(new Set(ph).size).toBe(ph.length)
    lib.undo()
    expect(IO.readImageObjects(lib)).toHaveLength(0)
    lib.redo()
    expect(IO.readImageObjects(lib)).toHaveLength(3)
  })

  it('quick fill by visit and by place; a photo used twice is dropped; missing words are listed', () => {
    const { lib, sid, egret } = setup('v015a2')
    const owner = { kind: 'story' as const, seriesId: sid, partId: egret }
    const byVisit = IO.fillMapGroup(lib, owner, 'visit')
    expect(byVisit.cover).not.toBeNull()
    for (const g of byVisit.groups) expect(g.members.length).toBeGreaterThan(0)
    const byPlace = IO.fillMapGroup(lib, { kind: 'collection', seriesId: sid }, 'place')
    expect(byPlace.groups.length).toBeGreaterThan(0)
    const mg = act(lib, (tx) => IO.createIO(tx, lib, { type: 'map-group', ownerKind: 'story', seriesId: sid, partId: egret }))
    const c = IO.readImageObject(lib, mg.id)!.items[0].photo
    const other = byVisit.groups[0]
    // The Cover's photo again as a Representative is dropped by cleanData.
    act(lib, (tx) => IO.updateIO(tx, lib, mg.id, { data: { groups: [{ representative: { photo: c }, members: [] }, other] } }))
    const io = IO.readImageObject(lib, mg.id)!
    expect(io.groups).toHaveLength(1)
    expect(ioProblems(io)).toEqual(expect.arrayContaining(['The Cover needs a title and a description', 'Group 1 needs a title and a description']))
  })
})

describe('0.15 F: export (IO Standard 0.4)', () => {
  const strip = (o: Record<string, unknown>) => {
    const { id, revision, owner, destination, items, subgroups, storyBarId, mapGroupId, anchor, placement, ...rest } = o
    void id; void revision; void owner; void destination; void storyBarId; void mapGroupId
    const it = (x: Record<string, unknown>) => { const { photoId, crop, ...r } = x; void photoId; void crop; return r }
    return { ...rest, slot: (placement as { slot: string }).slot, ...(anchor ? { anchor } : {}), items: ((items as Record<string, unknown>[]) ?? []).map(it), ...(subgroups ? { subgroups: (subgroups as { representative: Record<string, unknown>; members: Record<string, unknown>[] }[]).map((g) => ({ representative: it(g.representative), members: g.members.map(it) })) } : {}) }
  }
  it('the map set and a Comparison Pair match io/v0.4.example.json field for field (ids, photos and crops aside); links point inside the delivery', () => {
    const { lib, sid, egret, kids, photosOf, iosite, recs } = setup('v015f1')
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [egret, ...kids.map((k) => k.id)], iosite, 'publish'))
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [egret, ...kids.map((k) => k.id)], true))
    const set = act(lib, (tx) => IO.makeMapSet(tx, lib, egret))
    const ex = (t: string) => example.objects.find((o: { type: string }) => o.type === t)
    const exMG = ex('map-group')
    const mg = IO.readImageObject(lib, set.mapGroup)!
    act(lib, (tx) => IO.updateIO(tx, lib, set.mapGroup, { data: {
      items: [{ ...mg.items[0], title: exMG.items[0].title, description: exMG.items[0].description }],
      groups: exMG.subgroups.map((g: { representative: { title: string; description: string }; members: { caption?: string }[] }, i: number) => ({
        representative: { ...mg.groups![i].representative, title: g.representative.title, description: g.representative.description },
        members: mg.groups![i].members.slice(0, g.members.length).map((m, j) => ({ ...m, ...(g.members[j].caption ? { caption: g.members[j].caption } : {}) }))
      }))
    } }))
    act(lib, (tx) => IO.updateIO(tx, lib, set.icon, { data: { showCount: true } }))
    act(lib, (tx) => IO.updateIO(tx, lib, set.bar, { data: { text: ex('story-bar').text } }))
    const inset = act(lib, (tx) => IO.createIO(tx, lib, { type: 'map-inset', ownerKind: 'story', seriesId: sid, partId: egret, slot: 'end' }))
    act(lib, (tx) => IO.updateIO(tx, lib, inset.id, { data: { text: { headline: 'Where they were seen' }, links: { mapGroup: set.mapGroup } } }))
    const own = photosOf(egret)
    const pair = act(lib, (tx) => IO.createIO(tx, lib, { type: 'comparison-pair', ownerKind: 'story', seriesId: sid, partId: egret, slot: 'end', photos: [own[0], own[1]] }))
    const exP = ex('comparison-pair')
    act(lib, (tx) => IO.updateIO(tx, lib, pair.id, { data: { items: [{ photo: own[0], title: 'Fishing', crop: [0.1, 0.1, 0.8, 0.8] }, { photo: own[1], title: 'In flight', caption: exP.items[1].caption }], text: exP.text } }))
    ready(lib, [set.mapGroup, set.icon, set.bar, inset.id, pair.id], iosite)
    const R = recs()
    const by = (t: string) => R.find((r) => r.type === t)! as unknown as Record<string, unknown>
    expect(strip(by('map-group'))).toEqual(strip(exMG))
    expect(strip(by('story-icon'))).toEqual(strip(ex('story-icon')))
    expect(strip(by('story-bar'))).toEqual(strip(ex('story-bar')))
    expect(strip(by('comparison-pair'))).toEqual(strip(exP))
    expect(by('map-group').storyBarId).toBe(by('story-bar').id)
    expect(by('story-bar').mapGroupId).toBe(by('map-group').id)
    expect(by('map-inset').mapGroupId).toBe(by('map-group').id)
    expect(by('story-icon').destination).toEqual({ kind: 'story', collectionId: expect.stringMatching(/^SER-/), storyId: expect.stringMatching(/^p\d+$/) })
    expect((by('story-icon').items as { crop?: unknown }[])[0]).toBeDefined()
  })

  it('PUB-077 when the linked Image Object does not go (the bar falls back to its own thumbnails); PUB-076 for a photo with no position; PUB-078 for a slider with different shapes', () => {
    const { lib, sid, egret, kids, photosOf, iosite, recs, checks } = setup('v015f2')
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [egret, ...kids.map((k) => k.id)], iosite, 'publish'))
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [egret, ...kids.map((k) => k.id)], true))
    const set = act(lib, (tx) => IO.makeMapSet(tx, lib, egret))
    words(lib, set.mapGroup)
    act(lib, (tx) => IO.updateIO(tx, lib, set.bar, { data: { text: { headline: 'Snowy Egret' } } }))
    ready(lib, [set.mapGroup, set.bar], iosite)
    act(lib, (tx) => OS.setChoice(tx, lib, 'io', [set.bar], iosite, 'remove'))
    const mgRec = recs().find((r) => r.type === 'map-group')!
    expect(mgRec.storyBarId).toBeUndefined()
    expect(checks().get(mgRec.id)!.map((c) => c.code)).toContain('PUB-077')
    // The bar goes, its Map Group does not: thumbnails instead of the link.
    act(lib, (tx) => { OS.setChoice(tx, lib, 'io', [set.bar], iosite, 'publish'); OS.setChoice(tx, lib, 'io', [set.mapGroup], iosite, 'remove') })
    const bar = recs().find((r) => r.type === 'story-bar')!
    expect(bar.mapGroupId).toBeUndefined()
    expect(bar.thumbnailPhotoIds!.length).toBeGreaterThan(2)
    expect(checks().get(bar.id)!.map((c) => c.code)).toContain('PUB-077')
    // PUB-076: a Member without a position.
    act(lib, (tx) => OS.setChoice(tx, lib, 'io', [set.mapGroup], iosite, 'publish'))
    const m = IO.readImageObject(lib, set.mapGroup)!.groups![0].members[0].photo
    lib.db.prepare('UPDATE photos SET lat = NULL, lon = NULL, location_state = ? WHERE id = ?').run('unknown', m)
    const mg2 = recs().find((r) => r.type === 'map-group')!
    expect(mg2.subgroups![0].members.length).toBeGreaterThan(0) // still in the list
    expect(checks().get(mg2.id)!.map((c) => c.code)).toContain('PUB-076')
    // PUB-078.
    const own = photosOf(egret)
    const pair = act(lib, (tx) => IO.createIO(tx, lib, { type: 'comparison-pair', ownerKind: 'story', seriesId: sid, partId: egret, photos: [own[0], own[1]] }))
    act(lib, (tx) => IO.updateIO(tx, lib, pair.id, { data: { items: [{ photo: own[0], title: 'A', crop: [0, 0, 1, 1] }, { photo: own[1], title: 'B', crop: [0, 0, 1, 0.4] }], text: { caption: 'Two.' }, options: optSet({}, 'view', 'slider') } }))
    ready(lib, [pair.id], iosite)
    const pr = recs().find((r) => r.type === 'comparison-pair')!
    expect(pr.view).toBe('slider')
    expect(checks().get(pr.id)!.map((c) => c.code)).toContain('PUB-078')
    // Labels are required.
    expect(ioProblems({ ...IO.readImageObject(lib, pair.id)!, items: [{ photo: own[0] }, { photo: own[1], title: 'B' }] })).toContain('Photo 1 needs a label')
  })
})

describe('0.15 E: words through the editorial loop (Editorial Exchange 1.5)', () => {
  const BASE = { brief: '', longEdge: 800, quality: 60, vocab: 'related' as const, marked: false, sheets: false }
  const OWNER = { version: '0.15.0', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'T' }
  it('a Collection request carries the Map Group (one image per group, place names) and the Story Bar; the answer goes into the Cover and Representatives', async () => {
    const { dir, lib, sid, egret } = setup('v015e1')
    const set = act(lib, (tx) => IO.makeMapSet(tx, lib, egret))
    const w = await ER.writeRequest(lib, { ...BASE, type: 'collection', seriesId: sid, fields: ER.DEFAULT_FIELDS.collection }, path.join(dir, 'E'), OWNER)
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    expect(rq.standard).toBe('1.5')
    expect(rq.fields).toContain('io.map')
    const mgId = IO.readImageObject(lib, set.mapGroup)!.ioId
    const M = rq.imageObjects.find((o: { id: string }) => o.id === mgId)
    expect(M.wants).toEqual(['map.description']) // titles start as the Story names; only the missing words are asked
    expect(M.map.groups).toHaveLength(2)
    expect(fs.existsSync(path.join(w.folder, M.map.groups[0].image))).toBe(true)
    expect(fs.existsSync(path.join(w.folder, M.map.cover.image))).toBe(true)
    expect(JSON.stringify(M.map)).not.toMatch(/lat|lon/)
    const B = rq.imageObjects.find((o: { type: string }) => o.type === 'story-bar')
    expect(B.wants).toEqual(['text.summary', 'items.alt']) // the headline is already the Story's name
    expect(B.mapGroup).toBe(mgId)
    expect(rq.imageObjects.some((o: { type: string }) => o.type === 'story-icon')).toBe(false)
    expect(fs.existsSync(path.join(w.folder, 'standards', 'IO_Standard_0.4.md'))).toBe(true)
    // The answer (CSV form too).
    const csv = ioCsvToResponse([
      { id: mgId, ref: '', n: '0', field: 'map.title', value: 'Snowy Egret' },
      { id: mgId, ref: '', n: '0', field: 'map.description', value: 'A white heron of the Caroni.' },
      { id: mgId, ref: '', n: '1', field: 'map.title', value: 'Fishing' },
      { id: mgId, ref: '', n: '1', field: 'map.description', value: 'Stalking the shallows.' },
      { id: mgId, ref: '', n: '2', field: 'map.description', value: 'Lifting off.' }
    ])
    expect(csv[0].map!.groups).toHaveLength(2)
    EV.importResponse(lib, w.row, { format: 'facets-editorial-response/1', standard: '1.5', requestId: w.requestId, perspective: 'general', imageObjects: csv } as never)
    const mine = EV.readItems(lib, w.row).filter((i) => i.objKind === 'io')
    expect(mine.map((i) => i.field).sort()).toEqual(['io.map.description', 'io.map.description', 'io.map.description']) // titles were not asked for
    act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    const io = IO.readImageObject(lib, set.mapGroup)!
    expect([io.items[0].title, io.items[0].description, io.groups![0].representative.description, io.groups![1].representative.description]).toEqual(['Snowy Egret', 'A white heron of the Caroni.', 'Stalking the shallows.', 'Lifting off.'])
  })
})
