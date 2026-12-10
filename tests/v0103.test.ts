// 0.10.3: the publish job queue and "warn, never block" (HANDOVER §10.13).
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import { selectContent, makeCleaner, newTally } from '../src/main/services/publish/build'
import { readJobs, takeJobs, dropJob } from '../src/main/services/publish/jobs'
import { freshDir } from './helpers'
import { addSamplePhotos, buildBirdsCollection } from './birds'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

function setup(name: string) {
  const dir = freshDir(name)
  const lib = Library.create(path.join(dir, `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  const ids = addSamplePhotos(lib)
  const { sid, stories } = buildBirdsCollection(lib, ids)
  const site = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', imageStore: 'repository' } as never }))
  return { lib, sid, stories, site }
}

describe('the publish job queue', () => {
  it('ticking adds a job, Undo removes it, ticking twice leaves one, unticking before it goes takes it back', () => {
    const { lib, sid, stories, site } = setup('v0103q')
    act(lib, (tx) => W.tickSeries(tx, lib, site, [sid], true))
    expect(readJobs(lib, site).map((j) => [j.kind, j.label])).toEqual([['collection', 'Birds of Trinidad and Tobago']])
    const mot = stories.get('Mot Mot')!
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], true))
    expect(readJobs(lib, site).find((j) => j.partId === mot)!.label).toBe('Mot Mot · Birds of Trinidad and Tobago')
    lib.undo()
    expect(readJobs(lib, site).some((j) => j.partId === mot)).toBe(false)
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], true))
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], false))
    expect(readJobs(lib, site).some((j) => j.partId === mot)).toBe(false) // nothing live to remove
    act(lib, (tx) => S.setStoryPublished(tx, lib, sid, [mot], true))
    const j = readJobs(lib, site).find((x) => x.partId === mot)!
    dropJob(lib, j.id)
    expect(readJobs(lib, site).some((x) => x.partId === mot)).toBe(false)
  })

  it('a publish takes the waiting jobs with their notes; a held item keeps waiting with the reason; unticking a live item adds a remove job', () => {
    const { lib, sid, stories, site } = setup('v0103t')
    const mot = stories.get('Mot Mot')!
    const owls = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Owls'))
    act(lib, (tx) => { W.tickSeries(tx, lib, site, [sid], true); S.setStoryPublished(tx, lib, sid, [mot, owls], true) })
    const c = selectContent(lib, W.readSites(lib).find((x) => x.id === site)!)
    expect(c.blockedSeries.map((b) => [b.storyId, b.reason])).toEqual([[owls, 'It has no photos yet']])
    const row = Number(lib.db.prepare("INSERT INTO publishes (site_id, publish_id, created_at, state, counts, note) VALUES (?, 'P-0001', 'x', 'live', '{}', '')").run(site).lastInsertRowid)
    expect(takeJobs(lib, site, row, c.blockedSeries.map((b) => ({ seriesId: b.seriesId, storyId: b.storyId, reason: b.reason })), c.notes)).toBe(2)
    const jobs = readJobs(lib, site)
    const jm = jobs.find((j) => j.partId === mot)!
    expect([jm.publishId, jm.publishState]).toEqual(['P-0001', 'live'])
    expect(jm.notes.some((n) => n.includes('no Intention'))).toBe(true)
    expect(jobs.find((j) => j.partId === owls)!).toMatchObject({ publishRow: null, held: 'It has no photos yet' })
    // Live now: unticking the Collection adds a "remove from site" job.
    lib.db.prepare("UPDATE series_sites SET state = 'published' WHERE series_id = ? AND site_id = ?").run(sid, site)
    act(lib, (tx) => W.tickSeries(tx, lib, site, [sid], false))
    expect(readJobs(lib, site).find((j) => j.kind === 'remove')!.label).toBe('Birds of Trinidad and Tobago')
  })
})

describe('0.10.4: cleaning keeps the layout of a text', () => {
  it('swapping a name or removing a marker never changes indentation or other spacing', () => {
    const { lib } = setup('v0104c')
    const ph = lib.db.prepare('SELECT raw_key, public_id FROM photos WHERE public_id IS NOT NULL LIMIT 1').get() as { raw_key: string; public_id: string }
    const clean = makeCleaner(lib)
    const md = `---\ntopics:\n  series: [SER-1]\nsources:\n  - id: s1\n    text: "A  B"\n---\n\nSee ${ph.raw_key} and 20990101-ZZZZ9999 (20990101-ZZZZ9998) here [VERIFY: check].\n\n    code  block\n`
    const t = newTally()
    expect(clean(md, t)).toBe(`---\ntopics:\n  series: [SER-1]\nsources:\n  - id: s1\n    text: "A  B"\n---\n\nSee ${ph.public_id} and here.\n\n    code  block\n`)
    expect([t.swapped, t.removed.length, t.verify.length]).toEqual([1, 2, 1])
  })
})
