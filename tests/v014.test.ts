// 0.14 (docs/Facets_0.14_Spec.md §E): the Collection tick is permission only, each Story and Image Object chooses its
// sites (library format 12), Kept Image Objects, the Text box (IO Standard 0.3).
import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'
import { afterAll, describe, expect, it } from 'vitest'
import { Library, readV12Report, V12_CANCEL_NOTE } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as IO from '../src/main/services/imageobjects'
import * as OS from '../src/main/services/objectsites'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { savePublished, loadPublished } from '../src/main/services/publish/published'
import { Publisher } from '../src/main/services/publish/run'
import { optSet, cleanTextBox, cropToPhoto, photoToCrop, type IOOptions } from '../src/shared/io-types'
import { freshDir, stripFormat12 } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

/** Two sites (Fotografia, and an IO site that takes Image Objects); the Birds Collection allowed on both. */
function setup(name: string) {
  const dir = freshDir(name)
  const file = path.join(dir, `${name}.facetslib`)
  const lib = Library.create(file)
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const foto = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
  const iosite = act(lib, (tx) => W.createSite(tx, lib, 'IO site', { config: { url: 'https://io.cynmark.app', repo: 'SCMWJTT/io', imageStore: 'repository', imageObjects: true } as never }))
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(sid)
  act(lib, (tx) => { W.tickSeries(tx, lib, foto, [sid], true); W.tickSeries(tx, lib, iosite, [sid], true) })
  const pub = new Publisher({ lib: () => lib, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.14.0', readGps: async () => false })
  const mot = stories.get('Mot Mot')!
  const others = [...stories.entries()].filter(([n]) => n !== 'Mot Mot').map(([, id]) => id)
  /** What the site would hold after a publish of everything waiting (no network). */
  const markPublished = (site: number, pid = 'P-0001') => {
    const st = pub.syncOrders(site)
    savePublished(lib, site, st.fresh, pid, new Map())
    lib.db.prepare("UPDATE series_sites SET state = 'published' WHERE site_id = ?").run(site)
    lib.db.prepare("INSERT INTO publishes (site_id, publish_id, state, created_at, job_no) VALUES (?, ?, 'live', ?, ?)").run(site, pid, new Date().toISOString(), Number(pid.slice(2)))
    return pub.syncOrders(site)
  }
  const motPhotos = S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.members
  return { dir, file, lib, sid, stories, mot, others, foto, iosite, pub, markPublished, motPhotos }
}

const queue = (pub: Publisher, site: number) => pub.syncOrders(site).orders.map((o) => [o.kind, o.action, o.label.split(' · ')[0]])

describe('0.14 B.2: upgrade from format 11', () => {
  it('published Stories get Publish where allowed; a live Story on a site no longer allowed gets Hold; an untick Remove is cancelled; the report lists them', () => {
    const { file, lib, sid, mot, foto, iosite, markPublished } = setup('v014up')
    // As 0.13 had it: Mot Mot published, on both sites; then Fotografia unticked on the Collection (a Remove order waits).
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], true))
    markPublished(foto)
    markPublished(iosite)
    act(lib, (tx) => W.tickSeries(tx, lib, foto, [sid], false))
    lib.db.prepare("INSERT INTO publish_orders (site_id, kind, action, item_key, series_id, label, source, changes, affects, photos, status, checks, fingerprint, reviewed, urgent, created, updated) VALUES (?, 'collection', 'remove', ?, ?, 'Birds of Trinidad and Tobago', 'collection', '[]', '[]', 0, 'ready', '[]', 'remove', 0, 0, ?, ?)")
      .run(foto, `series:${S.readSeriesFull(lib, [sid])[0].publicId}`, sid, new Date().toISOString(), new Date().toISOString())
    lib.close()
    const db = new Database(path.join(file, 'library.sqlite'))
    stripFormat12(db)
    db.prepare("DELETE FROM meta WHERE key IN ('v12_report', 'v12_report_shown')").run()
    db.prepare("UPDATE meta SET value = '11' WHERE key = 'schema_version'").run()
    db.close()
    const up = Library.open(file)
    libs.push(up)
    expect(up.schemaVersion).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(12)
    expect(OS.choiceOf(up, 'story', mot, foto)).toBe('hold') // the owner's Mot Mot on Fotografia
    expect(OS.choiceOf(up, 'story', mot, iosite)).toBe('publish')
    const o = up.db.prepare("SELECT status, result FROM publish_orders WHERE site_id = ? AND action = 'remove'").get(foto) as { status: string; result: string }
    expect(o).toEqual({ status: 'cancelled', result: V12_CANCEL_NOTE })
    const rep = readV12Report(up)!
    expect(rep.stories).toContainEqual({ site: 'Fotografia', story: 'Mot Mot · Birds of Trinidad and Tobago', state: 'hold' })
    expect(rep.stories).toContainEqual({ site: 'IO site', story: 'Mot Mot · Birds of Trinidad and Tobago', state: 'publish' })
    expect(rep.cancelled).toEqual([{ site: 'Fotografia', label: 'Birds of Trinidad and Tobago' }])
    // Acceptance 1: nothing is queued to remove Mot Mot from Fotografia; it shows Held there and On site on the IO site.
    const pub = new Publisher({ lib: () => up, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.14.0', readGps: async () => false })
    expect(pub.syncOrders(foto).orders).toEqual([])
    const where = OS.whereIs(up, { kind: 'story', id: mot })[0].lines
    expect(where.find((l) => l.siteId === foto)!.state).toBe('held')
    expect(where.find((l) => l.siteId === iosite)!.state).toBe('on')
    // The upgrade notes stay under Publish › Warnings.
    expect(selectContent(up, W.readSites(up).find((x) => x.id === foto)!).notes.some((n) => n.kind === 'migration' && /Held on this site/.test(n.text))).toBe(true)
  })
})

describe('0.14 A: the Collection tick is permission only', () => {
  it('allowing sends nothing; one Story set to Publish queues it with the Collection page; withdrawing makes no order, only a notice; Choose what to remove makes Remove orders for what is ticked', () => {
    const { lib, sid, mot, others, foto, pub, markPublished } = setup('v014perm')
    expect(pub.syncOrders(foto).orders).toEqual([]) // allowed, nothing chosen: nothing queued
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], foto, 'publish'))
    const q = pub.syncOrders(foto).orders
    expect(q.map((o) => [o.kind, o.action, o.source])).toEqual([['collection', 'publish', 'story sites']])
    expect(q[0].changes[0]).toMatch(/with 1 Story/)
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [others[0]], foto, 'publish'))
    markPublished(foto)
    // Withdraw permission: nothing is queued; the notice counts what is still there.
    act(lib, (tx) => W.tickSeries(tx, lib, foto, [sid], false))
    expect(pub.syncOrders(foto).orders).toEqual([])
    const notes = OS.heldNotices(lib, foto, loadPublished(lib, foto))
    expect(notes).toHaveLength(1)
    expect(notes[0].stories.map((x) => x.id).sort()).toEqual([mot, others[0]].sort())
    // "Leave them" hides it until what it counts changes.
    OS.leaveHeld(lib, foto, notes[0].key)
    expect(OS.heldNotices(lib, foto, loadPublished(lib, foto))).toEqual([])
    // Choose what to remove: only Mot Mot is ticked.
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], foto, 'remove'))
    expect(queue(pub, foto)).toEqual([['story', 'remove', 'Mot Mot']])
    // The last one too: the Collection page goes (one Remove order for the Collection).
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [others[0]], foto, 'remove'))
    expect(queue(pub, foto)).toEqual([['collection', 'remove', 'Birds of Trinidad and Tobago']])
    // Publish is refused without permission.
    expect(() => act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], foto, 'publish'))).toThrow(/allow Fotografia on the Collection first/)
  })
})

