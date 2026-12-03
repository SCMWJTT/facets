// 0.5.0: quick keywords and the sidecar report (where the files went).
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { Library } from '../src/main/db/library'
import * as C from '../src/main/services/catalog'
import { writeSidecars } from '../src/main/services/sidecar'
import { endExifTool } from '../src/main/services/exif'
import { freshDir, makeJpeg } from './helpers'

const libs: Library[] = []
afterAll(async () => {
  libs.forEach((l) => { try { l.close() } catch { /* closed */ } })
  await endExifTool()
})

function newLib(name: string): Library {
  const lib = Library.create(path.join(freshDir(name), `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return lib
}

function addPhotos(l: Library, files: string[]): number[] {
  const st = l.db.prepare('INSERT INTO photos (raw_key, title, captured, file_path, imported_at, modified_at) VALUES (?,?,?,?,?,?)')
  return files.map((f, i) => Number(st.run(path.parse(f).name, `T${i}`, '2016-03-01T09:00:00', f, '2016-03-01T09:00:00', '2016-03-01T09:00:00').lastInsertRowid))
}

describe('Quick keywords', () => {
  it('cleans the list: trims, drops blanks, keeps one of each ignoring case', () => {
    expect(C.cleanKeywords([' heron', 'Mangrove ', '', 'HERON', 'low tide'])).toEqual(['HERON', 'Mangrove', 'low tide'])
  })
  it('adds them under Subject › Unsorted, reuses existing entries, and undoes in one step', () => {
    const lib = newLib('v050kw')
    const ids = addPhotos(lib, ['C:\\x\\a.jpg', 'C:\\x\\b.jpg'])
    lib.action('Quick keywords', (tx) => C.addQuickKeywords(tx, lib, ids, ['heron', 'mangrove']))
    lib.action('Quick keywords', (tx) => C.addQuickKeywords(tx, lib, [ids[0]], ['Heron']))
    const nodes = C.readNodes(lib)
    const unsorted = nodes.filter((n) => n.label === 'Unsorted')
    expect(unsorted.length).toBe(1)
    const kids = nodes.filter((n) => n.parentId === unsorted[0].id).map((n) => n.label).sort()
    expect(kids).toEqual(['heron', 'mangrove'])
    const [a, b] = C.readPhotos(lib, ids)
    const heron = nodes.find((n) => n.label === 'heron')!.id
    expect(a.nodes).toContain(heron)
    expect(b.nodes).toContain(heron)
    lib.undo()
    lib.undo()
    expect(C.readPhotos(lib, ids)[0].nodes).not.toContain(heron)
  })
})

describe('Sidecar report', () => {
  it('reports how many were written and in which folders', async () => {
    const lib = newLib('v050xmp')
    const base = path.dirname(lib.dir)
    const d1 = path.join(base, 'one')
    const d2 = path.join(base, 'two')
    for (const d of [d1, d2]) require('fs').mkdirSync(d, { recursive: true })
    const files = [path.join(d1, 'A.jpg'), path.join(d1, 'B.jpg'), path.join(d2, 'C.jpg')]
    for (const f of files) await makeJpeg(f, {})
    const ids = addPhotos(lib, [...files, path.join(base, 'missing', 'D.jpg')])
    const r = await writeSidecars(lib, ids)
    expect(r.written).toBe(3)
    expect(r.skipped.length).toBe(1)
    expect(r.folders).toEqual([
      { folder: d1, count: 2, sample: path.join(d1, 'A.xmp') },
      { folder: d2, count: 1, sample: path.join(d2, 'C.xmp') }
    ])
  })
})
