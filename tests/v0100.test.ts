// 0.10.0: the Living Story Tree takes root (docs/Facets_0.10_Spec.md). Library format 8, the Story base layer, the
// General Perspective with the Story's own photo texts, needs, pins, stages, milestones, review prompts, identities
// for many photos and from a CSV, the editorial exchange 1.3 and the Web Content Standard 1.6. The last block walks
// the owner's whole workflow (spec §1) on his sample Collection "Birds of Trinidad and Tobago".
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { Library } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as ST from '../src/main/services/story'
import * as W from '../src/main/services/sites'
import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { Publisher } from '../src/main/services/publish/run'
import { prepare } from '../src/main/services/publish/delivery'
import { hasGps } from '../src/main/services/exif'
import { freshDir, stripFormat8 } from './helpers'
import { addSamplePhotos, buildBirdsCollection, readFolders, SAMPLE } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))

function newLib(name: string): { lib: Library; dir: string } {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return { lib, dir }
}
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value
const ser = (lib: Library, id: number) => S.readSeriesFull(lib, [id])[0]
const story = (lib: Library, sid: number, pid: number) => ser(lib, sid).parts.find((p) => p.id === pid)!
const OWNER = { version: '0.10.0', owner: { name: 'Wilmark', creator: 'Wilmark', copyright: '© Wilmark' }, library: 'Birds' }
const BASE: Omit<ER.RequestSpec, 'type' | 'fields'> = { brief: '', longEdge: 800, quality: 60, vocab: 'related', marked: false, sheets: false }

/** The sample library: photos and the Collection with its Stories (Mot Mot, Snowy Egret › Fishing / In flight, …). */
function birds(name: string) {
  const { lib, dir } = newLib(name)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  return { lib, dir, ids, sid, stories }
}

describe('Library format 8 (spec §4, §10)', () => {
  it('a 0.9.1 library upgrades: nothing lost; General made; stages set (Seed empty, Mature live, else Growing); briefs read as Points; old columns kept', () => {
    const { lib, dir, sid, stories } = birds('v0100up')
    const mot = stories.get('Mot Mot')!
    act(lib, (tx) => { S.updatePart(tx, lib, sid, mot, { summary: 'Motmots of Tobago.', writeup: '## The bird\n\nText.', brief: 'Say it is a forest bird.' }) })
    const empty = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Owls'))
    const before = ser(lib, sid)
    lib.close()
    const file = path.join(dir, 'v0100up.facetslib')
    const db = new Database(path.join(file, 'library.sqlite'))
    stripFormat8(db)
    db.prepare("UPDATE meta SET value = '7' WHERE key = 'schema_version'").run()
    db.close()
    const up = Library.open(file)
    libs.push(up)
    expect(up.schemaVersion).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(10)
    expect(fs.readdirSync(path.join(file, 'backups')).some((f) => f.includes('before-upgrade-v7-to-v10'))).toBe(true)
    const after = ser(up, sid)
    expect(after.parts.map((p) => [p.name, p.count, p.summary, p.writeup])).toEqual(before.parts.map((p) => [p.name, p.count, p.summary, p.writeup]))
    expect(up.db.prepare("SELECT key, name FROM perspectives").all()).toEqual([{ key: 'general', name: 'General' }])
    const m = after.parts.find((p) => p.id === mot)!
    expect([m.stage, m.brief, m.headline, m.texts, m.pins, m.needs]).toEqual(['growing', 'Say it is a forest bird.', '', {}, [], []])
    expect(after.parts.find((p) => p.id === empty)!.stage).toBe('seed')
    expect(after.stage).toBe('growing')
    // Old columns still filled (a rollback to 0.9.1 still reads them).
    expect(up.db.prepare('SELECT summary, writeup FROM series_parts WHERE id = ?').get(mot)).toEqual({ summary: 'Motmots of Tobago.', writeup: '## The bird\n\nText.' })
  })
})