describe('0.14 B: each Story and Image Object chooses its own sites', () => {
  it('a Story on Publish for A and Hold for B gets an order only for A; "Publish on all allowed sites" sets every allowed site; untick holds', () => {
    const { lib, sid, mot, foto, iosite, pub } = setup('v014story')
    act(lib, (tx) => { OS.setChoice(tx, lib, 'story', [mot], foto, 'publish'); OS.setChoice(tx, lib, 'story', [mot], iosite, 'hold') })
    expect(pub.syncOrders(foto).orders.length).toBe(1)
    expect(pub.syncOrders(iosite).orders).toEqual([])
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], true))
    expect([OS.choiceOf(lib, 'story', mot, foto), OS.choiceOf(lib, 'story', mot, iosite)]).toEqual(['publish', 'publish'])
    expect(S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.siteChoice).toEqual({ [foto]: 'publish', [iosite]: 'publish' })
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], false))
    expect([OS.choiceOf(lib, 'story', mot, foto), OS.choiceOf(lib, 'story', mot, iosite)]).toEqual(['hold', 'hold'])
    // Undo brings the choices back.
    lib.undo()
    expect(OS.choiceOf(lib, 'story', mot, foto)).toBe('publish')
    // Many at once: one step.
    const ids = S.readSeriesFull(lib, [sid])[0].parts.map((p) => p.id)
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', ids, iosite, 'hold'))
    expect(ids.every((id) => OS.choiceOf(lib, 'story', id, iosite) === 'hold')).toBe(true)
  })

  it('a new Story starts with no sites, or (by the setting) with the allowed ones', () => {
    const { lib, sid, foto, iosite } = setup('v014new')
    const a = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Owls'))
    expect(OS.choiceOf(lib, 'story', a, foto)).toBeNull()
    lib.saveSettings({ newObjectSites: 'allowed' })
    const b = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Hawks'))
    expect([OS.choiceOf(lib, 'story', b, foto), OS.choiceOf(lib, 'story', b, iosite)]).toEqual(['publish', 'publish'])
  })

  it('an Image Object on Publish for B goes while its Story is Hold on B (its page is there); otherwise PUB-070 offers "Publish its Story there too"', () => {
    const { lib, sid, mot, others, iosite, pub, markPublished } = setup('v014io')
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], iosite, 'publish'))
    markPublished(iosite)
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], iosite, 'hold'))
    // Acceptance 3: only the Image Object is queued.
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    act(lib, (tx) => { IO.setIOStatus(tx, lib, a.id, 'ready'); OS.setChoice(tx, lib, 'io', [a.id], iosite, 'publish') })
    let q = pub.syncOrders(iosite).orders
    expect(q.map((o) => [o.kind, o.action, o.source, o.status])).toEqual([['io', 'publish', 'image object sites', expect.stringMatching(/ready|warn/)]])
    // An Image Object of a Story that is not on the site: held, with the fix.
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: others[0], slot: 'lead' }))
    act(lib, (tx) => { IO.setIOStatus(tx, lib, b.id, 'ready'); OS.setChoice(tx, lib, 'io', [b.id], iosite, 'publish') })
    q = pub.syncOrders(iosite).orders
    const held = q.find((o) => o.itemKey.endsWith(IO.readImageObject(lib, b.id)!.ioId))!
    expect(held.status).toBe('blocked')
    expect(held.checks[0]).toMatchObject({ code: 'PUB-070', fix: { label: 'Publish its Story on IO site too', storyId: others[0], siteId: iosite } })
    // An Image Object makes no order on a site it is not set to Publish on; Image Objects need the site to take them.
    expect(() => act(lib, (tx) => OS.setChoice(tx, lib, 'io', [a.id], W.readSites(lib).find((x) => x.name === 'Fotografia')!.id, 'publish'))).toThrow(/does not take Image Objects/)
  })

  it('Kept: no order; Kept from published asks, and Remove or Hold follows the answer; it can go back to Draft', () => {
    const { lib, sid, mot, iosite, pub, markPublished } = setup('v014kept')
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], iosite, 'publish'))
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'full-width', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'end' }))
    act(lib, (tx) => { for (const x of [a, b]) { IO.setIOStatus(tx, lib, x.id, 'ready'); OS.setChoice(tx, lib, 'io', [x.id], iosite, 'publish') } })
    markPublished(iosite)
    expect(pub.syncOrders(iosite).orders).toEqual([])
    // Acceptance 4: a Kept one makes no order (never sent: nothing to remove).
    const c = act(lib, (tx) => IO.createIO(tx, lib, { type: 'inset-image', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'body' }))
    act(lib, (tx) => IO.setIOStatus(tx, lib, c.id, 'kept'))
    expect(IO.readImageObject(lib, c.id)!.status).toBe('kept')
    expect(pub.syncOrders(iosite).orders).toEqual([])
    // Published → Kept: Remove takes it off; Hold leaves it there.
    act(lib, (tx) => IO.setIOStatus(tx, lib, a.id, 'kept', 'remove'))
    act(lib, (tx) => IO.setIOStatus(tx, lib, b.id, 'kept', 'hold'))
    const q = pub.syncOrders(iosite).orders
    expect(q.map((o) => [o.kind, o.action, o.itemKey])).toEqual([['io', 'remove', `io:${IO.readImageObject(lib, a.id)!.ioId}`]])
    expect(OS.choiceOf(lib, 'io', b.id, iosite)).toBe('hold')
    act(lib, (tx) => IO.setIOStatus(tx, lib, b.id, 'draft'))
    expect(IO.readImageObject(lib, b.id)!.status).toBe('draft')
  })
})

