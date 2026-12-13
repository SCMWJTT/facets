// 0.13 (docs/Facets_0.13_Spec.md): A. job status lines, B. key checks, D. posters and drawing (IO Standard 0.2),
// C. the editorial loop with Image Objects (Editorial Exchange 1.4).
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as IO from '../src/main/services/imageobjects'
import { buildRecords, selectContent } from '../src/main/services/publish/build'
import { Publisher } from '../src/main/services/publish/run'
import { IO_TYPES, fitLine, ioType, optSet, simplifyPath, type IOMark, type IOOptions, type Pt } from '../src/shared/io-types'
import { jobLine, runLine } from '../src/shared/joblines'
import { cleanKey, keyWarning } from '../src/shared/keycheck'
import { freshDir } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

export function setup(name: string) {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const site = act(lib, (tx) => W.createSite(tx, lib, 'IO test', { config: { url: 'https://iotest.cynmark.app', repo: 'SCMWJTT/iotest', imageStore: 'repository', imageObjects: true } as never }))
  lib.saveSettings({ newObjectSites: 'allowed' }) // 0.14: new Image Objects start on the sites their Collection is allowed on
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(sid)
  act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [...stories.values()], true) })
  const pub = new Publisher({ lib: () => lib, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.13.0', readGps: async () => false })
  const siteOf = () => W.readSites(lib).find((x) => x.id === site)!
  const mot = stories.get('Mot Mot')!
  const motPhotos = S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!.members
  return { dir, lib, sid, stories, site, pub, siteOf, mot, motPhotos }
}

const example = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../docs/io/v0.2.example.json'), 'utf8'))

describe('0.13 A: one-line job status', () => {
  const at = '2026-12-13T09:41:00'
  it('says what a job did, with its time, code and the start of the reason', () => {
    expect(jobLine({ result: 'live', state: 'live', resultCode: null, error: null, createdAt: '2026-12-13T09:30:00', finishedAt: at, orders: 6 })).toBe('Live 09:41 · 6 orders')
    const long = 'Uploading images failed, so nothing was sent to GitHub. ' + 'x'.repeat(200)
    const f = jobLine({ result: 'failed', state: 'failed', resultCode: 'PUB-103', error: long, createdAt: at, orders: 2 })
    expect(f.startsWith('Failed (nothing sent) 09:41 · PUB-103: Uploading images failed')).toBe(true)
    expect(f.length).toBeLessThan(160)
    expect(jobLine({ result: 'received', state: 'live', resultCode: 'PUB-203', error: null, createdAt: at, orders: 1 })).toBe('Received, build not confirmed')
  })
  it('says what a running job is doing', () => {
    expect(runLine({ step: 'uploading', text: 'Uploading images 12 of 45', done: 12, total: 45 })).toBe('Sending · uploading images 12 of 45')
    expect(runLine({ step: 'sending', text: 'Sending 3 of 9 files' })).toBe('Sending · committing to GitHub')
    expect(runLine({ step: 'building', text: 'Received: P-0001. Website building…' })).toBe('Waiting for the website build')
    expect(runLine({ step: 'failed', text: 'GitHub refused the key', finished: true, result: 'failed', code: 'PUB-101', error: 'GitHub refused the key' }, at)).toBe('Failed (nothing sent) 09:41 · PUB-101: GitHub refused the key')
  })
})

describe('0.13 B: key checks', () => {
  it('trims pasted keys and warns about lengths and prefixes, without refusing', () => {
    expect(cleanKey('  abc\r\n')).toBe('abc')
    expect(keyWarning('r2Id', 'a'.repeat(53))).toBe('The Access Key ID should be 32 characters, this one has 53.')
    expect(keyWarning('r2Id', ' ' + 'a1'.repeat(16) + '\n')).toBeNull()
    expect(keyWarning('r2Secret', 'b'.repeat(64))).toBeNull()
    expect(keyWarning('r2Secret', 'b'.repeat(63))).toMatch(/64 characters, this one has 63/)
    expect(keyWarning('github', 'github_pat_11AB')).toBeNull()
    expect(keyWarning('github', 'ghp_x')).toBeNull()
    expect(keyWarning('github', 'abc')).toMatch(/starts with github_pat_/)
  })
})

describe('0.13 D: posters and drawing (IO Standard 0.2)', () => {
  it('the export matches io/v0.2.example.json field for field (style and marks)', () => {
    const { lib, sid, site, siteOf, mot, motPhotos } = setup('v013d1')
    const exPoster = example.objects.find((o: { type: string }) => o.type === 'gallery-poster')
    const exFull = example.objects.find((o: { type: string }) => o.type === 'full-width')
    const exDetail = example.objects.find((o: { type: string }) => o.type === 'annotated-detail')
    // Poster: chosen in the editor's Style section.
    let opts: IOOptions = { layout: 'overlay' }
    for (const [k, v] of [['overlay.kind', 'gradient'], ['overlay.from', 'left'], ['overlay.strength', 0.6], ['overlay.colour', 'dark'], ['textPosition', 'bottom-left'], ['textTone', 'light'], ['buttonStyle', 'outline']] as const) opts = optSet(opts, k, v)
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'site', siteId: site, slot: 'lead' }))
    act(lib, (tx) => IO.updateIO(tx, lib, a.id, { data: { items: [{ photo: motPhotos[0], crop: exPoster.items[0].crop, keep: exPoster.items[0].keep }], text: exPoster.text, destination: { kind: 'collection', seriesId: sid }, options: opts } }))
    // Full-width with the caption on the photo.
    let fo: IOOptions = { fade: 'none' }
    for (const [k, v] of [['captionOn', 'image'], ['overlay.kind', 'solid'], ['overlay.strength', 0.3], ['overlay.colour', 'dark'], ['textPosition', 'bottom-right'], ['textTone', 'auto']] as const) fo = optSet(fo, k, v)
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'full-width', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
    act(lib, (tx) => IO.updateIO(tx, lib, b.id, { data: { items: [{ photo: motPhotos[1], crop: exFull.items[0].crop }], text: exFull.text, options: fo } }))
    // Annotated detail with all five... the example's four shapes.
    const c = act(lib, (tx) => IO.createIO(tx, lib, { type: 'annotated-detail', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'end' }))
    act(lib, (tx) => IO.updateIO(tx, lib, c.id, { data: { items: [{ photo: motPhotos[2], marks: exDetail.items[0].marks }], text: exDetail.text } }))
    act(lib, (tx) => { for (const x of [a, b, c]) IO.setIOStatus(tx, lib, x.id, 'ready') })
    const recs = buildRecords(lib, selectContent(lib, siteOf()), new Map()).imageObjects!
    const strip = (o: Record<string, unknown>) => { const { id, revision, owner, placement, items, destination, ...rest } = o; void id; void revision; void owner; void placement; void destination; return { ...rest, items: (items as Record<string, unknown>[]).map(({ photoId, ...i }) => (void photoId, i)) } }
    const pick = (t: string) => strip(recs.find((r) => r.type === t) as never)
    expect(pick('gallery-poster')).toEqual(strip(exPoster))
    expect(pick('full-width')).toEqual(strip(exFull))
    expect(pick('annotated-detail')).toEqual(strip(exDetail))
  })

  it('0.1 Image Objects come out as before; defaults are left out', () => {
    const { lib, site, siteOf, motPhotos, sid } = setup('v013d2')
    const a = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'site', siteId: site, slot: 'lead' }))
    // As 0.12 stored it: options with only the 0.1 key, marks without colour.
    lib.db.prepare('UPDATE image_objects SET data = ? WHERE id = ?').run(JSON.stringify({ items: [{ photo: motPhotos[0], crop: [0, 0.1, 1, 0.5] }], text: { headline: 'Birds' }, destination: { kind: 'collection', seriesId: sid }, options: { layout: 'overlay' } }), a.id)
    const b = act(lib, (tx) => IO.createIO(tx, lib, { type: 'annotated-detail', ownerKind: 'site', siteId: site, slot: 'end' }))
    lib.db.prepare('UPDATE image_objects SET data = ? WHERE id = ?').run(JSON.stringify({ items: [{ photo: motPhotos[1], marks: [{ shape: 'point', at: [0.3, 0.4], label: 'Tail', note: '' }, { shape: 'rect', box: [0.1, 0.1, 0.2, 0.2], label: 'Head', note: 'n' }] }], text: {}, options: {} }), b.id)
    act(lib, (tx) => { IO.setIOStatus(tx, lib, a.id, 'ready'); IO.setIOStatus(tx, lib, b.id, 'ready') })
    const recs = buildRecords(lib, selectContent(lib, siteOf()), new Map()).imageObjects!
    const p = recs.find((r) => r.type === 'gallery-poster')!
    expect(Object.keys(p).sort()).toEqual(['destination', 'id', 'items', 'layout', 'owner', 'placement', 'revision', 'text', 'type'])
    expect(p.layout).toBe('overlay')
    expect(recs.find((r) => r.type === 'annotated-detail')!.items![0].marks).toEqual([{ shape: 'point', at: [0.3, 0.4], label: 'Tail', note: '' }, { shape: 'rect', box: [0.1, 0.1, 0.2, 0.2], label: 'Head', note: 'n' }])
    // A new poster stores no style defaults.
    const n = IO.readImageObject(lib, act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'site', siteId: site })).id)!
    expect(n.options).toEqual({ layout: 'overlay' })
  })

  it('freehand simplification keeps the ends and never goes over 200 points; shapes are clamped', () => {
    const wiggle: Pt[] = Array.from({ length: 2000 }, (_, i) => [i / 2000, 0.5 + 0.3 * Math.sin(i / 7)] as Pt)
    const f = fitLine(wiggle)
    expect(f.length).toBeLessThanOrEqual(200)
    expect(f[0]).toEqual([0, 0.5])
    expect(f[f.length - 1]).toEqual(wiggle[wiggle.length - 1].map((v) => Math.round(v * 10000) / 10000))
    const straight: Pt[] = Array.from({ length: 50 }, (_, i) => [i / 50, i / 50] as Pt)
    expect(simplifyPath(straight)).toEqual([straight[0], straight[49]])
    const d = IO.cleanData({ items: [{ photo: 1, marks: [
      { shape: 'arrow', from: [-1, 0.5], to: [2, 0.5], label: '', note: '', colour: 'pink' } as unknown as IOMark,
      { shape: 'circle', box: [0.9, 0.9, 0.5, 0.5], label: '', note: '' },
      { shape: 'line', points: wiggle, label: '', note: '', labelOnPhoto: true }
    ] }], text: {}, options: {} }, 'annotated-detail')
    const [ar, ci, li] = d.items[0].marks!
    expect(ar).toEqual({ shape: 'arrow', from: [0, 0.5], to: [1, 0.5], label: '', note: '' })
    expect(ci.box![0] + ci.box![2]).toBeLessThanOrEqual(1)
    expect(li.points!.length).toBeLessThanOrEqual(200)
    expect(li.labelOnPhoto).toBe(true)
  })

  it('the register has style options and guide lengths', () => {
    expect(ioType('gallery-poster')!.options.map((o) => o.key)).toEqual(['layout', 'overlay.kind', 'overlay.from', 'overlay.strength', 'overlay.colour', 'textPosition', 'textTone', 'buttonStyle'])
    expect(ioType('full-width')!.options.map((o) => o.key)).toContain('captionOn')
    expect(IO_TYPES.find((t) => t.type === 'gallery-poster')!.text.find((f) => f.key === 'headline')!.maxLength).toBe(60)
  })
})

