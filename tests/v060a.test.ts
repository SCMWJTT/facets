// 0.6.0-a: library format 4, sites, the per-site tick, encrypted keys, R2 signing, GitHub connection test.
import path from 'path'
import fs from 'fs'
import { afterAll, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { Library } from '../src/main/db/library'
import { SCHEMA_VERSION } from '../src/main/db/schema'
import * as C from '../src/main/services/catalog'
import * as S from '../src/main/services/series'
import * as W from '../src/main/services/sites'
import { KeyStore } from '../src/main/services/keystore'
import { signV4, sha256hex } from '../src/main/services/publish/net'
import { GitHub, testGitHub, readSiteContents, albumTree } from '../src/main/services/publish/github'
import { R2, testR2 } from '../src/main/services/publish/r2'
import { freshDir, stripFormat4 } from './helpers'

const libs: Library[] = []
afterAll(() => libs.forEach((l) => { try { l.close() } catch { /* closed */ } }))

function newLib(name: string): Library {
  const lib = Library.create(path.join(freshDir(name), `${name}.facetslib`))
  libs.push(lib)
  C.ensureDefaultTrees(lib)
  return lib
}
function addPhotos(l: Library, n: number): number[] {
  const st = l.db.prepare('INSERT INTO photos (raw_key, title, captured, file_path, imported_at, modified_at) VALUES (?,?,?,?,?,?)')
  return Array.from({ length: n }, (_, i) => Number(st.run(`2013011${i}-GZ3A000${i}`, `T${i}`, '2013-01-15T09:00:00', `C:\\x\\${i}.jpg`, '2013-01-15T09:00:00', '2013-01-15T09:00:00').lastInsertRowid))
}
const site = (lib: Library, name = 'Fotografia', patch: import('../src/shared/types').SitePatch = {}): number => lib.action('site', (tx) => W.createSite(tx, lib, name, patch)).value

describe('Library format 4', () => {
  it('a 0.5.0 (format 3) library upgrades, keeps its data and gains the publishing tables', () => {
    const dir = path.join(freshDir('v060up'), 'Old.facetslib')
    let lib = Library.create(dir)
    C.ensureDefaultTrees(lib)
    const [p] = addPhotos(lib, 1)
    lib.close()
    const db = new Database(path.join(dir, 'library.sqlite'))
    stripFormat4(db)
    db.prepare("UPDATE meta SET value = '3' WHERE key = 'schema_version'").run()
    db.close()
    lib = Library.open(dir)
    libs.push(lib)
    expect(lib.schemaVersion).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(12)
    expect(C.readPhotos(lib, [p])[0].title).toBe('T0')
    for (const t of ['publishes', 'publish_items', 'features', 'photo_features'])
      expect(lib.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)).toBeTruthy()
    expect(fs.readdirSync(path.join(dir, 'backups')).some((f) => f.includes('before-upgrade-v3-to-v12'))).toBe(true)
  })
})

describe('Sites', () => {
  it('creates a site with defaults, presets and a unique key; key changes are refused after a publish', () => {
    const lib = newLib('v060site')
    const id = site(lib, 'Fotografia', { config: { repo: 'https://github.com/SCMWJTT/photo.git', url: 'https://fotografia.cynmark.app/' } })
    let s = W.readSites(lib).find((x) => x.id === id)!
    expect(s.key).toBe('fotografia')
    expect(s.decimals).toBe(6)
    expect(s.config.repo).toBe('SCMWJTT/photo')
    expect(s.config.url).toBe('https://fotografia.cynmark.app')
    expect(s.config.sizes).toEqual([2000, 1200, 600])
    expect(s.config.imageStore).toBe('r2')
    expect(s.config.elevation).toBe(true)
    expect(s.config.folder).toBe('fotografia')
    const id2 = site(lib, 'Fotografia')
    expect(W.readSites(lib).find((x) => x.id === id2)!.key).toBe('fotografia-2')
    lib.action('edit', (tx) => W.updateSite(tx, lib, id, { config: { sizesPreset: 'large' }, decimals: 3 }))
    s = W.readSites(lib).find((x) => x.id === id)!
    expect(s.config.sizes).toEqual([3000, 1600, 800])
    expect(s.decimals).toBe(3)
    lib.action('edit', (tx) => W.updateSite(tx, lib, id, { config: { sizesPreset: 'custom', sizes: [1000, 2400, 50, 2400] } }))
    expect(W.readSites(lib).find((x) => x.id === id)!.config.sizes).toEqual([2400, 1000])
    expect(() => lib.action('edit', (tx) => W.updateSite(tx, lib, id, { decimals: 5 }))).toThrow(/accuracy/)
    lib.db.prepare("INSERT INTO publishes (site_id, publish_id, created_at, state) VALUES (?, 'P-0001', '2026-12-10', 'live')").run(id)
    expect(() => lib.action('edit', (tx) => W.updateSite(tx, lib, id, { key: 'foto' }))).toThrow(/cannot change/)
    lib.undo()
    expect(W.readSites(lib).find((x) => x.id === id)!.config.sizesPreset).toBe('large')
  })
})