describe('The Story base layer and the General Perspective (spec §4.1–4.3)', () => {
  it('intention, needs, stage, sources, own map position, headline; a new Story is a Seed until it has photos', () => {
    const { lib, sid, stories, ids } = birds('v0100base')
    const mot = stories.get('Mot Mot')!
    act(lib, (tx) => ST.updateStory(tx, lib, mot, { intention: 'This Story shows the motmot of Tobago.', stage: 'mature', sources: [{ text: 'eBird', url: 'https://ebird.org' }, { text: '', url: '' }], lat: 11.29, lon: -60.63, headline: 'The bird with a pendulum tail' }))
    const n1 = act(lib, (tx) => ST.addNeed(tx, lib, mot, 'A frame in flight', 'imagery'))
    act(lib, (tx) => ST.addNeed(tx, lib, mot, 'Its local name', 'context'))
    act(lib, (tx) => ST.updateNeed(tx, lib, n1, { met: true }))
    const m = story(lib, sid, mot)
    expect([m.intention, m.stage, m.sources, m.lat, m.lon, m.headline]).toEqual(['This Story shows the motmot of Tobago.', 'mature', [{ text: 'eBird', url: 'https://ebird.org' }], 11.29, -60.63, 'The bird with a pendulum tail'])
    expect(m.needs.map((n) => [n.text, n.kind, n.met])).toEqual([['A frame in flight', 'imagery', true], ['Its local name', 'context', false]])
    expect(() => act(lib, (tx) => ST.updateStory(tx, lib, mot, { lat: 11, lon: null }))).toThrow(/both/)
    const owls = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Owls'))
    expect(story(lib, sid, owls).stage).toBe('seed')
    act(lib, (tx) => S.addToPart(tx, lib, sid, owls, [ids.get('20131230-GZ3A1529')!]))
    expect(story(lib, sid, owls).stage).toBe('growing')
    // Undo works like everything else.
    lib.undo(); lib.undo()
    expect(story(lib, sid, mot).needs.find((n) => n.id === n1)!.met).toBe(true)
  })

  it("the Story's own photo texts: shown in the Story, the photo's own text elsewhere; empty removes them; only the Story's photos", () => {
    const { lib, sid, stories, ids } = birds('v0100texts')
    const mot = stories.get('Mot Mot')!
    const p1 = ids.get('20131230-GZ3A1529')!
    const outsider = ids.get('20120712-GZ3A0521')!
    const n = act(lib, (tx) => ST.setStoryPhotoTexts(tx, lib, mot, [{ photoId: p1, title: 'On the vine', caption: 'Perched on a vine.' }, { photoId: outsider, title: 'Not mine' }]))
    expect(n).toBe(1)
    expect(story(lib, sid, mot).texts).toEqual({ [p1]: { title: 'On the vine', caption: 'Perched on a vine.' } })
    expect(C.readPhotos(lib, [p1])[0].title).toBe('') // the photo's own text is untouched
    act(lib, (tx) => ST.setStoryPhotoTexts(tx, lib, mot, [{ photoId: p1, title: '', caption: '' }]))
    expect(story(lib, sid, mot).texts).toEqual({})
  })
})

describe('Pins (spec §3.2, D10, D11)', () => {
  it('a pin belongs to one Story; the same photo in two Stories is two pins; closing makes pinned photos Key and clears points and pins', () => {
    const { lib, sid, stories, ids } = birds('v0100pins')
    const egret = stories.get('Snowy Egret')!
    const fishing = stories.get('Fishing')!
    const f1 = story(lib, sid, fishing).members[0]
    expect(act(lib, (tx) => ST.setPins(tx, lib, fishing, [f1], true))).toBe(1)
    expect(act(lib, (tx) => ST.setPins(tx, lib, egret, [f1], true))).toBe(1) // the parent holds its children's photos
    expect(act(lib, (tx) => ST.setPins(tx, lib, fishing, [ids.get('20131230-GZ3A1529')!], true))).toBe(0) // not in the Story
    act(lib, (tx) => ST.setPinNote(tx, lib, fishing, f1, 'Best strike'))
    expect(story(lib, sid, fishing).pins).toEqual([{ photoId: f1, note: 'Best strike' }])
    expect(story(lib, sid, egret).pins).toEqual([{ photoId: f1, note: '' }])
    act(lib, (tx) => S.updatePart(tx, lib, sid, fishing, { brief: 'Mention the lagoon.' }))
    const r = act(lib, (tx) => ST.finishPinsAndPoints(tx, lib, [fishing], { makeKey: true, clear: true }))
    expect(r).toEqual({ keyed: 1, cleared: 2 })
    const fs1 = story(lib, sid, fishing)
    expect([fs1.pins, fs1.brief, fs1.keyPhotos]).toEqual([[], '', [f1]])
    expect(story(lib, sid, egret).pins).toHaveLength(1) // the other Story's pin stays
  })
})

