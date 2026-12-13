// 0.12: Image Objects (docs/Facets_0.12_IO_Build_1.md, docs/IO_Standard_0.1.md): storage with Undo, the queue
// (Ready → Publish, edit → Update, Draft keeps the site's version, delete → Remove, held → Blocked), the merge
// invariants with IOs, and the manifest of a delivery saved to a folder.
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as IO from '../src/main/services/imageobjects'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { emptyPlan, mergeRecords, planAll, publishedFrom } from '../src/main/services/publish/merge'
import { savePublished } from '../src/main/services/publish/published'
import { Publisher } from '../src/main/services/publish/run'
import { ioProblems, paragraphs, quoteOf, IO_TYPES } from '../src/shared/io-types'
import { freshDir } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

function setup(name: string, io = true) {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const site = act(lib, (tx) => W.createSite(tx, lib, 'IO test', { config: { url: 'https://iotest.cynmark.app', repo: 'SCMWJTT/iotest', imageStore: 'repository', imageObjects: io } as never }))
  lib.saveSettings({ newObjectSites: 'allowed' }) // 0.14: new Image Objects start on the sites their Collection is allowed on
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(sid)
  act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
  const pub = new Publisher({ lib: () => lib, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.12.0', readGps: async () => false })
  const siteOf = () => W.readSites(lib).find((x) => x.id === site)!
  const markPublished = (pid = 'P-0001') => {
    const st = pub.syncOrders(site)
    savePublished(lib, site, st.fresh, pid, new Map())
    lib.db.prepare("UPDATE series_sites SET state = 'published' WHERE site_id = ?").run(site)
    return pub.syncOrders(site)
  }
  const mot = stories.get('Mot Mot')!
  const motPhotos = S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.members
  return { dir, lib, sid, stories, site, pub, siteOf, markPublished, mot, motPhotos }
}

const ioOrders = <T extends { itemKey: string }>(q: T[]): T[] => q.filter((o) => o.itemKey.startsWith('io:'))

describe('Image Objects: storage', () => {
  it('creates with sensible defaults, edits, marks Ready (revision +1), duplicates, deletes; Undo restores each step', () => {
    const { lib, sid, mot, motPhotos } = setup('v012s1')
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'story-card', ownerKind: 'collection', seriesId: sid }))
    let o = IO.readImageObject(lib, a.id)!
    expect(o.ioId).toMatch(/^IO-[0-9a-f-]{36}$/)
    expect(o.status).toBe('draft')
    expect(o.destination?.kind).toBe('story')
    expect(o.text.headline).toBeTruthy()
    expect(o.items.length).toBe(1)
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    o = IO.readImageObject(lib, b.id)!
    expect(o.slot).toBe('lead')
    expect(o.destination).toEqual({ kind: 'story', seriesId: sid, partId: mot })
    act(lib, (tx) => IO.updateIO(tx, lib, b.id, { data: { items: [{ photo: motPhotos[0], crop: [0.1, 0.1, 2, 0.5], keep: [0.2, 0.2, 0.3, 0.3] }] } }))
    o = IO.readImageObject(lib, b.id)!
    expect(o.items[0].crop).toEqual([0, 0.1, 1, 0.5]) // kept inside the photo
    act(lib, (tx) => IO.setIOStatus(tx, lib, b.id, 'ready'))
    expect(IO.readImageObject(lib, b.id)!.revision).toBe(1)
    lib.undo()
    expect(IO.readImageObject(lib, b.id)!.status).toBe('draft')
    expect(IO.readImageObject(lib, b.id)!.revision).toBe(0)
    const c = act(lib, (tx) => IO.duplicateIO(tx, lib, b.id))
    expect(c.ioId).not.toBe(o.ioId)
    act(lib, (tx) => IO.deleteIO(tx, [b.id]))
    expect(IO.readImageObject(lib, b.id)).toBeNull()
    lib.undo()
    expect(IO.readImageObject(lib, b.id)!.ioId).toBe(o.ioId)
  })

  it('refuses owners a type cannot have; lists what is missing', () => {
    const { lib, sid } = setup('v012s2')
    expect(() => act(lib, (tx) => IO.createIO(tx, lib, { type: 'inset-image', ownerKind: 'collection', seriesId: sid }))).toThrow()
    expect(ioProblems({ type: 'photo-sequence', items: [{ photo: 1 }], text: {}, slot: 'end', anchor: null })).toContain('Choose at least 2 photos')
    expect(ioProblems({ type: 'inset-image', items: [{ photo: 1 }], text: {}, slot: 'body', anchor: null })).toEqual(['Caption is empty', 'Choose the paragraph it goes next to'])
    expect(IO_TYPES.length).toBe(12) // 0.15: four more
  })

  it('paragraphs and quotes: headings count, fences are skipped, 60 characters of plain text', () => {
    const md = '# Title\n\nFirst **bold** paragraph with a [link](https://x.y) in it and more words to pass sixty characters.\n\n```\ncode\n\nmore\n```\n\nLast one.'
    const ps = paragraphs(md)
    expect(ps.length).toBe(3)
    expect(quoteOf(ps[1])).toBe('First bold paragraph with a link in it and more words to pas')
  })
})

