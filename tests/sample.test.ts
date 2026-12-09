// Makes samples/P-0001: a small delivery in the Web Content Standard 1.5 shape, for the website session.
// Runs only when FACETS_SAMPLE=1 (not part of the normal test run).
import fs from 'fs'
import path from 'path'
import { describe, it } from 'vitest'
import sharp from 'sharp'
import { ExifTool } from 'exiftool-vendored'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as A from '../src/main/services/articles'
import * as ST from '../src/main/services/story'
import { runImport } from '../src/main/services/importer'
import { selectContent } from '../src/main/services/publish/build'
import { prepare, deliveryFiles, writeDeliveryFolder, r2Key } from '../src/main/services/publish/delivery'
import { makeImages } from '../src/main/services/publish/images'
import { freshDir } from './helpers'

const run = process.env.FACETS_SAMPLE === '1' ? describe : describe.skip

run('sample delivery', () => {
  it('writes samples/P-0001', async () => {
    const et = new ExifTool({ maxProcs: 1 })
    const root = freshDir('sample')
    const pics = path.join(root, 'pics')
    fs.mkdirSync(pics)
    const shots: [string, string, string, number, number, [number, number, number], string][] = [
      ['20130115-GZ3A7589', 'Cocoa pods on the tree', '2013:01:15 09:14:22', 10.7231456, -61.2914321, [86, 120, 62], 'Ripe pods hang from the trunk of a Trinitario cocoa tree.'],
      ['20130115-GZ3A7602', 'Drying house', '2013:01:15 10:02:10', 10.7235111, -61.2909876, [140, 98, 60], 'Beans dry on sliding trays under a rolling roof.'],
      ['20130115-GZ3A7611', 'Estate road', '2013:01:15 11:40:05', 10.7198765, -61.2954321, [70, 110, 140], 'The road climbs through immortelle shade trees.'],
      ['20160301-GZ3A1204', 'Fermenting boxes', '2016:03:01 08:30:00', 10.7240021, -61.2899912, [120, 70, 50], 'Wet beans ferment for six days in cedar boxes.'],
      ['20160301-GZ3A1219', 'Maracas Bay at dusk', '2016:03:01 18:05:44', 10.7577123, -61.4384456, [60, 70, 120], 'The bay from the North Coast Road lookout.']
    ]
    for (const [raw, title, when, lat, lon, [r, g, b], cap] of shots) {
      const f = path.join(pics, `${raw}.jpg`)
      await sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r, g, b } } })
        .composite([{ input: Buffer.from(`<svg width="2400" height="1600"><circle cx="900" cy="800" r="420" fill="rgba(255,255,255,.28)"/><rect x="1500" y="300" width="600" height="1000" rx="60" fill="rgba(0,0,0,.18)"/></svg>`) }])
        .jpeg({ quality: 85 }).toFile(f)
      await et.write(f, { Title: title, Description: cap, DateTimeOriginal: when, GPSLatitude: lat, GPSLatitudeRef: 'N', GPSLongitude: lon, GPSLongitudeRef: 'W', GPSAltitude: 120.4, GPSAltitudeRef: 0, Model: 'Canon EOS 5D Mark III', LensModel: 'EF24-105mm f/4L IS USM', FNumber: 8, ISO: 200, ExposureTime: '1/250', FocalLength: 47, Creator: 'Sample Photographer', Rights: '© Sample Photographer' } as never, ['-overwrite_original'])
    }
    await et.end()
    const lib = Library.create(path.join(root, 'Sample.facetslib'))
    C.ensureDefaultTrees(lib)
    const r = await runImport(lib, { folder: pics, recursive: false })
    if ('needsChoice' in r) throw new Error('dup')
    const ids = C.readPhotos(lib).sort((a, b) => a.rawKey.localeCompare(b.rawKey)).map((p) => p.id)
    lib.action('shoot', (tx) => { const s = C.createShoot(tx, lib, 'Northern Range estates', 'NRES', ids); tx.set('shoots', s, 'privacy', 'public') })
    lib.action('names', (tx) => C.assignNames(tx, lib, ids))
    const tree = (k: string): number => C.readTrees(lib).find((t) => t.key === k)!.id
    const n: Record<string, number> = {}
    lib.action('nodes', (tx) => {
      n.living = C.createNode(tx, lib, tree('subject'), null, 'Living things')
      n.plants = C.createNode(tx, lib, tree('subject'), n.living, 'Plants')
      n.cocoa = C.createNode(tx, lib, tree('subject'), n.plants, 'Cocoa')
      tx.set('nodes', n.cocoa, 'description', 'Cocoa (*Theobroma cacao*) grown under shade on the estates of the Northern Range.')
      tx.set('nodes', n.living, 'description', 'Plants and animals.')
      tx.set('nodes', n.plants, 'description', 'Trees, crops and flowers.')
      n.processing = C.createNode(tx, lib, tree('activity'), null, 'Cocoa processing')
      tx.set('nodes', n.processing, 'description', 'Fermenting, drying and sorting beans.')
      n.maracas = C.createNode(tx, lib, tree('place'), null, 'Maracas Bay')
      tx.set('nodes', n.maracas, 'description', 'A bay on the north coast of Trinidad.')
      const trinidad = C.readNodes(lib).find((x) => x.label === 'Trinidad')!.id
      n.northern = C.createNode(tx, lib, tree('location'), trinidad, 'Northern Range')
      tx.set('nodes', n.northern, 'lat', 10.72)
      tx.set('nodes', n.northern, 'lon', -61.3)
    })
    lib.action('assign', (tx) => {
      C.assignNode(tx, lib, ids.slice(0, 4), n.cocoa)
      C.assignNode(tx, lib, [ids[1], ids[3]], n.processing)
      C.assignNode(tx, lib, [ids[4]], n.maracas)
      C.assignNode(tx, lib, ids, n.northern)
      C.applyEdits(tx, ids, [{ field: 'alt', value: 'A sample photograph' }, { field: 'licence', value: 'All rights reserved' }])
    })
    const sid = lib.action('site', (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', bucket: 'cynmark-images', folder: 'fotografia', publicBase: 'https://img.cynmark.app/fotografia', endpoint: 'https://example.r2.cloudflarestorage.com' } })).value
    const ser = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'Cocoa estates of the Northern Range', primaryNodeId: n.cocoa, photoIds: ids.slice(0, 4) })).value!
    const coast = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'The north coast', primaryNodeId: n.maracas, photoIds: [ids[4]] })).value!
    lib.action('tick', (tx) => {
      S.updateSeries(tx, lib, ser, { privacy: 'public' })
      S.updateSeries(tx, lib, coast, { privacy: 'public', summary: 'Bays and lookouts along the North Coast Road.' })
      W.tickSeries(tx, lib, sid, [ser, coast], true)
    })
    let later = 0
    let first = 0
    lib.action('s', (tx) => {
      S.updateSeries(tx, lib, ser, { summary: 'Two visits to a working cocoa estate above Maracas Valley, in 2013 and 2016.', narrative: 'The estate still ferments and dries its beans by hand.\n\n# The second visit\n\nIn 2016 the **fermenting boxes** were rebuilt in cedar.', coverPhotoId: ids[0], dateLabel: '2013 and 2016' })
      // A Story tree. "2016 visit" is made first, so "First visit" (made next) sits above it.
      later = S.createPart(tx, lib, ser, null, '2016 visit')
      first = S.createPart(tx, lib, ser, null, 'First visit')
      const drying = S.createPart(tx, lib, ser, first, 'Drying the beans')
      S.addToPart(tx, lib, ser, first, ids.slice(0, 3))
      S.addToPart(tx, lib, ser, drying, [ids[1], ids[2]])
      S.takeOutOfPart(tx, lib, ser, first, [ids[2]])
      S.addToPart(tx, lib, ser, later, [ids[3], ids[1]])
      // 1.5: every Story has its own Facets, from any Facet, independent of the Collection's.
      S.updatePart(tx, lib, ser, first, { coverPhotoId: ids[0], summary: 'January 2013, in the dry season.', writeup: 'The estate house and the **drying racks**.', primaryNodeId: n.cocoa })
      S.setStorySecondary(tx, lib, ser, first, n.maracas, true)
      S.updatePart(tx, lib, ser, drying, { summary: 'Beans on the sliding roofs.', primaryNodeId: n.processing })
      S.updatePart(tx, lib, ser, later, { coverPhotoId: ids[3], summary: 'March 2016: from pod to bean.', primaryNodeId: n.processing })
      // "2016 visit" is a Feature Story with roles: Cover (its cover), Key, Supporting.
      S.updatePart(tx, lib, ser, later, { kind: 'feature', slug: 'cocoa-from-pod-to-bean' })
      S.setPhotoRole(tx, lib, ser, later, [ids[1]], 'key')
      S.setKeyPhotos(tx, lib, ser, first, [ids[0]], true)
      S.setFeatured(tx, lib, ser, ids[0], true)
      S.setSupporting(tx, lib, ser, n.processing, true)
      S.setPlace(tx, lib, ser, n.northern, true)
      S.setStoryPublished(tx, lib, ser, [first, drying, later], true)
      const bay = S.storyFromPhotos(tx, lib, coast, [ids[4]], 'Maracas Bay')
      S.updatePart(tx, lib, coast, bay, { primaryNodeId: n.maracas, summary: 'The bay from the lookout at dusk.' })
      S.setStoryPublished(tx, lib, coast, [bay], true)
      // 1.6 (Facets 0.10): the Story's headline, its own photo texts, sources, an update note; the Collection's origin.
      ST.updateStory(tx, lib, first, { headline: 'Cocoa in the dry season', sources: [{ text: 'Cocoa Research Centre, UWI', url: 'https://sta.uwi.edu/cru/' }], intention: 'Never delivered: this is a working note.' })
      ST.setStoryPhotoTexts(tx, lib, first, [{ photoId: ids[0], title: 'The estate house', caption: 'The estate house above the drying racks, as the Story tells it.' }])
      ST.makeMilestone(tx, lib, 'story', first, { name: 'Return visit added', publicNote: 'Updated December 2026: the return visit' })
      S.updateSeries(tx, lib, ser, { origin: 'Started on a first visit to the estate in 2013.' })
    })
    // A Story that was live under another slug: its old address redirects (redirects.json).
    lib.db.prepare("UPDATE series_parts SET slug = 'first-trip', slug_frozen = 1 WHERE id = ?").run(first)
    lib.action('slug', (tx) => S.updatePart(tx, lib, ser, first, { slug: 'first-visit' }))
    // The Feature article, as a writer returns it (refs, not Photo IDs); Facets stores it and turns refs into Photo IDs.
    const raw = (i: number): string => C.readPhotos(lib, [ids[i]])[0].rawKey
    const proc = C.readNodes(lib).find((x) => x.id === n.processing)!.publicId
    const pkg = path.join(root, 'response', 'feature', 'cocoa-from-pod-to-bean')
    fs.mkdirSync(path.join(pkg, 'illustrations'), { recursive: true })
    fs.writeFileSync(path.join(pkg, 'index.md'), `---\ntitle: "Cocoa: from pod to bean"\nsummary: How a Northern Range estate turns ripe pods into dry beans, step by step.\ncover: ${raw(3)}\ndate: 2026-12-07\nstatus: published\nauthor: Sample Photographer\nwriter: { kind: ai, name: Claude, request: ER-0001 }\ntopics:\n  series: [SER-000001]\n  nodes: [${proc}]\nsections: true\n---\nRipe pods are cut from the trunk, split, and their wet beans scraped into cedar boxes. Six days later they go out to dry.\n\n## Fermenting\n\n{{photo ${raw(3)} wide}}\n\nThe boxes are turned every two days.\n\n## Drying\n\n{{photo ${raw(1)}}}\n\n{{diagram drying-roofs.svg "How the sliding roofs work" alt="Two roofs on rails over a drying floor"}}\n\n## After the estate\n\nThe beans leave in sacks for the cooperative. See {{series SER-000001}}.\n`)
    fs.writeFileSync(path.join(pkg, 'illustrations', 'drying-roofs.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500"><rect x="100" y="300" width="1000" height="40" fill="#8a6d3b"/><rect x="100" y="200" width="480" height="20" fill="#555"/><rect x="620" y="200" width="480" height="20" fill="#555"/><text x="600" y="420" font-size="28" text-anchor="middle">Drying floor; the roofs slide off on rails in the sun</text></svg>')
    fs.writeFileSync(path.join(pkg, 'briefs.md'), '## B1: A photo of the cooperative\n- Kind: photo\n- Status: to do\n')
    const art = A.storeArticle(lib, later, pkg, 'ER-0001')
    if (art.problems.length) throw new Error(art.problems.join('; '))
    const site = W.readSites(lib).find((x) => x.id === sid)!
    const { images } = await makeImages(lib, site, selectContent(lib, site).photos)
    const p = prepare(lib, site, null, images)
    if (!p.audit.passed) throw new Error(p.audit.problems.join('; '))
    const { files } = deliveryFiles(p, { appVersion: '0.9.0-a', note: 'Sample delivery made by the Facets tests', createdAt: '2026-12-07T09:00:00-04:00' }, images)
    const out = path.resolve(__dirname, '..', 'samples', 'P-0001')
    // Only the generated parts: samples/ also holds the owner's own sample Collections (e.g. birdsoftt).
    for (const d of ['P-0001', 'r2']) fs.rmSync(path.resolve(__dirname, '..', 'samples', d), { recursive: true, force: true })
    writeDeliveryFolder(out, files)
    // The images as they would be in R2, for local preview: samples/r2/<site folder>/<size>/<id>-<hash8>.jpg
    for (const ph of p.content.photos) {
      const m = images.get(ph.id)!
      for (const size of site.config.sizes) {
        const key = r2Key(site, size, ph.publicId!, m.hash)
        const target = path.resolve(__dirname, '..', 'samples', 'r2', ...key.split('/'))
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.copyFileSync(m.files[size], target)
      }
    }
    fs.writeFileSync(path.resolve(__dirname, '..', 'samples', 'README.md'), `# Sample delivery (Web Content Standard 1.6)

Made by Facets' tests (\`tests/sample.test.ts\`, run with \`FACETS_SAMPLE=1\`), Facets 0.10.0. © Cynmark Systems Limited.

- \`P-0001/\`: a complete first delivery for **Fotografia** with image store \`r2\`. It is what Facets commits to \`incoming/P-0001/\`:
  - 5 photos (one Shoot \`NRES\`), all in **published Stories** (1.5: only those are delivered).
  - Two Public **Collections** (\`series.json\`; labels \`COL-1\`, \`COL-2\`). \`COL-1\` has a Story tree: "First visit" with the sub-Story "Drying the beans", and "2016 visit", a **Feature Story** (\`kind: feature\`, slug \`cocoa-from-pod-to-bean\`) with photo **roles** (cover, key, supporting). One photo is in two Stories. Every Story has its own slug, \`path\`, cover and Facets (Primary and Secondary from any Facet, not its Collection's). \`COL-2\` has one Story, "Maracas Bay".
  - 1.6: "First visit" has a \`headline\`, \`perspective: "general"\`, its own title and caption for one photo (\`texts\`, by Photo ID: show it on the Story page, the photo's own text elsewhere), \`sources\` and an \`updates\` note; \`COL-1\` has an \`origin\`. Its Intention is a working note and is not in the delivery.
  - Albums in Subject, Activity and Place; \`facets.json\` nodes list the Stories classified under them (\`stories\`, \`storyCount\`).
  - \`redirects.json\`: \`/series/…\` to \`/collections/…\` for both Collections, and one earlier Story slug (\`first-trip\` → \`first-visit\`).
  - \`features.json\` and \`features/cocoa-from-pod-to-bean/\`: the Feature article as stored in Facets (photo refs already turned into Photo IDs; \`briefs.md\` left out), with an SVG diagram.
  - One Location branch, full-accuracy positions with elevation, camera details, public sidecars.
- \`r2/\`: the image files as they would sit in the R2 bucket (\`<site folder>/<size>/<Photo ID>-<hash8>.jpg\`), so a site can be previewed locally by serving this folder in place of \`https://img.cynmark.app\`.

The pictures are synthetic (flat colours). Camera file names never appear anywhere; Facets' privacy check passed.
`)
    lib.close()
  }, 120000)
})