describe('Identities for many photos and from a file (spec §3.3)', () => {
  it('add to all selected; "on 4 of 10"; remove from all; Identify every photo; CSV import adds, never removes, and reports', () => {
    const { lib, sid, stories, ids } = birds('v0100ids')
    const mot = stories.get('Mot Mot')!
    const motIds = story(lib, sid, mot).members
    act(lib, (tx) => ST.addIdentityToAll(tx, lib, motIds.slice(0, 4), { name: 'Trinidad Motmot', status: 'probable' }))
    expect(C.readPhotos(lib, motIds).filter((p) => p.identity.some((x) => x.name === 'Trinidad Motmot')).length).toBe(4)
    // Identify every photo: adds to the other 6 and upgrades probable to confirmed; the keyword is assigned too.
    const r = act(lib, (tx) => ST.identifyStory(tx, lib, mot, true, { name: 'Trinidad Motmot', status: 'confirmed', keyword: 'Birds > Motmots > Trinidad Motmot' }))
    expect(r).toEqual({ added: 6, already: 4, photos: 10 })
    const ph = C.readPhotos(lib, motIds)
    expect(ph.every((p) => p.identity.length === 1 && p.identity[0].status === 'confirmed' && p.identity[0].node !== null)).toBe(true)
    const kw = C.readNodes(lib).find((n) => n.label === 'Trinidad Motmot')!
    expect(ph.every((p) => p.nodes.includes(kw.id))).toBe(true)
    expect(act(lib, (tx) => ST.removeIdentityFromAll(tx, lib, motIds.slice(0, 2), 'trinidad motmot'))).toBe(2)
    // CSV: header, doubled dates and .jpg tolerated, bad status and unknown refs reported.
    const csv = 'ref,name,status,note,keyword\n20131229-20131229-GZ3A1417.jpg,Trinidad Motmot,confirmed,,\n20120712-GZ3A0521,Brown Pelican,,,Birds > Pelicans > Brown Pelican\n20120712-GZ3A0521,Laughing Gull,probable,in the corner,\nNOT-A-PHOTO,Gull,confirmed,,\n20120712-GZ3A0522,Gull,maybe,,\n'
    const rep = act(lib, (tx) => ST.importIdentitiesCsv(tx, lib, csv))
    expect(rep).toEqual({ rows: 5, added: 3, already: 0, notFound: ['NOT-A-PHOTO'], bad: ['Line 6: status "maybe" is not confirmed, probable or unknown'] })
    const pel = C.readPhotos(lib, [ids.get('20120712-GZ3A0521')!])[0]
    expect(pel.identity.map((x) => [x.name, x.status])).toEqual([['Brown Pelican', 'confirmed'], ['Laughing Gull', 'probable']])
    expect(() => act(lib, (tx) => ST.importIdentitiesCsv(tx, lib, 'file,species\na,b\n'))).toThrow(/header row/)
  })
})

describe('Milestones and review prompts (spec §4.8, §4.9)', () => {
  it('mark, compare with now, go back (one undoable step that never changes photos); public notes', () => {
    const { lib, sid, stories, ids } = birds('v0100ms')
    const mot = stories.get('Mot Mot')!
    act(lib, (tx) => S.updatePart(tx, lib, sid, mot, { writeup: 'First text.' }))
    const m1 = act(lib, (tx) => ST.makeMilestone(tx, lib, 'story', mot, { name: 'First', publicNote: 'Updated December 2026: first write-up' }))
    act(lib, (tx) => { S.updatePart(tx, lib, sid, mot, { writeup: 'Second text.' }); S.addToPart(tx, lib, sid, mot, [ids.get('20120712-GZ3A0521')!]); ST.updateStory(tx, lib, mot, { headline: 'New' }) })
    act(lib, (tx) => C.applyRowEdits(tx, [{ id: ids.get('20131230-GZ3A1529')!, field: 'title', value: 'Own title' }]))
    expect(ST.compareMilestone(lib, m1)).toEqual(['+1 photo', 'narrative changed', 'headline changed'])
    const changes = act(lib, (tx) => ST.goBackToMilestone(tx, lib, m1))
    expect(changes).toContain('narrative changed')
    const m = story(lib, sid, mot)
    expect([m.writeup, m.headline, m.members.length]).toEqual(['First text.', '', 10])
    expect(C.readPhotos(lib, [ids.get('20131230-GZ3A1529')!])[0].title).toBe('Own title') // photos' own data untouched
    lib.undo()
    expect(story(lib, sid, mot).writeup).toBe('Second text.')
    expect(ST.listMilestones(lib, 'story', mot).map((x) => [x.name, x.made])).toEqual([['First', 'manual']])
    expect(ST.updateNotes(lib, mot)).toEqual([{ date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), note: 'Updated December 2026: first write-up' }])
  })

  it('a child added, renamed, moved or removed (or its narrative accepted) marks the parent and the Collection; rewriting clears it', () => {
    const { lib, sid, stories } = birds('v0100rev')
    const egret = stories.get('Snowy Egret')!
    expect(ser(lib, sid).reviewChanges).toBe(0) // Stories made before any Scope was written are not "changes"
    act(lib, (tx) => { S.updatePart(tx, lib, sid, egret, { writeup: 'Egrets.' }); S.updateSeries(tx, lib, sid, { narrative: 'Birds.' }) })
    expect([story(lib, sid, egret).reviewChanges, ser(lib, sid).reviewChanges]).toEqual([0, 0])
    const kid = act(lib, (tx) => S.createPart(tx, lib, sid, egret, 'Roosting'))
    act(lib, (tx) => S.updatePart(tx, lib, sid, kid, { name: 'At the roost' }))
    expect(story(lib, sid, egret).reviewChanges).toBe(2)
    act(lib, (tx) => S.movePart(tx, lib, sid, kid, null))
    expect([story(lib, sid, egret).reviewChanges, ser(lib, sid).reviewChanges]).toEqual([3, 1])
    act(lib, (tx) => S.updatePart(tx, lib, sid, egret, { writeup: 'Egrets, rewritten.' }))
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { narrative: 'Birds, rewritten.' }))
    expect([story(lib, sid, egret).reviewChanges, ser(lib, sid).reviewChanges]).toEqual([0, 0])
    const c = ST.coverage(lib, sid)
    expect([c.stories, c.childStories, c.photos, c.pool, c.from, c.to]).toEqual([11, 2, 190, 0, '2012-07-12', expect.any(String)])
  })
})