describe('0.14 C: the Text box (IO Standard 0.3)', () => {
  const example = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../docs/io/v0.3.example.json'), 'utf8'))
  it('the export matches io/v0.3.example.json field for field; a record without a text box is as in 0.2', () => {
    const { lib, sid, mot, motPhotos, iosite } = setup('v014tb')
    const exPoster = example.objects.find((o: { type: string }) => o.type === 'gallery-poster')
    const exFull = example.objects.find((o: { type: string }) => o.type === 'full-width')
    let po: IOOptions = { layout: 'overlay' }
    for (const [k, v] of [['overlay.kind', 'gradient'], ['overlay.from', 'right'], ['overlay.strength', 0.5], ['overlay.colour', 'dark'], ['textPosition', 'bottom-left'], ['textTone', 'light'], ['buttonStyle', 'solid']] as const) po = optSet(po, k, v)
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], iosite, 'publish'))
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { items: [{ photo: motPhotos[0], crop: exPoster.items[0].crop, keep: exPoster.items[0].keep }], text: exPoster.text, destination: { kind: 'story', seriesId: sid, partId: mot }, options: po, textBox: exPoster.textBox } }))
    let fo: IOOptions = { fade: 'none' }
    for (const [k, v] of [['captionOn', 'image'], ['textTone', 'dark']] as const) fo = optSet(fo, k, v)
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'full-width', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'end' }))
    act(lib, (tx) => IO.updateIO(tx, lib, b.id, { data: { items: [{ photo: motPhotos[1], crop: exFull.items[0].crop }], text: exFull.text, options: fo, textBox: { ...exFull.textBox, deck: 'full' } } }))
    act(lib, (tx) => { for (const x of [a, b]) { IO.setIOStatus(tx, lib, x.id, 'ready'); OS.setChoice(tx, lib, 'io', [x.id], iosite, 'publish') } })
    const site = W.readSites(lib).find((x) => x.id === iosite)!
    const recs = buildRecords(lib, selectContent(lib, site), new Map()).imageObjects!
    const strip = (o: Record<string, unknown>) => { const { id, revision, owner, placement, items, destination, ...rest } = o; void id; void revision; void owner; void placement; void destination; return { ...rest, items: (items as Record<string, unknown>[]).map(({ photoId, ...i }) => (void photoId, i)) } }
    const pick = (t: string) => strip(recs.find((r) => r.type === t) as never)
    expect(pick('gallery-poster')).toEqual(strip(exPoster)) // textPosition is left out: the text box decides
    expect(pick('full-width')).toEqual(strip(exFull)) // no `deck` for full-width
    // Without a text box: as in 0.2 (textPosition kept, no textBox).
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { textBox: null } }))
    const p2 = buildRecords(lib, selectContent(lib, site), new Map()).imageObjects!.find((r) => r.type === 'gallery-poster')!
    expect(p2.textBox).toBeUndefined()
    expect(p2.textPosition).toBe('bottom-left')
  })

  it('the text box lives in fractions of the crop (it moves with the crop); values are cleaned; PUB-075 and PUB-072 warn', () => {
    const crop: [number, number, number, number] = [0.2, 0.1, 0.5, 0.6]
    const inPhoto = cropToPhoto([0.1, 0.5, 0.4, 0.3], crop)
    expect(inPhoto).toEqual([0.25, 0.4, 0.2, 0.18])
    expect(photoToCrop(inPhoto, crop)).toEqual([0.1, 0.5, 0.4, 0.3])
    expect(cleanTextBox({ box: [0.1, 0.1, 0.3, 0.3], align: 'middle', panel: { colour: 'red', opacity: 3 } })).toEqual({ box: [0.1, 0.1, 0.3, 0.3], align: 'left', size: 'm', deck: 'full', panel: { colour: 'none', opacity: 1, corners: 'square' } })
    expect(cleanTextBox({ align: 'left' })).toBeNull()
    const { lib, sid, mot, motPhotos, iosite, pub } = setup('v014chk')
    act(lib, (tx) => OS.setChoice(tx, lib, 'story', [mot], iosite, 'publish'))
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { items: [{ photo: motPhotos[0] }], text: { headline: 'Mot Mot', deck: 'x'.repeat(330) }, textBox: { box: [0.05, 0.3, 0.1, 0.5], align: 'left', size: 'l', deck: 'full', panel: { colour: 'dark', opacity: 0.6, corners: 'rounded' } } } }))
    act(lib, (tx) => { IO.setIOStatus(tx, lib, a.id, 'ready'); OS.setChoice(tx, lib, 'io', [a.id], iosite, 'publish') })
    const io = pub.syncOrders(iosite).orders.find((o) => o.kind === 'io')!
    expect(io.checks.map((c) => c.code).sort()).toEqual(['PUB-072', 'PUB-075'])
    expect(io.checks.find((c) => c.code === 'PUB-072')!.text).toMatch(/330 characters, longer than its guide of 160/)
    // "Let the site shorten it": no length warning for the supporting line.
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { textBox: { box: [0.05, 0.3, 0.4, 0.5], align: 'left', size: 'l', deck: 'shorten', panel: { colour: 'dark', opacity: 0.6, corners: 'rounded' } } } }))
    expect(pub.syncOrders(iosite).orders.find((o) => o.kind === 'io')!.checks).toEqual([])
  })
})

describe('0.14 D: small fixes', () => {
  it('a poster made on a Story opens with the Story name as headline and no supporting line', () => {
    const { lib, sid, mot } = setup('v014d1')
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot }))
    expect(IO.readImageObject(lib, a.id)!.text).toEqual({ headline: 'Mot Mot' })
  })
})

describe('0.14 E: words', () => {
  it('the interface says "Allowed on", "Kept" and "Text box", and still never "Series" or "Part"', async () => {
    const { oldWords, sourceFiles } = await import('./words')
    const files = sourceFiles(path.resolve(__dirname, '../src/renderer/src'))
    const all = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n')
    for (const w of ['Allowed on', '>Kept<', 'Text box', 'Publish on all allowed sites', 'Choose what to remove…', 'Where is it']) expect(all, w).toContain(w)
    expect(oldWords(files).filter((x) => !x.text.startsWith('Series are now Collections'))).toEqual([]) // the 0.9 upgrade note names the old words on purpose
  })
})
