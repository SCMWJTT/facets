// 0.7.0: Series and their Part tree, permanent delete, rules that changed, title maker, Working groups in the
// library, keyword hierarchies (move across trees, merge, delete, suggestions, Website view), library format 5
// and the Web Content Standard 1.3 records.
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { Library } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as G from '../src/main/services/groups'
import * as W from '../src/main/services/sites'
import { selectContent, buildRecords, buildWithdrawn, diffAgainst, runChecks, websiteView, mergedNodes } from '../src/main/services/publish/build'
import { prepare } from '../src/main/services/publish/delivery'
import { similarity, singular } from '../src/shared/similar'
import { GROUP_PALETTE } from '../src/shared/types'
import { freshDir, stripFormat5 } from './helpers'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))

function newLib(name: string): Library {
  const lib = Library.create(path.join(freshDir(name), `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return lib
}

/** Photos straight into the table, with Photo IDs (so they can be published). */
function addPhotos(l: Library, n: number, prefix: string): number[] {
  const st = l.db.prepare(
    `INSERT INTO photos (raw_key, public_id, title, alt, captured, file_path, imported_at, modified_at, lat, lon, location_state) VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  )
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const cap = new Date(Date.UTC(2016, 2, 1, 9, i)).toISOString().slice(0, 19)
    out.push(Number(st.run(`${prefix}-${i}`, `${prefix}-${String(i + 1).padStart(5, '0')}`, '', `alt ${i}`, cap, `C:\\x\\${prefix}-${i}.jpg`, cap, cap, 10.6 + i / 1000, -61.4, 'known').lastInsertRowid))
  }
  return out
}

const tree = (lib: Library, k: string): number => C.readTrees(lib).find((t) => t.key === k)!.id
const series = (lib: Library, id: number) => S.readSeriesFull(lib, [id])[0]
const act = <T>(lib: Library, fn: (tx: import('../src/main/db/library').Tx) => T): T => lib.action('test', fn).value

