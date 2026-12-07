// 0.4.0: Place Facet, Secondary Facets, Series parts, table edits, backups and sidecars.
import fs from 'fs'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { ExifTool } from 'exiftool-vendored'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as B from '../src/main/services/backup'
import { writeSidecars, sidecarPath } from '../src/main/services/sidecar'
import { endExifTool } from '../src/main/services/exif'
import { freshDir, makeJpeg } from './helpers'

const libs: Library[] = []
afterAll(async () => {
  libs.forEach((l) => { try { l.close() } catch { /* closed */ } })
  await endExifTool()
})

function addPhotos(l: Library, n: number, prefix: string, dir = 'C:\\x'): number[] {
  const st = l.db.prepare(
    `INSERT INTO photos (raw_key, title, captured, file_path, imported_at, modified_at, lat, lon, location_state) VALUES (?,?,?,?,?,?,?,?,?)`
  )
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const cap = new Date(Date.UTC(2016, 2, 1, 9, i)).toISOString().slice(0, 19)
    out.push(Number(st.run(`${prefix}-${i}`, `${prefix} ${i}`, cap, path.join(dir, `${prefix}-${i}.jpg`), cap, cap, 10.6 + i / 1000, -61.4, 'known').lastInsertRowid))
  }
  return out
}

function newLib(name: string): Library {
  const lib = Library.create(path.join(freshDir(name), `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return lib
}

describe('Place Facet', () => {
  it('new libraries have six Facets with Place before Location', () => {
    const lib = newLib('v040place')
    const trees = C.readTrees(lib).sort((a, b) => a.sortOrder - b.sortOrder)
    expect(trees.filter((t) => t.kind === 'facet').map((t) => t.key)).toEqual(['subject', 'activity', 'event', 'people', 'theme', 'place'])
    expect(trees.findIndex((t) => t.key === 'place')).toBeLessThan(trees.findIndex((t) => t.key === 'location'))
  })

  it('older libraries gain the Place Facet once, and nothing else changes', () => {
    const lib = newLib('v040old')
    const place = C.readTrees(lib).find((t) => t.key === 'place')!
    // Make it look like a 0.3.0 library: no Place tree.
    lib.db.prepare('DELETE FROM nodes WHERE tree_id = ?').run(place.id)
    lib.db.prepare('DELETE FROM trees WHERE id = ?').run(place.id)
    const before = lib.db.prepare('SELECT COUNT(*) AS n FROM nodes').get() as { n: number }
    C.ensureDefaultTrees(lib)
    C.ensureDefaultTrees(lib)
    const trees = C.readTrees(lib)
    expect(trees.filter((t) => t.key === 'place')).toHaveLength(1)
    const after = lib.db.prepare('SELECT COUNT(*) AS n FROM nodes').get() as { n: number }
    expect(after.n).toBe(before.n + 7)
  })
})

describe('Series parts and Secondary Facets', () => {
  it('a return visit becomes a Part with its own cover photo; undo removes it (0.7.0 model)', () => {
    const lib = newLib('v040parts')
    const a = addPhotos(lib, 5, 'A')
    const b = addPhotos(lib, 3, 'B')
    const sid = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'Harvesting Tomatoes', primaryNodeId: null, photoIds: a })).value!
    const part = lib.action('p', (tx) => { const p = S.createPart(tx, lib, sid, null, '2016 visit'); S.addToPart(tx, lib, sid, p, b); return p }).value!
    let s = S.readSeriesFull(lib, [sid])[0]
    expect(s.parts.map((p) => [p.name, p.count])).toEqual([['2016 visit', 3]])
    expect(s.members).toHaveLength(8)
    expect(s.parts[0].cover).toBe(b[0])
    lib.action('c', (tx) => S.updatePart(tx, lib, sid, part, { coverPhotoId: b[2] }))
    expect(S.readSeriesFull(lib, [sid])[0].parts[0].coverPhotoId).toBe(b[2])
    expect(() => lib.action('c', (tx) => S.updatePart(tx, lib, sid, part, { coverPhotoId: a[0] }))).toThrow(/Story's photos/)
    lib.undo()
    lib.undo()
    s = S.readSeriesFull(lib, [sid])[0]
    expect(s.parts).toHaveLength(0)
    expect(s.members).toHaveLength(5)
  })

  it('at most two Secondary Facets, never the Primary', () => {
    const lib = newLib('v040sec')
    const nodes = C.readNodes(lib)
    const [n1, n2, n3] = nodes.slice(0, 3).map((n) => n.id)
    const sid = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'X', primaryNodeId: n1, photoIds: [] })).value!
    expect(() => lib.action('x', (tx) => S.setSecondary(tx, lib, sid, n1, true))).toThrow(/Primary/)
    lib.action('x', (tx) => S.setSecondary(tx, lib, sid, n2, true))
    lib.action('x', (tx) => S.setSecondary(tx, lib, sid, n3, true))
    expect(() => lib.action('x', (tx) => S.setSecondary(tx, lib, sid, nodes[4].id, true))).toThrow(/two/)
    expect(S.readSeriesFull(lib, [sid])[0].secondary).toEqual([n2, n3])
  })
})

describe('table edits, backups and sidecars', () => {
  it('row edits set different values per photo in one undo step', () => {
    const lib = newLib('v040rows')
    const ids = addPhotos(lib, 3, 'R')
    lib.action('Edit in table', (tx) => C.applyRowEdits(tx, [
      { id: ids[0], field: 'title', value: 'First' },
      { id: ids[1], field: 'rating', value: '4' },
      { id: ids[2], field: 'caption', value: 'Third caption' }
    ]))
    const p = C.readPhotos(lib, ids)
    expect([p[0].title, p[1].rating, p[2].caption]).toEqual(['First', 4, 'Third caption'])
    lib.undo()
    expect(C.readPhotos(lib, ids)[1].rating).toBe(0)
  })

  it('a JSON backup rebuilds an identical library, and a CSV lists every photo', () => {
    const lib = newLib('v040backup')
    const ids = addPhotos(lib, 4, 'K')
    const node = C.readNodes(lib)[2].id
    lib.action('a', (tx) => C.assignNode(tx, lib, ids, node))
    const sid = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'Backup test', primaryNodeId: node, photoIds: ids.slice(0, 2) })).value!
    lib.action('p', (tx) => { const p = S.createPart(tx, lib, sid, null, 'Later'); S.addToPart(tx, lib, sid, p, ids.slice(2)) })
    const dir = path.dirname(lib.dir)
    const file = path.join(dir, 'backup.json')
    const res = B.exportBackupJson(lib, file)
    expect(res.photos).toBe(4)
    const r = B.restoreBackupJson(file, path.join(dir, 'Restored.facetslib'))
    libs.push(r.lib)
    const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'thumbVer' ? 0 : v)))
    expect(strip(C.readPhotos(r.lib))).toEqual(strip(C.readPhotos(lib)))
    expect(S.readSeriesFull(r.lib)).toEqual(S.readSeriesFull(lib))
    expect(C.readNodes(r.lib)).toEqual(C.readNodes(lib))
    const csv = B.exportCsv(lib, path.join(dir, 'all.csv'))
    expect(csv.photos).toBe(4)
    const text = fs.readFileSync(path.join(dir, 'all.csv'), 'utf8')
    expect(text.split('\r\n')).toHaveLength(5)
    expect(text).toContain('COL-1: Backup test (Later)')
  })

  it('sidecars are written beside the JPEG, which is never changed', async () => {
    const lib = newLib('v040xmp')
    const dir = path.dirname(lib.dir)
    const jpg = path.join(dir, 'S-0.jpg')
    await makeJpeg(jpg, { Title: 'Embedded title' })
    const before = fs.readFileSync(jpg)
    const [id] = addPhotos(lib, 1, 'S', dir)
    lib.action('e', (tx) => C.applyEdits(tx, [id], [{ field: 'title', value: 'Catalogue title' }, { field: 'rating', value: 4 }]))
    const node = C.readNodes(lib).find((n) => n.label === 'Food')!.id
    lib.action('a', (tx) => C.assignNode(tx, lib, [id], node))
    const r = await writeSidecars(lib, [id])
    expect(r.written).toBe(1)
    expect(fs.readFileSync(jpg).equals(before)).toBe(true)
    const et = new ExifTool({ maxProcs: 1 })
    try {
      const t = (await et.read(sidecarPath(jpg))) as Record<string, unknown>
      expect(t.Title).toBe('Catalogue title')
      expect(t.Rating).toBe(4)
      expect(String(t.HierarchicalSubject)).toContain('Subject|Food')
    } finally {
      await et.end()
    }
  })
})