describe('Fixing a misnamed site (0.6.1)', () => {
  it("a site added as 'fotographia.cynmark.app' becomes Fotografia with key fotografia in one step, and its keys follow", () => {
    const lib = newLib('v061fix')
    const id = site(lib, 'fotographia.cynmark.app')
    expect(W.readSites(lib).find((x) => x.id === id)!.key).toBe('fotographia-cynmark-app')
    lib.action('fix', (tx) => W.updateSite(tx, lib, id, { name: 'Fotografia', key: 'fotografia', decimals: 6, config: { url: 'https://fotografia.cynmark.app', repo: 'SCMWJTT/photo', branch: 'main', imageStore: 'r2', bucket: 'cynmark-images', folder: 'fotografia', publicBase: 'https://img.cynmark.app/fotografia', elevation: true } }))
    const s = W.readSites(lib).find((x) => x.id === id)!
    expect([s.name, s.key, s.config.repo, s.config.folder, s.config.publicBase]).toEqual(['Fotografia', 'fotografia', 'SCMWJTT/photo', 'fotografia', 'https://img.cynmark.app/fotografia'])
    // One field at a time keeps the others.
    lib.action('one', (tx) => W.updateSite(tx, lib, id, { config: { endpoint: 'https://abc.r2.cloudflarestorage.com/' } }))
    const t = W.readSites(lib).find((x) => x.id === id)!
    expect(t.config.endpoint).toBe('https://abc.r2.cloudflarestorage.com')
    expect(t.config.repo).toBe('SCMWJTT/photo')
  })
})

describe('The site tick', () => {
  it('ticks photos, Series and Sets; unticking keeps live rows; ticking is not an edit', () => {
    const lib = newLib('v060tick')
    const ids = addPhotos(lib, 4)
    const sid = site(lib)
    lib.action('tick', (tx) => W.tickPhotos(tx, lib, sid, [ids[0], ids[1]], true))
    let ph = C.readPhotos(lib, ids)
    expect(ph[0].siteTicks).toEqual([sid])
    expect(ph[2].siteTicks).toEqual([])
    expect(ph[0].modifiedAt).toBe('2013-01-15T09:00:00') // ticking does not change the photo
    // Untick a photo that was never live: its row goes.
    lib.action('untick', (tx) => W.tickPhotos(tx, lib, sid, [ids[1]], false))
    expect(lib.db.prepare('SELECT COUNT(*) n FROM photo_sites WHERE photo_id = ?').get(ids[1])).toEqual({ n: 0 })
    // A live photo keeps its row (it will be removed at the next publish).
    lib.action('live', (tx) => W.markLive(tx, lib, sid, [ids[0]], 'P-0001'))
    lib.action('untick', (tx) => W.tickPhotos(tx, lib, sid, [ids[0]], false))
    ph = C.readPhotos(lib, ids)
    expect(ph[0].siteTicks).toEqual([])
    expect(ph[0].sites).toEqual([sid])
    // Changed since publish: an edit after going live.
    expect(ph[0].siteChanged).toEqual([])
    lib.db.prepare("UPDATE photos SET modified_at = '2999-01-01T00:00:00Z' WHERE id = ?").run(ids[0])
    expect(C.readPhotos(lib, [ids[0]])[0].siteChanged).toEqual([sid])
    // Sets tick their photos once.
    const setId = lib.action('set', (tx) => { const s = tx.insert('sets', { name: 'Pick', kind: 'manual', created_at: '2026-12-03' }); for (const p of [ids[2], ids[3]]) tx.insert('set_members', { set_id: s, photo_id: p }); return s }).value
    expect(lib.action('tickset', (tx) => W.tickSet(tx, lib, sid, setId, true)).value).toBe(2)
    expect(C.readPhotos(lib, [ids[3]])[0].siteTicks).toEqual([sid])
    // Undo the Set tick.
    lib.undo()
    expect(C.readPhotos(lib, [ids[3]])[0].siteTicks).toEqual([])
  })

  it('only Public Series can be ticked', () => {
    const lib = newLib('v060ser')
    const ids = addPhotos(lib, 2)
    const sid = site(lib)
    const ser = lib.action('s', (tx) => S.createSeries(tx, lib, { title: 'Cocoa estates', primaryNodeId: null, photoIds: ids })).value!
    expect(() => lib.action('t', (tx) => W.tickSeries(tx, lib, sid, [ser], true))).toThrow(/Set it to Public first/)
    lib.db.prepare("UPDATE series SET privacy = 'public' WHERE id = ?").run(ser)
    lib.action('t', (tx) => W.tickSeries(tx, lib, sid, [ser], true))
    expect(S.readSeriesFull(lib, [ser])[0].sites).toEqual([sid])
    lib.action('t', (tx) => W.tickSeries(tx, lib, sid, [ser], false))
    expect(S.readSeriesFull(lib, [ser])[0].sites).toEqual([])
  })

  it('a retired site cannot be ticked', () => {
    const lib = newLib('v060ret')
    const [p] = addPhotos(lib, 1)
    const sid = site(lib)
    lib.action('r', (tx) => W.setSiteRetired(tx, sid, true))
    expect(() => lib.action('t', (tx) => W.tickPhotos(tx, lib, sid, [p], true))).toThrow(/retired/)
  })
})