describe('Series and their Parts', () => {
  it('a new Series can be empty, with no Primary Facet; titles stay unique', () => {
    const lib = newLib('v070new')
    const a = act(lib, (tx) => S.createSeries(tx, lib, { title: S.freeTitle(lib, 'New Series'), primaryNodeId: null, photoIds: [] }))
    const b = act(lib, (tx) => S.createSeries(tx, lib, { title: S.freeTitle(lib, 'New Series'), primaryNodeId: null, photoIds: [] }))
    expect([series(lib, a).title, series(lib, b).title]).toEqual(['New Series', 'New Series 2'])
    expect(series(lib, a).members).toEqual([])
    expect(series(lib, a).primaryNodeId).toBeNull()
    expect(series(lib, a).privacy).toBe('private')
  })

  it('Parts go three levels deep; a fourth level is refused; a new Part goes to the top of its level', () => {
    const lib = newLib('v070depth')
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds', primaryNodeId: null, photoIds: [] }))
    const p1 = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Hummingbirds'))
    const p2 = act(lib, (tx) => S.createPart(tx, lib, sid, p1, 'In flight'))
    const p3 = act(lib, (tx) => S.createPart(tx, lib, sid, p2, 'At dusk'))
    expect(() => act(lib, (tx) => S.createPart(tx, lib, sid, p3, 'Too deep'))).toThrow(/at most 3 levels/)
    const top2 = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Pelicans'))
    const s = series(lib, sid)
    expect(s.parts.map((p) => [p.name, p.depth])).toEqual([['Pelicans', 1], ['Hummingbirds', 1], ['In flight', 2], ['At dusk', 3]])
    expect(s.parts[0].id).toBe(top2)
    // Numbers are stable and start at 2 (1 is the photos in no Part on standard-1.2 sites).
    expect(s.parts.map((p) => p.no).sort()).toEqual([2, 3, 4, 5])
    // Moving a two-level branch under a level-2 Part would make four levels: refused. Into itself: refused.
    const other = act(lib, (tx) => S.createPart(tx, lib, sid, top2, 'Brown'))
    expect(() => act(lib, (tx) => S.movePart(tx, lib, sid, p2, other))).toThrow(/at most 3 levels/)
    expect(() => act(lib, (tx) => S.movePart(tx, lib, sid, p1, p3))).toThrow(/inside itself/)
    act(lib, (tx) => S.movePart(tx, lib, sid, p2, top2))
    expect(series(lib, sid).parts.find((p) => p.id === p3)!.depth).toBe(3)
  })

  it('a photo can be in several Parts; taking it out of one leaves the others; removing it from the Series removes it everywhere', () => {
    const lib = newLib('v070multi')
    const ids = addPhotos(lib, 4, 'M')
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds', primaryNodeId: null, photoIds: ids }))
    const a = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'A'))
    const b = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'B'))
    // Added photos go to the Series itself ("Not in a part").
    expect(series(lib, sid).memberParts.every((x) => x.length === 0)).toBe(true)
    act(lib, (tx) => S.addToPart(tx, lib, sid, a, [ids[0], ids[1]]))
    act(lib, (tx) => S.addToPart(tx, lib, sid, b, [ids[0]])) // copy
    let s = series(lib, sid)
    expect(s.memberParts[s.members.indexOf(ids[0])].sort()).toEqual([a, b].sort())
    act(lib, (tx) => S.takeOutOfPart(tx, lib, sid, a, [ids[0]]))
    s = series(lib, sid)
    expect(s.memberParts[s.members.indexOf(ids[0])]).toEqual([b])
    expect(s.members).toContain(ids[0])
    act(lib, (tx) => S.removeMembers(tx, lib, sid, [ids[0]]))
    s = series(lib, sid)
    expect(s.members).not.toContain(ids[0])
    expect(s.parts.find((p) => p.id === b)!.members).toEqual([])
  })

  it('move, copy and take out (the grid menu and drag)', () => {
    const lib = newLib('v070move')
    const ids = addPhotos(lib, 3, 'V')
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds', primaryNodeId: null, photoIds: ids }))
    const a = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'A'))
    const b = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'B'))
    act(lib, (tx) => S.movePhotosToPart(tx, lib, sid, [ids[0], ids[1]], null, a)) // from "Not in a part"
    act(lib, (tx) => S.movePhotosToPart(tx, lib, sid, [ids[0]], a, b)) // move: leaves A
    let s = series(lib, sid)
    expect(s.parts.find((p) => p.id === a)!.members).toEqual([ids[1]])
    expect(s.parts.find((p) => p.id === b)!.members).toEqual([ids[0]])
    act(lib, (tx) => S.addToPart(tx, lib, sid, a, [ids[0]])) // copy: stays in B
    act(lib, (tx) => S.movePhotosToPart(tx, lib, sid, [ids[0]], null, a)) // from the whole Series: out of every other Part
    s = series(lib, sid)
    expect(s.memberParts[s.members.indexOf(ids[0])]).toEqual([a])
    act(lib, (tx) => S.movePhotosToPart(tx, lib, sid, [ids[1]], a, null)) // onto the Series line: back to "Not in a part"
    s = series(lib, sid)
    expect(s.memberParts[s.members.indexOf(ids[1])]).toEqual([])
    expect(s.members).toHaveLength(3)
  })

  it('deleting a Part: its photos go back one level, its sub-parts move up; undo restores it', () => {
    const lib = newLib('v070delpart')
    const ids = addPhotos(lib, 4, 'D')
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds', primaryNodeId: null, photoIds: ids }))
    const top = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'Top'))
    const mid = act(lib, (tx) => S.createPart(tx, lib, sid, top, 'Mid'))
    const low = act(lib, (tx) => S.createPart(tx, lib, sid, mid, 'Low'))
    act(lib, (tx) => { S.addToPart(tx, lib, sid, mid, [ids[0], ids[1]]); S.addToPart(tx, lib, sid, low, [ids[2]]) })
    const r = act(lib, (tx) => S.deletePart(tx, lib, sid, mid))
    expect(r).toEqual({ photos: 2, subparts: 1 })
    let s = series(lib, sid)
    expect(s.parts.map((p) => [p.name, p.depth])).toEqual([['Top', 1], ['Low', 2]])
    expect(s.parts.find((p) => p.id === top)!.members.sort()).toEqual([ids[0], ids[1]].sort())
    // Deleting a top Part: its photos stay in the Series, in no Part.
    act(lib, (tx) => S.deletePart(tx, lib, sid, top))
    s = series(lib, sid)
    expect(s.parts.map((p) => [p.name, p.depth])).toEqual([['Low', 1]])
    expect(s.members).toHaveLength(4)
    lib.undo()
    lib.undo()
    expect(series(lib, sid).parts.map((p) => p.name)).toEqual(['Top', 'Mid', 'Low'])
    // A new Part never reuses a deleted Part's number.
    act(lib, (tx) => S.deletePart(tx, lib, sid, low))
    const n = act(lib, (tx) => S.createPart(tx, lib, sid, null, 'New'))
    expect(series(lib, sid).parts.find((p) => p.id === n)!.no).toBe(5)
  })

  it('Delete Series: gone at once, undo until closed, then cleared; its ID is kept and never reused', () => {
    const dir = path.join(freshDir('v070delser'), 'D.facetslib')
    let lib = Library.create(dir)
    C.ensureDefaultTrees(lib)
    const ids = addPhotos(lib, 3, 'S')
    const a = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Started badly', primaryNodeId: null, photoIds: ids }))
    const part = act(lib, (tx) => S.createPart(tx, lib, a, null, 'P'))
    act(lib, (tx) => S.addToPart(tx, lib, a, part, ids))
    const pub = series(lib, a).publicId
    expect(act(lib, (tx) => S.deleteSeries(tx, lib, a))).toBe(3) // the confirmation names 3 photos
    expect(S.readSeriesFull(lib).map((x) => x.id)).not.toContain(a)
    expect(C.readPhotos(lib, ids).every((p) => !p.series.includes(a))).toBe(true)
    lib.undo()
    expect(series(lib, a).members).toHaveLength(3)
    lib.redo()
    lib.close()
    lib = Library.open(dir)
    libs.push(lib)
    expect(lib.db.prepare('SELECT COUNT(*) AS n FROM series_members WHERE series_id = ?').get(a)).toEqual({ n: 0 })
    expect(lib.db.prepare('SELECT COUNT(*) AS n FROM series_part_members').get()).toEqual({ n: 0 })
    expect(C.readPhotos(lib)).toHaveLength(3) // photos are not affected
    expect(S.readSeriesRegistry(lib).find((r) => r.publicId === pub)!.state).toBe('deleted')
    const b = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Started badly', primaryNodeId: null, photoIds: [] }))
    expect(series(lib, b).publicId).not.toBe(pub)
  })

  it('short names up to 30 characters; a Theme Primary without a rationale is a warning, not a block', () => {
    const lib = newLib('v070rules')
    const theme = C.readNodes(lib).find((n) => n.treeId === tree(lib, 'theme'))!.id
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Ideas', primaryNodeId: theme, photoIds: [] }))
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { shortName: 'Caribbean heritage festivals' })) // 28 characters
    expect(series(lib, sid).shortName).toBe('Caribbean heritage festivals')
    expect(() => act(lib, (tx) => S.updateSeries(tx, lib, sid, { shortName: 'x'.repeat(31) }))).toThrow(/at most 30/)
    expect(S.themeRationaleMissing(lib, series(lib, sid))).toBe(true)
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { themeRationale: '' })) // no error
    // In Publish it is listed under Warnings.
    const ids = addPhotos(lib, 1, 'T')
    act(lib, (tx) => { S.addMembers(tx, lib, sid, ids); S.updateSeries(tx, lib, sid, { privacy: 'public' }) })
    const site = makeSite(lib)
    act(lib, (tx) => { W.tickSeries(tx, lib, site.id, [sid], true); const st = S.storyFromPhotos(tx, lib, sid, ids, 'All'); S.setStoryPublished(tx, lib, sid, [st], true) })
    const c = selectContent(lib, W.readSites(lib)[0])
    const r = buildRecords(lib, c, new Map())
    expect(runChecks(c, r, null, new Map()).some((w) => w.kind === 'rationale')).toBe(true)
  })
})