describe('Editorial exchange 1.3 (spec §5, §6)', () => {
  it('a Story request: Perspective, textsFor, points, pins, intention, needs, approach notes, the Approach Guide; REQUEST.md in the 1.3 order', async () => {
    const { lib, dir, sid, stories } = birds('v0100req')
    const mot = stories.get('Mot Mot')!
    const m = story(lib, sid, mot)
    act(lib, (tx) => {
      ST.updateStory(tx, lib, mot, { intention: 'This Story shows the motmot of Tobago up close.', points: 'It is a forest bird.\nSay where its tail rackets come from.' })
      ST.setPins(tx, lib, mot, m.members.slice(0, 3), true)
      ST.setPinNote(tx, lib, mot, m.members[0], 'Best view of the crown')
      ST.addNeed(tx, lib, mot, 'A frame in flight')
    })
    const plan = ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story })
    expect([plan.textsFor, plan.pinned, plan.photos.length]).toEqual(['pinned', 3, 10])
    const w = await ER.writeRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story }, path.join(dir, 'Editorial'), { ...OWNER, style: { language: 'en-GB', tone: 'Plain', avoid: 'stunning', lengths: '', example: '', approach: { subject: 'Give the IOC name.', place: 'Not used here.' } } })
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    expect([rq.standard, rq.type, rq.textsFor, rq.perspective.key, rq.perspective.name]).toEqual(['1.3', 'story', 'pinned', 'general', 'General'])
    expect(rq.style.approach).toEqual({ subject: 'Give the IOC name.' }) // only the Primary Facets of what is written
    const st = rq.collection.stories.find((x: { target?: boolean }) => x.target)
    expect(st).toMatchObject({ name: 'Mot Mot', intention: 'This Story shows the motmot of Tobago up close.', stage: 'growing', points: 'It is a forest bird.\nSay where its tail rackets come from.', brief: '', needs: [{ text: 'A frame in flight', kind: 'imagery', met: false }] })
    expect(st.pins).toHaveLength(3)
    expect(st.pins[0]).toEqual({ ref: C.readPhotos(lib, [m.members[0]])[0].rawKey, note: 'Best view of the crown' })
    expect(rq.fields).toEqual(expect.arrayContaining(['story.headline', 'story.photos', 'story.needs', 'story.sources']))
    expect(rq.fields).not.toContain('photo.title')
    for (const f of ['Editorial_Exchange_Standard.md', 'Feature_Standard.md', 'Editorial_Approach_Guide.md']) expect(fs.existsSync(path.join(w.folder, 'standards', f))).toBe(true)
    const md = fs.readFileSync(path.join(w.folder, 'REQUEST.md'), 'utf8')
    const order = ['## 1. What is asked', '## 2. The Stories', '## 3. House style and approach', '## 4. How to work', '## 5. How to answer', '## 6. The checklist']
    expect(order.map((h) => md.indexOf(h)).every((x, i, a) => x > 0 && (i === 0 || x > a[i - 1]))).toBe(true)
    expect(md).toContain('Best view of the crown')
    expect(md).toContain('Give the IOC name.')
    expect(w.instruction).toBe(`Complete Facets editorial request ${w.requestId} in the folder ${w.requestId} of this folder. Start by reading ${w.requestId}\\REQUEST.md and follow the working protocol in ${w.requestId}\\standards\\Editorial_Exchange_Standard.md section 8.`)
    // Without pins every photo wants a text; an explicit choice wins.
    expect(ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: stories.get('Scarlet Ibis')!, fields: ER.DEFAULT_FIELDS.story }).textsFor).toBe('all')
    expect(ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story, textsFor: 'none' }).textsFor).toBe('none')
  })

  it('a scope request: the Collection (or a parent Story) is written; its children come with their cover and key photos only', async () => {
    const { lib, dir, sid, stories } = birds('v0100scope')
    const egret = stories.get('Snowy Egret')!
    const plan = ER.planRequest(lib, { ...BASE, type: 'scope', seriesId: sid, partId: egret, fields: ER.DEFAULT_FIELDS.scope })
    expect([plan.scopeTarget, plan.targets, plan.photos.length]).toEqual(['story', [egret], 3])
    const w = await ER.writeRequest(lib, { ...BASE, type: 'scope', seriesId: sid, fields: ER.DEFAULT_FIELDS.scope }, path.join(dir, 'E'), OWNER)
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    expect([rq.type, rq.collection.target, rq.collection.stories.every((x: { target?: boolean }) => x.target === false)]).toEqual(['scope', true, true])
    expect(() => ER.planRequest(lib, { ...BASE, type: 'scope', seriesId: sid, partId: stories.get('Mot Mot')!, fields: ER.DEFAULT_FIELDS.scope })).toThrow(/no child Stories/)
  })

  it('import: headline, the Story\'s photo texts (with "use as the photo\'s own"), needs and sources land where §6 says; Accept all leaves needs; undo restores', async () => {
    const { lib, dir, sid, stories, ids } = birds('v0100imp')
    const mot = stories.get('Mot Mot')!
    const m = story(lib, sid, mot)
    const [a, b2] = m.members
    act(lib, (tx) => C.applyRowEdits(tx, [{ id: b2, field: 'title', value: 'My own title' }]))
    const w = await ER.writeRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story }, path.join(dir, 'E'), OWNER)
    const ref = (id: number): string => C.readPhotos(lib, [id])[0].rawKey
    const resp = {
      format: 'facets-editorial-response/1', standard: '1.3', requestId: w.requestId, perspective: 'general', writer: { name: 'Claude', kind: 'ai' },
      stories: [{ collection: ser(lib, sid).publicId, story: `p${m.no}`, headline: 'The pendulum bird', summary: 'Motmots of Tobago.', writeup: '## The bird\n\nText.',
        photos: [{ ref: ref(a), title: 'On the Vine', caption: 'A motmot on a vine.' }, { ref: ref(b2), title: 'Tail Hanging' }, { ref: '20120712-GZ3A0521', title: 'Not here' }],
        needs: [{ text: 'A frame in flight', kind: 'imagery' }], sources: ['s1'] }],
      photos: [{ ref: ref(a), title: 'Own title not asked', alt: 'A motmot perched.' }],
      sources: [{ id: 's1', text: 'eBird', url: 'https://ebird.org' }]
    }
    const rep = EV.importResponse(lib, w.row, resp)
    expect(rep.ignored).toEqual(expect.arrayContaining([expect.stringContaining('20120712-GZ3A0521 is not in this Story'), expect.stringContaining('title was not asked for')]))
    const items = EV.readItems(lib, w.row)
    expect(items.map((i) => i.field).sort()).toEqual(['alt', 'headline', 'need', 'photoCaption', 'photoTitle', 'photoTitle', 'sources', 'summary', 'writeup'])
    expect(items.find((i) => i.field === 'photoTitle' && i.extra.photo === a)!.extra.useAsOwn).toBe(true)
    expect(items.find((i) => i.field === 'photoTitle' && i.extra.photo === b2)!.extra.useAsOwn).toBe(false)
    expect(() => EV.importResponse(lib, w.row, { ...resp, perspective: 'birders' })).toThrow(/Perspective "birders"/)
    const all = act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    expect(all).toEqual({ accepted: 8, skipped: 1 }) // the need waits for its own accept
    const s1 = story(lib, sid, mot)
    expect([s1.headline, s1.summary, s1.sources]).toEqual(['The pendulum bird', 'Motmots of Tobago.', [{ text: 'eBird', url: 'https://ebird.org' }]])
    expect(s1.texts[a]).toEqual({ title: 'On the Vine', caption: 'A motmot on a vine.' })
    expect(s1.texts[b2]).toEqual({ title: 'Tail Hanging', caption: '' })
    const [pa, pb] = C.readPhotos(lib, [a, b2])
    expect([pa.title, pa.caption, pa.alt, pb.title]).toEqual(['On the Vine', 'A motmot on a vine.', 'A motmot perched.', 'My own title']) // D9
    expect(EV.readRequests(lib).find((r) => r.id === w.row)!.status).toBe('answered')
    act(lib, (tx) => EV.undoImport(tx, lib, w.row))
    const s2 = story(lib, sid, mot)
    expect([s2.headline, s2.texts, C.readPhotos(lib, [a])[0].title]).toEqual(['', {}, ''])
    void ids
  })
})