describe('Access keys', () => {
  const fake = { available: () => true, encrypt: (t: string) => Buffer.from([...t].reverse().join('')).toString('base64'), decrypt: (b: string) => [...Buffer.from(b, 'base64').toString()].reverse().join('') }
  it('stores keys encrypted per library and site, shows only the last four characters, and can rename or remove them', () => {
    const file = path.join(freshDir('v060keys'), 'sites-keys.json')
    const ks = new KeyStore(file, fake)
    ks.set('lib1', 'fotografia', 'github', ' github_pat_ABCDEF1234 ')
    expect(fs.readFileSync(file, 'utf8')).not.toContain('github_pat_ABCDEF1234')
    expect(ks.get('lib1', 'fotografia', 'github')).toBe('github_pat_ABCDEF1234')
    expect(ks.state('lib1', 'fotografia')).toEqual({ github: '1234', r2Id: null, r2Secret: null, warnings: {} })
    expect(ks.get('lib2', 'fotografia', 'github')).toBeNull()
    ks.rename('lib1', 'fotografia', 'foto')
    expect(ks.get('lib1', 'foto', 'github')).toBe('github_pat_ABCDEF1234')
    ks.remove('lib1', 'foto', 'github')
    expect(ks.get('lib1', 'foto', 'github')).toBeNull()
    expect(() => new KeyStore(file, { ...fake, available: () => false }).set('l', 's', 'github', 'x')).toThrow(/encryption/)
  })
})

describe('R2 (S3) signing', () => {
  it("matches Amazon's published example signature", () => {
    const h = signV4({
      method: 'GET',
      url: 'https://examplebucket.s3.amazonaws.com/test.txt',
      headers: { range: 'bytes=0-9' },
      payloadHash: sha256hex(''),
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      region: 'us-east-1',
      service: 's3',
      date: new Date('2013-05-24T00:00:00Z')
    })
    expect(h.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'
    )
  })

  it('Test connection writes, reads, checks the public address and removes the test file', async () => {
    const store = new Map<string, Buffer>()
    const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
      if (url.startsWith('https://img.example/fotografia/')) {
        const k = 'cynmark-images/fotografia/' + url.split('/').pop()
        return store.has(k) ? new Response(new Uint8Array(store.get(k)!)) : new Response('', { status: 404 })
      }
      expect((init?.headers as Record<string, string>).authorization).toMatch(/^AWS4-HMAC-SHA256 /)
      const key = new URL(url).pathname.slice(1)
      if (init?.method === 'PUT') { store.set(key, Buffer.from(init.body as Uint8Array)); return new Response('') }
      if (init?.method === 'GET') return store.has(key) ? new Response(new Uint8Array(store.get(key)!)) : new Response('', { status: 404 })
      if (init?.method === 'DELETE') { store.delete(key); return new Response(null, { status: 204 }) }
      return new Response('', { status: 400 })
    }
    const r2 = new R2({ endpoint: 'https://acct.r2.example', bucket: 'cynmark-images', accessKeyId: 'id', secretAccessKey: 'secret' }, fetchFn)
    const lines = await testR2(r2, 'fotografia', 'https://img.example/fotografia', fetchFn)
    expect(lines.filter((l) => !l.ok).map((l) => l.text)).toEqual([])
    expect(store.size).toBe(0)
  })

  it('explains a refused key in plain words', async () => {
    const fetchFn = async (): Promise<Response> => new Response('<Error><Code>InvalidAccessKeyId</Code></Error>', { status: 403 })
    const r2 = new R2({ endpoint: 'https://acct.r2.example', bucket: 'b', accessKeyId: 'id', secretAccessKey: 's' }, fetchFn)
    const lines = await testR2(r2, 'f', '', fetchFn)
    expect(lines[0].ok).toBe(false)
    expect(lines[0].text).toMatch(/refused the key/)
  })
})