describe('Image Objects: the queue and the delivery', () => {
  it('a site without "Send Image Objects" gets nothing new', () => {
    const { lib, sid, site, pub } = setup('v012q0', false)
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-grid', ownerKind: 'collection', seriesId: sid }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'ready'))
    const st = pub.syncOrders(site)
    expect(st.fresh.imageObjects).toBeUndefined()
    expect(ioOrders(st.orders).length).toBe(0)
  })

  it('Ready → Publish; edit → Update; Draft keeps the site version; delete → Remove; Undo takes orders back', () => {
    const { lib, sid, site, pub, markPublished, mot, motPhotos } = setup('v012q1')
    markPublished()
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'full-width', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    expect(ioOrders(pub.syncOrders(site).orders).length).toBe(0) // Draft: nothing
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'ready'))
    let q = ioOrders(pub.syncOrders(site).orders)
    expect(q.map((o) => o.action)).toEqual(['publish'])
    expect(q[0].status).toBe('ready')
    lib.undo()
    expect(ioOrders(pub.syncOrders(site).orders).length).toBe(0)
    lib.redo()
    const st = markPublished('P-0002')
    expect(st.pub.imageObjects.size).toBe(1)
    const rec = [...st.pub.imageObjects.values()][0]
    expect(rec.owner).toMatchObject({ kind: 'story', collectionId: expect.stringMatching(/^SER-/), storyId: expect.stringMatching(/^p\d+$/) })
    expect(rec.items![0].photoId).toMatch(/^[A-Z0-9]{4}-\d{5,}$/)
    expect(ioOrders(st.orders).length).toBe(0)
    // Edit the crop: an Update.
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { items: [{ photo: motPhotos[0], crop: [0, 0.2, 1, 0.5] }] } }))
    q = ioOrders(pub.syncOrders(site).orders)
    expect(q.map((o) => o.action)).toEqual(['update'])
    // Back to Draft: the site's version stays, nothing waits.
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'draft'))
    expect(ioOrders(pub.syncOrders(site).orders).length).toBe(0)
    // Deleted: a Remove.
    act(lib, (tx) => IO.deleteIO(tx, [a.id]))
    q = ioOrders(pub.syncOrders(site).orders)
    expect(q.map((o) => o.action)).toEqual(['remove'])
  })

  it('held when its Story is not delivered (Blocked, PUB-070); a missing photo is left out with a warning (PUB-071)', () => {
    const { lib, sid, site, pub, markPublished, mot, motPhotos, stories } = setup('v012q2')
    const other = [...stories.entries()].find(([n]) => n !== 'Mot Mot')![1]
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [other], false)) // 0.14: never sent, so its page is not on the site
    markPublished()
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-grid', ownerKind: 'story', seriesId: sid, partId: other }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'ready'))
    let q = ioOrders(pub.syncOrders(site).orders)
    expect(q[0].status).toBe('blocked')
    expect(q[0].checks[0].code).toBe('PUB-070')
    // A sequence with one photo that is not delivered (an unpublished Story's photo).
    const otherPhoto = S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === other)!.members.find((x) => !motPhotos.includes(x))!
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'photo-sequence', ownerKind: 'story', seriesId: sid, partId: mot, photos: [motPhotos[0], motPhotos[1], motPhotos[2] ?? motPhotos[0], otherPhoto] }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, b.id, 'ready'))
    q = ioOrders(pub.syncOrders(site).orders)
    const seq = q.find((o) => o.itemKey.endsWith(IO.readImageObject(lib, b.id)!.ioId))!
    expect(seq.status).toBe('warn')
    expect(seq.checks.map((c) => c.code)).toContain('PUB-071')
  })

  it('the merge with IOs: nothing ordered = the site; everything ordered = the library', () => {
    const { lib, sid, site, siteOf, mot } = setup('v012m1')
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'story-card', ownerKind: 'collection', seriesId: sid }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'ready'))
    const before = buildRecords(lib, selectContent(lib, siteOf()), new Map())
    expect(before.imageObjects!.length).toBe(1)
    const pubSet = publishedFrom(before, 'P-0001')
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'map-inset', ownerKind: 'story', seriesId: sid, partId: mot }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, b.id, 'ready'))
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { text: { headline: 'Changed' } } }))
    const now = buildRecords(lib, selectContent(lib, siteOf()), new Map())
    expect(now.imageObjects!.length).toBe(2)
    expect(mergeRecords(now, pubSet, emptyPlan()).records.imageObjects).toEqual(before.imageObjects)
    expect(mergeRecords(now, pubSet, planAll(now, pubSet)).records.imageObjects).toEqual(now.imageObjects)
    void site
  })

  it('a delivery saved to a folder carries manifest.imageObjects (standard 0.3 since 0.14) and io: record hashes', async () => {
    const { dir, lib, sid, site, pub, mot } = setup('v012d1')
    lib.db.prepare("UPDATE series_parts SET writeup = ? WHERE id = ?").run('The first paragraph about the bird and where it was seen in the forest.\n\nA second paragraph.', mot)
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'site', siteId: site, slot: 'lead' }))
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { items: [{ photo: S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.members[0] }], text: { headline: 'Birds' }, destination: { kind: 'collection', seriesId: sid } } }))
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'inset-image', ownerKind: 'story', seriesId: sid, partId: mot, photos: [S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.members[0]] }))
    act(lib, (tx) => IO.updateIO(tx, lib, b.id, { data: { text: { caption: 'Seen here' }, anchor: { quote: quoteOf('The first paragraph about the bird and where it was seen in the forest.'), para: 0, side: 'after' } } }))
    act(lib, (tx) => { IO.setIOStatus(tx, lib, a.id, 'ready'); IO.setIOStatus(tx, lib, b.id, 'ready') })
    const out = path.join(dir, 'out')
    fs.mkdirSync(out, { recursive: true })
    const r = await pub.saveToFolder(site, out, 'test')
    const man = JSON.parse(fs.readFileSync(path.join(r.folder, 'manifest.json'), 'utf8'))
    expect(man.standard).toBe('1.6')
    expect(man.imageObjects.standard).toBe('0.4')
    expect(man.imageObjects.objects.length).toBe(2)
    const inset = man.imageObjects.objects.find((o: { type: string }) => o.type === 'inset-image')
    expect(inset.placement).toEqual({ slot: 'body', order: 0, anchor: { quote: quoteOf('The first paragraph about the bird and where it was seen in the forest.'), side: 'after' } })
    expect(inset.side).toBe('auto')
    const poster = man.imageObjects.objects.find((o: { type: string }) => o.type === 'gallery-poster')
    expect(poster.owner).toEqual({ kind: 'site' })
    expect(poster.destination.kind).toBe('collection')
    for (const o of man.imageObjects.objects) expect(man.recordHashes[`io:${o.id}`]).toMatch(/^sha256:/)
    // Nothing waits afterwards.
    expect(ioOrders(pub.syncOrders(site).orders).length).toBe(0)
  })
})