// ---------------------------------------------------------------- C. the editorial loop with Image Objects

import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { ioCsvToResponse } from '../src/main/services/editorial/io'
import { readOrders } from '../src/main/services/publish/orders'
import sharp from 'sharp'

const BASE = { brief: '', longEdge: 1024, quality: 60, vocab: 'related' as const, marked: false, sheets: false }
const OWNER = { version: '0.13.0', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'T' }

function withIOs(name: string) {
  const f = setup(name)
  const { lib, sid, mot, motPhotos } = f
  // A poster with its headline already written by the owner; an annotated detail with no words at all.
  const poster = act(lib, (tx) => IO.createIO(tx, lib, { type: 'gallery-poster', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'lead' }))
  act(lib, (tx) => IO.updateIO(tx, lib, poster.id, { data: { items: [{ photo: motPhotos[0], crop: [0, 0.2, 1, 0.5] }], text: { headline: 'My own headline' } } }))
  const detail = act(lib, (tx) => IO.createIO(tx, lib, { type: 'annotated-detail', ownerKind: 'story', seriesId: sid, partId: mot, slot: 'end' }))
  act(lib, (tx) => IO.updateIO(tx, lib, detail.id, { data: { items: [{ photo: motPhotos[1], crop: [0.1, 0.1, 0.8, 0.8], marks: [{ shape: 'arrow', from: [0.2, 0.8], to: [0.5, 0.5], label: '', note: '', colour: 'red' }, { shape: 'circle', box: [0.3, 0.2, 0.2, 0.2], label: 'Head', note: '' }] }] } }))
  const ref = (id: number): string => C.readPhotos(lib, [id])[0].rawKey
  return { ...f, poster, detail, ref }
}