describe('Title maker', () => {
  it('numbers titles in the order shown, in one undo step', () => {
    const lib = newLib('v070titles')
    const ids = addPhotos(lib, 3, 'N')
    const shown = [ids[2], ids[0], ids[1]]
    expect(act(lib, (tx) => C.makeTitles(tx, shown, 'Pelicans at Crown Point', true))).toBe(3)
    const t = new Map(C.readPhotos(lib, ids).map((p) => [p.id, p.title]))
    expect(shown.map((id) => t.get(id))).toEqual(['Pelicans at Crown Point 1', 'Pelicans at Crown Point 2', 'Pelicans at Crown Point 3'])
    act(lib, (tx) => C.makeTitles(tx, ids, 'Same', false))
    expect(C.readPhotos(lib, ids).map((p) => p.title)).toEqual(['Same', 'Same', 'Same'])
    lib.undo()
    expect(C.readPhotos(lib, [ids[2]])[0].title).toBe('Pelicans at Crown Point 1')
    lib.undo()
    expect(C.readPhotos(lib, ids).map((p) => p.title)).toEqual(['', '', ''])
  })
})

describe('Working groups', () => {
  it('colours: the lowest unused of twelve, repeating only past twelve', () => {
    expect(GROUP_PALETTE).toHaveLength(12)
    expect(G.nextGroupColor([])).toBe(0)
    expect(G.nextGroupColor([0, 1, 3])).toBe(2)
    expect(G.nextGroupColor([...Array(12).keys()])).toBe(0)
    expect(G.nextGroupColor([...Array(12).keys(), 0, 1])).toBe(2)
    const lib = newLib('v070groups')
    const ids = addPhotos(lib, 3, 'G')
    const made = Array.from({ length: 13 }, () => act(lib, (tx) => G.createGroup(tx, lib, '', [ids[0]])))
    const gs = G.readGroups(lib)
    expect(gs.slice(0, 12).map((g) => g.color)).toEqual([...Array(12).keys()])
    expect(gs[12].color).toBe(0)
    expect(gs.map((g) => g.code).slice(0, 3)).toEqual(['G1', 'G2', 'G3'])
    // Deleting a group frees its colour for the next one.
    act(lib, (tx) => G.deleteGroup(tx, lib, made[4]))
    act(lib, (tx) => G.deleteGroup(tx, lib, made[12]))
    const fresh = act(lib, (tx) => G.createGroup(tx, lib, 'x', []))
    expect(G.readGroups(lib).find((g) => g.id === fresh)!.color).toBe(4)
    // Membership is not an edit: the photo's modified time stays.
    const before = C.readPhotos(lib, [ids[1]])[0].modifiedAt
    act(lib, (tx) => G.addToGroup(tx, lib, made[0], [ids[1]]))
    expect(C.readPhotos(lib, [ids[1]])[0].modifiedAt).toBe(before)
    expect(C.readPhotos(lib, [ids[1]])[0].groups).toContain(made[0])
  })

  it('groups kept by an earlier version move into the library once (missing photos dropped)', () => {
    const lib = newLib('v070legacy')
    const ids = addPhotos(lib, 3, 'L')
    const map = act(lib, (tx) => G.importLegacyGroups(tx, lib, [
      { code: 'T001', name: 'Beach walk', ids: [ids[0], ids[1], 99999] },
      { code: 'T002', name: 'T002', ids: [ids[2]] }
    ]))
    expect(map).toEqual({ T001: 'G1', T002: 'G2' })
    const gs = G.readGroups(lib)
    expect(gs.map((g) => [g.code, g.name, g.ids.length])).toEqual([['G1', 'Beach walk', 2], ['G2', 'T002', 1]])
    expect(gs.map((g) => g.color)).toEqual([0, 1])
  })
})

