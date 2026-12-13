// 0.6.0: publishing to websites (spec §10). Eligibility, precision, privacy, determinism, differences,
// image cache, R2 upload, the GitHub commit (fake server), watching, rollback, Save to folder, Check a delivery.
import fs from 'fs'
import path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { ExifTool } from 'exiftool-vendored'
import * as OS from '../src/main/services/objectsites'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as Fe from '../src/main/services/features'
import { runImport } from '../src/main/services/importer'
import { selectContent, buildRecords, diffAgainst, recordHash, type Ledger } from '../src/main/services/publish/build'
import { prepare, deliveryFiles, checkDelivery } from '../src/main/services/publish/delivery'
import { makeImages, lookupImages } from '../src/main/services/publish/images'
import { Publisher, type Progress } from '../src/main/services/publish/run'
import type { Site } from '../src/shared/types'
import { freshDir } from './helpers'

const et = new ExifTool({ maxProcs: 1 })
afterAll(async () => { await et.end() })
const hasGps = async (f: string): Promise<boolean> => Object.keys(await et.read(f)).some((k) => /^GPS/.test(k) && k !== 'GPSVersionID')

async function jpeg(file: string, tags: Record<string, unknown>, color: { r: number; g: number; b: number }, w = 2400, h = 1600): Promise<void> {
  await sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><circle cx="${w / 3}" cy="${h / 2}" r="${h / 4}" fill="white"/></svg>`) }])
    .jpeg().toFile(file)
  await et.write(file, tags as never, ['-overwrite_original'])
}

interface Fx {
  lib: Library
  site: Site
  ids: number[] // photo row ids: 0 Cocoa (GPS, people Ann private), 1 private place, 2 approximate, 3 Private photo
  ser: number
  priv: number
  nodes: Record<string, number>
}

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))

async function fixture(name: string): Promise<Fx> {
  const root = freshDir(name)
  const pics = path.join(root, 'pics')
  fs.mkdirSync(pics)
  const base = { Model: 'Canon EOS 5D Mark III', LensModel: 'EF24-105mm f/4L IS USM', FNumber: 8, ISO: 200, ExposureTime: '1/250', FocalLength: 47, SerialNumber: '012345678901', Creator: 'W. Johnatty', Rights: '© 2013 W. Johnatty' }
  await jpeg(path.join(pics, '20130115-GZ3A7589.jpg'), { ...base, Title: 'Cocoa pods', DateTimeOriginal: '2013:01:15 09:00:00', GPSLatitude: 10.6574321, GPSLatitudeRef: 'N', GPSLongitude: -61.5172109, GPSLongitudeRef: 'W', GPSAltitude: 42.54, GPSAltitudeRef: 0 }, { r: 60, g: 120, b: 80 })
  await jpeg(path.join(pics, '20130115-GZ3A7590.jpg'), { ...base, Title: 'A private garden', DateTimeOriginal: '2013:01:15 10:00:00', GPSLatitude: 10.7, GPSLatitudeRef: 'N', GPSLongitude: -61.3, GPSLongitudeRef: 'W' }, { r: 200, g: 150, b: 60 })
  await jpeg(path.join(pics, '20130116-GZ3A7600.jpg'), { ...base, Title: 'Estate road', DateTimeOriginal: '2013:01:16 08:00:00', GPSLatitude: 11.2, GPSLatitudeRef: 'N', GPSLongitude: -60.7, GPSLongitudeRef: 'W' }, { r: 40, g: 90, b: 160 }, 1600, 2400)
  await jpeg(path.join(pics, '20130116-GZ3A7601.jpg'), { ...base, Title: 'Not for the web', DateTimeOriginal: '2013:01:16 09:00:00' }, { r: 150, g: 60, b: 90 })
  const lib = Library.create(path.join(root, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const r = await runImport(lib, { folder: pics, recursive: false })
  if ('needsChoice' in r) throw new Error('duplicates')
  const ids = C.readPhotos(lib).sort((a, b) => a.rawKey.localeCompare(b.rawKey)).map((p) => p.id)
  lib.action('shoot', (tx) => C.createShoot(tx, lib, 'Cocoa estates', 'COCO', ids))
  lib.action('names', (tx) => C.assignNames(tx, lib, ids))
  const tree = (k: string): number => C.readTrees(lib).find((t) => t.key === k)!.id
  const nodes: Record<string, number> = {}
  lib.action('nodes', (tx) => {
    nodes.living = C.createNode(tx, lib, tree('subject'), null, 'Living things')
    nodes.cocoa = C.createNode(tx, lib, tree('subject'), nodes.living, 'Cocoa')
    tx.set('nodes', nodes.cocoa, 'description', 'Cocoa estates and their trees.')
    nodes.secret = C.createNode(tx, lib, tree('subject'), null, 'Secret things')
    tx.set('nodes', nodes.secret, 'domain', 'private')
    nodes.ann = C.createNode(tx, lib, tree('people'), null, 'Ann Example')
    tx.set('nodes', nodes.ann, 'domain', 'private')
    nodes.maracas = C.createNode(tx, lib, tree('place'), null, 'Maracas Bay')
    const tt = C.readNodes(lib).find((n) => n.label === 'Trinidad and Tobago')!.id
    nodes.trinidad = C.readNodes(lib).find((n) => n.label === 'Trinidad')!.id
    nodes.northern = C.createNode(tx, lib, tree('location'), nodes.trinidad, 'Northern Range')
    tx.set('nodes', nodes.northern, 'lat', 10.7123456)
    tx.set('nodes', nodes.northern, 'lon', -61.3123456)
    void tt
  })
  lib.action('assign', (tx) => {
    C.assignNode(tx, lib, [ids[0], ids[1], ids[2]], nodes.cocoa)
    C.assignNode(tx, lib, [ids[0]], nodes.ann)
    C.assignNode(tx, lib, [ids[0]], nodes.secret)
    C.assignNode(tx, lib, [ids[0], ids[1]], nodes.maracas)
    C.assignNode(tx, lib, [ids[0], ids[1], ids[2]], nodes.northern)
    C.applyEdits(tx, [ids[1]], [{ field: 'privatePlace', value: true }])
    C.applyEdits(tx, [ids[2]], [{ field: 'precision', value: 'approximate' }])
    C.applyEdits(tx, [ids[3]], [{ field: 'privacy', value: 'private' }])
    C.applyEdits(tx, ids, [{ field: 'alt', value: 'A photograph' }, { field: 'caption', value: 'From the Northern Range.' }])
  })
  const sid = lib.action('site', (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', bucket: 'cynmark-images', folder: 'fotografia', publicBase: 'https://img.example/fotografia', endpoint: 'https://acct.r2.example' } })).value
  const ser = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'Cocoa estates of the Northern Range', primaryNodeId: nodes.cocoa, photoIds: [ids[0], ids[1], ids[2]] })).value!
  lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(ser)
  const priv = lib.action('s2', (tx) => S.createSeries(tx, lib, { title: 'Family day', primaryNodeId: nodes.cocoa, photoIds: [ids[0]] })).value!
  lib.action('tick', (tx) => { W.tickSeries(tx, lib, sid, [ser], true); W.tickPhotos(tx, lib, sid, [ids[3]], true) })
  // 0.9: only photos in a published Story publish. One Story holds the Collection's photos (and the Private one).
  lib.action('story', (tx) => { const st = S.storyFromPhotos(tx, lib, ser, [ids[0], ids[1], ids[2], ids[3]], 'The estates'); S.setStoryPublished(tx, lib, ser, [st], true) })
  const site = W.readSites(lib).find((x) => x.id === sid)!
  return { lib, site, ids, ser, priv, nodes }
}

const pubId = (fx: Fx, i: number): string => C.readPhotos(fx.lib, [fx.ids[i]])[0].publicId!

describe('Choosing and records (standard 4–6)', () => {
  let fx: Fx
  beforeAll(async () => { fx = await fixture('v060rec') }, 60000)

  it('eligibility: Private photo blocked; Private Series absent; Private and Internal nodes left out', () => {
    const c = selectContent(fx.lib, fx.site)
    expect(c.photos.map((p) => p.id)).toEqual([fx.ids[0], fx.ids[1], fx.ids[2]])
    expect(c.blocked).toEqual([{ photoId: fx.ids[3], label: pubId(fx, 3), reason: 'The photo is Private', code: 'PUB-020' }])
    const r = buildRecords(fx.lib, c, new Map())
    const p0 = r.photos[0]
    expect(p0.series).toEqual([{ id: r.series[0].id, part: 2, parts: ['p2'], order: 1 }]) // the Private Collection is not named
    expect(r.series.map((s) => s.title)).toEqual(['Cocoa estates of the Northern Range'])
    expect(p0.facets.people).toEqual([])
    expect(p0.facets.subject).toEqual([C.readNodes(fx.lib).find((n) => n.id === fx.nodes.cocoa)!.publicId])
    const all = JSON.stringify(r)
    expect(all).not.toContain('Ann Example')
    expect(all).not.toContain('Secret things')
    expect(r.facets.nodes.map((n) => n.label).sort()).toEqual(['Cocoa', 'Living things', 'Maracas Bay'])
    expect(r.facets.nodes.find((n) => n.label === 'Cocoa')).toMatchObject({ photoCount: 3, seriesCount: 1, parent: r.facets.nodes.find((n) => n.label === 'Living things')!.id })
    expect(r.facets.nodes.find((n) => n.label === 'Living things')!.photoCount).toBe(3)
  })

  it('positions: full accuracy and elevation at the site setting; private place none; approximate uses the Location entry', () => {
    const r = buildRecords(fx.lib, selectContent(fx.lib, fx.site), new Map())
    const [p0, p1, p2] = r.photos
    expect(p0.position).toEqual({ lat: 10.657432, lon: -61.517211, precision: 'site', elevation: 42.5 })
    expect(p1.position).toBeNull()
    expect(p1.facets.place).toEqual([]) // a private place drops its Place
    expect(r.locations.find((l) => l.id === p1.location)!.label).toBe('Trinidad') // and keeps only the region level
    expect(p2.position).toEqual({ lat: 10.712346, lon: -61.312346, precision: 'approximate', elevation: null })
    expect(p0.camera).toEqual({ body: 'Canon EOS 5D Mark III', lens: 'EF24-105mm f/4L IS USM', focal: 47, aperture: 8, shutter: '1/250', iso: 200 })
    // At 3 decimals and no elevation.
    fx.lib.action('acc', (tx) => W.updateSite(tx, fx.lib, fx.site.id, { decimals: 3, config: { elevation: false } }))
    const s3 = W.readSites(fx.lib).find((x) => x.id === fx.site.id)!
    const r3 = buildRecords(fx.lib, selectContent(fx.lib, s3), new Map())
    expect(r3.photos[0].position).toEqual({ lat: 10.657, lon: -61.517, precision: 'site', elevation: null })
    expect(r3.series[0].parts[0].position).toEqual({ lat: 10.657, lon: -61.517 })
    fx.lib.undo()
  })

  it('records are deterministic: same library twice gives identical data files apart from createdAt and publishId', async () => {
    const { images } = await makeImages(fx.lib, fx.site, selectContent(fx.lib, fx.site).photos)
    const a = prepare(fx.lib, fx.site, null, images)
    const b = prepare(fx.lib, fx.site, null, images, ['P-0001'])
    expect(b.publishId).toBe('P-0002')
    const fa = deliveryFiles(a, { appVersion: '0.6.0', note: '', createdAt: 'x' }, images).files
    const fb = deliveryFiles(b, { appVersion: '0.6.0', note: '', createdAt: 'x' }, images).files
    for (const f of fa) {
      const g = fb.find((x) => x.path === f.path)!
      if (f.path === 'manifest.json') expect(g.text!.replace('P-0002', 'P-0001')).toBe(f.text)
      else expect(g.text).toBe(f.text)
    }
  }, 60000)

  it('differences against a ledger: one title edit changes one record; removal gives a redirect', async () => {
    const { images } = await makeImages(fx.lib, fx.site, selectContent(fx.lib, fx.site).photos)
    const p = prepare(fx.lib, fx.site, null, images)
    const ledger: Ledger = { latest: 'P-0001', images: p.diff.imageHashes, records: p.diff.recordHashes }
    expect(prepare(fx.lib, fx.site, ledger, images).diff).toMatchObject({ newPhotos: [], changedPhotos: [], removedPhotos: [], imagesToSend: [] })
    fx.lib.action('t', (tx) => C.applyEdits(tx, [fx.ids[2]], [{ field: 'caption', value: 'A new caption.' }]))
    const d2 = prepare(fx.lib, fx.site, ledger, images).diff
    expect(d2.changedPhotos).toEqual([pubId(fx, 2)])
    expect(d2.changedSeries).toEqual([]) // a caption is not part of the Series record
    // Untick the Series: its photos and the Series are removed, with redirects.
    fx.lib.action('u', (tx) => W.tickSeries(tx, fx.lib, fx.site.id, [fx.ser], false))
    const p3 = prepare(fx.lib, fx.site, ledger, images)
    expect(p3.diff.removedPhotos.sort()).toEqual([pubId(fx, 0), pubId(fx, 1), pubId(fx, 2)].sort())
    expect(p3.diff.removedSeries).toHaveLength(1)
    expect(p3.withdrawn.find((w) => w.type === 'series')).toMatchObject({ slugs: ['cocoa-estates-of-the-northern-range'] })
    expect(p3.withdrawn.find((w) => w.type === 'photo')!).toHaveProperty('redirect')
    fx.lib.undo()
    fx.lib.undo()
  }, 60000)

  it('Feature Stories: listed in features.json with roles, and on each photo, without changing anything else', () => {
    const st = fx.lib.action('f', (tx) => {
      const id = S.storyFromPhotos(tx, fx.lib, fx.ser, [fx.ids[2], fx.ids[0], fx.ids[3]], 'Pepper in Moruga')
      S.updatePart(tx, fx.lib, fx.ser, id, { kind: 'feature' })
      S.setPhotoRole(tx, fx.lib, fx.ser, id, [fx.ids[2]], 'key')
      S.setStoryPublished(tx, fx.lib, fx.ser, [id], true)
      return id
    }).value
    const r = buildRecords(fx.lib, selectContent(fx.lib, fx.site), new Map())
    const f = r.features.find((x) => x.slug === 'pepper-in-moruga')!
    expect(f.photos).toEqual([pubId(fx, 0), pubId(fx, 2)]) // Collection order; the Private photo is left out
    expect(f.roles).toEqual({ [pubId(fx, 0)]: 'cover', [pubId(fx, 2)]: 'key' })
    expect(f).toMatchObject({ series: r.series[0].id, published: true, package: false })
    expect(r.photos[0].features).toEqual(['pepper-in-moruga'])
    expect(r.photos[1].features).toEqual([])
    void st
    fx.lib.undo()
  })
})

describe('Images, sidecars and privacy (standard 7–8)', () => {
  let fx: Fx
  beforeAll(async () => { fx = await fixture('v060img') }, 60000)

  it('makes the sizes once (cache), never enlarges, keeps camera details, removes all GPS and serial numbers', async () => {
    const photos = selectContent(fx.lib, fx.site).photos
    const a = await makeImages(fx.lib, fx.site, photos)
    expect(a.made).toBe(3)
    expect(a.failed).toEqual([])
    const b = await makeImages(fx.lib, fx.site, photos)
    expect(b.made).toBe(0) // second run makes nothing
    const m0 = a.images.get(fx.ids[0])!
    expect([m0.width, m0.height]).toEqual([2000, 1333])
    expect(a.images.get(fx.ids[2])!).toMatchObject({ width: 1333, height: 2000 })
    for (const size of [2000, 1200, 600]) {
      const f = m0.files[size]
      const meta = await sharp(f).metadata()
      expect(Math.max(meta.width!, meta.height!)).toBe(size)
      expect(await hasGps(f)).toBe(false)
      const t = await et.read(f) as Record<string, unknown>
      expect(t.Model).toBe('Canon EOS 5D Mark III')
      expect(t.LensModel).toBe('EF24-105mm f/4L IS USM')
      expect(t.ISO).toBe(200)
      expect(t.SerialNumber).toBeUndefined()
      expect(t.Identifier).toBe(pubId(fx, 0))
      expect(JSON.stringify(t)).not.toMatch(/GZ3A75/)
    }
    // A changed photo is remade alone.
    fx.lib.action('t', (tx) => C.applyEdits(tx, [fx.ids[1]], [{ field: 'title', value: 'A garden' }]))
    const c = await makeImages(fx.lib, fx.site, selectContent(fx.lib, fx.site).photos)
    expect(c.made).toBe(1)
    expect(lookupImages(fx.lib, fx.site, photos).size).toBe(3)
  }, 120000)

  it('the delivery: no camera file names, no file paths, no private.json, positions within the site setting; sidecars carry the published position', async () => {
    const { images } = await makeImages(fx.lib, fx.site, selectContent(fx.lib, fx.site).photos)
    const p = prepare(fx.lib, fx.site, null, images)
    expect(p.audit).toEqual({ passed: true, problems: [] })
    const { files, manifest } = deliveryFiles(p, { appVersion: '0.6.0', note: 'first' }, images)
    expect(files.at(-1)!.path).toBe('manifest.json')
    expect(files.some((f) => f.path.startsWith('images/'))).toBe(false) // R2 site: images go to the bucket
    expect(manifest).toMatchObject({ format: 'facets-export/1', standard: '1.6', publishId: 'P-0001', previousPublishId: null, position: { decimals: 6, elevation: true }, images: { store: 'r2', base: 'https://img.example/fotografia', naming: '<size>/<id>-<hash8>.jpg', sent: 3 } })
    const text = files.map((f) => f.text ?? '').join('\n')
    expect(text).not.toMatch(/GZ3A7/)
    expect(text).not.toContain('pics')
    const x0 = files.find((f) => f.path === `xmp/${pubId(fx, 0)}.xmp`)!.text!
    expect(x0).toContain('<exif:GPSLatitude>10,39.44592N</exif:GPSLatitude>')
    expect(x0).toContain('<exif:GPSAltitude>425/10</exif:GPSAltitude>')
    expect(x0).toContain('<tiff:Model>Canon EOS 5D Mark III</tiff:Model>')
    expect(x0).toContain('Subject|Living things|Cocoa')
    expect(x0).not.toContain('Ann Example')
    const x1 = files.find((f) => f.path === `xmp/${pubId(fx, 1)}.xmp`)!.text!
    expect(x1).not.toContain('GPSLatitude') // private place
  }, 60000)

  it('0.10.3: a camera file name in a text is cleaned before it leaves (never a stop)', async () => {
    fx.lib.action('t', (tx) => C.applyEdits(tx, [fx.ids[0]], [{ field: 'note', value: 'See 20130115-GZ3A7589 for the original.' }]))
    const { images } = await makeImages(fx.lib, fx.site, selectContent(fx.lib, fx.site).photos)
    const p = prepare(fx.lib, fx.site, null, images)
    expect(p.audit.passed).toBe(true)
    expect(JSON.stringify(p.records.photos)).not.toContain('20130115-GZ3A7589')
    fx.lib.undo()
  }, 60000)

  it('a repository-store site gets the images in the delivery, and Check a delivery reads them', async () => {
    fx.lib.action('s', (tx) => W.updateSite(tx, fx.lib, fx.site.id, { config: { imageStore: 'repository' } }))
    const site = W.readSites(fx.lib).find((x) => x.id === fx.site.id)!
    const { images } = await makeImages(fx.lib, site, selectContent(fx.lib, site).photos)
    const p = prepare(fx.lib, site, null, images)
    const { files } = deliveryFiles(p, { appVersion: '0.6.0', note: '' }, images)
    const dir = path.join(freshDir('v060chk'), 'P-0001')
    const { writeDeliveryFolder } = await import('../src/main/services/publish/delivery')
    writeDeliveryFolder(dir, files)
    expect(fs.existsSync(path.join(dir, 'images', '2000', `${pubId(fx, 0)}.jpg`))).toBe(true)
    const rep = await checkDelivery(dir, hasGps)
    expect(rep.lines.filter((l) => l.ok === false)).toEqual([])
    expect(rep.ok).toBe(true)
    expect(rep.photos).toHaveLength(3)
    expect(rep.photos[0].sizes.map((s) => s.size)).toEqual([2000, 1200, 600])
    expect(rep.lines.map((l) => l.text).join('\n')).toMatch(/No GPS inside any image/)
    // A tampered delivery is caught.
    fs.writeFileSync(path.join(dir, 'private.json'), '{}')
    const photosJson = JSON.parse(fs.readFileSync(path.join(dir, 'photos.json'), 'utf8'))
    photosJson[0].title = 'Changed by hand'
    fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(photosJson))
    const bad = await checkDelivery(dir, hasGps)
    expect(bad.ok).toBe(false)
    expect(bad.lines.filter((l) => l.ok === false).map((l) => l.text).join(' ')).toMatch(/private\.json.*|does not match/)
    fx.lib.undo()
  }, 60000)
})

// ---------------------------------------------------------------- a fake GitHub + R2 + image host

interface FakeOpts { receiver?: boolean; refuse?: boolean; webFail?: boolean; failPut?: boolean; moveBranchOnce?: boolean; noChecks?: boolean }

function fakeWorld(opts: FakeOpts = {}) {
  let n = 0
  const trees = new Map<string, Map<string, string>>()
  const commits = new Map<string, { tree: string; parents: string[]; message: string }>()
  const r2 = new Map<string, Buffer>()
  const r2Puts: string[] = []
  const dispatches: unknown[] = []
  const pushes: { message: string; added: string[]; deleted: string[] }[] = []
  const t0 = new Map<string, string>()
  if (opts.receiver) {
    t0.set('.github/workflows/receive.yml', 'on: push')
    t0.set('.github/workflows/rollback.yml', 'on: workflow_dispatch')
  }
  trees.set('t0', t0)
  commits.set('c0', { tree: 't0', parents: [], message: 'init' })
  let head = 'c0'
  let moved = false
  const runs: { head_sha: string; path: string; status: string; conclusion: string; html_url: string; id: number; created_at: string }[] = []
  const files = (): Map<string, string> => trees.get(commits.get(head)!.tree)!

  function siteProcess(commitSha: string): void {
    // What the site's receiving job does (standard 10.3), in brief.
    const fsx = new Map(files())
    let pid = ''
    const dirs = [...new Set([...fsx.keys()].filter((k) => k.startsWith('incoming/')).map((k) => k.split('/')[1]))]
    for (const d of dirs) {
      const man = fsx.get(`incoming/${d}/manifest.json`)
      if (!man) continue
      const m = JSON.parse(man)
      pid = m.publishId
      for (const k of [...fsx.keys()]) if (k.startsWith(`incoming/${d}/`)) fsx.delete(k)
      if (opts.refuse) {
        fsx.set(`reports/${d}-refused.md`, `# Refused\nRefused: a coordinate has too many decimals. Nothing was published.\n`)
      } else {
        const old = fsx.has('content/published.json') ? JSON.parse(fsx.get('content/published.json')!) : { history: [] }
        fsx.set('content/published.json', JSON.stringify({ site: 'fotografia', latest: m.publishId, publishedAt: '2026-12-10T14:41:12-04:00', images: m.imageHashes, records: m.recordHashes, history: [...old.history, { id: m.publishId, at: 'now', commit: 'site' + n, added: 0, changed: 0, removed: 0, rollbackOf: null }] }))
      }
    }
    const t = 't' + ++n
    trees.set(t, fsx)
    const c = 'c' + ++n
    commits.set(c, { tree: t, parents: [head], message: pid ? `Publish ${pid}: done` : 'site' })
    head = c
    runs.push({ head_sha: commitSha, path: '.github/workflows/receive.yml', status: 'completed', conclusion: opts.refuse ? 'failure' : 'success', html_url: `https://github.com/run/${n}`, id: n, created_at: 'now' })
  }

  const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
    const u = new URL(url)
    const method = init?.method ?? 'GET'
    // ---- image host
    if (u.host === 'img.example') {
      const key = 'cynmark-images' + u.pathname
      return r2.has(key) ? new Response(method === 'HEAD' ? null : new Uint8Array(r2.get(key)!)) : new Response(null, { status: 404 })
    }
    // ---- R2
    if (u.host === 'acct.r2.example') {
      const key = decodeURIComponent(u.pathname.slice(1))
      if (u.searchParams.get('list-type') === '2') {
        const prefix = 'cynmark-images/' + u.searchParams.get('prefix')
        const keys = [...r2.keys()].filter((k) => k.startsWith(prefix)).map((k) => `<Contents><Key>${k.slice('cynmark-images/'.length)}</Key></Contents>`).join('')
        return new Response(`<ListBucketResult>${keys}</ListBucketResult>`)
      }
      if (method === 'HEAD') return new Response(null, { status: r2.has(key) ? 200 : 404 })
      if (method === 'PUT') {
        if (opts.failPut) return new Response('<Error><Code>InternalError</Code></Error>', { status: 500 })
        r2.set(key, Buffer.from(init!.body as Uint8Array)); r2Puts.push(key); return new Response('')
      }
      if (method === 'DELETE') { r2.delete(key); return new Response(null, { status: 204 }) }
      if (method === 'GET') return r2.has(key) ? new Response(new Uint8Array(r2.get(key)!)) : new Response(null, { status: 404 })
    }
    // ---- GitHub
    const p = u.pathname.replace('/repos/SCMWJTT/photo', '')
    const body = init?.body ? JSON.parse(init.body as string) : null
    const J = (v: unknown, status = 200): Response => (status === 204 ? new Response(null, { status }) : Response.json(v, { status }))
    if (p === '') return J({ full_name: 'SCMWJTT/photo', private: true })
    if (p === '/git/ref/heads/main') {
      if (opts.moveBranchOnce && !moved && pushes.length === 0 && n > 0 && [...commits.values()].some((c) => c.message.startsWith('Facets'))) {
        // someone pushed meanwhile
        moved = true
        const fsx = new Map(files()); fsx.set('README.md', 'x')
        const t = 't' + ++n; trees.set(t, fsx); const c = 'c' + ++n; commits.set(c, { tree: t, parents: [head], message: 'other' }); head = c
      }
      return J({ object: { sha: head } })
    }
    let m = /^\/git\/commits\/(.+)$/.exec(p)
    if (m && method === 'GET') return J({ tree: { sha: commits.get(m[1])!.tree } })
    if (p === '/git/blobs') return J({ sha: 'b' + ++n }, 201)
    if (p === '/git/trees' && method === 'POST') {
      const base = new Map(trees.get(body.base_tree)!)
      for (const e of body.tree) { if (e.sha === null) base.delete(e.path); else base.set(e.path, e.content ?? `<blob ${e.sha}>`) }
      const t = 't' + ++n; trees.set(t, base); return J({ sha: t }, 201)
    }
    if (p === '/git/commits' && method === 'POST') { const c = 'c' + ++n; commits.set(c, { tree: body.tree, parents: body.parents, message: body.message }); return J({ sha: c, html_url: 'https://github.com/c/' + c }, 201) }
    if (p === '/git/refs/heads/main' && method === 'PATCH') {
      const c = commits.get(body.sha)!
      if (c.parents[0] !== head) return J({ message: 'Update is not a fast forward' }, 422)
      const before = files()
      head = body.sha
      const after = files()
      pushes.push({ message: c.message, added: [...after.keys()].filter((k) => !before.has(k)), deleted: [...before.keys()].filter((k) => !after.has(k)) })
      if (opts.receiver) siteProcess(body.sha)
      return J({ object: { sha: head } })
    }
    m = /^\/git\/trees\/dir:(.+)$/.exec(p)
    if (m) return J({ tree: [...files().keys()].filter((k) => k.startsWith(`incoming/${m![1]}/`)).map((k) => ({ path: k.slice(`incoming/${m![1]}/`.length), type: 'blob' })) })
    if (p === '/contents/incoming') {
      const dirs = [...new Set([...files().keys()].filter((k) => k.startsWith('incoming/')).map((k) => k.split('/')[1]))]
      return dirs.length ? J(dirs.map((d) => ({ name: d, type: 'dir', sha: 'dir:' + d }))) : J({ message: 'Not Found' }, 404)
    }
    m = /^\/contents\/(.+)$/.exec(p)
    if (m) { const f = files().get(decodeURIComponent(m[1])); return f === undefined ? J({ message: 'Not Found' }, 404) : new Response(f) }
    if (p === '/commits' && method === 'GET') { const out: unknown[] = []; for (let c: string | undefined = head; c && commits.has(c); c = commits.get(c)!.parents[0]) out.push({ sha: c, html_url: 'https://github.com/c/' + c, commit: { message: commits.get(c)!.message } }); return J(out) }
    m = /^\/commits\/(.+)\/check-runs$/.exec(p)
    if (m && opts.noChecks) return J({ message: 'Resource not accessible by personal access token' }, 403)
    if (m) return J({ check_runs: [{ name: 'Cloudflare Pages', status: 'completed', conclusion: opts.webFail ? 'failure' : 'success', output: { title: opts.webFail ? 'Building' : 'Deployed' }, details_url: 'https://dash.cloudflare/x' }] })
    if (p === '/actions/runs') return J({ workflow_runs: runs.filter((r) => r.head_sha === u.searchParams.get('head_sha')) })
    if (p === '/actions/workflows/rollback.yml/dispatches') { dispatches.push(body); return J(null, 204) }
    return J({ message: 'Not Found ' + p }, 404)
  }
  return { fetchFn, r2, r2Puts, pushes, dispatches, files, get head() { return head } }
}