describe('Web Content Standard 1.6 (spec §7)', () => {
  it('Stories carry headline, perspective, texts, sources, updates and their own position; Seed Stories never publish; nothing private is delivered', () => {
    const { lib, sid, stories } = birds('v0100pub')
    const sId = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
    act(lib, (tx) => W.tickSeries(tx, lib, sId, [sid], true))
    const mot = stories.get('Mot Mot')!
    const m = story(lib, sid, mot)
    act(lib, (tx) => {
      S.setStoryPublished(tx, lib, sid, [mot], true)
      ST.updateStory(tx, lib, mot, { headline: 'The pendulum bird', intention: 'SECRET-INTENTION', points: 'SECRET-POINTS', sources: [{ text: 'eBird', url: 'https://ebird.org' }], lat: 11.3, lon: -60.6 })
      ST.setPins(tx, lib, mot, [m.members[0]], true)
      ST.setPinNote(tx, lib, mot, m.members[0], 'SECRET-PIN')
      ST.addNeed(tx, lib, mot, 'SECRET-NEED')
      ST.setStoryPhotoTexts(tx, lib, mot, [{ photoId: m.members[1], title: 'Tail Hanging', caption: 'Its tail hangs straight down.' }])
      ST.makeMilestone(tx, lib, 'story', mot, { note: 'SECRET-MILESTONE-NOTE', publicNote: 'Updated December 2026' })
      S.updateSeries(tx, lib, sid, { origin: 'Started on a trip to Tobago.', wanted: 'SECRET-WANTED', coverPhotoId: m.members[0] })
    })
    const owls = act(lib, (tx) => { const o = S.createPart(tx, lib, sid, null, 'Owls'); S.setStoryPublished(tx, lib, sid, [o], true); return o })
    const site = W.readSites(lib).find((x) => x.id === sId)!
    const c = selectContent(lib, site)
    expect(c.blockedSeries.find((b) => b.storyId === owls)!.reason).toBe('It has no photos yet') // 0.10.3: held, the rest goes
    const r = buildRecords(lib, c, new Map())
    const col = r.series[0]
    const rec = col.parts.find((p) => p.name === 'Mot Mot')!
    const pid = (id: number): string => C.readPhotos(lib, [id])[0].publicId!
    expect(rec).toMatchObject({ headline: 'The pendulum bird', perspective: 'general', texts: { [pid(m.members[1])]: { title: 'Tail Hanging', caption: 'Its tail hangs straight down.' } }, sources: [{ text: 'eBird', url: 'https://ebird.org' }], updates: [{ note: 'Updated December 2026' }], position: { lat: 11.3, lon: -60.6 } })
    expect(col.parts.find((p) => p.name === 'Owls')).toBeUndefined()
    expect(col.origin).toBe('Started on a trip to Tobago.')
    const text = JSON.stringify(r)
    for (const secret of ['SECRET-INTENTION', 'SECRET-POINTS', 'SECRET-PIN', 'SECRET-NEED', 'SECRET-MILESTONE-NOTE', 'SECRET-WANTED', '"stage"', '"pins"', '"needs"', '"intention"']) expect(text).not.toContain(secret)
    void owls
  })
})

