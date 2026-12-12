// 0.10.3/0.10.4: cleaning texts before they leave (HANDOVER §10.13–10.14).
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as W from '../src/main/services/sites'
import { makeCleaner, newTally } from '../src/main/services/publish/build'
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

// 0.11: the job queue of 0.10.3 is replaced by orders worked out from the library: see tests/v011.test.ts.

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