describe('0.12.1: R2 checks that explain themselves', () => {
  it('HEAD refused → a one-byte GET decides; a refused GET or PUT reports R2\'s code and message', async () => {
    const { R2 } = await import('../src/main/services/publish/r2')
    const calls: string[] = []
    let getStatus = 404
    let putBody = ''
    const fake = (async (url: string, init: { method: string; headers: Record<string, string> }) => {
      calls.push(`${init.method}${init.headers.range ? ' ' + init.headers.range : ''}`)
      if (init.method === 'HEAD') return new Response(null, { status: 400 })
      if (init.method === 'GET') return getStatus === 400 ? new Response('<Error><Code>InvalidArgument</Code><Message>Bad thing</Message></Error>', { status: 400 }) : new Response(null, { status: getStatus })
      return putBody ? new Response(putBody, { status: 400 }) : new Response(null, { status: 200 })
    }) as never
    const r2 = new R2({ endpoint: 'https://acct.r2.cloudflarestorage.com', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's' }, fake)
    expect(await r2.exists('io/2000/X-1.jpg')).toBe(false)
    expect(calls).toEqual(['HEAD', 'GET bytes=0-0'])
    getStatus = 206
    expect(await r2.exists('io/2000/X-1.jpg')).toBe(true)
    getStatus = 400
    await expect(r2.exists('io/2000/X-1.jpg')).rejects.toThrow('HEAD 400; GET R2 answered 400 (InvalidArgument: Bad thing)')
    putBody = '<Error><Code>InvalidRequest</Code><Message>Nope</Message></Error>'
    await expect(r2.put('io/2000/X-1.jpg', Buffer.from('x'), 'image/jpeg')).rejects.toThrow('R2 answered 400 (InvalidRequest: Nope).')
  })
})