describe('Acceptance test material (spec §12)', () => {
  it('website/editorial/identities.csv (made from the eight editorials) imports into the Birds sample', () => {
    const { lib } = birds('v0100idcsv')
    const rep = lib.action('t', (tx) => ST.importIdentitiesCsv(tx, lib, fs.readFileSync(path.resolve(__dirname, '..', 'website', 'editorial', 'identities.csv'), 'utf8'))).value
    expect(rep.bad).toEqual([])
    expect(rep.notFound).toEqual([])
    expect(rep.added).toBeGreaterThanOrEqual(75)
    console.log(`identities.csv: ${rep.rows} rows, ${rep.added} added, not found: ${rep.notFound.join(', ')}`)
  })
})

describe('0.10.1: raw names left in text become Photo IDs at publish', () => {
  it('a narrative imported before its photo had a Photo ID still publishes with the Photo ID, and the Story tab reason says how to fix a missing ID', () => {
    const { lib, sid, stories } = birds('v01001')
    const sId = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
    const mot = stories.get('Mot Mot')!
    const m = story(lib, sid, mot)
    const raw = C.readPhotos(lib, [m.members[0]])[0]
    act(lib, (tx) => {
      W.tickSeries(tx, lib, sId, [sid], true)
      S.setStoryPublished(tx, lib, sid, [mot], true)
      S.updatePart(tx, lib, sid, mot, { writeup: `The *Motmot on a Vine* (${raw.rawKey}.jpg) shows the crown.` })
      ST.setStoryPhotoTexts(tx, lib, mot, [{ photoId: m.members[1], caption: `As in ${raw.rawKey}.` }])
      S.updateSeries(tx, lib, sid, { coverPhotoId: m.members[0] })
    })
    const site = W.readSites(lib).find((x) => x.id === sId)!
    const rec = buildRecords(lib, selectContent(lib, site), new Map()).series[0].parts.find((p) => p.name === 'Mot Mot')!
    expect(rec.writeup).toBe(`The *Motmot on a Vine* (${raw.publicId}) shows the crown.`)
    expect(JSON.stringify(rec)).not.toContain(raw.rawKey)
    // 0.10.2: every text field, not only the narrative (headline, the Story's photo titles, sources).
    act(lib, (tx) => {
      ST.updateStory(tx, lib, mot, { headline: `Seen in ${raw.rawKey}`, sources: [{ text: `Field notes for ${raw.rawKey}`, url: '' }] })
      ST.setStoryPhotoTexts(tx, lib, mot, [{ photoId: m.members[1], title: `Like ${raw.rawKey}` }])
    })
    const p1 = prepare(lib, site, null, new Map())
    expect(JSON.stringify(p1.records.series)).not.toContain(raw.rawKey)
    expect(p1.audit.problems).toEqual([])
    // A raw name of a photo with no Photo ID stays, and the check says which name and where.
    const other = C.readPhotos(lib, [stories.get('Scarlet Ibis') ? story(lib, sid, stories.get('Scarlet Ibis')!).members[0] : 0])[0]
    lib.db.prepare('UPDATE photos SET public_id = NULL WHERE id = ?').run(other.id)
    act(lib, (tx) => S.updatePart(tx, lib, sid, mot, { writeup: `Compare ${other.rawKey}.` }))
    const p2 = prepare(lib, site, null, new Map()) // 0.10.3: the name is taken out and logged; the publish goes
    expect(p2.audit.problems).toEqual([])
    expect(p2.records.series[0].parts.find((p) => p.name === 'Mot Mot')!.writeup).toBe('Compare.')
    expect(p2.content.notes.some((n) => n.kind === 'names' && n.text.includes(other.rawKey) && n.seriesId === sid)).toBe(true)
    // Without Photo IDs the Story is held back with a reason that says what to do.
    lib.db.prepare('UPDATE photos SET public_id = NULL WHERE id IN (' + m.members.join(',') + ')').run()
    const c = selectContent(lib, site)
    expect(c.blockedSeries.find((b) => b.storyId === mot)?.reason).toMatch(/has a Photo ID yet.*Assign Photo IDs/)
  })
})