function publisherFor(fx: Fx, world: ReturnType<typeof fakeWorld>, events: Progress[] = []): Publisher {
  const keyVals: Record<string, string> = { github: 'KEY', r2Id: 'ID', r2Secret: 'SECRET' }
  return new Publisher({
    lib: () => fx.lib,
    keys: { get: (_l, _s, n) => keyVals[n] },
    fetch: world.fetchFn,
    emit: (p) => events.push(p),
    appVersion: '0.6.0',
    readGps: hasGps,
    sleep: async () => {},
    pollMs: 0
  })
}

describe('Publishing (fake GitHub and R2)', () => {
  it('a site without its receiving job yet: images uploaded first, one commit to incoming/P-0001, delivery waits', async () => {
    const fx = await fixture('v060pub1')
    const world = fakeWorld()
    const events: Progress[] = []
    const pub = publisherFor(fx, world, events)
    const pv = await pub.preview(fx.site.id)
    expect(pv.counts).toMatchObject({ photos: 3, series: 1, newPhotos: 3, changedPhotos: 0, removedPhotos: 0, imagesToMake: 3 })
    expect(pv.canPublish).toBe(true)
    expect(pv.summary).toBe('1 order ready: 3 new photos, 1 new Collection.')
    expect(pv.orders.map((o) => [o.kind, o.action])).toEqual([['collection', 'publish']])
    const r = await pub.publish(fx.site.id, 'first')
    expect(r).toMatchObject({ publishId: 'P-0001', state: 'waiting' })
    expect(world.r2Puts).toHaveLength(9) // 3 photos × 3 sizes
    expect(world.r2Puts[0]).toMatch(/^cynmark-images\/fotografia\/(2000|1200|600)\/COCO-0000\d-[0-9a-f]{8}\.jpg$/)
    expect(world.pushes).toHaveLength(1)
    const added = world.pushes[0].added
    expect(added.every((f) => f.startsWith('incoming/P-0001/'))).toBe(true)
    expect(added).toContain('incoming/P-0001/manifest.json')
    expect(added.filter((f) => f.endsWith('.jpg'))).toEqual([])
    expect(world.pushes[0].message).toBe('Facets P-0001: 3 new, 0 changed, 0 removed')
    expect(pub.history(fx.site.id)[0]).toMatchObject({ publishId: 'P-0001', state: 'waiting', note: 'first' })
    expect(events.map((e) => e.step)).toEqual(expect.arrayContaining(['checking', 'images', 'uploading', 'sending', 'waiting']))
    expect(fs.existsSync(path.join(fx.lib.dir, 'exports', 'sites', 'fotografia', 'P-0001', 'manifest.json'))).toBe(true)
    // 0.11: with nothing ordered, nothing goes.
    await expect(pub.publish(fx.site.id, '')).rejects.toThrow(/Nothing is Ready/)
    // A second job (a caption changed) replaces the waiting delivery and uploads nothing new.
    world.r2Puts.length = 0
    fx.lib.action('cap', (tx) => C.applyEdits(tx, [fx.ids[0]], [{ field: 'caption', value: 'Pods on the tree.' }]))
    const r2 = await pub.publish(fx.site.id, '')
    expect(r2.publishId).toBe('P-0002')
    expect(world.r2Puts).toHaveLength(0)
    expect(world.pushes[1].deleted.every((f) => f.startsWith('incoming/P-0001/'))).toBe(true)
    expect([...world.files().keys()].filter((k) => k.startsWith('incoming/')).every((k) => k.startsWith('incoming/P-0002/'))).toBe(true)
  }, 120000)

  it('with a receiving job: live, recorded, globe state follows the ledger; a second publish changes nothing; rollback is dispatched', async () => {
    const fx = await fixture('v060pub2')
    const world = fakeWorld({ receiver: true })
    const pub = publisherFor(fx, world)
    const r = await pub.publish(fx.site.id, '')
    expect(r).toMatchObject({ publishId: 'P-0001', state: 'live' })
    expect(pub.history(fx.site.id)[0]).toMatchObject({ state: 'live', reportUrl: expect.stringMatching(/^https:\/\/github\.com\/run\//) })
    const live = fx.ids.map((id) => C.readPhotos(fx.lib, [id])[0])
    expect(live.slice(0, 3).map((p) => p.sites)).toEqual([[fx.site.id], [fx.site.id], [fx.site.id]])
    expect(live[3].sites).toEqual([])
    expect(S.readSeriesFull(fx.lib, [fx.ser])[0].sitesLive).toEqual([fx.site.id])
    expect(S.readSeriesFull(fx.lib, [fx.ser])[0].slugFrozen).toBe(true)
    // Nothing changed: nothing new to send.
    const pv = await pub.preview(fx.site.id)
    expect(pv.counts).toMatchObject({ newPhotos: 0, changedPhotos: 0, removedPhotos: 0, imagesToSend: 0, imagesToMake: 0 })
    expect(pv.publishId).toBe('P-0002')
    // Remove one photo from the Series selection: it is listed for removal.
    fx.lib.action('rm', (tx) => S.removeMembers(tx, fx.lib, fx.ser, [fx.ids[2]]))
    const pv2 = await pub.preview(fx.site.id)
    expect(pv2.lists.removed.map((x) => x.id)).toEqual([pubId(fx, 2)])
    const r2 = await pub.publish(fx.site.id, '')
    expect(r2.state).toBe('live')
    expect(C.readPhotos(fx.lib, [fx.ids[2]])[0].sites).toEqual([])
    // Roll back.
    const rb = await pub.rollbackPreview(fx.site.id, 'P-0001')
    expect(rb).toEqual({ undoes: ['P-0002'], latest: 'P-0002' })
    await pub.rollback(fx.site.id, 'P-0001')
    expect(world.dispatches).toEqual([{ ref: 'main', inputs: { to: 'P-0001' } }])
    expect(pub.history(fx.site.id)[0]).toMatchObject({ state: 'rollback', rollbackOf: 'P-0001' })
  }, 120000)

  it('0.10.4: every publish writes a log; a failed website build is said plainly and kept on the publish', async () => {
    const fx = await fixture('v060pub7')
    const world = fakeWorld({ receiver: true })
    const pub = publisherFor(fx, world)
    const r = await pub.publish(fx.site.id, 'first')
    expect(r.message).toMatch(/website build is confirmed/)
    expect(r.result).toBe('live')
    const log = pub.readLog(fx.site.id, 'P-0001')
    expect(log).toMatch(/==== P-0001 · /)
    expect(log).toMatch(/COMMIT  c\d+/)
    expect(log).toMatch(/BUILD  ok: Website built \(Cloudflare Pages\)/)
    expect(pub.history(fx.site.id)[0].hasLog).toBe(true)
    const fx2 = await fixture('v060pub8')
    const bad = fakeWorld({ receiver: true, webFail: true })
    const events: Progress[] = []
    const p2 = publisherFor(fx2, bad, events)
    const r2 = await p2.publish(fx2.site.id, '')
    expect(r2.state).toBe('live')
    expect(r2.message).toMatch(/Website build failed/)
    expect([r2.result, r2.code]).toEqual(['build_failed', 'PUB-202'])
    expect(events.at(-1)).toMatchObject({ step: 'failed', finished: true })
    expect(p2.history(fx2.site.id)[0].error).toMatch(/^Website build failed \(Cloudflare Pages: Building\)/)
    expect(p2.readLog(fx2.site.id, 'P-0001')).toMatch(/BUILD  failed/)
  }, 120000)

  it('a refused delivery is shown with the site\'s reason and nothing is marked live', async () => {
    const fx = await fixture('v060pub3')
    const world = fakeWorld({ receiver: true, refuse: true })
    const events: Progress[] = []
    const r = await publisherFor(fx, world, events).publish(fx.site.id, '')
    expect(r.state).toBe('failed')
    expect(r.message).toMatch(/too many decimals/)
    expect(events.at(-1)).toMatchObject({ step: 'failed', finished: true })
    expect(C.readPhotos(fx.lib, fx.ids).every((p) => p.sites.length === 0)).toBe(true)
  }, 120000)

  it('a failed upload sends nothing to GitHub', async () => {
    const fx = await fixture('v060pub4')
    const world = fakeWorld({ failPut: true })
    await expect(publisherFor(fx, world).publish(fx.site.id, '')).rejects.toThrow(/Uploading images failed, so nothing was sent/)
    expect(world.pushes).toHaveLength(0)
    expect(publisherFor(fx, world).history(fx.site.id)[0]).toMatchObject({ state: 'failed' })
  }, 120000)

  it('the branch moved during sending: the commit is rebuilt on the new head', async () => {
    const fx = await fixture('v060pub5')
    const world = fakeWorld()
    const pub = publisherFor(fx, world)
    // Make the fake move the branch between building the commit and updating the ref.
    const orig = world.fetchFn
    let once = true
    const wrapped = async (url: string, init?: RequestInit): Promise<Response> => {
      if (once && url.endsWith('/git/refs/heads/main') && init?.method === 'PATCH') {
        once = false
        // Simulate someone else's push: answer "not a fast forward".
        return Response.json({ message: 'Update is not a fast forward' }, { status: 422 })
      }
      return orig(url, init)
    }
    const pub2 = new Publisher({ ...(pub as unknown as { d: ConstructorParameters<typeof Publisher>[0] }).d, fetch: wrapped })
    const r = await pub2.publish(fx.site.id, '')
    expect(r.state).toBe('waiting')
    expect(world.pushes).toHaveLength(1)
  }, 120000)

  it('Save to folder writes the same delivery, and Remove images now deletes a photo\'s files from the store', async () => {
    const fx = await fixture('v060pub6')
    const world = fakeWorld()
    const pub = publisherFor(fx, world)
    const target = freshDir('v060save')
    const r = await pub.saveToFolder(fx.site.id, target, '')
    expect(r.folder).toBe(path.join(target, 'P-0001'))
    expect(fs.existsSync(path.join(r.folder, 'manifest.json'))).toBe(true)
    expect(world.r2Puts).toHaveLength(9) // an R2 site still needs its images in the store
    expect(pub.history(fx.site.id)[0]).toMatchObject({ state: 'by_hand' })
    const rep = await pub.check(r.folder)
    expect(rep.lines.filter((l) => l.ok === false)).toEqual([])
    expect(rep.lines.map((l) => l.text).join('\n')).toMatch(/Images checked at the public address: 3 photos, all sizes found/)
    const out = await pub.removeImagesNow(fx.site.id, [pubId(fx, 0)])
    expect(out.removed).toBe(3)
    expect([...world.r2.keys()].some((k) => k.includes(pubId(fx, 0)))).toBe(false)
  }, 120000)
})

describe('Record hashes', () => {
  it('a record hash is the hash of its JSON as written', () => {
    const rec = { id: 'X', a: 1 }
    expect(recordHash(rec)).toMatch(/^sha256:[0-9a-f]{64}$/)
    expect(diffAgainst({ photos: [], series: [], facets: { trees: [], nodes: [] }, locations: [], shoots: [], features: [], photoByRow: new Map(), seriesByRow: new Map() }, { records: { 'photo:A': 'x' } }).removedPhotos).toEqual(['A'])
  })
})

// ---------------------------------------------------------------- 0.11 acceptance (spec §12)

describe('0.11: orders and jobs (spec §12)', () => {
  const readDelivery = (fx: Fx, pid: string, file: string): unknown => JSON.parse(fs.readFileSync(path.join(fx.lib.dir, 'exports', 'sites', 'fotografia', pid, file), 'utf8'))
  const storyId = (fx: Fx): number => S.readSeriesFull(fx.lib, [fx.ser])[0].parts[0].id

  it('1. two destinations: each receives only its approved changes; a cancelled or blocked order stays out', async () => {
    const fx = await fixture('v011a1')
    const world = fakeWorld({ receiver: true })
    const pub = publisherFor(fx, world)
    const test = fx.lib.action('site2', (tx) => W.createSite(tx, fx.lib, 'Test folder', { config: { url: 'https://test.example', imageStore: 'repository' } as never })).value
    fx.lib.action('tick2', (tx) => W.tickSeries(tx, fx.lib, test, [fx.ser], true))
    expect(pub.syncOrders(test).orders).toEqual([]) // 0.14: allowing a site sends nothing by itself
    fx.lib.action('story2', (tx) => OS.setChoice(tx, fx.lib, 'story', [storyId(fx)], test, 'publish'))
    // Blocked for the test destination only (its rule PUB-042 is Block: the Story has no Primary Facet).
    const { setRule } = await import('../src/main/services/publish/rules')
    setRule(fx.lib, test, 'PUB-042', 'block')
    expect(pub.syncOrders(fx.site.id).orders.map((o) => o.status)).toEqual(['warn'])
    expect(pub.syncOrders(test).orders.map((o) => o.status)).toEqual(['blocked'])
    await expect(pub.saveToFolder(test, freshDir('v011a1t'), '')).rejects.toThrow(/Nothing is Ready/)
    expect((await pub.publish(fx.site.id, '')).result).toBe('live')
    // Two updates queued for Fotografia (a photo, a Story); one cancelled: only the other goes.
    fx.lib.action('cap', (tx) => C.applyEdits(tx, [fx.ids[0]], [{ field: 'caption', value: 'A new caption.' }]))
    fx.lib.action('sum', (tx) => S.updatePart(tx, fx.lib, fx.ser, storyId(fx), { summary: 'A new summary.' }))
    const q = pub.syncOrders(fx.site.id).orders
    expect(q.map((o) => [o.kind, o.action]).sort()).toEqual([['photo', 'update'], ['story', 'update']])
    const { cancelOrder } = await import('../src/main/services/publish/orders')
    cancelOrder(fx.lib, q.find((o) => o.kind === 'story')!.id)
    const r = await pub.publish(fx.site.id, '')
    expect(r.publishId).toBe('P-0002')
    const series = readDelivery(fx, 'P-0002', 'series.json') as { parts: { summary: string }[] }[]
    expect(series[0].parts[0].summary).toBe('') // 2. the un-ordered edit stayed out
    const photos = readDelivery(fx, 'P-0002', 'photos.json') as { id: string; caption: string }[]
    expect(photos.find((p) => p.id === pubId(fx, 0))!.caption).toBe('A new caption.')
    expect(pub.jobOrders(fx.site.id, pub.history(fx.site.id)[0].id).map((o) => o.kind)).toEqual(['photo'])
    expect(pub.history(fx.site.id)[0]).toMatchObject({ jobNo: 2, result: 'live', orders: 1 })
  }, 120000)

  it('3. Live means verified: without Checks access "Received, website build not confirmed" (PUB-203); a failing build PUB-202', async () => {
    const fx = await fixture('v011a3')
    const pub = publisherFor(fx, fakeWorld({ receiver: true, noChecks: true }))
    const r = await pub.publish(fx.site.id, '')
    expect([r.result, r.code]).toEqual(['received', 'PUB-203'])
    expect(pub.history(fx.site.id)[0]).toMatchObject({ result: 'received', resultCode: 'PUB-203', resultLabel: 'Received, website build not confirmed' })
    const w = await pub.webStatus(fx.site.id, r.publishId)
    expect(w.text).toMatch(/Checks: Read-only/)
  }, 120000)

  it('4. a Story with no photo that can go lists each photo and its reason; Go to opens the photo', async () => {
    const fx = await fixture('v011a4')
    const pub = publisherFor(fx, fakeWorld({ receiver: true }))
    const st = fx.lib.action('st', (tx) => { const id = S.storyFromPhotos(tx, fx.lib, fx.ser, [fx.ids[3]], 'Only private'); S.setStoryPublished(tx, fx.lib, fx.ser, [id], true); return id }).value
    const o = pub.syncOrders(fx.site.id).orders[0]
    const held = o.checks.filter((c) => c.code === 'PUB-020')
    expect(held.length).toBeGreaterThan(0)
    expect(held[0]).toMatchObject({ level: 'held', target: { kind: 'photo', photoId: fx.ids[3] } })
    expect(held[0].text).toMatch(new RegExp(`^${pubId(fx, 3)}: The photo is Private`))
    expect(o.checks.some((c) => c.code === 'PUB-052' && c.text.includes('Only private'))).toBe(true)
    void st
  }, 120000)

  it('5. rules: PUB-020 at Warn lets a Private photo go and the job log says so; locked rules cannot change', async () => {
    const fx = await fixture('v011a5')
    const pub = publisherFor(fx, fakeWorld({ receiver: true }))
    const { setRule } = await import('../src/main/services/publish/rules')
    expect(() => setRule(fx.lib, fx.site.id, 'PUB-010', 'warn')).toThrow(/locked/)
    setRule(fx.lib, fx.site.id, 'PUB-020', 'warn')
    const r = await pub.publish(fx.site.id, '')
    const photos = readDelivery(fx, r.publishId, 'photos.json') as { id: string }[]
    expect(photos.map((p) => p.id)).toContain(pubId(fx, 3))
    expect(pub.readLog(fx.site.id, r.publishId)).toMatch(/RULE {2}PUB-020 is warn \(default block\)/)
  }, 120000)

  it('6. urgent withdrawal: a live photo made Private queues an urgent Remove; Withdraw now deletes its images and removes it', async () => {
    const fx = await fixture('v011a6')
    const world = fakeWorld({ receiver: true })
    const pub = publisherFor(fx, world)
    await pub.publish(fx.site.id, '')
    const id0 = pubId(fx, 0)
    expect([...world.r2.keys()].some((k) => k.includes(id0))).toBe(true)
    fx.lib.action('priv', (tx) => C.applyEdits(tx, [fx.ids[0]], [{ field: 'privacy', value: 'private' }]))
    const o = pub.syncOrders(fx.site.id).orders.find((x) => x.urgent)!
    expect([o.kind, o.action]).toEqual(['photo', 'remove'])
    const out = await pub.withdrawNow(fx.site.id, o.id)
    expect(out.message).toMatch(/deleted from the image store/)
    expect([...world.r2.keys()].some((k) => k.includes(id0))).toBe(false)
    const photos = readDelivery(fx, 'P-0002', 'photos.json') as { id: string }[]
    expect(photos.map((p) => p.id)).not.toContain(id0)
  }, 120000)

  it('7. upgrade: a site published by 0.10.4 (no published records) reads its last delivery; nothing changes until ordered', async () => {
    const fx = await fixture('v011a7')
    const pub = publisherFor(fx, fakeWorld({ receiver: true }))
    await pub.publish(fx.site.id, '')
    fx.lib.db.prepare('DELETE FROM published_records').run()
    fx.lib.db.prepare('DELETE FROM publish_orders').run()
    const pv = await pub.preview(fx.site.id)
    expect(pv.orders).toEqual([])
    expect(pv.counts).toMatchObject({ newPhotos: 0, changedPhotos: 0, removedPhotos: 0 })
    expect(pub.hasPublished(fx.site.id)).toBe(true)
  }, 120000)
})