describe('GitHub connection test and site contents (fake server)', () => {
  const fakeGitHub = (files: Record<string, unknown>, opts: { noWrite?: boolean } = {}) =>
    async (url: string, init?: RequestInit): Promise<Response> => {
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer KEY')
      const u = new URL(url)
      const p = u.pathname
      if (p === '/repos/SCMWJTT/photo') return Response.json({ full_name: 'SCMWJTT/photo', private: true, default_branch: 'main' })
      if (p === '/repos/SCMWJTT/photo/git/ref/heads/main') return Response.json({ object: { sha: 'abc' } })
      if (p === '/repos/SCMWJTT/photo/git/blobs') return opts.noWrite ? Response.json({ message: 'Resource not accessible' }, { status: 403 }) : Response.json({ sha: 'b' }, { status: 201 })
      if (p === '/repos/SCMWJTT/photo/actions/runs') return Response.json({ total_count: 0, workflow_runs: [] })
      const m = /^\/repos\/SCMWJTT\/photo\/contents\/(.+)$/.exec(p)
      if (m) {
        const f = decodeURIComponent(m[1])
        if (!(f in files)) return Response.json({ message: 'Not Found' }, { status: 404 })
        return new Response(typeof files[f] === 'string' ? (files[f] as string) : JSON.stringify(files[f]))
      }
      return Response.json({ message: 'Not Found' }, { status: 404 })
    }

  it('reports each check in plain words; a site not built yet says deliveries will wait', async () => {
    const gh = new GitHub('SCMWJTT/photo', 'main', 'KEY', fakeGitHub({}))
    const lines = await testGitHub(gh)
    const text = lines.map((l) => l.text).join('\n')
    expect(text).toMatch(/repository SCMWJTT\/photo found \(private\)/)
    expect(text).toMatch(/Branch main found/)
    expect(text).toMatch(/write files: yes/)
    expect(text).toMatch(/receiving job: not yet \(deliveries will wait in incoming\//)
    expect(text).toMatch(/last publish: none yet/)
    expect(lines.some((l) => l.ok === false)).toBe(false)
  })

  it('says when the key cannot write', async () => {
    const lines = await testGitHub(new GitHub('SCMWJTT/photo', 'main', 'KEY', fakeGitHub({}, { noWrite: true })))
    expect(lines.find((l) => /write files/.test(l.text))?.ok).toBe(false)
  })

  it('reads what the site holds: albums as a tree, Series with parts, the ledger', async () => {
    const files = {
      '.github/workflows/receive.yml': 'on: push',
      'content/published.json': { site: 'fotografia', latest: 'P-0002', publishedAt: '2026-12-10T14:41:12-04:00', images: { 'ASHW-00001': 'sha256:a', 'ASHW-00004': 'sha256:b' }, history: [{ id: 'P-0002', at: 'x', added: 2 }] },
      'content/photos.json': [{ id: 'ASHW-00001' }, { id: 'ASHW-00004' }],
      'content/series.json': [{ id: 'SER-000014', label: 'SER-14: Cocoa', title: 'Cocoa estates', members: ['ASHW-00001', 'ASHW-00004'], parts: [{ no: 1, label: 'First visit', count: 2 }] }],
      'content/facets.json': {
        trees: [{ key: 'subject', name: 'Subject', order: 1 }, { key: 'place', name: 'Place', order: 6 }],
        nodes: [
          { id: 'subj-0003', tree: 'subject', parent: null, label: 'Living things', photoCount: 2 },
          { id: 'subj-0142', tree: 'subject', parent: 'subj-0003', label: 'Cocoa', photoCount: 2 },
          { id: 'plc-0031', tree: 'place', parent: null, label: 'Maracas Bay', photoCount: 1 }
        ]
      }
    }
    const c = await readSiteContents(new GitHub('SCMWJTT/photo', 'main', 'KEY', fakeGitHub(files)))
    expect(c.read).toBe(true)
    expect(c.latest).toBe('P-0002')
    expect(c.photos).toBe(2)
    expect(c.series[0]).toMatchObject({ id: 'SER-000014', count: 2, parts: [{ no: 1, label: 'First visit', count: 2 }] })
    expect(c.albums.map((a) => a.name)).toEqual(['Subject', 'Place'])
    expect(c.albums[0].nodes).toEqual([
      { id: 'subj-0003', label: 'Living things', depth: 0, photoCount: 2 },
      { id: 'subj-0142', label: 'Cocoa', depth: 1, photoCount: 2 }
    ])
    const lines = await testGitHub(new GitHub('SCMWJTT/photo', 'main', 'KEY', fakeGitHub(files)))
    expect(lines.map((l) => l.text).join('\n')).toMatch(/last publish: P-0002 on 10 Dec 2026/)
  })

  it('an empty site says nothing has been published yet', async () => {
    const c = await readSiteContents(new GitHub('SCMWJTT/photo', 'main', 'KEY', fakeGitHub({})))
    expect(c.message).toMatch(/Nothing has been published/)
    expect(albumTree(null)).toEqual([])
  })
})
