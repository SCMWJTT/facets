// 0.8.0: the editorial exchange (requests, responses, review), "What's in it" with marked areas, Feature Parts and key
// photos, keyword paths typed as text, export of selected photos, library format 6 and standard 1.4 records.
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import Database from 'better-sqlite3'
import { Library } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { cleanIdentity, setPhotoEditorial } from '../src/main/services/editorial/notes'
import { unzip, zipFolder } from '../src/main/services/editorial/zip'
import { exportPhotos } from '../src/main/services/exporter'
import { buildRecords, readFeatureTags, selectContent } from '../src/main/services/publish/build'
import { findPaths, parsePath } from '../src/shared/kwpath'
import { freshDir, stripFormat6 } from './helpers'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
type Tx = import('../src/main/db/library').Tx
const act = <T>(lib: Library, fn: (tx: Tx) => T): T => lib.action('test', fn).value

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
  const st = lib.db.prepare(`INSERT INTO photos (raw_key, public_id, title, alt, captured, file_path, imported_at, modified_at, lat, lon, location_state, width, height) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const f = path.join(dir, 'pics', `${prefix}${i}.jpg`)
    await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 40 + i * 20, g: 90, b: 140 } } }).jpeg().toFile(f)
    const cap = new Date(Date.UTC(2012, 6, 12, 9, i)).toISOString().slice(0, 19)
    out.push(Number(st.run(`20120712-${prefix}${i}`, `TOBP-${String(i + 1).padStart(5, '0')}`, '', '', cap, f, cap, cap, 11.1497, -60.8395, 'known', 1200, 800).lastInsertRowid))
  }
  return out
}

const tree = (lib: Library, k: string): number => C.readTrees(lib).find((t) => t.key === k)!.id

/** The 1.2 Story request fields (the photo's own titles and captions); 1.3 asks for the Story's own instead. */
const OLD_STORY = ['story.summary', 'story.writeup', 'feature', 'photo.title', 'photo.caption', 'photo.alt', 'photo.keywords']

describe('keyword paths typed as text', () => {
  it('parses paths and finds them in notes', () => {
    expect(parsePath('Birds > Hummingbirds > Copper-rumped')).toEqual({ tree: null, labels: ['Birds', 'Hummingbirds', 'Copper-rumped'] })
    expect(parsePath('Subject: Birds › Herons')).toEqual({ tree: 'Subject', labels: ['Birds', 'Herons'] })
    expect(findPaths('Seen at the feeder. Birds>Humming Birds>Copper Rumped, and a Birds > Tanagers.')).toEqual(['Birds > Humming Birds > Copper Rumped', 'Birds > Tanagers'])
    expect(findPaths('No path here, just 3 > 2.')).toEqual([])
  })

  it('a path goes into the named tree, under an existing keyword of that name, or under Subject › Unsorted', () => {
    const { lib } = newLib('v080paths')
    const subj = tree(lib, 'subject')
    const birds = act(lib, (tx) => C.findOrCreatePath(tx, lib, subj, ['Living things', 'Animals', 'Birds'])!)
    const hb = act(lib, (tx) => C.resolveKeywordPath(tx, lib, 'Birds > Hummingbirds > Copper-rumped'))!
    const nodes = C.readNodes(lib)
    expect(C.readNodes(lib).find((n) => n.id === hb)!.label).toBe('Copper-rumped')
    expect(nodes.find((n) => n.id === nodes.find((x) => x.id === hb)!.parentId)!.parentId).toBe(birds)
    const act1 = act(lib, (tx) => C.resolveKeywordPath(tx, lib, 'Activity > Fishing > Plunge diving'))!
    expect(C.readNodes(lib).find((n) => n.id === act1)!.treeId).toBe(tree(lib, 'activity'))
    const loose = act(lib, (tx) => C.resolveKeywordPath(tx, lib, 'Mangroves > Red mangrove'))!
    const path1: string[] = []
    let n = C.readNodes(lib).find((x) => x.id === loose)
    while (n) { path1.unshift(n.label); n = C.readNodes(lib).find((x) => x.id === n!.parentId) }
    expect(path1).toEqual(['Unsorted', 'Mangroves', 'Red mangrove'])
    // Quick keywords take paths too.
    const ids = lib.db.prepare("INSERT INTO photos (raw_key, file_path, imported_at, modified_at) VALUES ('x', 'x', 'x', 'x')").run().lastInsertRowid as number
    act(lib, (tx) => C.addQuickKeywords(tx, lib, [Number(ids)], ['heron', 'Birds > Hummingbirds > Copper-rumped']))
    expect(C.readPhotos(lib, [Number(ids)])[0].nodes).toContain(hb)
  })
})

describe('what is in a photo, key photos, Feature Parts', () => {
  it('identity entries are cleaned and kept out of the photo\'s modified time', async () => {
    const { lib, dir } = newLib('v080ident')
    const [p] = await addPhotos(lib, dir, 1, 'I')
    expect(cleanIdentity([{ name: ' Gull ', status: 'weird', box: [0.9, 0.9, 0.5, 0.5] }, { name: 'Pelican', status: 'confirmed', box: [0, 0, 0.001, 0.2] }])).toEqual([
      { name: 'Gull', status: 'unknown', node: null, note: '', box: [0.9, 0.9, 0.09999999999999998, 0.09999999999999998] },
      { name: 'Pelican', status: 'confirmed', node: null, note: '', box: null }
    ])
    const before = C.readPhotos(lib, [p])[0].modifiedAt
    act(lib, (tx) => setPhotoEditorial(tx, lib, [p], { brief: 'Diving sequence', identity: [{ name: 'Brown Pelican', status: 'confirmed', box: [0.2, 0.2, 0.3, 0.3] }] }))
    const r = C.readPhotos(lib, [p])[0]
    expect(r.brief).toBe('Diving sequence')
    expect(r.identity[0].box).toEqual([0.2, 0.2, 0.3, 0.3])
    expect(r.modifiedAt).toBe(before)
    lib.undo()
    expect(C.readPhotos(lib, [p])[0].identity).toEqual([])
  })

  it('key photos and Feature Parts reach the records (standard 1.4) and the Feature list', async () => {
    const { lib, dir } = newLib('v080feature')
    const ids = await addPhotos(lib, dir, 4, 'F')
    const subj = tree(lib, 'subject')
    const birds = act(lib, (tx) => C.findOrCreatePath(tx, lib, subj, ['Birds'])!)
    act(lib, (tx) => C.assignNode(tx, lib, ids, birds))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds of Tobago', primaryNodeId: birds, photoIds: ids }))
    const part = act(lib, (tx) => { const p = S.createPart(tx, lib, sid, null, 'Wetlands of Trinidad'); S.addToPart(tx, lib, sid, p, ids.slice(0, 3)); return p })
    act(lib, (tx) => { S.updatePart(tx, lib, sid, part, { kind: 'feature' }); S.setKeyPhotos(tx, lib, sid, part, [ids[1]], true); S.updateSeries(tx, lib, sid, { privacy: 'public' }) })
    const s = S.readSeriesFull(lib, [sid])[0]
    expect([s.parts[0].kind, s.parts[0].slug, s.parts[0].keyPhotos]).toEqual(['feature', 'wetlands-of-trinidad', [ids[1]]])
    // A second Feature Part with the same name gets its own slug.
    const p2 = act(lib, (tx) => { const p = S.createPart(tx, lib, sid, null, 'Wetlands of Trinidad'); S.updatePart(tx, lib, sid, p, { kind: 'feature' }); return p })
    expect(S.readSeriesFull(lib, [sid])[0].parts.find((x) => x.id === p2)!.slug).toBe('wetlands-of-trinidad-2')
    expect(readFeatureTags(lib).find((f) => f.slug === 'wetlands-of-trinidad')!.photos).toEqual(ids.slice(0, 3))
    const siteId = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo' } as never }))
    act(lib, (tx) => { W.tickSeries(tx, lib, siteId, [sid], true); S.setStoryPublished(tx, lib, sid, [part], true) })
    const r = buildRecords(lib, selectContent(lib, W.readSites(lib)[0]), new Map())
    const pr = r.series[0].parts.find((x) => x.name === 'Wetlands of Trinidad')!
    expect([pr.kind, pr.slug, pr.key]).toEqual(['feature', 'wetlands-of-trinidad', ['TOBP-00002']])
    const fr = r.features.find((f) => f.slug === 'wetlands-of-trinidad')!
    expect([fr.series, fr.part, fr.key, fr.photos.length]).toEqual([s.publicId, pr.id, ['TOBP-00002'], 3])
  })

  it('0.10.3: a [VERIFY] marker no longer holds anything back; it is removed from what is sent and logged', async () => {
    const { lib, dir } = newLib('v080verify')
    const ids = await addPhotos(lib, dir, 2, 'V')
    const birds = act(lib, (tx) => C.findOrCreatePath(tx, lib, tree(lib, 'subject'), ['Birds'])!)
    act(lib, (tx) => C.assignNode(tx, lib, ids, birds))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Ibis', primaryNodeId: birds, photoIds: ids }))
    act(lib, (tx) => { S.updateSeries(tx, lib, sid, { privacy: 'public' }); C.applyRowEdits(tx, [{ id: ids[0], field: 'caption', value: 'Ibis [VERIFY: species]' }]) })
    const siteId = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo' } as never }))
    act(lib, (tx) => { W.tickSeries(tx, lib, siteId, [sid], true); const st = S.storyFromPhotos(tx, lib, sid, ids, 'Roost'); S.setStoryPublished(tx, lib, sid, [st], true); S.updateSeries(tx, lib, sid, { coverPhotoId: ids[1] }); S.updatePart(tx, lib, sid, st, { coverPhotoId: ids[1] }) })
    const c = selectContent(lib, W.readSites(lib)[0])
    expect(c.blocked).toEqual([])
    expect(c.photos.map((p) => p.id)).toEqual(ids)
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { summary: 'About 12,000 birds roost here [VERIFY: count]' }))
    const c2 = selectContent(lib, W.readSites(lib)[0])
    expect(c2.blockedSeries).toEqual([])
    const r = buildRecords(lib, c2, new Map())
    expect(r.series[0].summary).toBe('About 12,000 birds roost here')
    expect(r.photos.find((x) => x.caption.startsWith('Ibis'))!.caption).toBe('Ibis')
    expect(c2.notes.filter((n) => n.kind === 'verify').map((n) => n.seriesId)).toEqual([sid, sid])
  })
})

describe('the editorial exchange', () => {
  async function setup(name: string) {
    const { lib, dir } = newLib(name)
    const ids = await addPhotos(lib, dir, 3, 'E')
    const subj = tree(lib, 'subject')
    const [birds, pel] = act(lib, (tx) => { const b = C.findOrCreatePath(tx, lib, subj, ['Living things', 'Birds'])!; return [b, C.createNode(tx, lib, subj, b, 'Brown Pelican')] })
    act(lib, (tx) => { C.assignNode(tx, lib, ids, birds); C.applyRowEdits(tx, [{ id: ids[2], field: 'caption', value: 'My own caption' }]) })
    act(lib, (tx) => setPhotoEditorial(tx, lib, [ids[0]], { brief: 'Diving, frame 3 of 5', identity: [{ name: 'Brown Pelican', status: 'confirmed', node: pel, box: [0.25, 0.25, 0.4, 0.4] }, { name: 'gull', status: 'probable', box: null }] }))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds of Tobago', primaryNodeId: birds, photoIds: ids }))
    const part = act(lib, (tx) => { const p = S.createPart(tx, lib, sid, null, 'Pelicans'); S.addToPart(tx, lib, sid, p, ids); S.updatePart(tx, lib, sid, p, { brief: 'Off Crown Point, near the airport.' }); S.setKeyPhotos(tx, lib, sid, p, [ids[0]], true); return p })
    return { lib, dir, ids, birds, pel, sid, part }
  }

  it('a request folder: small images at the chosen size, marked copies, close-ups, request.json, REQUEST.md, a zip', async () => {
    const { lib, dir, ids, sid, part } = await setup('v080request')
    const spec: ER.RequestSpec = { type: 'part', seriesId: sid, partId: part, fields: OLD_STORY, brief: 'The pelican story.', longEdge: 800, quality: 60, vocab: 'related', marked: true, sheets: true }
    const plan = ER.planRequest(lib, spec)
    expect([plan.photos.length, plan.unconfirmed, plan.marked]).toEqual([3, 2, 1])
    const w = await ER.writeRequest(lib, spec, path.join(dir, 'Editorial'), { version: '0.8.0', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'Test' })
    expect(w.requestId).toBe('ER-0001')
    const f = (rel: string): string => path.join(w.folder, rel)
    const ref = '20120712-E0'
    const meta = await sharp(f(`images/${ref}.jpg`)).metadata()
    expect(Math.max(meta.width!, meta.height!)).toBe(800)
    expect(meta.exif).toBeUndefined()
    expect(fs.existsSync(f(`images/marked/${ref}.jpg`))).toBe(true)
    expect(fs.existsSync(f(`images/detail/${ref}-1.jpg`))).toBe(true)
    expect(fs.existsSync(f('images/marked/20120712-E1.jpg'))).toBe(false)
    expect(fs.existsSync(f('sheets/sheet-01.jpg'))).toBe(true)
    const rq = JSON.parse(fs.readFileSync(f('request.json'), 'utf8'))
    expect([rq.format, rq.standard, rq.type, rq.images.longEdge, rq.images.quality]).toEqual(['facets-editorial-request/1', '1.3', 'story', 800, 60]) // 0.8's "part" is read as "story"
    // 1.2: the standards travel with the request.
    expect(fs.readFileSync(f('standards/Editorial_Exchange_Standard.md'), 'utf8')).toContain('Editorial Exchange Standard')
    expect(fs.existsSync(f('standards/Feature_Standard.md'))).toBe(true)
    expect(w.instruction).toBe('Complete Facets editorial request ER-0001 in the folder ER-0001 of this folder. Start by reading ER-0001\\REQUEST.md and follow the working protocol in ER-0001\\standards\\Editorial_Exchange_Standard.md section 8.')
    const p0 = rq.photos.find((p: { ref: string }) => p.ref === ref)
    expect(p0.identity[0]).toMatchObject({ mark: 1, name: 'Brown Pelican', status: 'confirmed', box: [0.25, 0.25, 0.4, 0.4] })
    expect(p0.identity[1]).toMatchObject({ mark: 2, name: 'gull', status: 'probable' })
    expect(p0.brief).toBe('Diving, frame 3 of 5')
    expect(p0.collections[0].key).toEqual([`p${S.readSeriesFull(lib, [sid])[0].parts[0].no}`])
    expect(rq.collection.stories[0]).toMatchObject({ name: 'Pelicans', target: true, points: 'Off Crown Point, near the airport.', key: [ref] })
    expect(rq.vocabulary.nodes.some((n: { label: string }) => n.label === 'Brown Pelican')).toBe(true)
    const md = fs.readFileSync(f('REQUEST.md'), 'utf8')
    expect(md).toContain('The pelican story.')
    expect(md).toContain('| 20120712-E0 | 1 | Brown Pelican | confirmed |')
    // The zip holds everything but the empty response folder.
    const z = unzip(w.zip)
    expect(z.has(`ER-0001/images/${ref}.jpg`)).toBe(true)
    expect(z.has('ER-0001/request.json')).toBe(true)
    expect([...z.keys()].some((k) => k.includes('/response/'))).toBe(false)
    expect(ER.nextRequestId(lib)).toBe('ER-0002')
    void ids
  })

  it('a response is checked, reviewed and applied; owner text needs its own accept; undo import restores it', async () => {
    const { lib, dir, ids, sid, part, pel } = await setup('v080response')
    const spec: ER.RequestSpec = { type: 'part', seriesId: sid, partId: part, fields: [...OLD_STORY, 'photo.identity'], brief: '', longEdge: 600, quality: 70, vocab: 'all', marked: false, sheets: false }
    const w = await ER.writeRequest(lib, spec, path.join(dir, 'Editorial'), { version: '0.8.0', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'Test' })
    const pno = `p${S.readSeriesFull(lib, [sid])[0].parts[0].no}`
    const pelPub = C.readNodes(lib).find((n) => n.id === pel)!.publicId
    const resp = {
      format: 'facets-editorial-response/1', standard: '1.1', requestId: 'ER-0001', writer: { name: 'Claude', kind: 'ai' },
      parts: [{ series: S.readSeriesFull(lib, [sid])[0].publicId, part: pno, summary: 'Brown Pelicans fish the surf off Crown Point.', writeup: '## Fishing\n\nThe water off Crown Point… [VERIFY: depth]', sources: ['s1'] }],
      photos: [
        { ref: '20120712-E0', title: 'Pelican Dives', caption: 'A Brown Pelican folds into a dive.', alt: 'Pelican diving.', keywords: { use: [{ node: pelPub }], propose: [{ label: 'Plunge diving', tree: 'activity', parent: null, reason: 'seen in 3 photos' }] }, identity: [{ name: 'Laughing Gull', confidence: 'medium', for: 'gull' }] },
        { ref: '20120712-E2', caption: 'A pelican on the water.', title: '<b>Bad</b>' },
        { ref: 'NOT-A-PHOTO', title: 'x' }
      ],
      sources: [{ id: 's1', text: 'BirdLife factsheet', url: 'https://example.org' }],
      flags: [{ ref: '20120712-E1', text: 'Dated five days later: check the place.' }, { text: 'General note' }]
    }
    fs.writeFileSync(path.join(w.folder, 'response', 'response.json'), JSON.stringify(resp))
    const { resp: loaded, dir: rdir } = EV.loadResponse(w.folder)
    const rep = EV.importResponse(lib, w.row, loaded, { dir: rdir })
    expect(rep.ignored.some((x) => x.includes('NOT-A-PHOTO'))).toBe(true)
    expect(rep.ignored.some((x) => x.includes('HTML'))).toBe(true)
    expect(rep.flags).toEqual([{ text: 'General note' }])
    const items = EV.readItems(lib, w.row)
    const find = (field: string, objId?: number) => items.find((i) => i.field === field && (objId === undefined || i.objId === objId))!
    expect(items[0].objKind).toBe('series') // sources first, then the Part, then photos
    expect(find('flag', ids[1]).proposed).toMatch(/five days/)
    // Accept all: the caption that would replace the owner's text, new keywords and identities wait.
    const all = act(lib, (tx) => EV.acceptAll(tx, lib, w.row))
    expect(all.skipped).toBe(3)
    let p = C.readPhotos(lib, ids)
    expect(p[0].title).toBe('Pelican Dives')
    expect(p[0].nodes).toContain(pel)
    expect(p[2].caption).toBe('My own caption')
    expect(S.readSeriesFull(lib, [sid])[0].parts[0].writeup).toContain('[VERIFY: depth]')
    expect(S.readSeriesFull(lib, [sid])[0].sources).toContain('BirdLife factsheet')
    // Edit then accept the replacement; accept the new keyword (Internal) and confirm the identity.
    act(lib, (tx) => EV.acceptItem(tx, lib, find('caption', ids[2]).id, 'A pelican rests on the water.'))
    act(lib, (tx) => EV.acceptItem(tx, lib, find('newKeyword').id))
    act(lib, (tx) => EV.acceptItem(tx, lib, find('identity').id))
    p = C.readPhotos(lib, ids)
    expect(p[2].caption).toBe('A pelican rests on the water.')
    const plunge = C.readNodes(lib).find((n) => n.label === 'Plunge diving')!
    expect([plunge.treeId, plunge.domain]).toEqual([C.readTrees(lib).find((t) => t.key === 'activity')!.id, 'internal'])
    expect(p[0].internal).toContain(plunge.id)
    expect(p[0].identity[1]).toMatchObject({ name: 'Laughing Gull', status: 'confirmed' })
    expect(EV.readRequests(lib)[0].status).toBe('closed')
    expect(EV.readProvenance(lib, 'photo', [ids[2]])).toEqual([{ id: ids[2], field: 'caption', source: 'owner', requestId: 'ER-0001' }])
    // Undo the import: unedited text goes back; a field edited since is kept.
    act(lib, (tx) => C.applyRowEdits(tx, [{ id: ids[0], field: 'alt', value: 'Changed by hand' }]))
    const u = act(lib, (tx) => EV.undoImport(tx, lib, w.row))
    expect(u.kept).toBeGreaterThanOrEqual(2)
    p = C.readPhotos(lib, ids)
    expect([p[0].title, p[0].alt, p[2].caption]).toEqual(['', 'Changed by hand', 'My own caption'])
    expect(p[0].nodes).not.toContain(pel)
    expect(EV.readRequests(lib)[0].status).toBe('answered')
  })

  it('the CSV fallback and a zipped response are read the same way', async () => {
    const { lib, dir, sid, part } = await setup('v080csv')
    const spec: ER.RequestSpec = { type: 'part', seriesId: sid, partId: part, fields: OLD_STORY, brief: '', longEdge: 600, quality: 70, vocab: 'related', marked: false, sheets: false }
    const w = await ER.writeRequest(lib, spec, path.join(dir, 'Editorial'), { version: '0.8.0', owner: { name: 'W', creator: 'W', copyright: '©' }, library: 'Test' })
    const pno = `p${S.readSeriesFull(lib, [sid])[0].parts[0].no}`
    const tmp = path.join(dir, 'reply', 'response')
    fs.mkdirSync(tmp, { recursive: true })
    fs.writeFileSync(path.join(tmp, 'photos.csv'), 'ref,title,caption,alt,note,keywords_use,keywords_propose,identity,flags\n20120712-E1,"Pelican, Resting","One line, with a comma.",Pelican.,,,Plunge diving > activity > ,,Too dark\n')
    fs.writeFileSync(path.join(tmp, 'parts.csv'), `series,part,summary,writeup,sources\n${S.readSeriesFull(lib, [sid])[0].publicId},${pno},Short summary,"## Head\n\nText",\n`)
    const zip = path.join(dir, 'reply.zip')
    zipFolder(path.join(dir, 'reply'), zip)
    const { resp, dir: rdir } = EV.loadResponse(w.folder, zip)
    expect(fs.existsSync(path.join(w.folder, 'response', 'photos.csv'))).toBe(true)
    EV.importResponse(lib, w.row, resp, { dir: rdir })
    const items = EV.readItems(lib, w.row)
    expect(items.find((i) => i.field === 'title')!.proposed).toBe('Pelican, Resting')
    expect(items.find((i) => i.field === 'writeup')!.proposed).toBe('## Head\n\nText')
    expect(items.find((i) => i.field === 'newKeyword')!.extra.treeName).toBe('Activity')
    expect(items.find((i) => i.field === 'flag')!.proposed).toBe('Too dark')
  })

  it('a response for another request is refused', async () => {
    const { lib, dir, sid, part } = await setup('v080wrong')
    const w = await ER.writeRequest(lib, { type: 'part', seriesId: sid, partId: part, fields: ['part.summary'], brief: '', longEdge: 600, quality: 70, vocab: 'related', marked: false, sheets: false }, path.join(dir, 'E'), { version: '0.8.0', owner: { name: '', creator: '', copyright: '' }, library: 'T' })
    expect(() => EV.importResponse(lib, w.row, { requestId: 'ER-0099' })).toThrow(/answers ER-0099/)
  })
})

describe('export selected photos', () => {
  it('writes JPEGs at the chosen size with a CSV of their data; GPS only in the data file when asked', async () => {
    const { lib, dir } = newLib('v080export')
    const ids = await addPhotos(lib, dir, 2, 'X')
    act(lib, (tx) => C.applyRowEdits(tx, [{ id: ids[0], field: 'title', value: 'Pelican, at dawn' }]))
    const out = path.join(dir, 'out')
    const r = await exportPhotos(lib, { ids, folder: out, longEdge: 500, quality: 60, name: 'title', data: 'csv', gps: true, keepMeta: false })
    expect(r.written).toBe(2)
    expect(fs.readdirSync(out).sort()).toEqual(['20120712-X1.jpg', 'Pelican, at dawn.jpg', 'photos.csv'])
    const m = await sharp(path.join(out, 'Pelican, at dawn.jpg')).metadata()
    expect([m.width, m.exif]).toEqual([500, undefined])
    const csv = fs.readFileSync(path.join(out, 'photos.csv'), 'utf8')
    expect(csv).toContain('"Pelican, at dawn"')
    expect(csv).toContain('11.1497')
    const r2 = await exportPhotos(lib, { ids: [...ids, 99999], folder: path.join(dir, 'out2'), longEdge: 0, quality: 80, name: 'photoId', data: 'json', gps: false, keepMeta: true })
    expect(r2.written).toBe(2)
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'out2', 'photos.json'), 'utf8'))[0]).not.toHaveProperty('lat')
  })
})

describe('library format 6', () => {
  it('a 0.7 library upgrades and keeps its Parts', async () => {
    const { lib, dir } = newLib('v080upgrade')
    const ids = await addPhotos(lib, dir, 2, 'U')
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Old', primaryNodeId: null, photoIds: ids }))
    act(lib, (tx) => { const p = S.createPart(tx, lib, sid, null, 'A'); S.addToPart(tx, lib, sid, p, ids) })
    const file = lib.dir
    lib.close()
    const db = new Database(path.join(file, 'library.sqlite'))
    stripFormat6(db)
    db.prepare("UPDATE meta SET value = '5' WHERE key = 'schema_version'").run()
    db.close()
    const again = Library.open(file)
    libs.push(again)
    expect(again.schemaVersion).toBe(SCHEMA_VERSION)
    const s = S.readSeriesFull(again, [sid])[0]
    expect([s.parts[0].name, s.parts[0].kind, s.parts[0].members.length, s.brief]).toEqual(['A', 'part', 2, ''])
    expect(C.readPhotos(again, ids)[0].identity).toEqual([])
  })
})
