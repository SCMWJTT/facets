// 0.9.0-a (Build 1): Collections and Stories. Library format 7, Story identity, the publishing rule (only published
// Stories publish), covers, Feature Stories with roles and stored articles, the editorial exchange 1.2 and the Web
// Content Standard 1.5 records. Spec: docs/Facets_0.9_Spec.md (every [test] of sections 3–7).
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import Database from 'better-sqlite3'
import { Library, readV7Report } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as G from '../src/main/services/groups'
import * as Fe from '../src/main/services/features'
import * as A from '../src/main/services/articles'
import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { buildRecords, buildRedirects, selectContent } from '../src/main/services/publish/build'
import { deliveryFiles, prepare } from '../src/main/services/publish/delivery'
import { freshDir, stripFormat7 } from './helpers'
import { oldWords, sourceFiles } from './words'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))

function newLib(name: string): { lib: Library; dir: string } {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return { lib, dir }
}

/** Real JPEG files on disk, as photos with Photo IDs. */
async function addPhotos(lib: Library, dir: string, n: number, prefix: string): Promise<number[]> {
  fs.mkdirSync(path.join(dir, 'pics'), { recursive: true })
  const st = lib.db.prepare(`INSERT INTO photos (raw_key, public_id, title, alt, caption, captured, file_path, imported_at, modified_at, lat, lon, location_state, width, height) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const f = path.join(dir, 'pics', `${prefix}${i}.jpg`)
    if (!fs.existsSync(f)) await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 40 + i * 20, g: 90, b: 140 } } }).jpeg().toFile(f)
    const cap = new Date(Date.UTC(2016, 2, 1, 9, i)).toISOString().slice(0, 19)
    out.push(Number(st.run(`20160301-${prefix}${String(i).padStart(4, '0')}`, `${prefix.slice(0, 4).toUpperCase().padEnd(4, 'X')}-${String(i + 1).padStart(5, '0')}`, `T${i}`, `alt ${i}`, `Caption ${i}.`, cap, f, cap, cap, 10.6 + i / 100, -61.4, 'known', 900, 600).lastInsertRowid))
  }
  return out
}

const tree = (lib: Library, k: string): number => C.readTrees(lib).find((t) => t.key === k)!.id
const ser = (lib: Library, id: number) => S.readSeriesFull(lib, [id])[0]
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value
const node = (lib: Library, k: string, labels: string[]): number => act(lib, (tx) => C.findOrCreatePath(tx, lib, tree(lib, k), labels)!)
function site(lib: Library) {
  const id = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo' } as never }))
  return W.readSites(lib).find((x) => x.id === id)!
}
const pub = (lib: Library, id: number): string => C.readPhotos(lib, [id])[0].publicId!

describe('Library format 7 (spec §3.4, §5.3)', () => {
  it('a 0.8 library upgrades: published Parts become published Stories; a Story is made for loose photos; covers fixed and reported; key photos and Feature tags kept', async () => {
    const { lib, dir } = newLib('v090up')
    const ids = await addPhotos(lib, dir, 8, 'up')
    const birds = node(lib, 'subject', ['Birds'])
    const st = site(lib)
    // A: published, with a Part (key photo, chosen cover outside any Part) and two loose photos.
    const a = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Caroni', primaryNodeId: birds, photoIds: ids.slice(0, 4) }))
    const pa = act(lib, (tx) => { const p = S.createPart(tx, lib, a, null, 'Scarlet Ibis'); S.addToPart(tx, lib, a, p, [ids[0], ids[1]]); return p })
    lib.db.prepare('UPDATE series_part_members SET is_key = 1 WHERE part_id = ? AND photo_id = ?').run(pa, ids[1])
    lib.db.prepare('UPDATE series_parts SET cover_photo_id = NULL WHERE id = ?').run(pa)
    lib.db.prepare('UPDATE series SET cover_photo_id = ?, privacy = ? WHERE id = ?').run(ids[3], 'public', a)
    // B: published, no Parts at all. C: not published, with a Part.
    const b = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Nariva', primaryNodeId: birds, photoIds: [ids[4], ids[5]] }))
    const c = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Draft', primaryNodeId: birds, photoIds: [ids[6]] }))
    const pc = act(lib, (tx) => { const p = S.createPart(tx, lib, c, null, 'Sketch'); S.addToPart(tx, lib, c, p, [ids[6]]); return p })
    lib.db.prepare("UPDATE series SET privacy = 'public'").run()
    act(lib, (tx) => W.tickSeries(tx, lib, st.id, [a, b], true))
    // Feature tags: one with photos mostly in B (one photo elsewhere), one in no Collection.
    const f1 = act(lib, (tx) => Fe.createFeature(tx, lib, 'Wetland birds'))
    act(lib, (tx) => Fe.tagFeature(tx, lib, f1, [ids[4], ids[5], ids[0]], true))
    const f2 = act(lib, (tx) => Fe.createFeature(tx, lib, 'Loose ends'))
    act(lib, (tx) => Fe.tagFeature(tx, lib, f2, [ids[7]], true))
    const file = lib.dir
    lib.close()
    const db = new Database(path.join(file, 'library.sqlite'))
    stripFormat7(db)
    db.prepare("UPDATE meta SET value = '6' WHERE key = 'schema_version'").run()
    db.close()
    const up = Library.open(file)
    libs.push(up)
    expect(up.schemaVersion).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(8)
    expect(fs.readdirSync(path.join(file, 'backups')).some((f) => f.includes('before-upgrade-v6-to-v8'))).toBe(true)
    const A1 = ser(up, a)
    const ibis = A1.parts.find((p) => p.id === pa)!
    expect([ibis.published, ibis.slug, ibis.keyPhotos, ibis.coverPhotoId]).toEqual([true, 'scarlet-ibis', [ids[1]], ids[0]])
    const made = A1.parts.find((p) => p.name === 'Caroni')!
    expect([made.published, made.members]).toEqual([true, [ids[2], ids[3]]])
    expect(A1.coverPhotoId).toBe(ids[3]) // the old cover is in the new Story, so it stays
    const B1 = ser(up, b)
    // B had no Parts: its Story holds both photos; the Feature tag became a Feature Story there (unpublished).
    expect(B1.parts.find((p) => p.name === 'Nariva')!.members).toEqual([ids[4], ids[5]])
    const fs1 = B1.parts.find((p) => p.kind === 'feature')!
    expect([fs1.name, fs1.slug, fs1.published, fs1.members]).toEqual(['Wetland birds', 'wetland-birds', false, [ids[4], ids[5]]])
    expect(ser(up, c).parts.find((p) => p.id === pc)!.published).toBe(false)
    const rep = readV7Report(up)!
    expect(rep.storiesMade.map((x) => x.story).sort()).toEqual(['Caroni', 'Nariva'])
    expect(rep.features.find((f) => f.slug === 'wetland-birds')!.listed).toEqual([pub(up, ids[0])])
    expect(rep.features.find((f) => f.slug === 'loose-ends')!.collection).toBeNull()
    // The tag table stays, read only.
    expect(up.db.prepare('SELECT COUNT(*) AS n FROM photo_features').get()).toEqual({ n: 4 })
    // The next publish sends the same photos as before (A's four, B's two).
    const s1 = W.readSites(up)[0]
    expect(selectContent(up, s1).photos.map((p) => p.id).sort((x, y) => x - y)).toEqual(ids.slice(0, 6))
  }, 60000)

  it('a Collection cover outside every Story moves to the first photo of the first published Story, and is reported', async () => {
    const { lib, dir } = newLib('v090cover')
    const ids = await addPhotos(lib, dir, 3, 'cv')
    const birds = node(lib, 'subject', ['Birds'])
    const st = site(lib)
    const a = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Covers', primaryNodeId: birds, photoIds: ids }))
    act(lib, (tx) => { const p = S.createPart(tx, lib, a, null, 'One'); S.addToPart(tx, lib, a, p, [ids[1], ids[2]]); S.updateSeries(tx, lib, a, { privacy: 'public' }); W.tickSeries(tx, lib, st.id, [a], true) })
    lib.db.prepare('UPDATE series SET cover_photo_id = ? WHERE id = ?').run(ids[0], a)
    // ids[0] is loose: the migration makes a Story for it, so the cover is now in a Story and stays.
    const file = lib.dir
    lib.close()
    const db = new Database(path.join(file, 'library.sqlite'))
    stripFormat7(db)
    db.prepare('DELETE FROM series_members WHERE photo_id = ?').run(ids[0]) // the cover is no longer a member at all
    db.prepare("UPDATE meta SET value = '6' WHERE key = 'schema_version'").run()
    db.close()
    const up = Library.open(file)
    libs.push(up)
    expect(ser(up, a).coverPhotoId).toBe(ids[1])
    expect(readV7Report(up)!.coversChanged).toEqual([{ collection: ser(up, a).publicId, title: 'Covers' }])
    expect(selectContent(up, W.readSites(up)[0]).notes.some((n) => n.kind === 'migration' && n.text.includes('Covers'))).toBe(true)
  })
})

describe('Story identity (spec §4)', () => {
  it('own Facets from any Facet; nothing copied from the parent; the parent is only offered; at most two Secondary', async () => {
    const { lib, dir } = newLib('v090facets')
    const ids = await addPhotos(lib, dir, 3, 'fa')
    const place = node(lib, 'place', ["Queen's Park Savannah"])
    const zoos = node(lib, 'subject', ['Zoos'])
    const birds = node(lib, 'subject', ['Birds'])
    const feeding = node(lib, 'activity', ['Feeding animals'])
    const heritage = node(lib, 'theme', ['Heritage'])
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Savannah', primaryNodeId: place, photoIds: ids }))
    const [zoo, b] = act(lib, (tx) => { const z = S.createPart(tx, lib, sid, null, 'The Zoo'); return [z, S.createPart(tx, lib, sid, z, 'Birds')] })
    // A new Story starts empty; its Primary may be from any Facet (no tie to the Collection's).
    expect(ser(lib, sid).parts.find((p) => p.id === b)!.primaryNodeId).toBeNull()
    act(lib, (tx) => { S.updatePart(tx, lib, sid, zoo, { primaryNodeId: zoos }); S.updatePart(tx, lib, sid, b, { primaryNodeId: birds }); S.setStorySecondary(tx, lib, sid, b, place, true); S.setStorySecondary(tx, lib, sid, b, heritage, true) })
    expect(() => act(lib, (tx) => S.setStorySecondary(tx, lib, sid, b, feeding, true))).toThrow(/at most two/)
    expect(() => act(lib, (tx) => S.setStorySecondary(tx, lib, sid, b, birds, true))).toThrow(/already the Primary/)
    // Changing the parent's (or the Collection's) Primary changes no Story. [test]
    act(lib, (tx) => { S.updatePart(tx, lib, sid, zoo, { primaryNodeId: feeding }); S.updateSeries(tx, lib, sid, { primaryNodeId: heritage }) })
    const bb = ser(lib, sid).parts.find((p) => p.id === b)!
    expect([bb.primaryNodeId, bb.secondary]).toEqual([birds, [place, heritage]])
    // The parent's Facets are offered: one click copies them, once.
    const c = act(lib, (tx) => S.createPart(tx, lib, sid, zoo, 'Feeding time'))
    expect(act(lib, (tx) => S.takeParentFacets(tx, lib, sid, c))).toBe(1)
    expect(ser(lib, sid).parts.find((p) => p.id === c)!.primaryNodeId).toBe(feeding)
    act(lib, (tx) => S.updatePart(tx, lib, sid, zoo, { primaryNodeId: zoos }))
    expect(ser(lib, sid).parts.find((p) => p.id === c)!.primaryNodeId).toBe(feeding)
  })

  it('the slug follows the name until the Story has been live; then a change is kept for redirects', async () => {
    const { lib, dir } = newLib('v090slug')
    const ids = await addPhotos(lib, dir, 2, 'sl')
    const birds = node(lib, 'subject', ['Birds'])
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Slugs', primaryNodeId: birds, photoIds: ids }))
    const p = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'First visit'))
    const q = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'First visit'))
    expect(ser(lib, sid).parts.map((x) => x.slug).sort()).toEqual(['first-visit', 'first-visit-2']) // unique among siblings
    act(lib, (tx) => S.updatePart(tx, lib, sid, p, { name: 'Dry season' }))
    expect(ser(lib, sid).parts.find((x) => x.id === p)!.slug).toBe('dry-season')
    lib.db.prepare('UPDATE series_parts SET slug_frozen = 1 WHERE id = ?').run(p)
    act(lib, (tx) => S.updatePart(tx, lib, sid, p, { name: 'The dry season' }))
    expect(ser(lib, sid).parts.find((x) => x.id === p)!.slug).toBe('dry-season') // frozen
    act(lib, (tx) => S.updatePart(tx, lib, sid, p, { slug: 'dry-season-2016' }))
    expect(lib.db.prepare("SELECT old_name, new_name FROM name_history WHERE kind = 'story_slug' AND row_id = ?").all(p)).toEqual([{ old_name: 'dry-season', new_name: 'dry-season-2016' }])
    void q
  })

  it('publishing a Story needs its Collection published (ticked for a website)', async () => {
    const { lib, dir } = newLib('v090pubneeds')
    const ids = await addPhotos(lib, dir, 2, 'pn')
    const birds = node(lib, 'subject', ['Birds'])
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Needs', primaryNodeId: birds, photoIds: ids }))
    const p = act(lib, (tx) => S.storyFromPhotos(tx, lib, sid, ids, 'All'))
    expect(() => act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [p], true))).toThrow(/Publish the Collection first/)
    const st = site(lib)
    act(lib, (tx) => { S.updateSeries(tx, lib, sid, { privacy: 'public' }); W.tickSeries(tx, lib, st.id, [sid], true) })
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [p], true))
    expect(ser(lib, sid).parts[0].published).toBe(true)
  })

  it('Make a Story from a keyword sets its Primary Facet; from a Working group takes the photos already in the Collection', async () => {
    const { lib, dir } = newLib('v090make')
    const ids = await addPhotos(lib, dir, 5, 'mk')
    const birds = node(lib, 'subject', ['Birds'])
    const herons = node(lib, 'subject', ['Birds', 'Herons'])
    act(lib, (tx) => { C.assignNode(tx, lib, [ids[0], ids[1]], herons); C.assignNode(tx, lib, [ids[2]], birds) })
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Make', primaryNodeId: birds, photoIds: ids.slice(0, 4) }))
    // A keyword finds its photos, also those under it.
    const kb = act(lib, (tx) => S.storyFromKeyword(tx, lib, sid, birds))
    const s1 = ser(lib, sid).parts.find((p) => p.id === kb)!
    expect([s1.name, s1.primaryNodeId, s1.members]).toEqual(['Birds', birds, [ids[0], ids[1], ids[2]]])
    const g = act(lib, (tx) => G.createGroup(tx, lib, 'Pick', [ids[3], ids[4]]))
    const kg = act(lib, (tx) => S.storyFromGroup(tx, lib, sid, g))
    expect(ser(lib, sid).parts.find((p) => p.id === kg)!.members).toEqual([ids[3]]) // ids[4] is not in the Collection
  })
})

describe('Only published Stories publish (spec §3.1, D1, D2)', () => {
  async function setup(name: string) {
    const { lib, dir } = newLib(name)
    const ids = await addPhotos(lib, dir, 6, name.slice(-4))
    const birds = node(lib, 'subject', ['Birds'])
    const herons = node(lib, 'subject', ['Birds', 'Herons'])
    const caroni = node(lib, 'place', ['Caroni Swamp'])
    act(lib, (tx) => C.assignNode(tx, lib, ids, birds))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Caroni birds', primaryNodeId: birds, photoIds: ids }))
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { privacy: 'public' }))
    const st = site(lib)
    act(lib, (tx) => W.tickSeries(tx, lib, st.id, [sid], true))
    const [p1, p2, p3] = act(lib, (tx) => {
      const a = S.storyFromPhotos(tx, lib, sid, [ids[0], ids[1]], 'Herons')
      const b = S.storyFromPhotos(tx, lib, sid, [ids[2]], 'At dusk', a)
      const c = S.storyFromPhotos(tx, lib, sid, [ids[3]], 'Unfinished')
      S.updatePart(tx, lib, sid, a, { primaryNodeId: herons })
      S.setStorySecondary(tx, lib, sid, a, caroni, true)
      S.setStoryPublished(tx, lib, sid, [a, b], true)
      S.updateSeries(tx, lib, sid, { coverPhotoId: ids[0] })
      return [a, b, c]
    })
    return { lib, dir, ids, sid, site: W.readSites(lib)[0], p1, p2, p3, birds, herons, caroni }
  }

  it('photos in no Story and in unpublished Stories never publish; Publish warns', async () => {
    const f = await setup('v090rule')
    const c = selectContent(f.lib, f.site)
    expect(c.photos.map((p) => p.id)).toEqual([f.ids[0], f.ids[1], f.ids[2]])
    const loose = c.notes.find((n) => n.kind === 'notinstory')!
    expect(loose.text).toBe('Caroni birds: 2 photos are in the Collection pool (not in a Story) and will not publish')
    expect(loose.photos).toEqual([f.ids[4], f.ids[5]])
    // The sub-Story publishes only while the Story above it does.
    f.lib.action('t', (tx) => S.setStoryPublished(tx, f.lib, f.sid, [f.p1], false))
    const c2 = selectContent(f.lib, f.site)
    expect(c2.photos).toEqual([])
    expect(c2.notes.some((n) => n.kind === 'parent')).toBe(true)
    f.lib.undo()
    // A Story without a Primary Facet publishes, with a warning (D2).
    expect(c.notes.find((n) => n.kind === 'noprimary')!.text).toBe('Caroni birds › Herons › At dusk has no Primary Facet: it publishes but appears in no Album')
  })

  it('covers: the Collection cover must be a delivered photo, and every published Story needs its own (D1)', async () => {
    const f = await setup('v090covr')
    f.lib.action('t', (tx) => S.updateSeries(tx, f.lib, f.sid, { coverPhotoId: f.ids[4] })) // loose photo
    expect(selectContent(f.lib, f.site).blockedSeries[0].reason).toMatch(/cover must be a photo in one of its published Stories/)
    f.lib.undo()
    f.lib.db.prepare('UPDATE series_parts SET cover_photo_id = NULL WHERE id = ?').run(f.p2)
    const c = selectContent(f.lib, f.site)
    expect(c.blockedSeries.find((b) => b.storyId === f.p2)!.reason).toMatch(/no cover/)
    expect(c.photos.map((p) => p.id)).toEqual([f.ids[0], f.ids[1]])
    // A private cover is not valid either.
    f.lib.db.prepare('UPDATE series_parts SET cover_photo_id = ? WHERE id IN (?, ?)').run(f.ids[2], f.p1, f.p2)
    f.lib.db.prepare("UPDATE photos SET privacy = 'private' WHERE id = ?").run(f.ids[2])
    expect(selectContent(f.lib, f.site).blockedSeries.find((b) => b.storyId === f.p1)!.reason).toMatch(/cover cannot be published/)
  })

  it('standard 1.5 records: Stories with slug, path, own Facets, cover; no "p0"; Albums list their Stories; /collections/ addresses and redirects', async () => {
    const f = await setup('v090recs')
    const r = buildRecords(f.lib, selectContent(f.lib, f.site), new Map())
    const col = r.series[0]
    expect([col.label.startsWith('COL-'), col.address, col.members.length, col.cover]).toEqual([true, '/collections/caroni-birds/', 3, pub(f.lib, f.ids[0])])
    expect(col.parts.map((p) => p.id)).not.toContain('p0')
    const her = col.parts[0]
    const nodePub = (id: number): string => C.readNodes(f.lib).find((n) => n.id === id)!.publicId
    expect(her).toMatchObject({ name: 'Herons', slug: 'herons', path: ['caroni-birds', 'herons'], primary: nodePub(f.herons), secondary: [nodePub(f.caroni)], published: true, kind: 'story', cover: pub(f.lib, f.ids[0]), representative: pub(f.lib, f.ids[0]) })
    expect(col.parts[1]).toMatchObject({ name: 'At dusk', parent: her.id, path: ['caroni-birds', 'herons', 'at-dusk'], primary: null })
    // Atlas: a Story's position is its cover's.
    expect(her.position).toEqual(r.photos.find((p) => p.id === pub(f.lib, f.ids[0]))!.position && { lat: r.photos.find((p) => p.id === pub(f.lib, f.ids[0]))!.position!.lat, lon: r.photos.find((p) => p.id === pub(f.lib, f.ids[0]))!.position!.lon })
    // Albums gain Stories (Primary and Secondary).
    const nh = r.facets.nodes.find((n) => n.id === nodePub(f.herons))!
    expect(nh.stories).toEqual([{ collection: col.id, story: her.id, role: 'primary' }])
    expect(r.facets.nodes.find((n) => n.id === nodePub(f.caroni))!.stories).toEqual([{ collection: col.id, story: her.id, role: 'secondary' }])
    expect(r.facets.nodes.find((n) => n.id === nodePub(f.birds))!.storyCount).toBe(1) // counted with sub-Albums
    // Redirects: from /series/ and from earlier slugs.
    f.lib.db.prepare('UPDATE series_parts SET slug_frozen = 1 WHERE id = ?').run(f.p1)
    f.lib.action('t', (tx) => S.updatePart(tx, f.lib, f.sid, f.p1, { slug: 'egrets-and-herons' }))
    const r2 = buildRecords(f.lib, selectContent(f.lib, f.site), new Map())
    expect(buildRedirects(r2)).toEqual([
      { from: '/collections/caroni-birds/herons/', to: '/collections/caroni-birds/egrets-and-herons/' },
      { from: '/series/caroni-birds/', to: '/collections/caroni-birds/' }
    ])
    // 1.4 field names stay.
    expect(Object.keys(r2.series[0])).toEqual(expect.arrayContaining(['parts', 'members', 'cover', 'slug', 'previousSlugs']))
    expect(Object.keys(r2.series[0].parts[0])).toEqual(expect.arrayContaining(['no', 'label', 'notes', 'representative', 'members', 'count', 'key']))
  })
})

describe('Feature Stories (spec §5)', () => {
  it('roles belong to their Feature Story only; photos from elsewhere join the Collection; the article is checked, stored and delivered', async () => {
    const { lib, dir } = newLib('v090feat')
    const ids = await addPhotos(lib, dir, 5, 'ft')
    const birds = node(lib, 'subject', ['Birds'])
    act(lib, (tx) => C.assignNode(tx, lib, ids, birds))
    const a = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Wetlands', primaryNodeId: birds, photoIds: ids.slice(0, 3) }))
    const other = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Elsewhere', primaryNodeId: birds, photoIds: [ids[3], ids[4]] }))
    act(lib, (tx) => { S.updateSeries(tx, lib, a, { privacy: 'public' }) })
    const st = site(lib)
    act(lib, (tx) => W.tickSeries(tx, lib, st.id, [a], true))
    const [ord, fea] = act(lib, (tx) => {
      const o = S.storyFromPhotos(tx, lib, a, [ids[0], ids[1]], 'Ibis')
      const f = S.storyFromPhotos(tx, lib, a, [ids[1], ids[2], ids[3]], 'Wetlands of Trinidad') // ids[3] comes from another Collection (D6)
      S.updatePart(tx, lib, a, f, { kind: 'feature' })
      S.setPhotoRole(tx, lib, a, f, [ids[2]], 'cover')
      S.setPhotoRole(tx, lib, a, f, [ids[1]], 'key')
      S.setFeatureNote(tx, lib, a, f, ids[3], 'The old sluice gate')
      S.setStoryPublished(tx, lib, a, [o, f], true)
      return [o, f]
    })
    const A1 = ser(lib, a)
    expect(A1.members).toContain(ids[3]) // added to this Collection; still in the other one too
    expect(ser(lib, other).members).toContain(ids[3])
    const F = A1.parts.find((p) => p.id === fea)!
    const O = A1.parts.find((p) => p.id === ord)!
    expect([F.cover, F.keyPhotos, F.featureNotes]).toEqual([ids[2], [ids[1]], { [ids[3]]: 'The old sluice gate' }])
    expect([O.keyPhotos, O.featureNotes]).toEqual([[], {}]) // the same photo has no role in the ordinary Story [test]
    // Records: roles only on the Feature Story, and in features.json.
    let r = buildRecords(lib, selectContent(lib, W.readSites(lib)[0]), new Map())
    const recF = r.series[0].parts.find((p) => p.name === 'Wetlands of Trinidad')!
    expect(recF.roles).toEqual({ [pub(lib, ids[1])]: 'key', [pub(lib, ids[2])]: 'cover', [pub(lib, ids[3])]: 'supporting' })
    expect(r.series[0].parts.find((p) => p.name === 'Ibis')!.roles).toBeUndefined()
    expect(r.features[0]).toMatchObject({ slug: 'wetlands-of-trinidad', package: false, published: true })
    // An article written with refs (raw names) and one photo not in the Story: checked on store.
    const pkg = path.join(dir, 'pkg', 'wetlands-of-trinidad')
    fs.mkdirSync(path.join(pkg, 'illustrations'), { recursive: true })
    const ref = (i: number): string => C.readPhotos(lib, [ids[i]])[0].rawKey
    fs.writeFileSync(path.join(pkg, 'index.md'), `---\ntitle: Wetlands of Trinidad\ncover: ${ref(2)}\nstatus: draft\n---\nLead paragraph about mangroves and mudflats.\n\n{{photo ${ref(1)} wide}}\n\n{{photos ${ref(0)} ${ref(3)}}}\n\n{{diagram zones.svg "Zones"}}\n\nAbout 12,000 birds [VERIFY: count].\n`)
    fs.writeFileSync(path.join(pkg, 'briefs.md'), '## B1\n')
    let art = A.storeArticle(lib, fea, pkg, 'ER-0003')
    expect(art.problems).toEqual([
      `photo not in the Feature Story: ${ref(0)}`,
      'file referred to but not in the package: zones.svg',
      'the text still has a [VERIFY] marker'
    ])
    const md = fs.readFileSync(path.join(art.folder, 'index.md'), 'utf8')
    expect(md).toContain(`cover: ${pub(lib, ids[2])}`) // refs become Photo IDs: raw names never leave
    expect(md).toContain(`{{photo ${pub(lib, ids[1])} wide}}`)
    expect(selectContent(lib, W.readSites(lib)[0]).blockedSeries.find((b) => b.storyId === fea)!.reason).toMatch(/Feature article has problems/)
    // Fixed package: stored again (the previous version kept), delivered under features/<slug>/.
    fs.writeFileSync(path.join(pkg, 'index.md'), `---\ntitle: Wetlands of Trinidad\ncover: ${ref(2)}\n---\nLead.\n\n{{photo ${ref(1)} wide}}\n\n{{diagram zones.svg "Zones"}}\n`)
    fs.writeFileSync(path.join(pkg, 'illustrations', 'zones.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><text>Zones</text></svg>')
    art = A.storeArticle(lib, fea, pkg)
    expect(art.problems).toEqual([])
    expect(fs.existsSync(path.join(lib.dir, 'features', 'wetlands-of-trinidad.prev', 'index.md'))).toBe(true)
    const p = prepare(lib, W.readSites(lib)[0], null, new Map())
    expect(p.audit.passed).toBe(true)
    r = p.records
    expect(r.features[0].package).toBe(true)
    const files = deliveryFiles(p, { appVersion: '0.9.0-a', note: '', createdAt: 'x' }, new Map()).files.map((x) => x.path)
    expect(files).toEqual(expect.arrayContaining(['features/wetlands-of-trinidad/index.md', 'features/wetlands-of-trinidad/illustrations/zones.svg', 'redirects.json']))
    expect(files).not.toContain('features/wetlands-of-trinidad/briefs.md') // never published
  }, 60000)
})

describe('Editorial exchange 1.2 (spec §6)', () => {
  async function setup(name: string) {
    const { lib, dir } = newLib(name)
    const ids = await addPhotos(lib, dir, 4, name.slice(-4))
    const birds = node(lib, 'subject', ['Birds'])
    const herons = node(lib, 'subject', ['Birds', 'Herons'])
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Caroni', primaryNodeId: birds, photoIds: ids }))
    const [p1, f1] = act(lib, (tx) => {
      const a = S.storyFromPhotos(tx, lib, sid, [ids[0], ids[1]], 'Herons')
      S.updatePart(tx, lib, sid, a, { primaryNodeId: herons, summary: 'Grey herons fish here.', writeup: 'Text.' })
      const f = S.storyFromPhotos(tx, lib, sid, [ids[2], ids[3]], 'Mangroves')
      S.updatePart(tx, lib, sid, f, { kind: 'feature' })
      S.setPhotoRole(tx, lib, sid, f, [ids[3]], 'key')
      S.setFeatureNote(tx, lib, sid, f, ids[2], 'Low tide')
      return [a, f]
    })
    return { lib, dir, ids, sid, p1, f1, birds, herons }
  }
  const base = { brief: '', longEdge: 800, quality: 60, vocab: 'related' as const, marked: false, sheets: false }
  const style = { language: 'en-GB', tone: 'Plain', avoid: 'stunning', lengths: '', example: 'We walked in at dawn.' }

  it('a collection request asks for everything; a story request carries its own Facets; old types are accepted; style and roles go with it', async () => {
    const f = await setup('v090req')
    const plan = ER.planRequest(f.lib, { ...base, type: 'collection', seriesId: f.sid, fields: ER.DEFAULT_FIELDS.collection })
    expect([plan.type, plan.targets.length, plan.features]).toEqual(['collection', 2, [f.f1]])
    // Album intros: the Facets of the Collection and its Stories that have no intro yet.
    expect(plan.nodes.map((n) => n.label).sort()).toEqual(['Birds', 'Herons'])
    expect(ER.planRequest(f.lib, { ...base, type: 'series', seriesId: f.sid, fields: ['series.summary', 'part.writeup'] })).toMatchObject({ type: 'collection', fields: ['collection.summary', 'story.writeup'] })
    expect(ER.planRequest(f.lib, { ...base, type: 'feature', seriesId: f.sid, partId: f.f1, fields: ['feature'] })).toMatchObject({ type: 'story', features: [f.f1] })
    const w = await ER.writeRequest(f.lib, { ...base, type: 'collection', seriesId: f.sid, fields: ER.DEFAULT_FIELDS.collection }, path.join(f.dir, 'Editorial'), { version: '0.9.0-a', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'T', style })
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    expect([rq.standard, rq.type]).toEqual(['1.3', 'collection'])
    expect(rq.style).toMatchObject({ language: 'en-GB', tone: 'Plain', avoid: 'stunning', example: 'We walked in at dawn.' })
    const nodePub = (id: number): string => C.readNodes(f.lib).find((n) => n.id === id)!.publicId
    const her = rq.collection.stories.find((x: { name: string }) => x.name === 'Herons')
    expect([her.primary, her.target, rq.collection.primary]).toEqual([nodePub(f.herons), true, nodePub(f.birds)]) // the Story's own Facets, not its parent's
    const man = rq.collection.stories.find((x: { name: string }) => x.name === 'Mangroves')
    const ref = (i: number): string => C.readPhotos(f.lib, [f.ids[i]])[0].rawKey
    expect([man.kind, man.roles, man.featureNotes]).toEqual(['feature', { [ref(2)]: 'cover', [ref(3)]: 'key' }, { [ref(2)]: 'Low tide' }])
    expect(rq.features).toHaveLength(1)
    expect(rq.features[0]).toMatchObject({ slug: 'mangroves', story: man.id, key: [ref(3)], cover: ref(2) })
    expect(rq.photos.find((p: { ref: string }) => p.ref === ref(2)).collections[0].featureNotes).toEqual({ [man.id]: 'Low tide' })
    expect(fs.existsSync(path.join(w.folder, 'standards', 'Feature_Standard.md'))).toBe(true)
    expect(fs.readFileSync(path.join(w.folder, 'REQUEST.md'), 'utf8')).toContain('We walked in at dawn.')
  }, 60000)

  it('"Answer ready" when the response folder holds an answer; 1.2 response names are imported, with the Feature package stored', async () => {
    const f = await setup('v090ans')
    const w = await ER.writeRequest(f.lib, { ...base, type: 'collection', seriesId: f.sid, fields: ER.DEFAULT_FIELDS.collection }, path.join(f.dir, 'Editorial'), { version: '0.9.0-a', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'T', style })
    expect(EV.answersReady(f.lib)).toEqual([])
    const resp = path.join(w.folder, 'response')
    fs.writeFileSync(path.join(resp, 'response.json'), '{ "format": "facets-editorial-res') // still being written
    expect(EV.answersReady(f.lib)).toEqual([])
    const S1 = ser(f.lib, f.sid)
    const her = S1.parts.find((p) => p.id === f.p1)!
    const man = S1.parts.find((p) => p.id === f.f1)!
    fs.writeFileSync(path.join(resp, 'response.json'), JSON.stringify({
      format: 'facets-editorial-response/1', standard: '1.2', requestId: w.requestId, writer: { name: 'Claude', kind: 'ai' },
      collection: { id: S1.publicId, summary: 'Birds of the Caroni Swamp.' },
      stories: [{ collection: S1.publicId, story: `p${her.no}`, writeup: '## Herons\n\nNew text.' }, { collection: S1.publicId, story: `p${man.no}`, summary: 'Mangrove zones.' }]
    }))
    fs.mkdirSync(path.join(resp, 'feature', 'mangroves'), { recursive: true })
    fs.writeFileSync(path.join(resp, 'feature', 'mangroves', 'index.md'), `---\ntitle: Mangroves\ncover: ${C.readPhotos(f.lib, [f.ids[2]])[0].rawKey}\n---\nLead.\n`)
    // 1.3: ready only once response.json has not changed for 3 seconds.
    expect(EV.answersReady(f.lib)).toEqual([])
    const old = new Date(Date.now() - 5000)
    fs.utimesSync(path.join(resp, 'response.json'), old, old)
    expect(EV.answersReady(f.lib)).toEqual([{ row: w.row, requestId: w.requestId, file: path.join(resp, 'response.json') }])
    // Editorial state while requested, then to review.
    expect(EV.editorialState(f.lib, f.sid).stories[f.p1]).toBe('requested')
    const { resp: r, dir, notes } = EV.loadResponse(w.folder)
    const rep = EV.importResponse(f.lib, w.row, r, { dir, notes })
    expect(rep.ignored).toEqual([])
    expect(rep.features).toEqual(['Mangroves: 1 words'])
    expect(A.readArticle(f.lib, f.f1)!.requestId).toBe(w.requestId)
    const items = EV.readItems(f.lib, w.row)
    expect(items.map((i) => `${i.objKind}.${i.field}`).sort()).toEqual(['part.summary', 'part.writeup', 'series.summary'])
    expect(EV.answersReady(f.lib)).toEqual([]) // answered: no longer "ready"
    const stt = EV.editorialState(f.lib, f.sid)
    expect([stt.collection, stt.stories[f.p1], stt.stories[f.f1]]).toEqual(['review', 'review', 'review'])
  }, 60000)

  it('editorial state is derived: needs text, requested, to review, done', async () => {
    const f = await setup('v090state')
    const s0 = EV.editorialState(f.lib, f.sid)
    expect([s0.collection, s0.stories[f.p1], s0.stories[f.f1]]).toEqual(['needs', 'done', 'needs'])
  })
})

describe('Words (spec §3.5)', () => {
  it('no visible "Series" or "Part" in the interface or in messages from the main process', () => {
    const files = [...sourceFiles(path.resolve(__dirname, '../src/renderer/src')), path.resolve(__dirname, '../src/main/api.ts'), ...sourceFiles(path.resolve(__dirname, '../src/main/services'))]
    // The one-time upgrade note explains the change of words on purpose ("Series are now Collections").
    const found = oldWords(files).filter((x) => !/\bare now\b/.test(x.text))
    expect(found).toEqual([])
  })
})