describe('0.13 C: the editorial loop with Image Objects (Editorial Exchange 1.4)', () => {
  it('a request carries imageObjects, cut images with marks, and wants for the missing words', async () => {
    const { dir, lib, sid, mot, poster, detail, ref, motPhotos } = withIOs('v013c1')
    const w = await ER.writeRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story }, path.join(dir, 'E'), OWNER)
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    expect(rq.standard).toBe('1.4')
    expect(rq.fields).toEqual(expect.arrayContaining(['io.text', 'io.items', 'io.marks']))
    expect(rq.imageObjects).toHaveLength(2)
    const P = rq.imageObjects.find((o: { type: string }) => o.type === 'gallery-poster')
    const D = rq.imageObjects.find((o: { type: string }) => o.type === 'annotated-detail')
    expect(P.id).toBe(IO.readImageObject(lib, poster.id)!.ioId)
    expect(P.owner).toEqual({ collection: expect.stringMatching(/^SER-/), story: expect.stringMatching(/^p\d+$/) })
    expect(P.wants).toEqual(['text.deck', 'text.actionLabel', 'items.alt']) // the headline is the owner's: not asked
    expect(P.limits.headline).toBe(60)
    expect(P.items[0].ref).toBe(ref(motPhotos[0]))
    expect(D.wants).toEqual(['text.caption', 'items.alt', 'marks.label', 'marks.note'])
    expect(D.items[0].marks).toEqual([{ n: 1, shape: 'arrow', label: '', note: '' }, { n: 2, shape: 'circle', label: 'Head', note: '' }])
    // The image is cut to the crop (a 0.8 × 0.8 crop of a landscape photo keeps the photo's shape) and has marks drawn.
    const img = path.join(w.folder, D.items[0].image)
    expect(D.items[0].image).toBe(`images/io/${IO.readImageObject(lib, detail.id)!.ioId}-1.jpg`)
    const meta = await sharp(img).metadata()
    const pm = await sharp(path.join(w.folder, 'images', `${ref(motPhotos[1])}.jpg`)).metadata()
    expect(Math.abs(meta.width! / meta.height! - pm.width! / pm.height!)).toBeLessThan(0.02)
    const pmP = await sharp(path.join(w.folder, P.items[0].image)).metadata()
    expect(pmP.width! / pmP.height!).toBeGreaterThan((pm.width! / pm.height!) * 1.5) // 1 × 0.5 crop: twice as wide
    expect(fs.existsSync(path.join(w.folder, 'standards', 'IO_Standard_0.2.md'))).toBe(true)
    expect(fs.readFileSync(path.join(w.folder, 'REQUEST.md'), 'utf8')).toMatch(/### Image Objects[\s\S]*Gallery poster/)
    // "All of them" asks for every word; "None" sends none (and no io fields).
    expect(ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story, ioWords: 'all' }).ios.find((x) => x.io.id === poster.id)!.wants).toContain('text.headline')
    const none = ER.planRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story, ioWords: 'none' })
    expect([none.ios.length, none.fields.some((f) => f.startsWith('io.'))]).toEqual([0, false])
  })

  it('a response fills text, items and marks; unknown ids and changed crops are listed and ignored; Accept all keeps the owner\'s words; Undo puts them back', async () => {
    const { dir, lib, sid, mot, poster, detail, ref, motPhotos } = withIOs('v013c2')
    const w = await ER.writeRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story, ioWords: 'all' }, path.join(dir, 'E'), OWNER)
    const P = IO.readImageObject(lib, poster.id)!, D = IO.readImageObject(lib, detail.id)!
    const resp = {
      format: 'facets-editorial-response/1', standard: '1.4', requestId: w.requestId, perspective: 'general',
      imageObjects: [
        { id: P.ioId, text: { headline: 'Saturday at the market', deck: 'A morning among the stalls.', actionLabel: 'See the photographs' }, items: [{ ref: ref(motPhotos[0]), alt: 'A motmot on a branch.', crop: [0, 0, 1, 1] }], type: 'full-width' },
        { id: D.ioId, text: { caption: 'What to look for.' }, items: [{ ref: ref(motPhotos[1]), alt: 'A motmot, close.' }], marks: [{ ref: ref(motPhotos[1]), n: 1, label: 'Racket tail', note: 'Two bare shafts ending in paddles.' }, { ref: ref(motPhotos[1]), n: 2, label: 'Crown', note: 'Blue band.' }, { n: 9, label: 'x' }] },
        { id: 'IO-not-here', text: { headline: 'x' } }
      ]
    }
    const rep = EV.importResponse(lib, w.row, resp as never)
    expect(rep.ignored).toEqual(expect.arrayContaining([expect.stringMatching(/IO-not-here: not in this request/), expect.stringMatching(/type cannot be changed/), expect.stringMatching(/crop cannot be changed/), expect.stringMatching(/mark 9/)]))
    const items = EV.readItems(lib, w.row).filter((i) => i.objKind === 'io')
    expect(items.map((i) => i.field).sort()).toEqual(['io.items.alt', 'io.items.alt', 'io.marks.label', 'io.marks.label', 'io.marks.note', 'io.marks.note', 'io.text.actionLabel', 'io.text.caption', 'io.text.deck', 'io.text.headline'])
    // Accept all fills the empty words only: the owner's headline and mark 2's label need their own accept.
    act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    let p2 = IO.readImageObject(lib, poster.id)!, d2 = IO.readImageObject(lib, detail.id)!
    expect(p2.text).toEqual({ headline: 'My own headline', deck: 'A morning among the stalls.', actionLabel: 'See the photographs' })
    expect(p2.items[0].crop).toEqual([0, 0.2, 1, 0.5]) // the crop is the owner's
    expect(p2.items[0].alt).toBe('A motmot on a branch.')
    expect(d2.items[0].marks!.map((m) => [m.label, m.note])).toEqual([['Racket tail', 'Two bare shafts ending in paddles.'], ['Head', 'Blue band.']])
    expect(d2.items[0].marks![0].colour).toBe('red') // marks keep their place, shape and colour
    const pending = EV.readItems(lib, w.row).filter((i) => i.objKind === 'io' && i.status === 'pending')
    expect(pending.map((i) => i.field).sort()).toEqual(['io.marks.label', 'io.text.headline'])
    // Undo this import puts the words back as they were.
    act(lib, (tx) => EV.undoImport(tx, lib, w.row))
    p2 = IO.readImageObject(lib, poster.id)!; d2 = IO.readImageObject(lib, detail.id)!
    expect(p2.text).toEqual({ headline: 'My own headline' })
    expect(p2.items[0].alt).toBeUndefined()
    expect(d2.items[0].marks!.map((m) => [m.label, m.note])).toEqual([['', ''], ['Head', '']])
  })

  it('an accepted word on a Ready Image Object keeps it Ready and makes its Update order; Approve marks Ready and queues', async () => {
    const { dir, lib, sid, mot, poster, detail, ref, motPhotos, pub, site } = withIOs('v013c3')
    lib.db.prepare("UPDATE image_objects SET status = 'ready' WHERE id = ?").run(poster.id)
    const w = await ER.writeRequest(lib, { ...BASE, type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story }, path.join(dir, 'E'), OWNER)
    const P = IO.readImageObject(lib, poster.id)!, D = IO.readImageObject(lib, detail.id)!
    EV.importResponse(lib, w.row, { requestId: w.requestId, imageObjects: [{ id: P.ioId, text: { deck: 'A deck.' } }, { id: D.ioId, text: { caption: 'A caption.' }, items: [{ ref: ref(motPhotos[1]), alt: 'Alt.' }], marks: [{ n: 1, label: 'Tail', note: 'n' }] }] } as never)
    act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    expect(IO.readImageObject(lib, poster.id)!.status).toBe('ready')
    // The detail was Draft: what Approve and queue does (Api.approveImageObjects) for an IO with nothing pending.
    expect(EV.readItems(lib, w.row).some((i) => i.objKind === 'io' && i.objId === detail.id && i.status === 'pending')).toBe(false)
    act(lib, (tx) => IO.setIOStatus(tx, lib, detail.id, 'ready'))
    pub.syncOrders(site)
    const q = readOrders(lib, site, {}).filter((o) => o.itemKey.startsWith('io:'))
    expect(q.map((o) => o.itemKey).sort()).toEqual([`io:${D.ioId}`, `io:${P.ioId}`].sort())
    void IO_TYPES
  })

  it('the CSV fallback reads image_objects.csv', () => {
    const r = ioCsvToResponse([
      { id: 'IO-1', ref: '', n: '', field: 'text.headline', value: 'Saturday' },
      { id: 'IO-1', ref: '20121227-GZ3A6486', n: '', field: 'items.alt', value: 'Stalls.' },
      { id: 'IO-1', ref: '20121227-GZ3A6486', n: '1', field: 'marks.label', value: 'Racket tail' },
      { id: 'IO-1', ref: '20121227-GZ3A6486', n: '1', field: 'marks.note', value: 'Paddles.' }
    ])
    expect(r).toEqual([{ id: 'IO-1', text: { headline: 'Saturday' }, items: [{ ref: '20121227-GZ3A6486', alt: 'Stalls.' }], marks: [{ ref: '20121227-GZ3A6486', n: 1, label: 'Racket tail', note: 'Paddles.' }] }])
  })
})