describe('Keyword hierarchies', () => {
  it('a new keyword by path reuses the existing parts of the path', () => {
    const lib = newLib('v070path')
    const subj = tree(lib, 'subject')
    const id = act(lib, (tx) => C.findOrCreatePath(tx, lib, subj, ['Living things', 'Birds', 'Hummingbirds']))!
    const nodes = C.readNodes(lib)
    const living = nodes.filter((n) => n.label === 'Living things')
    expect(living).toHaveLength(1)
    const hb = nodes.find((n) => n.id === id)!
    const birds = nodes.find((n) => n.id === hb.parentId)!
    expect([birds.label, birds.parentId]).toEqual(['Birds', living[0].id])
  })

  it('moving across trees carries sub-keywords, photos and Series; no cycles; Location only takes Location', () => {
    const lib = newLib('v070kwmove')
    const ids = addPhotos(lib, 2, 'K')
    const kw = act(lib, (tx) => C.createTree(tx, lib, { key: 'lr', name: 'Lightroom keywords', kind: 'legacy', multi: true }))
    const birds = act(lib, (tx) => C.createNode(tx, lib, kw, null, 'Birds'))
    const hb = act(lib, (tx) => C.createNode(tx, lib, kw, birds, 'Hummingbirds'))
    act(lib, (tx) => { C.assignNode(tx, lib, ids, hb, { domain: 'internal' }); C.assignNode(tx, lib, [ids[0]], birds, { domain: 'internal' }) })
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds', primaryNodeId: null, photoIds: ids }))
    act(lib, (tx) => S.setSupporting(tx, lib, sid, hb, true))
    const living = C.readNodes(lib).find((n) => n.label === 'Living things')!
    const pubBefore = C.readNodes(lib).find((n) => n.id === hb)!.publicId
    act(lib, (tx) => C.moveNode(tx, lib, birds, living.id))
    const nodes = C.readNodes(lib)
    expect(nodes.find((n) => n.id === birds)!.treeId).toBe(tree(lib, 'subject'))
    expect(nodes.find((n) => n.id === hb)!.treeId).toBe(tree(lib, 'subject'))
    expect(nodes.find((n) => n.id === hb)!.publicId).toBe(pubBefore) // IDs never change
    const p = C.readPhotos(lib, ids)
    expect(p.every((x) => x.nodes.includes(hb))).toBe(true)
    expect(p.every((x) => !x.internal.includes(hb))).toBe(true) // sorted into a Facet: now Public
    expect(series(lib, sid).supporting).toEqual([hb])
    expect(() => act(lib, (tx) => C.moveNode(tx, lib, birds, hb))).toThrow(/inside itself/)
    const trinidad = nodes.find((n) => n.label === 'Trinidad')!.id
    expect(() => act(lib, (tx) => C.moveNode(tx, lib, birds, trinidad))).toThrow(/only takes places/)
    expect(() => act(lib, (tx) => C.moveNode(tx, lib, trinidad, living.id))).toThrow(/stay in the Location tree/)
    lib.undo()
    expect(C.readNodes(lib).find((n) => n.id === hb)!.treeId).toBe(kw)
  })

  it('merge moves photos, Series and sub-keywords; the old label becomes an alias; the website gets a redirect', () => {
    const lib = newLib('v070merge')
    const ids = addPhotos(lib, 2, 'R')
    const subj = tree(lib, 'subject')
    const [a, b, child] = act(lib, (tx) => {
      const x = C.createNode(tx, lib, subj, null, 'Hummingbird')
      const y = C.createNode(tx, lib, subj, null, 'Hummingbirds')
      const z = C.createNode(tx, lib, subj, x, 'Ruby-topaz')
      return [x, y, z]
    })
    act(lib, (tx) => C.assignNode(tx, lib, [ids[0]], a))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Hb', primaryNodeId: a, photoIds: ids }))
    const since = new Date(Date.now() - 1000).toISOString()
    act(lib, (tx) => C.mergeNodes(tx, lib, a, b))
    const nodes = C.readNodes(lib)
    const na = nodes.find((n) => n.id === a)!
    expect(na.retired && na.mergedInto === b).toBe(true)
    expect(nodes.find((n) => n.id === b)!.aliases).toContain('Hummingbird')
    expect(nodes.find((n) => n.id === child)!.parentId).toBe(b)
    expect(C.readPhotos(lib, [ids[0]])[0].nodes).toContain(b)
    expect(series(lib, sid).primaryNodeId).toBe(b)
    expect(mergedNodes(lib, since)).toEqual([{ type: 'node', id: na.publicId, into: nodes.find((n) => n.id === b)!.publicId }])
    expect(mergedNodes(lib, new Date(Date.now() + 60000).toISOString())).toEqual([])
  })

  it('delete only what nothing uses; a whole unused branch can go', () => {
    const lib = newLib('v070del')
    const ids = addPhotos(lib, 1, 'X')
    const subj = tree(lib, 'subject')
    const [top, mid, leaf, used] = act(lib, (tx) => {
      const t = C.createNode(tx, lib, subj, null, 'Empty branch')
      const m = C.createNode(tx, lib, subj, t, 'Mid')
      const l = C.createNode(tx, lib, subj, m, 'Leaf')
      const u = C.createNode(tx, lib, subj, null, 'Used')
      return [t, m, l, u]
    })
    act(lib, (tx) => C.assignNode(tx, lib, ids, used))
    expect(() => act(lib, (tx) => C.deleteNode(tx, lib, used))).toThrow(/in use/)
    expect(() => act(lib, (tx) => C.deleteNode(tx, lib, top))).toThrow(/sub-keywords/)
    expect(act(lib, (tx) => C.deleteNode(tx, lib, top, true))).toBe(3)
    expect(C.readNodes(lib).some((n) => [top, mid, leaf].includes(n.id))).toBe(false)
    lib.undo()
    expect(C.readNodes(lib).filter((n) => [top, mid, leaf].includes(n.id))).toHaveLength(3)
    // A keyword used only in the past (assignment removed) can now be deleted.
    act(lib, (tx) => C.removeNode(tx, lib, ids, used))
    act(lib, (tx) => C.deleteNode(tx, lib, used))
  })

  it('suggestions: same label ignoring case and plurals, or up to two letters apart', () => {
    expect(similarity('Hummingbirds', 'hummingbird')).toBe(0)
    expect(similarity('Berries', 'Berry')).toBe(0)
    expect(similarity('Boxes', 'box')).toBe(0)
    expect(similarity('Humingbird', 'Hummingbird')).toBe(1)
    expect(similarity('Colour', 'Color')).toBe(1)
    expect(similarity('Pelican', 'Pellicans')).toBe(1)
    expect(similarity('Mangroove', 'Mangrove')).toBe(1)
    expect(similarity('Carnaval', 'Carnival')).toBe(1)
    expect(similarity('Sea turtles', 'Sea turtle')).toBe(0)
    expect(similarity('Cocoa', 'Coconut')).toBeNull()
    expect(similarity('Cat', 'Bat')).toBeNull() // short words must be the same
    expect(similarity('Heron', 'Herons')).toBe(0)
    expect(similarity('Cats', 'Cat')).toBe(0)
    expect(similarity('Birds', 'Beads')).toBeNull()
    expect(singular('boxes berries birds glass')).toBe('box berry bird glass')
  })

  it('Website view counts equal those in a built delivery', () => {
    const lib = newLib('v070web')
    const ids = addPhotos(lib, 4, 'W')
    const subj = tree(lib, 'subject')
    const [birds, hb] = act(lib, (tx) => {
      const b = C.findOrCreatePath(tx, lib, subj, ['Living things', 'Birds'])!
      return [b, C.createNode(tx, lib, subj, b, 'Hummingbirds')]
    })
    act(lib, (tx) => { C.assignNode(tx, lib, ids.slice(0, 3), hb); C.assignNode(tx, lib, [ids[3]], birds) })
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Hb', primaryNodeId: hb, photoIds: ids.slice(0, 2) }))
    act(lib, (tx) => S.updateSeries(tx, lib, sid, { privacy: 'public' }))
    const site = makeSite(lib)
    act(lib, (tx) => { W.tickSeries(tx, lib, site.id, [sid], true); W.tickPhotos(tx, lib, site.id, [ids[3]], true); const st = S.storyFromPhotos(tx, lib, sid, ids.slice(0, 2), 'Hummingbirds'); S.setStoryPublished(tx, lib, sid, [st], true) })
    const s = W.readSites(lib)[0]
    const v = websiteView(lib, s)
    const p = prepare(lib, s, null, new Map())
    const fromDelivery = Object.fromEntries(p.records.facets.nodes.map((n) => [n.id, [n.photoCount, n.seriesCount]]))
    expect(Object.fromEntries(v.nodes.map((n) => [n.id, [n.photoCount, n.seriesCount]]))).toEqual(fromDelivery)
    const hbView = v.nodes.find((n) => n.nodeId === hb)!
    expect([hbView.photoCount, hbView.seriesCount]).toEqual([2, 1])
    expect(v.nodes.find((n) => n.nodeId === birds)!.photoCount).toBe(2) // 0.9: the ticked photo in no Story does not publish
    expect([v.photos, v.series, v.stories]).toEqual([2, 1, 1])
    // Subject › Unsorted is waiting to be sorted: never an Album on the website.
    act(lib, (tx) => C.addQuickKeywords(tx, lib, [ids[3]], ['Heron']))
    const v2 = websiteView(lib, W.readSites(lib)[0])
    expect(v2.nodes.some((n) => n.label === 'Unsorted' || n.label === 'Heron')).toBe(false)
    expect(v2.photos).toBe(2)
  })
})

