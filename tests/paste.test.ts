// 0.4.0: pasting from Excel into the editing table. Rows are matched by Filename; nothing unchanged is touched.
import { describe, expect, it } from 'vitest'
import type { PhotoRow } from '../src/shared/types'
import { parseTsv, planPaste } from '../src/renderer/src/paste'

const photo = (id: number, file: string, title = '', rating = 0): PhotoRow =>
  ({ id, filePath: `H:\\pics\\${file}`, rawKey: file.replace('.jpg', ''), publicId: null, title, caption: '', note: '', alt: '', rating, nodes: [], series: [], people: false } as unknown as PhotoRow)

const ctx = { trees: [], hByKey: new Map(), nodeById: new Map(), shoots: new Map(), series: new Map() } as never

describe('paste from Excel', () => {
  it('reads quoted cells with tabs and line breaks', () => {
    expect(parseTsv('a\t"b\tc"\r\n"line1\nline2"\td')).toEqual([['a', 'b\tc'], ['line1\nline2', 'd']])
  })

  it('matches rows by Filename whatever their order, and skips unchanged values', () => {
    const pool = [photo(1, 'A.jpg', 'Old A'), photo(2, 'B.jpg', 'Same B', 3)]
    const text = 'Filename\tTitle\tRating\tShoot\r\nB.jpg\tSame B\t5\tXX\r\nA.jpg\tNew A\t0\t\r\nC.jpg\tWho?\t1\t'
    const plan = planPaste(text, pool, ['filename', 'title', 'rating'], ctx, null, new Set(), pool)
    expect(plan.changes.map((c) => [c.id, c.field, c.value])).toEqual([[2, 'rating', 5], [1, 'title', 'New A']])
    expect(plan.unmatched).toEqual(['C.jpg'])
    expect(plan.ignored).toEqual(['Shoot'])
    expect(plan.how).toMatch(/Filename/)
  })

  it('rejects bad ratings and fills one value into every selected row', () => {
    const pool = [photo(1, 'A.jpg'), photo(2, 'B.jpg'), photo(3, 'C.jpg')]
    const bad = planPaste('Filename\tRating\nA.jpg\tnine', pool, ['filename', 'rating'], ctx, null, new Set(), pool)
    expect(bad.changes).toHaveLength(0)
    expect(bad.bad).toHaveLength(1)
    const fill = planPaste('Sunset', pool, ['filename', 'title'], ctx, { row: 0, col: 1 }, new Set([1, 3]), pool)
    expect(fill.changes.map((c) => c.id)).toEqual([1, 3])
  })
})
