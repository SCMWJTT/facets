// Makes the screenshot library (only when FACETS_MAKE_SHOT is set): the owner's Birds sample, with the Mot Mot Story
// part way through the 0.10 workflow (intention, points, pins, identities, a request answered and waiting for review).
import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as ST from '../src/main/services/story'
import * as ER from '../src/main/services/editorial/request'
import * as EV from '../src/main/services/editorial/response'
import { addSamplePhotos, buildBirdsCollection } from './birds'

import * as W from '../src/main/services/sites'
import { selectContent } from '../src/main/services/publish/build'
import { Publisher } from '../src/main/services/publish/run'
import { savePublished } from '../src/main/services/publish/published'
const OUT = process.env.FACETS_MAKE_SHOT

describe.skipIf(!OUT)('screenshot library', () => {
  it('makes it', async () => {
    const dir = path.join(OUT!, 'Birds.facetslib')
    fs.rmSync(OUT!, { recursive: true, force: true })
    fs.mkdirSync(OUT!, { recursive: true })
    const lib = Library.create(dir)
    C.ensureDefaultTrees(lib)
    const ids = addSamplePhotos(lib)
    const { sid, stories } = buildBirdsCollection(lib, ids)
    const act = <T>(fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('shot', fn).value
    const mot = stories.get('Mot Mot')!
    const m = S.readSeriesFull(lib, [sid])[0].parts.find((p) => p.id === mot)!
    act((tx) => {
      ST.updateStory(tx, lib, mot, { intention: 'This Story shows the motmot of Tobago, a forest bird visitors rarely see.', points: 'It lives in the forest of the Main Ridge.\nThe tail rackets are made by the bird itself.' })
      ST.setPins(tx, lib, mot, m.members.slice(0, 3), true)
      ST.setPinNote(tx, lib, mot, m.members[0], 'The crown in good light')
      ST.addNeed(tx, lib, mot, 'A frame of the bird in flight', 'imagery')
      ST.identifyStory(tx, lib, mot, true, { name: 'Trinidad Motmot', status: 'confirmed', keyword: 'Birds > Motmots > Trinidad Motmot' })
      ST.identifyStory(tx, lib, stories.get('Scarlet Ibis')!, true, { name: 'Scarlet Ibis', status: 'confirmed' })
      S.updateSeries(tx, lib, sid, { origin: 'Started in 2012 to gather the birds of Trinidad and Tobago from many trips.' })
    })
    lib.db.prepare("UPDATE settings SET value = ? WHERE key = 'editorialFolder'").run(path.join(OUT!, 'Editorial'))
    const root = path.join(OUT!, 'Editorial')
    const w = await ER.writeRequest(lib, { type: 'story', seriesId: sid, partId: mot, fields: ER.DEFAULT_FIELDS.story, brief: '', longEdge: 1024, quality: 60, vocab: 'related', marked: false, sheets: false }, root, { version: '0.10.0', owner: { name: 'Wilmark', creator: 'Wilmark', copyright: '©' }, library: 'Birds' })
    const rq = JSON.parse(fs.readFileSync(path.join(w.folder, 'request.json'), 'utf8'))
    const t = rq.collection.stories.find((x: { target?: boolean }) => x.target)
    const answer = {
      format: 'facets-editorial-response/1', standard: '1.3', requestId: rq.requestId, perspective: 'general', writer: { name: 'Claude', kind: 'ai', model: 'claude-opus-5-5' },
      stories: [{ collection: rq.collection.id, story: t.id, headline: 'The motmot of the Main Ridge', summary: 'The Trinidad Motmot keeps to the shaded forest of Tobago\'s Main Ridge, where it sits still on open perches.',
        writeup: `## A forest bird\n\nThe *Motmot on a Vine* (${t.pins[0].ref}) shows the turquoise crown in good light.\n\n## The tail\n\nThe two rackets at the end of its tail form as the bird preens away the barbs [VERIFY: confirm from a field guide].`,
        photos: t.pins.map((p: { ref: string }, i: number) => ({ ref: p.ref, title: ['Motmot on a Vine', 'Long Tail Hanging', 'Two Motmots'][i], caption: ['A Trinidad Motmot on a slanting vine, its crown catching the light.', 'The same perch turned upright, so the whole racket-tipped tail fits.', 'A pair, one bird perched above the other in a tangle of branches.'][i] })),
        needs: [{ text: 'A frame of the bird in flight', kind: 'imagery' }, { text: 'The local name used in Tobago', kind: 'context' }], sources: ['s1'] }],
      photos: t.members.map((r: string) => ({ ref: r, alt: 'A Trinidad Motmot perched in the forest.' })),
      sources: [{ id: 's1', text: 'IOC World Bird List', url: 'https://www.worldbirdnames.org' }]
    }
    fs.writeFileSync(path.join(w.folder, 'response', 'response.json'), JSON.stringify(answer, null, 2))
    const { resp, dir: rdir, notes } = EV.loadResponse(w.folder)
    EV.importResponse(lib, w.row, resp, { dir: rdir, notes })
    // 0.10.3: a site with one publish done and jobs waiting (for the Publish page).
    const site = act((tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
    act((tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [mot], true) })
    const c0 = selectContent(lib, W.readSites(lib)[0])
    // 0.11: job J-0001 went (its records are what the site holds); then edits and new ticks make orders.
    const pubr = new Publisher({ lib: () => lib, keys: { get: () => null }, fetch: (async () => { throw new Error('offline') }) as never, emit: () => {}, appVersion: '0.11.0', readGps: async () => false })
    const st0 = pubr.syncOrders(site)
    savePublished(lib, site, st0.fresh, 'P-0001', new Map())
    lib.db.prepare("UPDATE series_sites SET state = 'published' WHERE site_id = ?").run(site)
    const row = Number(lib.db.prepare("INSERT INTO publishes (site_id, publish_id, created_at, state, counts, note, job_no, result, result_code) VALUES (?, 'P-0001', ?, 'live', ?, 'Mot Mot, first version', 1, 'build_failed', 'PUB-202')").run(site, new Date(Date.now() - 86400000).toISOString(), JSON.stringify({ photos: 6, series: 1, added: 6, photosAffected: 6, imagesSent: 6 })).lastInsertRowid)
    lib.db.prepare('UPDATE publish_orders SET job_id = ?, status = \'sent\', result = \'Went: put the Collection on the site\' WHERE site_id = ?').run(row, site)
    lib.db.prepare("UPDATE publishes SET error = 'Website build failed (Cloudflare Pages: Building). The delivery is in the site''s repository; the live site still shows the previous version. Open the build log for the reason.' WHERE id = ?").run(row)
    const key = W.readSites(lib)[0].key
    fs.mkdirSync(path.join(lib.dir, 'exports', 'sites', key, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(lib.dir, 'exports', 'sites', key, 'logs', 'P-0001.log'), [
      '==== P-0001 · Fotografia · Facets 0.10.4 · started 2026-12-09T13:43:02.120Z',
      '2026-12-09T13:43:02.120Z  Publish to Fotografia (SCMWJTT/photo, main; images: r2); note: Mot Mot, first version',
      '2026-12-09T13:43:03.410Z  Site: read (latest live: none)',
      '2026-12-09T13:43:09.002Z  Content: 26 photos, 1 Collections, 1 Stories, 0 Feature articles',
      ...c0.notes.map((n) => `2026-12-09T13:43:09.003Z  NOTE  ${n.text}`),
      '2026-12-09T13:43:09.100Z  JOB   taken #1 collection "Birds of Trinidad and Tobago" (1 note)',
      '2026-12-09T13:43:09.100Z  JOB   taken #2 story "Mot Mot · Birds of Trinidad and Tobago"',
      '2026-12-09T13:43:21.551Z  Commit cc6a99f07e4ae06f4bb6686c7ce89b1b8aa33da1 https://github.com/SCMWJTT/photo/commit/cc6a99f',
      '2026-12-09T13:44:30.900Z  WEBSITE failed: Website build failed (Cloudflare Pages: Building).'
    ].join('\n') + '\n')
    const owls = act((tx) => S.createPart(tx, lib, sid, null, 'Owls'))
    act((tx) => S.setStoryPublished(tx, lib, sid, [stories.get('Scarlet Ibis')!, owls], true))
    act((tx) => S.updatePart(tx, lib, sid, mot, { summary: 'The Trinidad Motmot of the Main Ridge, Tobago. [VERIFY: range]' }))
    const anyPhoto = st0.content.photos[1].id
    act((tx) => C.applyEdits(tx, [anyPhoto], [{ field: 'privacy', value: 'private' }]))
    pubr.syncOrders(site)
    lib.close()
    expect(fs.existsSync(path.join(dir, 'library.sqlite'))).toBe(true)
  }, 120000)
})