describe("The owner's workflow end to end (spec §1, §12) on Birds of Trinidad and Tobago", () => {
  it('Stories › intention and points › pins › identities › request › AI answer in the folder › Answer ready › import, review, accept › close (Key, clear, milestone) › publish', async () => {
    const { lib, dir, sid, stories } = birds('v0100e2e')
    // The sample is what the owner sent: 11 Stories (Snowy Egret has Fishing and In flight), 190 photos.
    expect(readFolders(SAMPLE).length).toBe(10)
    const s0 = ser(lib, sid)
    expect([s0.parts.length, s0.members.length, s0.parts.filter((p) => p.parentId !== null).map((p) => p.name).sort()]).toEqual([12, 190, ['Fishing', 'In flight']])
    const mot = stories.get('Mot Mot')!
    const m = story(lib, sid, mot)
    // Step 2: what the Story is for, and the points.
    act(lib, (tx) => ST.updateStory(tx, lib, mot, { intention: 'This Story shows the motmot of Tobago, a forest bird visitors rarely see.', points: 'It lives in the forest of the Main Ridge.\nThe tail rackets are made by the bird itself.' }))
    // Step 3: pin three photos, one with a note.
    act(lib, (tx) => { ST.setPins(tx, lib, mot, m.members.slice(0, 3), true); ST.setPinNote(tx, lib, mot, m.members[0], 'The crown in good light') })
    // Step 4: identities, from a CSV made for the test and with Identify every photo.
    const rep = act(lib, (tx) => ST.importIdentitiesCsv(tx, lib, `ref,name,status,note,keyword\n${C.readPhotos(lib, m.members.slice(0, 2)).map((p) => `${p.rawKey},Trinidad Motmot,confirmed,,Birds > Motmots > Trinidad Motmot`).join('\n')}\n`))
    expect(rep.added).toBe(2)
    act(lib, (tx) => ST.identifyStory(tx, lib, mot, true, { name: 'Trinidad Motmot', status: 'confirmed' }))
    // Steps 5–6: the request folder.
    const plan = ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story })
    expect([plan.unconfirmed, plan.textsFor]).toEqual([0, 'pinned'])
    const root = path.join(dir, 'Facets Editorial')
    const w = await ER.writeRequest(lib, { ...BASE, longEdge: 1568, quality: 70, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story }, root, OWNER)
    expect(fs.readdirSync(path.join(w.folder, 'images')).filter((f) => f.endsWith('.jpg'))).toHaveLength(10)
    expect(fs.existsSync(`${w.folder}.zip`)).toBe(true)
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    const target = rq.collection.stories.find((x: { target?: boolean }) => x.target)
    expect(target.pins.map((x: { ref: string }) => x.ref)).toHaveLength(3)
    expect(rq.photos.every((p: { identity: { status: string }[] }) => p.identity[0]?.status === 'confirmed')).toBe(true)
    // Steps 7–8: the AI writes its answer in response/ (response.json last).
    const refs: string[] = target.members
    const answer = {
      format: 'facets-editorial-response/1', standard: '1.3', requestId: rq.requestId, perspective: 'general', writer: { name: 'Claude', kind: 'ai', model: 'claude-opus-5-5' },
      stories: [{ collection: rq.collection.id, story: target.id, headline: 'The motmot of the Main Ridge', summary: 'The Trinidad Motmot lives in the forest of the Main Ridge, Tobago.',
        writeup: '## A forest bird\n\nThe *Motmot on a Vine* (' + refs[0] + ') shows the crown.\n\n## The tail\n\nThe rackets form as the bird preens.',
        photos: target.pins.map((p: { ref: string }, i: number) => ({ ref: p.ref, title: `Motmot ${i + 1}`, caption: `A Trinidad Motmot, frame ${i + 1}.` })),
        needs: [{ text: 'A frame of the bird in flight', kind: 'imagery' }], sources: ['s1'] }],
      photos: refs.map((r) => ({ ref: r, alt: 'A Trinidad Motmot perched in the forest.' })),
      sources: [{ id: 's1', text: 'IOC World Bird List', url: 'https://www.worldbirdnames.org' }]
    }
    const respFile = path.join(w.folder, 'response', 'response.json')
    fs.writeFileSync(respFile, JSON.stringify(answer, null, 2))
    expect(EV.answersReady(lib)).toEqual([]) // just written: not yet stable
    const old = new Date(Date.now() - 5000)
    fs.utimesSync(respFile, old, old)
    expect(EV.answersReady(lib).map((x) => x.requestId)).toEqual([w.requestId])
    // Step 9: import, review, accept (the owner chooses before the last decision: Key on, clear on).
    const { resp, dir: rdir, notes } = EV.loadResponse(w.folder)
    const report = EV.importResponse(lib, w.row, resp, { dir: rdir, notes })
    expect([report.ignored, report.tooLong]).toEqual([[], []])
    expect(EV.setCloseOptions(lib, w.row, {})).toEqual({ makeKey: true, clear: true })
    act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    const need = EV.readItems(lib, w.row).find((i) => i.field === 'need')!
    act(lib, (tx) => EV.acceptItem(tx, lib, need.id))
    // Step 10: closed with the last decision: pinned photos are Key, points and pins cleared, a milestone made.
    expect(EV.readRequests(lib).find((r) => r.id === w.row)!.status).toBe('closed')
    const done = story(lib, sid, mot)
    expect([done.pins, done.brief, done.keyPhotos.length, done.headline, done.needs.map((n) => n.text)]).toEqual([[], '', 3, 'The motmot of the Main Ridge', ['A frame of the bird in flight']])
    expect(Object.keys(done.texts)).toHaveLength(3)
    expect(ST.listMilestones(lib, 'story', mot).map((x) => [x.made, x.requestId])).toEqual([['request', w.requestId]])
    // Step 11: publish (Save to folder, as the owner does when testing): the delivery carries the new texts.
    const sId = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
    act(lib, (tx) => { W.tickSeries(tx, lib, sId, [sid], true); S.setStoryPublished(tx, lib, sid, [mot], true); S.updateSeries(tx, lib, sid, { coverPhotoId: done.members[0] }) })
    const pub = new Publisher({ lib: () => lib, keys: { get: () => undefined }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.10.0', readGps: hasGps, sleep: async () => {}, pollMs: 0 } as never)
    const out = await pub.saveToFolder(sId, path.join(dir, 'delivery'), 'First editorial test')
    const series = JSON.parse(fs.readFileSync(path.join(out.folder, 'series.json'), 'utf8'))
    const all = JSON.stringify(series)
    const rec = (series.series ?? series)[0].parts.find((p: { name: string }) => p.name === 'Mot Mot')
    expect(rec).toMatchObject({ headline: 'The motmot of the Main Ridge', perspective: 'general', sources: [{ text: 'IOC World Bird List', url: 'https://www.worldbirdnames.org' }] })
    expect(Object.keys(rec.texts)).toHaveLength(3)
    expect(rec.key).toHaveLength(3)
    // The writer cited a photo by its raw name; the site gets its Photo ID instead (privacy check passed).
    expect(rec.writeup).toContain(`(${C.readPhotos(lib, [m.members[0]])[0].publicId})`)
    expect(all).not.toMatch(/\d{8}-GZ3A\d{4}/)
    expect(fs.readdirSync(path.join(out.folder, 'images')).length).toBeGreaterThan(0)
    for (const secret of ['Main Ridge.\\nThe tail', 'The crown in good light', '"pins"', '"intention"']) expect(all).not.toContain(secret)
    // A milestone of each Story delivered.
    expect(ST.listMilestones(lib, 'story', mot).map((x) => x.made)).toEqual(['publish', 'request'])
  }, 180000)
})