function makeSite(lib: Library) {
  const id = act(lib, (tx) => W.createSite(tx, lib, 'Fotografia', { config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo' } as never }))
  return W.readSites(lib).find((x) => x.id === id)!
}

describe('Library format 5 and standard 1.3', () => {
  it('a 0.6 library with parts upgrades: unlabelled single-part Series have no Parts; others become top-level Parts', () => {
    const dir = path.join(freshDir('v070upgrade'), 'Old.facetslib')
    let lib = Library.create(dir)
    C.ensureDefaultTrees(lib)
    const ids = addPhotos(lib, 6, 'U')
    const plain = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Plain', primaryNodeId: null, photoIds: ids.slice(0, 2) }))
    const visits = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Visits', primaryNodeId: null, photoIds: ids.slice(2) }))
    const labelled = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Labelled', primaryNodeId: null, photoIds: [ids[0]] }))
    lib.close()
    // Make it a format-4 library with 0.4-style numbered parts.
    const db = new Database(path.join(dir, 'library.sqlite'))
    stripFormat5(db)
    const ins = db.prepare("INSERT INTO series_parts (series_id, part_no, label, cover_photo_id, notes) VALUES (?, ?, ?, ?, ?)")
    ins.run(visits, 2, '2016 visit', ids[5], 'gate locked')
    db.prepare('UPDATE series_members SET part_no = 2 WHERE series_id = ? AND photo_id IN (?, ?)').run(visits, ids[4], ids[5])
    ins.run(labelled, 1, 'Only visit', null, '')
    ins.run(plain, 1, '', null, 'a note') // part 1 row without a label: still "no Parts"
    db.prepare("UPDATE meta SET value = '4' WHERE key = 'schema_version'").run()
    db.close()
    lib = Library.open(dir)
    libs.push(lib)
    expect(lib.schemaVersion).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(5)
    expect(series(lib, plain).parts).toEqual([])
    expect(series(lib, plain).members).toHaveLength(2)
    const v = series(lib, visits)
    expect(v.parts.map((p) => [p.name, p.no, p.depth, p.members.length])).toEqual([['Part 1', 1, 1, 2], ['2016 visit', 2, 1, 2]])
    expect(v.parts[1].coverPhotoId).toBe(ids[5])
    expect(v.parts[1].notes).toBe('gate locked')
    expect(v.memberParts.every((x) => x.length === 1)).toBe(true)
    expect(series(lib, labelled).parts.map((p) => p.name)).toEqual(['Only visit'])
    // series_members.part_no stays.
    expect(lib.db.prepare('SELECT part_no FROM series_members WHERE series_id = ? AND photo_id = ?').get(visits, ids[5])).toEqual({ part_no: 2 })
  })

  it('records: a Part tree with names, write-ups and parents; photos list every Part; 1.2 fields kept', () => {
    const lib = newLib('v070records')
    const ids = addPhotos(lib, 5, 'P')
    const subj = tree(lib, 'subject')
    const node = act(lib, (tx) => C.findOrCreatePath(tx, lib, subj, ['Living things', 'Birds'])!)
    act(lib, (tx) => C.assignNode(tx, lib, ids, node))
    const sid = act(lib, (tx) => S.createSeries(tx, lib, { title: 'Birds of Caroni', primaryNodeId: node, photoIds: ids }))
    const [hb, flight] = act(lib, (tx) => {
      S.updateSeries(tx, lib, sid, { privacy: 'public' })
      const h = S.createPart(tx, lib, sid, null, 'Hummingbirds')
      const f = S.createPart(tx, lib, sid, h, 'In flight')
      S.addToPart(tx, lib, sid, h, [ids[0], ids[1]])
      S.addToPart(tx, lib, sid, f, [ids[1], ids[2]])
      S.updatePart(tx, lib, sid, h, { summary: 'Small and fast.', writeup: 'Text with **bold**.', notes: 'private note' })
      return [h, f]
    })
    const site = makeSite(lib)
    act(lib, (tx) => { W.tickSeries(tx, lib, site.id, [sid], true); S.setStoryPublished(tx, lib, sid, [hb, flight], true) })
    const s0 = series(lib, sid)
    const r = buildRecords(lib, selectContent(lib, W.readSites(lib)[0]), new Map())
    const rec = r.series[0]
    const pid = (i: number): string => `P-${String(i + 1).padStart(5, '0')}`
    const noOf = (id: number): number => s0.parts.find((p) => p.id === id)!.no
    // 0.9 (standard 1.5): no "p0" entry; photos in no Story are not sent.
    expect(rec.parts.map((p) => [p.id, p.parent, p.name, p.depth, p.members, p.count])).toEqual([
      [`p${noOf(hb)}`, null, 'Hummingbirds', 1, [pid(0), pid(1)], 3],
      [`p${noOf(flight)}`, `p${noOf(hb)}`, 'In flight', 2, [pid(1), pid(2)], 2]
    ])
    const h = rec.parts[0]
    expect([h.label, h.summary, h.writeup, h.notes, h.no, h.order]).toEqual(['Hummingbirds', 'Small and fast.', 'Text with **bold**.', '', noOf(hb), 1])
    expect(rec.parts[1].path).toEqual(['birds-of-caroni', 'hummingbirds', 'in-flight'])
    expect(rec.members).toHaveLength(3)
    const ph = new Map(r.photos.map((p) => [p.id, p.series[0]]))
    expect(ph.get(pid(1))).toEqual({ id: rec.id, part: noOf(hb), parts: [`p${noOf(hb)}`, `p${noOf(flight)}`], order: 2 })
    expect(ph.has(pid(3))).toBe(false)
    // Empty Stories are left out.
    act(lib, (tx) => { const e = S.createPart(tx, lib, sid, null, 'Empty'); S.setStoryPublished(tx, lib, sid, [e], true) })
    const r2 = buildRecords(lib, selectContent(lib, W.readSites(lib)[0]), new Map())
    expect(r2.series[0].parts.map((p) => p.name)).not.toContain('Empty')
    // Merged keywords become redirects after the last publish.
    const before = new Date(Date.now() - 1000).toISOString()
    const other = act(lib, (tx) => C.createNode(tx, lib, subj, null, 'Old birds'))
    act(lib, (tx) => C.mergeNodes(tx, lib, other, node))
    const w = buildWithdrawn(lib, r2, diffAgainst(r2, null), before)
    expect(w.filter((x) => x.type === 'node')).toHaveLength(1)
    expect(buildWithdrawn(lib, r2, diffAgainst(r2, null), null).filter((x) => x.type === 'node')).toHaveLength(0)
  })
})
