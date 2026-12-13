declare const __BUILD_DATE__: string
// Every request from the interface arrives here. Mutating calls run as one action and return a delta.
import { cancelOrder, markIOSource, markReady, markSource } from './services/publish/orders'
import { CODES, RULES, readRules, setRule, type Setting } from './services/publish/rules'
import { BrowserWindow, clipboard, dialog, shell, app, net, safeStorage } from 'electron'
import fs from 'fs'
import path from 'path'
import type { ActionResult, AppInfo, DuplicateChoice, FieldEdit, LocationState, TNode, Tree, PasteSpec, SeriesPatch, Settings, Shoot } from '@shared/types'
import { Library, readV7Report, readV12Report, type ActionOutcome, type OpOptions, type Tx } from './db/library'
import * as A from './services/articles'
import * as C from './services/catalog'
import { runImport, readFilterManifest, rereadMetadata, type RereadField } from './services/importer'
import * as S from './services/series'
import * as X from './services/taxonomy'
import { ThumbQueue } from './services/thumbs'
import { endExifTool } from './services/exif'
import * as B from './services/backup'
import { writeSidecars } from './services/sidecar'
import type { SidecarReport } from '@shared/types'
import type { EditableField } from '@shared/types'
import type { CheckLine, SiteContents, SitePatch } from '@shared/types'
import * as W from './services/sites'
import { KeyStore, KEY_NAMES, type KeyName } from './services/keystore'
import { GitHub, testGitHub, readSiteContents } from './services/publish/github'
import { R2, testR2 } from './services/publish/r2'
import type { FetchFn } from './services/publish/net'
import { Publisher, setOnSynced } from './services/publish/run'
import { websiteView } from './services/publish/build'
import * as Fe from './services/features'
import * as G from './services/groups'
import * as ER from './services/editorial/request'
import * as EV from './services/editorial/response'
import * as ST from './services/story'
import { setPhotoEditorial } from './services/editorial/notes'
import { exportPhotos, type ExportSpec } from './services/exporter'
import { hasGps } from './services/exif'
import * as IO from './services/imageobjects'
import * as OS from './services/objectsites'
import { loadPublished } from './services/publish/published'
import { ioType, type IORef, type IOType } from '@shared/io-types'
import { keyWarning } from '@shared/keycheck'

/** Electron's network stack (follows Windows proxy settings). */
const netFetch: FetchFn = (url, init) => net.fetch(url, init as never)

let keyStore: KeyStore | null = null
/** Website access keys, encrypted by Windows, in %APPDATA%\Facets\sites-keys.json. */
export function keys(): KeyStore {
  if (!keyStore) {
    keyStore = new KeyStore(path.join(app.getPath('userData'), 'sites-keys.json'), {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: (t) => safeStorage.encryptString(t).toString('base64'),
      decrypt: (b) => safeStorage.decryptString(Buffer.from(b, 'base64'))
    })
    W.setKeyReader((lib, site) => keyStore!.state(lib, site))
  }
  return keyStore
}

interface Prefs {
  recent: string[]
  bounds?: { x: number; y: number; width: number; height: number; maximized: boolean }
}

const prefsFile = (): string => path.join(app.getPath('userData'), 'prefs.json')
export function loadPrefs(): Prefs {
  try {
    return { recent: [], ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }
  } catch {
    return { recent: [] }
  }
}
export function savePrefs(p: Prefs): void {
  fs.mkdirSync(path.dirname(prefsFile()), { recursive: true })
  fs.writeFileSync(prefsFile(), JSON.stringify(p, null, 2))
}

export class Api {
  lib: Library | null = null
  thumbs: ThumbQueue | null = null
  private busy = false

  private publisher: Publisher

  constructor(private win: () => BrowserWindow | null) {
    this.publisher = new Publisher({
      lib: () => this.need(),
      keys: { get: (l, s, n) => keys().get(l, s, n) },
      fetch: netFetch,
      emit: (p) => this.send('publish', p),
      appVersion: app.getVersion(),
      readGps: hasGps
    })
    setOnSynced((o) => {
      if (this.lib && o.touchedTables.size) this.send('delta', C.deltaFor(this.lib, o))
    })
  }

  private send(channel: string, payload: unknown): void {
    this.win()?.webContents.send(channel, payload)
  }

  private need(): Library {
    if (!this.lib) throw new Error('No library is open.')
    return this.lib
  }

  /** Run a mutation as one undoable action and build the reply. */
  private act<T>(label: string, fn: (tx: Tx, lib: Library) => T, msg: (v: T, n: number) => string, bulk = 0, opts: OpOptions = {}): ActionResult {
    const lib = this.need()
    const out: ActionOutcome<T> = lib.action(label, (tx) => fn(tx, lib), { bulkCount: bulk, source: bulk > 1 ? 'bulk' : 'manual', ...opts })
    const message = msg(out.value, out.touchedPhotos.size)
    return { ok: true, message, delta: C.deltaFor(lib, out, message), data: out.value }
  }

  // ------------------------------------------------ library

  state() {
    const prefs = loadPrefs()
    return {
      library: this.lib ? this.info() : null,
      recent: prefs.recent.filter((p) => fs.existsSync(path.join(p, 'library.sqlite'))),
      version: app.getVersion()
    }
  }

  private info() {
    const lib = this.need()
    return {
      path: lib.dir,
      name: path.basename(lib.dir).replace(/\.facetslib$/i, ''),
      schemaVersion: lib.schemaVersion,
      photoCount: (lib.db.prepare('SELECT COUNT(*) AS n FROM photos WHERE retired = 0').get() as { n: number }).n
    }
  }

  async createLibrary() {
    const r = await dialog.showSaveDialog(this.win()!, {
      title: 'Create a Facets library',
      defaultPath: path.join(app.getPath('pictures'), 'Photos.facetslib'),
      buttonLabel: 'Create library',
      properties: ['createDirectory', 'showOverwriteConfirmation']
    })
    if (r.canceled || !r.filePath) return null
    const dir = /\.facetslib$/i.test(r.filePath) ? r.filePath : r.filePath + '.facetslib'
    this.closeLibrary()
    this.attach(Library.create(dir))
    return this.state()
  }

  async openLibrary(dir?: string) {
    if (!dir) {
      const r = await dialog.showOpenDialog(this.win()!, {
        title: 'Open a Facets library',
        properties: ['openDirectory'],
        buttonLabel: 'Open library'
      })
      if (r.canceled || !r.filePaths[0]) return null
      dir = r.filePaths[0]
    }
    this.closeLibrary()
    this.attach(Library.open(dir))
    return this.state()
  }

  tryOpenLast(): void {
    // FACETS_LIBRARY opens (or creates) a given library; used for testing.
    const forced = process.env.FACETS_LIBRARY
    if (forced) {
      this.attach(fs.existsSync(path.join(forced, 'library.sqlite')) ? Library.open(forced) : Library.create(forced))
      return
    }
    const last = loadPrefs().recent[0]
    if (!last) return
    try {
      this.attach(Library.open(last))
    } catch {
      /* ignore */
    }
  }

  private attach(lib: Library): void {
    this.lib = lib
    // 0.11: every change that could touch a website works its queue out again (shortly after, in one go).
    lib.onChange = (o) => { if (o.source !== 'publish' && o.source !== 'migration') this.scheduleOrders() }
    setTimeout(() => this.scheduleOrders(), 1500)
    C.ensureDefaultTrees(lib)
    C.rebuildClosure(lib)
    const prefs = loadPrefs()
    prefs.recent = [lib.dir, ...prefs.recent.filter((p) => p !== lib.dir)].slice(0, 8)
    savePrefs(prefs)
    this.thumbs = new ThumbQueue(lib, (updates, done, total, paused) => {
      this.send('thumbs', { updates, done, total, paused })
    })
    setTimeout(() => {
      this.thumbs?.enqueueNeeded()
      void this.checkOffline()
    }, 500)
  }

  closeLibrary(): void {
    this.thumbs?.stop()
    this.thumbs = null
    this.lib?.close()
    this.lib = null
  }

  async shutdown(): Promise<void> {
    this.closeLibrary()
    await endExifTool()
  }

  /** Mark photos whose image file is missing (for example an unplugged drive). */
  private async checkOffline(): Promise<void> {
    const lib = this.lib
    if (!lib) return
    const rows = lib.db.prepare('SELECT id, file_path, file_offline FROM photos WHERE retired = 0').all() as {
      id: number
      file_path: string
      file_offline: number
    }[]
    const flips: { id: number; off: number }[] = []
    for (let i = 0; i < rows.length; i += 200) {
      await Promise.all(
        rows.slice(i, i + 200).map(async (r) => {
          const exists = await fs.promises
            .access(r.file_path, fs.constants.R_OK)
            .then(() => true)
            .catch(() => false)
          const off = exists ? 0 : 1
          if (off !== r.file_offline) flips.push({ id: r.id, off })
        })
      )
      if (this.lib !== lib) return
    }
    if (!flips.length) return
    const st = lib.db.prepare('UPDATE photos SET file_offline = ? WHERE id = ?')
    lib.db.transaction(() => flips.forEach((f) => st.run(f.off, f.id)))()
    this.send('delta', { photos: C.readPhotos(lib, flips.map((f) => f.id)), canUndo: lib.undoLabel(), canRedo: lib.redoLabel() })
    if (flips.some((f) => f.off === 0)) this.thumbs?.enqueueNeeded()
  }

  // ---------------------------------------------------------------- 0.9: maps (Overhaul 2 §8)

  /** The Windows clipboard's text (Paste position reads it as well as Facets' own position clipboard). */
  readClipboard(): string {
    return clipboard.readText()
  }

  /** Follow a short Google Maps share link (maps.app.goo.gl/…) and return where it leads. */
  async followMapLink(url: string): Promise<string> {
    if (!/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(url.trim())) throw new Error('That is not a Google Maps share link.')
    const r = await net.fetch(url.trim(), { redirect: 'follow' } as never)
    const body = r.ok ? await r.text() : ''
    // The final address usually holds the position; some pages only have it in the page itself.
    const m = /(@-?\d+\.\d+,-?\d+\.\d+|!3d-?\d+\.\d+!4d-?\d+\.\d+|[?&](?:q|ll|query|center)=-?\d+\.\d+(?:,|%2C)-?\d+\.\d+)/.exec(body)
    return r.url + (m ? ' ' + m[1] : '')
  }

  private placeCache = new Map<string, { name: string; lat: number; lon: number; kind: string }[]>()
  private lastSearch = 0

  /** Search OpenStreetMap's free place search (Nominatim): on Enter only, cached, at most one request a second. */
  async searchPlaces(q: string): Promise<{ name: string; lat: number; lon: number; kind: string }[]> {
    const key = q.trim().toLowerCase()
    if (!key) return []
    const hit = this.placeCache.get(key)
    if (hit) return hit
    const wait = 1100 - (Date.now() - this.lastSearch)
    if (wait > 0) await new Promise((res) => setTimeout(res, wait))
    this.lastSearch = Date.now()
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&q=${encodeURIComponent(q.trim())}`
    const r = await net.fetch(url, { headers: { 'User-Agent': `Facets/${app.getVersion()} (Cynmark Systems Limited; photo cataloguing)`, 'Accept-Language': 'en' } })
    if (!r.ok) throw new Error(`The place search answered ${r.status}. Try again in a moment.`)
    const list = (await r.json()) as { display_name: string; lat: string; lon: string; type: string }[]
    const out = list.map((x) => ({ name: x.display_name, lat: Number(x.lat), lon: Number(x.lon), kind: x.type }))
    this.placeCache.set(key, out)
    return out
  }

  appInfo(): AppInfo {
    const comp = (name: string, licence: string): { name: string; version: string; licence: string } => {
      let version = ''
      try {
        version = (JSON.parse(fs.readFileSync(require.resolve(`${name}/package.json`), 'utf8')) as { version: string }).version
      } catch {
        /* not resolvable when packed */
      }
      return { name, version, licence }
    }
    return {
      version: app.getVersion(),
      buildDate: typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '',
      libraryPath: this.lib?.dir ?? null,
      userData: app.getPath('userData'),
      logFolder: this.lib ? path.join(this.lib.dir, 'logs') : null,
      components: [
        { name: 'Electron', version: process.versions.electron ?? '', licence: 'MIT' },
        comp('better-sqlite3', 'MIT'),
        { name: 'SQLite', version: '', licence: 'Public domain' },
        comp('sharp', 'Apache-2.0 (libvips: LGPL-3.0)'),
        comp('exiftool-vendored', 'MIT (ExifTool: Artistic / GPL)'),
        { name: 'React', version: '', licence: 'MIT' },
        { name: 'Leaflet', version: '', licence: 'BSD-2-Clause' },
        { name: 'zustand', version: '', licence: 'MIT' },
        { name: '@tanstack/react-virtual', version: '', licence: 'MIT' }
      ]
    }
  }

  openLogFolder(): void {
    const dir = this.lib ? path.join(this.lib.dir, 'logs') : app.getPath('userData')
    void shell.openPath(dir)
  }

  snapshot() {
    keys()
    return C.snapshot(this.need())
  }

  revealFile(p: string): void {
    shell.showItemInFolder(p)
  }

  // ------------------------------------------------ import

  async chooseFolder(): Promise<string | null> {
    const r = await dialog.showOpenDialog(this.win()!, { title: 'Choose a folder of exported JPEGs', properties: ['openDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  }

  async runImport(folder: string, recursive: boolean, choices?: Record<string, DuplicateChoice>, retainLocation = true) {
    const lib = this.need()
    if (this.busy) throw new Error('An import is already running.')
    this.busy = true
    try {
      const out = await runImport(lib, {
        folder,
        recursive,
        retainLocation,
        choices,
        onProgress: (done, total, label) => this.send('progress', { task: 'import', done, total, label })
      })
      this.send('progress', { task: 'import', done: 0, total: 0, label: '' })
      if ('needsChoice' in out) return out
      this.thumbs?.add([...out.newIds, ...out.changedIds])
      const delta = C.deltaFor(lib, { touchedPhotos: new Set(out.allIds), touchedTables: new Set(['nodes', 'sets', 'trees']) })
      delta.imports = C.readImports(lib)
      return { ...out, delta }
    } finally {
      this.busy = false
    }
  }

  pauseThumbs(p: boolean): void {
    this.thumbs?.setPaused(p)
  }
  prioritiseThumbs(ids: number[]): void {
    this.thumbs?.prioritise(ids)
  }

  // ------------------------------------------------ editing

  editFields(ids: number[], edits: FieldEdit[], label?: string): ActionResult {
    const name = label ?? `Edit ${edits.map((e) => e.field).join(', ')}`
    return this.act(name, (tx) => C.applyEdits(tx, ids, edits), (n) => `${fieldLabel(edits)} set on ${n} photo${n === 1 ? '' : 's'}`, ids.length)
  }

  /** Different values per photo, one undo step (editing table, paste from a spreadsheet). */
  editRows(rows: { id: number; field: EditableField; value: unknown }[], label = 'Edit in table'): ActionResult {
    const ids = [...new Set(rows.map((r) => r.id))]
    return this.act(label, (tx) => C.applyRowEdits(tx, rows), (n) => `${rows.length} value${rows.length === 1 ? '' : 's'} changed on ${n} photo${n === 1 ? '' : 's'}`, ids.length)
  }

  // ------------------------------------------------ backups and sidecars

  private stamp(): string {
    return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
  }
  private libName(): string {
    return path.basename(this.need().dir).replace(/\.facetslib$/i, '')
  }
  async exportBackup(includeHistory = false): Promise<string | null> {
    const lib = this.need()
    const r = await dialog.showSaveDialog(this.win()!, {
      title: 'Back up everything to a JSON file',
      defaultPath: path.join(lib.dir, 'exports', `${this.libName()}-backup-${this.stamp()}.json`),
      filters: [{ name: 'Facets backup', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return null
    const res = B.exportBackupJson(lib, r.filePath, { includeHistory, appVersion: app.getVersion() })
    return `Backup saved: ${res.photos.toLocaleString()} photos, ${res.rows.toLocaleString()} records in ${res.tables} tables.`
  }
  async exportCsv(ids: number[] | null): Promise<string | null> {
    const lib = this.need()
    const r = await dialog.showSaveDialog(this.win()!, {
      title: 'Export a spreadsheet (CSV)',
      defaultPath: path.join(lib.dir, 'exports', `${this.libName()}-${ids ? 'selection' : 'all'}-${this.stamp()}.csv`),
      filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }]
    })
    if (r.canceled || !r.filePath) return null
    const res = B.exportCsv(lib, r.filePath, ids ?? undefined)
    return `Spreadsheet saved with ${res.photos.toLocaleString()} photo${res.photos === 1 ? '' : 's'}.`
  }
  async restoreBackup() {
    const pick = await dialog.showOpenDialog(this.win()!, { title: 'Choose a Facets backup', properties: ['openFile'], filters: [{ name: 'Facets backup', extensions: ['json'] }] })
    if (pick.canceled || !pick.filePaths[0]) return null
    const where = await dialog.showSaveDialog(this.win()!, {
      title: 'Where should the rebuilt library go?',
      defaultPath: path.join(app.getPath('pictures'), 'Restored.facetslib'),
      buttonLabel: 'Rebuild library here',
      properties: ['createDirectory', 'showOverwriteConfirmation']
    })
    if (where.canceled || !where.filePath) return null
    const dir = /\.facetslib$/i.test(where.filePath) ? where.filePath : where.filePath + '.facetslib'
    this.closeLibrary()
    const r = B.restoreBackupJson(pick.filePaths[0], dir)
    this.attach(r.lib)
    return { state: this.state(), message: `Library rebuilt with ${r.rows.toLocaleString()} records. Thumbnails are being made again.` }
  }
  /** 0.5.0: returns a report (how many written, which folders, what failed) instead of a one-line message. */
  async writeSidecars(ids: number[], includePrivate = false): Promise<SidecarReport> {
    const r = await writeSidecars(this.need(), ids, { includePrivate })
    return { asked: ids.length, written: r.written, folders: r.folders, skipped: r.skipped }
  }

  setPosition(ids: number[], lat: number | null, lon: number | null): ActionResult {
    return this.act('Set position', (tx) => C.setPosition(tx, ids, lat, lon), (n) => `Position set on ${n} photo${n === 1 ? '' : 's'}`, ids.length)
  }

  resetToCamera(ids: number[]): ActionResult {
    return this.act('Reset to camera position', (tx, lib) => C.resetToCamera(tx, lib, ids), (n) => `Camera position restored on ${n} photos`, ids.length)
  }

  useNodePosition(ids: number[]): ActionResult {
    return this.act('Use location position', (tx, lib) => C.useNodePosition(tx, lib, ids), (n) => `${n} photos placed at their location's position`, ids.length)
  }

  setLocationState(ids: number[], state: LocationState): ActionResult {
    return this.act('Set location state', (tx) => { let n = 0; for (const id of ids) if (tx.set('photos', id, 'location_state', state)) n++; return n }, (n) => `Location state set on ${n} photo${n === 1 ? '' : 's'}`, ids.length)
  }

  paste(sourceId: number, ids: number[], spec: PasteSpec): ActionResult {
    return this.act('Paste fields', (tx, lib) => C.pasteFields(tx, lib, sourceId, ids, spec), (_v, n) => `Fields pasted on ${n} photos`, ids.length)
  }

  // ------------------------------------------------ trees

  assignNode(ids: number[], nodeId: number): ActionResult {
    return this.act('Assign entry', (tx, lib) => C.assignNode(tx, lib, ids, nodeId), (n) => `${this.nodeLabel(nodeId)} added to ${n} photos`, ids.length)
  }
  removeNode(ids: number[], nodeId: number): ActionResult {
    return this.act('Remove entry', (tx, lib) => C.removeNode(tx, lib, ids, nodeId), (n) => `${this.nodeLabel(nodeId)} removed from ${n} photos`, ids.length)
  }
  replaceEntries(ids: number[], treeId: number, nodeIds: number[]): ActionResult {
    return this.act(
      'Replace entries',
      (tx, lib) => {
        C.clearTree(tx, lib, ids, treeId)
        for (const n of nodeIds) C.assignNode(tx, lib, ids, n)
      },
      (_v, n) => `Entries replaced on ${n} photos`,
      ids.length
    )
  }
  createNode(treeId: number, parentId: number | null, label: string, assignTo: number[] = []): ActionResult {
    return this.act(
      'New node',
      (tx, lib) => {
        const id = C.createNode(tx, lib, treeId, parentId, label)
        if (assignTo.length) C.assignNode(tx, lib, assignTo, id)
        return id
      },
      () => `Created "${label}"${assignTo.length ? ` and added it to ${assignTo.length} photos` : ''}`
    )
  }
  /** 0.5.0: loose keywords typed in Details go to Subject › Unsorted › <word>, reusing an entry of the same name. */
  quickKeywords(ids: number[], words: string[]): ActionResult {
    const clean = C.cleanKeywords(words)
    return this.act(
      'Quick keywords',
      (tx, lib) => C.addQuickKeywords(tx, lib, ids, clean),
      () => `${clean.length} keyword${clean.length === 1 ? '' : 's'} (${clean.join(', ')}) added to ${ids.length} photo${ids.length === 1 ? '' : 's'} under Subject › Unsorted`,
      ids.length
    )
  }
  createPath(treeId: number, labels: string[], assignTo: number[] = [], under: number | null = null): ActionResult {
    return this.act(
      'New entry',
      (tx, lib) => {
        const id = C.findOrCreatePath(tx, lib, treeId, labels, under)
        if (id && assignTo.length) C.assignNode(tx, lib, assignTo, id)
        return id
      },
      () => `"${labels.join(' › ')}" ${assignTo.length ? `added to ${assignTo.length} photos` : 'created'}`,
      assignTo.length
    )
  }
  updateNode(id: number, patch: Partial<TNode>): ActionResult {
    return this.act('Edit node', (tx) => C.updateNode(tx, id, patch), () => 'Node updated')
  }
  moveNode(id: number, parentId: number | null, beforeId: number | null, targetTree?: number): ActionResult {
    return this.act('Move keyword', (tx, lib) => C.moveNode(tx, lib, id, parentId, beforeId, targetTree), () => `Moved ${this.nodeLabel(id)}`)
  }
  /** Several keywords at once (0.7.0), one undo step. */
  moveNodes(ids: number[], parentId: number | null, beforeId: number | null, targetTree?: number): ActionResult {
    return this.act('Move keywords', (tx, lib) => { for (const id of ids) C.moveNode(tx, lib, id, parentId, beforeId, targetTree); return ids.length }, (n) => (n === 1 ? `Moved ${this.nodeLabel(ids[0])}` : `${n} keywords moved`))
  }
  mergeNodes(fromId: number | number[], intoId: number): ActionResult {
    const from = Array.isArray(fromId) ? fromId : [fromId]
    const a = from.length === 1 ? this.nodeLabel(from[0]) : `${from.length} keywords`
    return this.act('Merge keywords', (tx, lib) => from.reduce((n, f) => n + C.mergeNodes(tx, lib, f, intoId), 0), (n) => `Merged ${a} into ${this.nodeLabel(intoId)}; ${n} photo tag${n === 1 ? '' : 's'} moved`)
  }
  deleteNode(id: number, branch = false): ActionResult {
    const a = this.nodeLabel(id)
    return this.act('Delete keyword', (tx, lib) => C.deleteNode(tx, lib, id, branch), (n) => (n > 1 ? `Deleted ${a} and ${n - 1} sub-keyword${n === 2 ? '' : 's'}` : `Deleted ${a}`))
  }
  retireNodes(ids: number[], retired = true): ActionResult {
    return this.act(retired ? 'Retire keywords' : 'Bring back keywords', (tx) => { for (const id of ids) C.updateNode(tx, id, { retired }) }, () => `${ids.length} keyword${ids.length === 1 ? '' : 's'} ${retired ? 'retired (hidden from pickers, kept on photos)' : 'brought back'}`)
  }
  setNodeVisibility(ids: number[], domain: 'public' | 'private' | 'internal'): ActionResult {
    return this.act('Keyword visibility', (tx, lib) => C.setNodeVisibility(tx, lib, ids, domain), () => `${ids.length} keyword${ids.length === 1 ? '' : 's'} now ${domain[0].toUpperCase()}${domain.slice(1)}`)
  }
  /** Website view (0.7.0): each published keyword with its publishable photo and Series counts for a site. */
  websiteView(siteId: number) {
    return websiteView(this.need(), this.site(siteId))
  }
  nodeInUse(id: number): boolean {
    return C.nodeHasUse(this.need(), id)
  }
  createTree(h: C.TreeSpec): ActionResult {
    // Everyday tree creation makes custom (legacy-kind) trees; a sixth Facet is a guarded action in a later stage.
    return this.act('New tree', (tx, lib) => C.createTree(tx, lib, { ...h, kind: 'legacy', hidden: false }), () => `Tree ${h.name} created`)
  }
  updateTree(id: number, patch: Partial<Tree>): ActionResult {
    return this.act('Edit tree', (tx) => C.updateTree(tx, id, patch), () => 'Tree updated')
  }
  async exportOutline(id: number): Promise<string | null> {
    const lib = this.need()
    const h = C.readTrees(lib).find((x) => x.id === id)!
    const r = await dialog.showSaveDialog(this.win()!, { defaultPath: `${h.key}.txt`, filters: [{ name: 'Text', extensions: ['txt'] }] })
    if (r.canceled || !r.filePath) return null
    fs.writeFileSync(r.filePath, C.exportOutline(lib, id), 'utf8')
    return r.filePath
  }
  async importOutline(id: number): Promise<ActionResult | null> {
    const r = await dialog.showOpenDialog(this.win()!, { properties: ['openFile'], filters: [{ name: 'Text', extensions: ['txt'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    const text = fs.readFileSync(r.filePaths[0], 'utf8').replace(/^﻿/, '')
    return this.act('Import outline', (tx, lib) => C.importOutline(tx, lib, id, text), (n) => `${n} nodes created from the outline`)
  }
  private nodeLabel(id: number): string {
    const r = this.need().db.prepare('SELECT label FROM nodes WHERE id = ?').get(id) as { label: string } | undefined
    return r ? `"${r.label}"` : 'Node'
  }

  // ------------------------------------------------ shoots and Photo IDs

  proposeCode(name: string): string {
    return C.proposeCode(this.need(), name)
  }
  codeFree(code: string): boolean {
    return C.codeIsFree(this.need(), code.toUpperCase())
  }
  createShoot(name: string, code: string, ids: number[]): ActionResult {
    return this.act('New shoot', (tx, lib) => C.createShoot(tx, lib, name, code, ids), () => `Shoot ${code.toUpperCase()} created${ids.length ? ` with ${ids.length} photos` : ''}`, ids.length)
  }
  updateShoot(id: number, patch: Partial<Shoot>): ActionResult {
    return this.act('Edit shoot', (tx, lib) => C.updateShoot(tx, lib, id, patch), () => 'Shoot updated')
  }
  setShoot(ids: number[], shootId: number | null): ActionResult {
    return this.act('Set shoot', (tx, lib) => C.setShoot(tx, lib, ids, shootId), (r) =>
      `${r.moved} photos moved${r.refused ? `; ${r.refused} named photos kept their shoot (withdraw their IDs first)` : ''}`, ids.length)
  }
  assignNames(ids: number[]): ActionResult {
    return this.act('Assign Photo IDs', (tx, lib) => C.assignNames(tx, lib, ids), (r) =>
      `${r.named} Photo IDs issued${r.skipped ? `; ${r.skipped} photos already had one` : ''}`, ids.length)
  }
  withdrawNames(ids: number[]): ActionResult {
    return this.act('Withdraw Photo IDs', (tx, lib) => C.withdrawNames(tx, lib, ids), (r) =>
      `${r.withdrawn} IDs withdrawn and retired${r.refused ? `; ${r.refused} already published and kept` : ''}`)
  }
  registry() {
    return C.readRegistry(this.need())
  }

  // ------------------------------------------------ sets

  createSet(name: string, ids: number[]): ActionResult {
    return this.act('New set', (tx) => C.createSet(tx, name, ids), () => `Set "${name}" created with ${ids.length} photos`)
  }
  addToSet(setId: number, ids: number[]): ActionResult {
    return this.act('Add to set', (tx, lib) => C.addToSet(tx, lib, setId, ids), (n) => `${n} photos added to the set`)
  }
  removeFromSet(setId: number, ids: number[]): ActionResult {
    return this.act('Remove from set', (tx, lib) => C.removeFromSet(tx, lib, setId, ids), (n) => `${n} photos removed from the set`)
  }
  renameSet(setId: number, name: string): ActionResult {
    return this.act('Rename set', (tx) => tx.set('sets', setId, 'name', name), () => 'Set renamed')
  }
  deleteSet(setId: number): ActionResult {
    return this.act('Remove set', (tx) => tx.set('sets', setId, 'retired', 1), () => 'Set removed (photos are not affected)')
  }
  duplicateSet(setId: number, name: string): ActionResult {
    return this.act('Duplicate set', (tx, lib) => C.duplicateSet(tx, lib, setId, name), () => `Set "${name}" created`)
  }
  replaceSet(setId: number, ids: number[]): ActionResult {
    return this.act('Replace set contents', (tx, lib) => C.replaceSet(tx, lib, setId, ids), (n) => `The set now holds ${n} photos`, ids.length)
  }
  archiveSet(setId: number, archived: boolean): ActionResult {
    return this.act(archived ? 'Archive set' : 'Restore set', (tx) => C.archiveSet(tx, setId, archived), () => (archived ? 'Set archived' : 'Set restored'))
  }
  saveSetState(setId: number, state: Record<string, unknown>): void {
    C.saveSetState(this.need(), setId, state)
  }

  // ------------------------------------------------ shoots: proposals

  proposeShoots(ids: number[], gapHours: number, jumpKm: number) {
    return C.proposeShoots(this.need(), ids, gapHours, jumpKm)
  }
  createShoots(list: { name: string; code: string; ids: number[] }[]): ActionResult {
    return this.act(
      `Create ${list.length} proposed Shoot${list.length === 1 ? '' : 's'}`,
      (tx, lib) => {
        for (const x of list) {
          const id = C.createShoot(tx, lib, x.name, x.code, [])
          C.setShoot(tx, lib, x.ids, id)
          lib.db.prepare("UPDATE photos SET shoot_provenance = 'heuristic' WHERE id IN (" + x.ids.join(',') + ')').run()
        }
        return list.length
      },
      (n) => `${n} Shoot${n === 1 ? '' : 's'} created`,
      list.reduce((a, x) => a + x.ids.length, 0)
    )
  }
  shootSpan(id: number) {
    return C.shootSpan(this.need(), id)
  }

  // ------------------------------------------------ tree files, cross-references, tidy-up

  async exportTaxonomy(treeId: number | null): Promise<string | null> {
    const lib = this.need()
    const doc = treeId === null ? X.exportAllTaxonomies(lib) : X.exportTaxonomy(lib, treeId)
    const name = treeId === null ? `facets-trees-${new Date().toISOString().slice(0, 10)}.json` : `${(doc as X.TaxTree).tree.key}.facets-tree.json`
    const r = await dialog.showSaveDialog(this.win()!, { defaultPath: name, filters: [{ name: 'Facets tree file', extensions: ['json'] }] })
    if (r.canceled || !r.filePath) return null
    fs.writeFileSync(r.filePath, JSON.stringify(doc, null, 2), 'utf8')
    return r.filePath
  }
  /** Step 1: choose a file and see what it would do. Nothing changes. */
  async previewTaxonomyFile(): Promise<{ file: string; preview: ReturnType<typeof X.previewTaxonomyImport> } | null> {
    const r = await dialog.showOpenDialog(this.win()!, { properties: ['openFile'], filters: [{ name: 'Facets tree file', extensions: ['json'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    const file = r.filePaths[0]
    const trees = X.parseTaxonomy(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    return { file, preview: X.previewTaxonomyImport(this.need(), trees) }
  }
  /** Step 2: apply the previewed file as one undoable action. */
  applyTaxonomyFile(file: string): ActionResult {
    const trees = X.parseTaxonomy(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    const res = this.act('Import tree file', (tx, lib) => X.applyTaxonomyImport(tx, lib, trees), (p) => {
      const n = p.trees.reduce((a, t) => a + t.newNodes, 0)
      return `${n} new entr${n === 1 ? 'y' : 'ies'} added; ${p.trees.reduce((a, t) => a + t.matched, 0)} matched existing ones`
    })
    if (res.delta) {
      C.rebuildClosure(this.need())
      res.delta.nodes = C.readNodes(this.need())
      res.delta.trees = C.readTrees(this.need())
    }
    return res
  }
  addXref(a: number, b: number): ActionResult {
    return this.act('Add cross-reference', (tx, lib) => X.addXref(tx, lib, a, b), () => 'Cross-reference added')
  }
  removeXref(a: number, b: number): ActionResult {
    return this.act('Remove cross-reference', (tx, lib) => X.removeXref(tx, lib, a, b), () => 'Cross-reference removed')
  }
  tidyReport(treeId: number) {
    return X.tidyReport(this.need(), treeId)
  }
  /** A sixth Facet: a guarded action the interface only offers after a warning. */
  createFacet(h: C.TreeSpec): ActionResult {
    return this.act('New Facet', (tx, lib) => C.createTree(tx, lib, { ...h, kind: 'facet', hidden: false, multi: true }), () => `Facet ${h.name} created`)
  }

  // ------------------------------------------------ Filter manifest and re-reading metadata

  async readFilterManifest(): Promise<ActionResult | null> {
    const lib = this.need()
    const r = await dialog.showOpenDialog(this.win()!, { properties: ['openFile'], filters: [{ name: 'Filter manifest', extensions: ['json'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    const res = readFilterManifest(lib, fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, ''))
    const message = `${res.batch}: ${res.matched} photos matched${res.unmatched.length ? `; ${res.unmatched.length} files in the manifest are not in this library` : ''}`
    const ids = (lib.db.prepare('SELECT id FROM photos WHERE filter_batch = ?').all(res.batch) as { id: number }[]).map((x) => x.id)
    return { ok: true, message, data: res, delta: C.deltaFor(lib, { touchedPhotos: new Set(ids), touchedTables: new Set() }, message) }
  }
  async rereadMetadata(ids: number[], fields: RereadField[]): Promise<ActionResult> {
    const lib = this.need()
    const r = await rereadMetadata(lib, ids, fields)
    const message = `Re-read ${r.read} photo${r.read === 1 ? '' : 's'}${r.skipped ? `; ${r.skipped} skipped (file offline or unreadable)` : ''}`
    r.out.touchedTables.add('nodes')
    return { ok: true, message, delta: C.deltaFor(lib, r.out, message) }
  }

  // ------------------------------------------------ Series

  createSeries(s: S.NewSeries): ActionResult {
    return this.act('New Collection', (tx, lib) => S.createSeries(tx, lib, s), () => `Collection "${s.title}" created`, s.photoIds.length)
  }
  /** 0.7.0: an empty Series ("New Series", Private, no members), opened at once in the Series module. */
  createEmptySeries(): ActionResult {
    const lib = this.need()
    const title = S.freeTitle(lib, 'New Collection')
    return this.act('New Collection', (tx) => S.createSeries(tx, lib, { title, primaryNodeId: null, photoIds: [] }), () => `"${title}" made (Private, no photos yet)`)
  }
  suggestShortName(title: string, exceptId: number | null = null): string {
    return S.suggestSeriesShortName(this.need(), title, exceptId)
  }
  seriesOverlap(q: { photoIds: number[]; primaryNodeId: number | null; title: string; excludeId?: number | null }) {
    return S.overlapWarnings(this.need(), q)
  }
  updateSeries(id: number, patch: SeriesPatch): ActionResult {
    return this.act('Edit Collection', (tx, lib) => S.updateSeries(tx, lib, id, patch), () => 'Collection updated')
  }
  addToSeries(id: number, ids: number[], partId: number | null = null): ActionResult {
    return this.act('Add to Collection', (tx, lib) => S.addMembers(tx, lib, id, ids, partId), (n) => `${n} photo${n === 1 ? '' : 's'} added to the Collection${partId !== null ? ' and the Story' : ''}`, ids.length)
  }
  removeFromSeries(id: number, ids: number[]): ActionResult {
    return this.act('Remove from Collection', (tx, lib) => S.removeMembers(tx, lib, id, ids), (n) => `${n} photo${n === 1 ? '' : 's'} removed from the Collection`, ids.length)
  }
  reorderSeries(id: number, ordered: number[]): ActionResult {
    return this.act('Reorder Collection', (tx, lib) => S.reorderMembers(tx, lib, id, ordered), () => 'Collection order changed')
  }
  setSeriesFeatured(id: number, photoId: number, on: boolean): ActionResult {
    return this.act(on ? 'Feature photo' : 'Unfeature photo', (tx, lib) => S.setFeatured(tx, lib, id, photoId, on), () => (on ? 'Added to featured' : 'Removed from featured'))
  }
  setSeriesSupporting(id: number, nodeId: number, on: boolean): ActionResult {
    return this.act(on ? 'Add supporting keyword' : 'Remove supporting keyword', (tx, lib) => S.setSupporting(tx, lib, id, nodeId, on), () => 'Collection keywords updated')
  }
  setSeriesSecondary(id: number, nodeId: number, on: boolean): ActionResult {
    return this.act(on ? 'Make Secondary Facet' : 'Remove Secondary Facet', (tx, lib) => S.setSecondary(tx, lib, id, nodeId, on), () => 'Collection Facets updated')
  }
  // Parts (0.7.0)
  createSeriesPart(id: number, parentId: number | null, name = 'New Story'): ActionResult {
    return this.act('New Story', (tx, lib) => S.createPart(tx, lib, id, parentId, name), () => (parentId === null ? 'New Story made' : 'New sub-Story made'))
  }
  updateSeriesPart(id: number, partId: number, patch: S.PartPatch): ActionResult {
    return this.act('Edit Story', (tx, lib) => S.updatePart(tx, lib, id, partId, patch), () => 'Story updated')
  }
  moveSeriesPart(id: number, partId: number, parentId: number | null, beforeId: number | null = null): ActionResult {
    return this.act('Move Story', (tx, lib) => S.movePart(tx, lib, id, partId, parentId, beforeId), () => 'Story moved')
  }
  deleteSeriesPart(id: number, partId: number): ActionResult {
    return this.act('Delete Story', (tx, lib) => S.deletePart(tx, lib, id, partId), (r) => `Story deleted: ${r.photos} photo${r.photos === 1 ? '' : 's'} back one level${r.subparts ? `, ${r.subparts} sub-${r.subparts === 1 ? 'Story' : 'Stories'} moved up` : ''}`)
  }
  movePhotosToPart(id: number, ids: number[], fromPart: number | null, toPart: number | null): ActionResult {
    return this.act(toPart === null ? 'Take out of Story' : 'Move to Story', (tx, lib) => S.movePhotosToPart(tx, lib, id, ids, fromPart, toPart), (n) => `${n} photo${n === 1 ? '' : 's'} ${toPart === null ? 'taken out of the Story' : 'moved'}`, ids.length)
  }
  copyPhotosToPart(id: number, ids: number[], partId: number): ActionResult {
    return this.act('Copy to Story', (tx, lib) => S.addToPart(tx, lib, id, partId, ids), (n) => `${n} photo${n === 1 ? '' : 's'} copied to the Story`, ids.length)
  }
  takeOutOfPart(id: number, partId: number, ids: number[]): ActionResult {
    return this.act('Take out of Story', (tx, lib) => S.takeOutOfPart(tx, lib, id, partId, ids), (n) => `${n} photo${n === 1 ? '' : 's'} taken out of the Story (still in the Collection)`, ids.length)
  }
  reorderSeriesPart(id: number, partId: number, ordered: number[]): ActionResult {
    return this.act('Reorder Story', (tx, lib) => S.reorderPart(tx, lib, id, partId, ordered), () => 'Story order changed')
  }
  // Stories (0.9): own identity, publish status, roles, made from photos / a keyword / a Working group
  setStoryPublished(id: number, partIds: number[], on: boolean): ActionResult {
    return this.act(on ? 'Publish Story' : 'Stop publishing Story', (tx, lib) => S.setStoryPublished(tx, lib, id, partIds, on), () => (on ? `${partIds.length === 1 ? 'Story' : 'Stories'} will publish (with the Collection)` : `${partIds.length === 1 ? 'Story' : 'Stories'} will not publish`))
  }
  setStorySecondary(id: number, partId: number, nodeId: number, on: boolean): ActionResult {
    return this.act(on ? 'Make Secondary Facet' : 'Remove Secondary Facet', (tx, lib) => S.setStorySecondary(tx, lib, id, partId, nodeId, on), () => 'Story Facets updated')
  }
  setStorySupporting(id: number, partId: number, nodeId: number, on: boolean): ActionResult {
    return this.act(on ? 'Add supporting keyword' : 'Remove supporting keyword', (tx, lib) => S.setStorySupporting(tx, lib, id, partId, nodeId, on), () => 'Story keywords updated')
  }
  takeParentFacets(id: number, partId: number): ActionResult {
    return this.act("Take the parent's Facets", (tx, lib) => S.takeParentFacets(tx, lib, id, partId), (n) => (n ? `${n} Facet${n === 1 ? '' : 's'} taken from the parent` : 'The parent has no Facets to offer'))
  }
  setPhotoRole(id: number, partId: number, ids: number[], role: S.PhotoRole): ActionResult {
    return this.act(role === 'cover' ? 'Make Story cover' : role === 'key' ? 'Mark key photos' : 'Make supporting', (tx, lib) => S.setPhotoRole(tx, lib, id, partId, ids, role), (n) => (role === 'cover' ? 'Story cover set' : `${n} photo${n === 1 ? '' : 's'} now ${role}`))
  }
  setFeatureNote(id: number, partId: number, photoId: number, note: string): ActionResult {
    return this.act('Feature note', (tx, lib) => S.setFeatureNote(tx, lib, id, partId, photoId, note), () => 'Feature note saved', 0)
  }
  storyFromPhotos(id: number, ids: number[], name: string, parentId: number | null = null): ActionResult {
    return this.act('Make a Story', (tx, lib) => S.storyFromPhotos(tx, lib, id, ids, name, parentId), () => `Story "${name}" made from ${ids.length} photo${ids.length === 1 ? '' : 's'}`, ids.length)
  }
  storyFromKeyword(id: number, nodeId: number, parentId: number | null = null): ActionResult {
    return this.act('Make a Story from a keyword', (tx, lib) => S.storyFromKeyword(tx, lib, id, nodeId, parentId), () => 'Story made; its Primary Facet is the keyword')
  }
  storyFromGroup(id: number, groupId: number, parentId: number | null = null): ActionResult {
    return this.act('Make a Story from a Working group', (tx, lib) => S.storyFromGroup(tx, lib, id, groupId, parentId), () => 'Story made from the Working group')
  }
  editorialState(id: number) {
    return EV.editorialState(this.need(), id)
  }
  /** Feature article of a Feature Story (0.9): present, words, date, problems. */
  featureArticle(storyId: number) {
    const a = A.readArticle(this.need(), storyId)
    return a ? { slug: a.slug, words: a.words, importedAt: a.importedAt, requestId: a.requestId, problems: a.problems, files: a.files.length, folder: a.folder } : null
  }
  async replaceFeatureArticle(storyId: number) {
    const r = await dialog.showOpenDialog(this.win()!, { title: 'Choose the Feature package folder (it holds index.md)', properties: ['openDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    const a = A.storeArticle(this.need(), storyId, r.filePaths[0])
    return { slug: a.slug, words: a.words, problems: a.problems }
  }
  openFeatureArticle(storyId: number): void {
    const a = A.readArticle(this.need(), storyId)
    if (a) void shell.openPath(a.folder)
  }
  /** What the 0.9 upgrade changed, once (then it stays under Publish › Warnings). */
  upgradeReport(markShown = false) {
    const lib = this.need()
    const rep = readV7Report(lib)
    const shown = !!lib.db.prepare("SELECT 1 FROM meta WHERE key = 'v7_report_shown'").get()
    if (markShown) lib.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('v7_report_shown', ?)").run(new Date().toISOString())
    return rep ? { ...rep, shown } : null
  }
  /** 0.14: what the upgrade to library format 12 set (each Story's and Image Object's sites), once; then under Publish › Warnings. */
  upgradeReport14(markShown = false) {
    const lib = this.need()
    const rep = readV12Report(lib)
    const shown = !!lib.db.prepare("SELECT 1 FROM meta WHERE key = 'v12_report_shown'").get()
    if (markShown) lib.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('v12_report_shown', ?)").run(new Date().toISOString())
    return rep ? { ...rep, shown } : null
  }
  deleteSeries(id: number): ActionResult {
    return this.act('Delete Collection', (tx, lib) => S.deleteSeries(tx, lib, id), () => 'Collection deleted (Undo works until the library is closed)')
  }
  duplicateSeriesStructure(id: number): ActionResult {
    return this.act('Duplicate Collection structure', (tx, lib) => S.duplicateStructure(tx, lib, id), () => 'Collection duplicated (structure only, no photos)')
  }
  // ---------------------------------------------------------------- editorial (0.8.0)

  setPhotoEditorial(ids: number[], patch: { brief?: string; identity?: unknown }): ActionResult {
    return this.act('For writers', (tx, lib) => setPhotoEditorial(tx, lib, ids, patch), () => (patch.identity !== undefined ? "What's in it saved" : `Brief saved on ${ids.length} photo${ids.length === 1 ? '' : 's'}`), 0)
  }
  /** Open requests whose answer has arrived in their response folder (checked every few seconds by the Editorial module). */
  editorialAnswers() {
    return this.lib ? EV.answersReady(this.lib) : []
  }
  setKeyPhotos(id: number, partId: number, ids: number[], on: boolean): ActionResult {
    return this.act(on ? 'Mark key photos' : 'Unmark key photos', (tx, lib) => S.setKeyPhotos(tx, lib, id, partId, ids, on), (n) => `${n} photo${n === 1 ? '' : 's'} ${on ? 'marked as key' : 'no longer key'}`)
  }
  /** Where requests are written: Settings › Editorial, else Documents\Facets Editorial. */
  editorialRoot(): string {
    const f = this.need().getSettings().editorialFolder
    return f && f.trim() ? f.trim() : path.join(app.getPath('documents'), 'Facets Editorial')
  }
  async chooseEditorialRoot(): Promise<string | null> {
    const r = await dialog.showOpenDialog(this.win()!, { title: 'Where should editorial requests go?', defaultPath: this.editorialRoot(), properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    this.need().saveSettings({ editorialFolder: r.filePaths[0] })
    return r.filePaths[0]
  }
  editorialDefaults() {
    return { types: ER.REQUEST_TYPES, fields: ER.DEFAULT_FIELDS, all: ER.ALL_FIELDS, images: ER.DEFAULT_IMAGES, root: this.editorialRoot(), style: this.need().getSettings().houseStyle }
  }
  planEditorialRequest(spec: ER.RequestSpec) {
    const p = ER.planRequest(this.need(), spec)
    return { type: p.type, title: p.title, photos: p.photos.map((x) => x.id), excluded: p.excluded, targets: p.targets, features: p.features, nodes: p.nodes.map((n) => n.id), unconfirmed: p.unconfirmed, marked: p.marked, textsFor: p.textsFor, pinned: p.pinned, scopeTarget: p.scopeTarget }
  }
  async createEditorialRequest(spec: ER.RequestSpec) {
    const lib = this.need()
    const st = lib.getSettings()
    const w = await ER.writeRequest(lib, spec, this.editorialRoot(), { version: app.getVersion(), owner: { name: st.creator, creator: st.creator, copyright: st.copyright }, library: path.basename(lib.dir).replace(/\.facetslib$/i, ''), style: st.houseStyle },
      (done, total) => this.send('progress', { task: 'editorial', done, total, label: `Request: ${done} of ${total} photos` }))
    this.send('progress', { task: 'editorial', done: 0, total: 0, label: '' })
    clipboard.writeText(w.instruction)
    return w
  }
  editorialRequests() {
    return EV.readRequests(this.need())
  }
  editorialItems(row: number) {
    return EV.readItems(this.need(), row)
  }
  /** Import a response: from the request's response folder, or a chosen response.json / CSV / zip. */
  async importEditorialResponse(row: number, choose = false) {
    const lib = this.need()
    const req = EV.readRequests(lib).find((r) => r.id === row)
    if (!req) throw new Error('That request no longer exists.')
    let file: string | null = null
    if (choose) {
      const r = await dialog.showOpenDialog(this.win()!, { title: `Response for ${req.requestId}`, defaultPath: path.join(req.folder, 'response'), properties: ['openFile'], filters: [{ name: 'Editorial response', extensions: ['json', 'zip', 'csv'] }] })
      if (r.canceled || !r.filePaths[0]) return null
      file = r.filePaths[0]
    }
    const { resp, dir, notes } = EV.loadResponse(req.folder, file)
    return EV.importResponse(lib, row, resp, { dir, notes })
  }
  acceptEditorialItem(itemId: number, value?: string, opts: { useAsOwn?: boolean } = {}): ActionResult {
    return this.act('Accept proposal', (tx, lib) => EV.acceptItem(tx, lib, itemId, value, opts), (f) => (f === 'keyword' || f === 'newKeyword' ? 'Keyword accepted' : f === 'identity' ? 'Identity confirmed' : 'Accepted'))
  }
  rejectEditorialItem(itemId: number): ActionResult {
    return this.act('Reject proposal', (tx, lib) => EV.rejectItem(tx, lib, itemId), () => 'Rejected', 0)
  }
  acceptAllEditorial(row: number, scope: { kind?: string; id?: number } = {}): ActionResult {
    return this.act('Accept all remaining', (tx, lib) => EV.acceptAll(tx, lib, row, scope), (r) => `${r.accepted} accepted${r.skipped ? `; ${r.skipped} need their own accept (replacing your text, new keywords, identities)` : ''}`)
  }
  undoEditorialImport(row: number): ActionResult {
    return this.act('Undo import', (tx, lib) => EV.undoImport(tx, lib, row), (r) => `${r.restored} change${r.restored === 1 ? '' : 's'} undone${r.kept ? `; ${r.kept} kept because you edited them since (or identities)` : ''}`)
  }
  /** Close a request by hand (1.3): points and pins as chosen, milestones of what it changed. */
  closeEditorialRequest(row: number): ActionResult {
    return this.act('Close request', (tx, lib) => EV.closeRequest(tx, lib, row), (r) => `Request closed${r.keyed ? `; ${r.keyed} pinned photo${r.keyed === 1 ? '' : 's'} made Key` : ''}${r.cleared ? '; points and pins cleared' : ''}${r.milestones ? `; ${r.milestones} milestone${r.milestones === 1 ? '' : 's'}` : ''}`)
  }
  setEditorialCloseOptions(row: number, o: Partial<EV.CloseOptions>) {
    return EV.setCloseOptions(this.need(), row, o)
  }

  // ---------------------------------------------------------------- the Living Story Tree (0.10)

  updateStory(partId: number, patch: ST.StoryPatch): ActionResult {
    return this.act('Edit Story', (tx, lib) => ST.updateStory(tx, lib, partId, patch), () => 'Story saved', 0)
  }
  setStoryPhotoTexts(partId: number, rows: { photoId: number; title?: string; caption?: string }[]): ActionResult {
    return this.act("Story's photo texts", (tx, lib) => ST.setStoryPhotoTexts(tx, lib, partId, rows), (n) => `${n} photo text${n === 1 ? '' : 's'} saved for the Story`, 0)
  }
  addStoryNeed(partId: number, text: string, kind: 'imagery' | 'context' | 'detail' | 'narrative' = 'imagery'): ActionResult {
    return this.act('Add need', (tx, lib) => ST.addNeed(tx, lib, partId, text, kind), () => 'Need added', 0)
  }
  updateStoryNeed(needId: number, patch: { text?: string; kind?: 'imagery' | 'context' | 'detail' | 'narrative'; met?: boolean }): ActionResult {
    return this.act('Edit need', (tx, lib) => ST.updateNeed(tx, lib, needId, patch), () => 'Need saved', 0)
  }
  deleteStoryNeed(needId: number): ActionResult {
    return this.act('Remove need', (tx, lib) => ST.deleteNeed(tx, lib, needId), () => 'Need removed', 0)
  }
  setPins(partId: number, photoIds: number[], on: boolean): ActionResult {
    return this.act(on ? 'Pin for writer' : 'Unpin', (tx, lib) => ST.setPins(tx, lib, partId, photoIds, on), (n) => `${n} photo${n === 1 ? '' : 's'} ${on ? 'pinned for the writer' : 'unpinned'}`, 0)
  }
  setPinNote(partId: number, photoId: number, note: string): ActionResult {
    return this.act('Pin note', (tx, lib) => ST.setPinNote(tx, lib, partId, photoId, note), () => 'Pin note saved', 0)
  }
  clearPointsAndPins(partIds: number[], makeKey = false): ActionResult {
    return this.act('Clear points and pins', (tx, lib) => ST.finishPinsAndPoints(tx, lib, partIds, { makeKey, clear: true }), (r) => `Points and pins cleared${r.keyed ? `; ${r.keyed} made Key` : ''}`)
  }
  milestones(kind: 'story' | 'collection', id: number) {
    return ST.listMilestones(this.need(), kind, id)
  }
  markMilestone(kind: 'story' | 'collection', id: number, m: { name?: string; note?: string; publicNote?: string }): ActionResult {
    return this.act('Mark milestone', (tx, lib) => ST.makeMilestone(tx, lib, kind, id, { ...m, made: 'manual' }), () => 'Milestone marked', 0)
  }
  updateMilestone(mid: number, patch: { name?: string; note?: string; publicNote?: string }): ActionResult {
    return this.act('Edit milestone', (tx, lib) => ST.updateMilestone(tx, lib, mid, patch), () => 'Milestone saved', 0)
  }
  compareMilestone(mid: number) {
    return ST.compareMilestone(this.need(), mid)
  }
  goBackToMilestone(mid: number): ActionResult {
    return this.act('Go back to milestone', (tx, lib) => ST.goBackToMilestone(tx, lib, mid), (c) => `Back to the milestone (${c.join(', ')}). Undo brings it forward again.`)
  }
  coverage(seriesId: number) {
    return ST.coverage(this.need(), seriesId)
  }
  addIdentityToAll(photoIds: number[], a: ST.IdentityAdd): ActionResult {
    return this.act("What's in it (several photos)", (tx, lib) => ST.addIdentityToAll(tx, lib, photoIds, a), (r) => `"${a.name}" added to ${r.added} photo${r.added === 1 ? '' : 's'}${r.already ? `; ${r.already} had it already` : ''}`, photoIds.length)
  }
  removeIdentityFromAll(photoIds: number[], name: string): ActionResult {
    return this.act("What's in it (several photos)", (tx, lib) => ST.removeIdentityFromAll(tx, lib, photoIds, name), (n) => `"${name}" removed from ${n} photo${n === 1 ? '' : 's'}`, photoIds.length)
  }
  identifyStory(partId: number, withChildren: boolean, a: ST.IdentityAdd): ActionResult {
    return this.act('Identify every photo', (tx, lib) => ST.identifyStory(tx, lib, partId, withChildren, a), (r) => `"${a.name}" added to ${r.added} of ${r.photos} photo${r.photos === 1 ? '' : 's'}${r.already ? ` (${r.already} had it already)` : ''}`)
  }
  async importIdentities(): Promise<ActionResult | null> {
    const r = await dialog.showOpenDialog(this.win()!, { title: 'Import identities (CSV: ref, name, status, note, keyword)', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    return this.importIdentitiesText(fs.readFileSync(r.filePaths[0], 'utf8'))
  }
  importIdentitiesText(text: string): ActionResult {
    return this.act('Import identities', (tx, lib) => ST.importIdentitiesCsv(tx, lib, text),
      (r) => `${r.rows} rows: ${r.added} added, ${r.already} already there, ${r.notFound.length} not found${r.notFound.length ? ` (${r.notFound.slice(0, 8).join(', ')}${r.notFound.length > 8 ? '…' : ''})` : ''}${r.bad.length ? `; ${r.bad.length} could not be read (${r.bad.slice(0, 3).join('; ')})` : ''}`)
  }
  perspective() {
    const r = this.need().db.prepare("SELECT * FROM perspectives WHERE key = 'general'").get() as Record<string, string> | undefined
    return r ? { id: Number(r.id), key: r.key, name: r.name, reader: r.reader, purpose: r.purpose, voice: r.voice, takeaway: r.takeaway, whatNext: r.what_next } : null
  }
  savePerspective(patch: { reader?: string; purpose?: string; voice?: string; takeaway?: string; whatNext?: string }): ActionResult {
    return this.act('Perspective', (tx, lib) => {
      const id = S.generalPerspectiveId(lib)
      const map: Record<string, string> = { reader: 'reader', purpose: 'purpose', voice: 'voice', takeaway: 'takeaway', whatNext: 'what_next' }
      for (const [k, v] of Object.entries(patch)) if (map[k] && v !== undefined) tx.set('perspectives', id, map[k], String(v).trim())
      tx.touchedTables.add('series')
    }, () => 'General Perspective saved', 0)
  }
  openEditorialFolder(row: number, sub = ''): void {
    const req = EV.readRequests(this.need()).find((r) => r.id === row)
    if (req) void shell.openPath(path.join(req.folder, sub))
  }
  showEditorialZip(row: number): void {
    const req = EV.readRequests(this.need()).find((r) => r.id === row)
    if (req) shell.showItemInFolder(fs.existsSync(`${req.folder}.zip`) ? `${req.folder}.zip` : req.folder)
  }
  editorialProvenance(kind: string, ids: number[]) {
    return EV.readProvenance(this.need(), kind, ids)
  }

  // ---------------------------------------------------------------- export (0.8.0)

  async chooseExportFolder(): Promise<string | null> {
    const r = await dialog.showOpenDialog(this.win()!, { title: 'Export the selected photos to…', properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0] ?? null
  }
  async exportPhotos(spec: ExportSpec) {
    const r = await exportPhotos(this.need(), spec, (done, total) => this.send('progress', { task: 'export', done, total, label: `Export: ${done} of ${total}` }))
    this.send('progress', { task: 'export', done: 0, total: 0, label: '' })
    void shell.openPath(spec.folder)
    return r
  }

  seriesPublishHistory(id: number) {
    return S.seriesPublishHistory(this.need(), id)
  }
  freeSeriesTitle(base: string): string {
    return S.freeTitle(this.need(), base)
  }
  /** Titles for several photos at once (0.7.0 title maker): "Base 1", "Base 2"… in the order given, or all the same. */
  applyTitles(ids: number[], base: string, numbered: boolean): ActionResult {
    return this.act('Title maker', (tx) => C.makeTitles(tx, ids, base, numbered), (n) => `${n} title${n === 1 ? '' : 's'} set`, ids.length)
  }

  // Working groups (0.7.0)
  createGroup(name: string, ids: number[]): ActionResult {
    return this.act('New working group', (tx, lib) => G.createGroup(tx, lib, name, ids), () => `Working group made with ${ids.length} photo${ids.length === 1 ? '' : 's'}`, 0)
  }
  addToGroup(groupId: number, ids: number[]): ActionResult {
    return this.act('Add to working group', (tx, lib) => G.addToGroup(tx, lib, groupId, ids), (n) => `${n} photo${n === 1 ? '' : 's'} added to the group`)
  }
  removeFromGroup(groupId: number, ids: number[]): ActionResult {
    return this.act('Remove from working group', (tx, lib) => G.removeFromGroup(tx, lib, groupId, ids), (n) => `${n} photo${n === 1 ? '' : 's'} taken out of the group`)
  }
  updateGroup(groupId: number, patch: { name?: string; color?: number }): ActionResult {
    return this.act('Edit working group', (tx) => G.updateGroup(tx, groupId, patch), () => 'Group updated')
  }
  deleteGroup(groupId: number): ActionResult {
    return this.act('Delete working group', (tx, lib) => G.deleteGroup(tx, lib, groupId), () => 'Group deleted (the photos are not affected)')
  }
  /** Make a Series from a group: title = the group's name, its photos as members. */
  seriesFromGroup(groupId: number): ActionResult {
    const lib = this.need()
    const g = G.readGroups(lib).find((x) => x.id === groupId)
    if (!g) throw new Error('That group no longer exists.')
    return this.act('Collection from working group', (tx) => S.createSeries(tx, lib, { title: S.freeTitle(lib, g.name || g.code), primaryNodeId: null, photoIds: g.ids }), () => `Collection made from ${g.code} with ${g.ids.length} photo${g.ids.length === 1 ? '' : 's'}`, g.ids.length)
  }
  /** Copy groups an earlier version kept on this computer into the library (once). */
  importLegacyGroups(groups: G.LegacyGroup[]): ActionResult {
    return this.act('Bring working groups into the library', (tx, lib) => G.importLegacyGroups(tx, lib, groups), () => `${groups.length} working group${groups.length === 1 ? '' : 's'} moved into the library`, 0, { undoable: false, source: 'migration' })
  }

  setSeriesPlace(id: number, nodeId: number, on: boolean): ActionResult {
    return this.act(on ? 'Add Collection place' : 'Remove Collection place', (tx, lib) => S.setPlace(tx, lib, id, nodeId, on), () => 'Collection places updated')
  }
  retireSeries(id: number): ActionResult {
    return this.act('Retire Collection', (tx) => S.retireSeries(tx, id), () => 'Collection retired (its ID is never reused)')
  }
  applySeriesKeywords(id: number, nodeIds: number[]): ActionResult {
    const n = (this.need().db.prepare('SELECT COUNT(*) AS n FROM series_members WHERE series_id = ?').get(id) as { n: number }).n
    return this.act('Apply Collection keywords to members', (tx, lib) => S.applySeriesKeywords(tx, lib, id, nodeIds), (k) => `${k} keyword assignment${k === 1 ? '' : 's'} added to member photos`, n, { source: 'bulk' })
  }
  seriesHistory(id: number) {
    return S.seriesHistory(this.need(), id)
  }
  seriesRegistry() {
    return S.readSeriesRegistry(this.need())
  }

  // ------------------------------------------------ history, undo, settings, backup

  history(photoId: number) {
    return C.photoHistory(this.need(), photoId)
  }

  undo(): ActionResult {
    const lib = this.need()
    const out = lib.undo()
    if (!out) return { ok: false, message: 'Nothing to undo' }
    C.reconcileRegistry(lib)
    out.touchedTables.add('nodes')
    out.touchedTables.add('shoots')
    out.touchedTables.add('series')
    out.touchedTables.add('sets')
    out.touchedTables.add('working_groups')
    const message = `Undone: ${out.value}`
    return { ok: true, message, delta: C.deltaFor(lib, out, message) }
  }

  redo(): ActionResult {
    const lib = this.need()
    const out = lib.redo()
    if (!out) return { ok: false, message: 'Nothing to redo' }
    C.reconcileRegistry(lib)
    out.touchedTables.add('nodes')
    out.touchedTables.add('shoots')
    out.touchedTables.add('series')
    out.touchedTables.add('sets')
    out.touchedTables.add('working_groups')
    const message = `Redone: ${out.value}`
    return { ok: true, message, delta: C.deltaFor(lib, out, message) }
  }

  // ------------------------------------------------ websites (0.6.0)

  private site(id: number) {
    const s = W.readSites(this.need()).find((x) => x.id === id)
    if (!s) throw new Error('That site no longer exists.')
    return s
  }

  createSite(name: string, patch: SitePatch = {}): ActionResult {
    keys()
    return this.act('New site', (tx, lib) => W.createSite(tx, lib, name, patch), () => `Site ${name.trim()} added`)
  }

  updateSite(id: number, patch: SitePatch): ActionResult {
    keys()
    const before = this.site(id)
    const res = this.act('Edit site', (tx, lib) => W.updateSite(tx, lib, id, patch), () => `${patch.name?.trim() || before.name} saved`)
    const after = this.site(id)
    if (after.key !== before.key) {
      keys().rename(this.need().libraryId, before.key, after.key)
      res.delta = { ...res.delta!, sites: W.readSites(this.need()) }
    }
    return res
  }

  retireSite(id: number, retired: boolean): ActionResult {
    keys()
    const s = this.site(id)
    return this.act(retired ? 'Retire site' : 'Bring back site', (tx) => W.setSiteRetired(tx, id, retired), () => `${s.name} ${retired ? 'retired' : 'brought back'}`)
  }

  /** Save one access key for a site (encrypted on this computer; the library never sees it). */
  setSiteKey(id: number, name: KeyName, value: string): ActionResult {
    if (!KEY_NAMES.includes(name)) throw new Error('Unknown key.')
    const lib = this.need()
    const s = this.site(id)
    keys().set(lib.libraryId, s.key, name, value)
    return { ok: true, message: 'Key saved (encrypted on this computer)', delta: { sites: W.readSites(lib), canUndo: lib.undoLabel(), canRedo: lib.redoLabel() } }
  }

  removeSiteKey(id: number, name: KeyName): ActionResult {
    const lib = this.need()
    const s = this.site(id)
    keys().remove(lib.libraryId, s.key, name)
    return { ok: true, message: 'Key removed from this computer', delta: { sites: W.readSites(lib), canUndo: lib.undoLabel(), canRedo: lib.redoLabel() } }
  }

  private github(id: number): GitHub | null {
    const s = this.site(id)
    const token = keys().get(this.need().libraryId, s.key, 'github')
    if (!token || !s.config.repo) return null
    return new GitHub(s.config.repo, s.config.branch, token, netFetch)
  }

  /** Test connection: GitHub and the image store, one plain line per check. */
  async testSite(id: number): Promise<{ github: CheckLine[]; images: CheckLine[] }> {
    const s = this.site(id)
    const lib = this.need()
    const github: CheckLine[] = []
    if (!s.config.repo) github.push({ ok: false, text: 'No repository set (for example SCMWJTT/photo).' })
    else if (!keys().get(lib.libraryId, s.key, 'github')) github.push({ ok: false, text: 'No GitHub access key saved yet.' })
    else {
      // 0.13: a key that does not look right is said first.
      const w = keyWarning('github', keys().get(lib.libraryId, s.key, 'github')!)
      if (w) github.push({ ok: false, text: w })
      github.push(...(await testGitHub(this.github(id)!)))
    }
    const images: CheckLine[] = []
    if (s.config.imageStore === 'repository') images.push({ ok: null, text: 'Images are kept in the site repository (no image store to test).' })
    else {
      const idv = keys().get(lib.libraryId, s.key, 'r2Id')
      const secret = keys().get(lib.libraryId, s.key, 'r2Secret')
      const missing = [!s.config.endpoint && 'S3 address', !s.config.bucket && 'bucket', !idv && 'Access Key ID', !secret && 'Secret Access Key'].filter(Boolean)
      for (const [k, v] of [['r2Id', idv], ['r2Secret', secret]] as const) { const w = v ? keyWarning(k, v) : null; if (w) images.push({ ok: false, text: w }) }
      if (missing.length) images.push({ ok: false, text: `Image store not ready: ${missing.join(', ')} missing.` })
      else images.push(...(await testR2(new R2({ endpoint: s.config.endpoint, bucket: s.config.bucket, accessKeyId: idv!, secretAccessKey: secret! }, netFetch), s.config.folder, s.config.publicBase, netFetch)))
    }
    lib.log(`Test connection for ${s.key}: ${[...github, ...images].map((l) => (l.ok === false ? 'FAIL ' : '') + l.text).join(' | ')}`)
    return { github, images }
  }

  /** What the site holds now, read straight from its repository. */
  async siteContents(id: number): Promise<SiteContents> {
    const gh = this.github(id)
    if (!gh) return { read: false, message: 'Set the repository and save a GitHub access key first.', latest: null, publishedAt: null, photos: 0, images: 0, series: [], albums: [], history: [] }
    return readSiteContents(gh)
  }

  tickPhotos(siteId: number, ids: number[], on: boolean): ActionResult {
    const s = this.site(siteId)
    return this.act(on ? `Publish on ${s.name}` : `Stop publishing on ${s.name}`, (tx, lib) => W.tickPhotos(tx, lib, siteId, ids, on),
      (n) => `${n} photo${n === 1 ? '' : 's'} ${on ? 'ticked for' : 'unticked from'} ${s.name}`, ids.length)
  }

  tickSeries(siteId: number, ids: number[], on: boolean): ActionResult {
    const s = this.site(siteId)
    return this.act(on ? `Publish Collection on ${s.name}` : `Stop publishing Collection on ${s.name}`, (tx, lib) => W.tickSeries(tx, lib, siteId, ids, on),
      (n) => `${n} Collection ${on ? 'ticked for' : 'unticked from'} ${s.name}`)
  }

  tickSet(siteId: number, setId: number, on: boolean): ActionResult {
    const s = this.site(siteId)
    return this.act(on ? `Tick Set for ${s.name}` : `Untick Set from ${s.name}`, (tx, lib) => W.tickSet(tx, lib, siteId, setId, on),
      (n) => `${n} photo${n === 1 ? '' : 's'} of the Set ${on ? 'ticked for' : 'unticked from'} ${s.name}`)
  }

  // ------------------------------------------------ publishing (0.6.0; orders and jobs 0.11)

  private ordersTimer: NodeJS.Timeout | null = null
  /** Work the publishing queues out again after edits (debounced); the interface hears 'orders' with the counts. */
  // ---------------------------------------------------------------- 0.12: Image Objects

  imageObjects() {
    return IO.readImageObjects(this.need())
  }

  ioCreate(spec: IO.IOCreate) {
    const name = ioType(spec.type)?.name ?? 'Image Object'
    return this.act(`Add ${name}`, (tx, lib) => IO.createIO(tx, lib, spec), () => `${name} added (Draft)`)
  }

  ioUpdate(id: number, patch: IO.IOPatch) {
    return this.act('Edit Image Object', (tx, lib) => IO.updateIO(tx, lib, id, patch), (v) => (v ? 'Image Object saved' : 'No change'))
  }

  /** 0.14: Kept = stays with its Story, sent nowhere; `kept` says what happens where it is on a site (Remove or Hold). */
  ioSetStatus(id: number, status: 'ready' | 'draft' | 'kept', kept: 'remove' | 'hold' = 'hold') {
    const label = status === 'ready' ? 'Mark Image Object Ready' : status === 'kept' ? 'Keep Image Object with its Story' : 'Image Object back to Draft'
    const msg = status === 'ready' ? 'Ready: it goes to the sites it is set to Publish on' : status === 'kept' ? (kept === 'remove' ? 'Kept with its Story; it will be removed from its sites' : 'Kept with its Story; it is sent nowhere') : 'Back to Draft: it is not sent (what the site has stays)'
    return this.act(label, (tx, lib) => IO.setIOStatus(tx, lib, id, status, kept), () => msg)
  }

  // ---------------------------------------------------------------- 0.14: each Story and Image Object chooses its sites

  /** Set one site's choice (Publish / Hold / Remove, or null = not sent) for several Stories or Image Objects, as one step. */
  setObjectSites(kind: 'story' | 'io', ids: number[], siteId: number, state: 'publish' | 'hold' | 'remove' | null) {
    const site = W.readSites(this.need()).find((x) => x.id === siteId)?.name ?? 'the site'
    const what = kind === 'story' ? (ids.length === 1 ? 'Story' : `${ids.length} Stories`) : ids.length === 1 ? 'Image Object' : `${ids.length} Image Objects`
    const word = state === 'publish' ? 'Publish' : state === 'hold' ? 'Hold' : state === 'remove' ? 'Remove' : 'Not sent'
    return this.act(`${what}: ${word} on ${site}`, (tx, lib) => OS.setChoice(tx, lib, kind, ids, siteId, state), (n) => (n ? `${what}: ${word} on ${site}` : 'No change'))
  }

  /** "Where is it": one line per site for a Collection (and its Stories and Image Objects), a Story or an Image Object. */
  whereIs(ref: { kind: 'collection' | 'story' | 'io'; id: number }) {
    return OS.whereIs(this.need(), ref)
  }

  /** Collections no longer allowed on a site that still have Stories or Image Objects on it (spec §A.3). */
  heldNotices(siteId: number, all = false) {
    const lib = this.need()
    return OS.heldNotices(lib, siteId, loadPublished(lib, siteId), all)
  }

  /** "Leave them": the notice goes away until what it counts changes. */
  leaveHeld(siteId: number, key: string) {
    OS.leaveHeld(this.need(), siteId, key)
    return this.heldNotices(siteId)
  }

  /** "Choose what to remove…": the ticked Stories and Image Objects become Remove orders on that site (one step). */
  removeHeld(siteId: number, items: { kind: 'story' | 'io'; id: number }[]) {
    const res = this.act('Remove from the site', (tx, lib) => {
      let n = 0
      for (const k of ['story', 'io'] as const) { const ids = items.filter((i) => i.kind === k).map((i) => i.id); if (ids.length) n += OS.setChoice(tx, lib, k, ids, siteId, 'remove') }
      return n
    }, (n) => `${n} set to Remove; the orders are in the queue`)
    this.publisher.syncOrders(siteId)
    return res
  }

  /** PUB-070's fix: "Publish its Story on <site> too". */
  publishStoryOn(storyId: number, siteId: number) {
    const res = this.setObjectSites('story', [storyId], siteId, 'publish')
    this.publisher.syncOrders(siteId)
    return res
  }

  ioDuplicate(id: number) {
    return this.act('Duplicate Image Object', (tx, lib) => IO.duplicateIO(tx, lib, id), () => 'Copy made (Draft)')
  }

  ioDelete(ids: number[]) {
    return this.act('Delete Image Object', (tx, lib) => IO.deleteIO(tx, ids, lib), (n) => `${n} Image Object${n === 1 ? '' : 's'} deleted (Undo brings ${n === 1 ? 'it' : 'them'} back)`)
  }

  /** 0.15: a proposed Cover and groups for a Map Group (previewed in the editor before it replaces anything). */
  ioFillMapGroup(owner: IORef, how: IO.FillHow) {
    return IO.fillMapGroup(this.need(), owner, how)
  }

  /** 0.15: Map Group + Story Icon + Story Bar for a Story, linked, all Draft, one step. */
  ioMakeMapSet(partId: number) {
    return this.act('Make the map set', (tx, lib) => IO.makeMapSet(tx, lib, partId), () => 'Map set made: a Map Group, a Story Icon and a Story Bar (Draft)')
  }

  ioReorder(ids: number[]) {
    return this.act('Reorder Image Objects', (tx) => IO.reorderIO(tx, ids), () => 'New order saved')
  }

  /** The types an owner can have (for menus). */
  ioTypes(ownerKind: 'story' | 'collection' | 'site'): { type: IOType; name: string }[] {
    return (['full-width', 'inset-image', 'gallery-grid', 'story-card', 'gallery-poster', 'photo-sequence', 'annotated-detail', 'map-inset', 'map-group', 'story-icon', 'story-bar', 'comparison-pair'] as IOType[])
      .map((t) => ioType(t)!).filter((d) => d.owners.includes(ownerKind)).map((d) => ({ type: d.type, name: d.name }))
  }

  private scheduleOrders(): void {
    if (this.ordersTimer) clearTimeout(this.ordersTimer)
    this.ordersTimer = setTimeout(() => {
      this.ordersTimer = null
      if (!this.lib || this.publisher.running) return
      try {
        for (const id of this.publisher.sitesWithWork()) {
          const q = this.publisher.syncOrders(id).orders
          this.send('orders', { siteId: id, ready: q.filter((o) => o.status === 'ready' || o.status === 'warn').length, blocked: q.filter((o) => o.status === 'blocked').length, review: q.filter((o) => o.status === 'review').length, urgent: q.filter((o) => o.urgent).length })
        }
        // 0.12: Image Objects show whether they wait in a queue or are on a site.
        if (this.lib) this.send('delta', { imageObjects: IO.readImageObjects(this.lib), canUndo: this.lib.undoLabel(), canRedo: this.lib.redoLabel() })
      } catch (e) {
        this.lib?.log(`Working the publishing queue out failed: ${(e as Error).stack ?? e}`)
      }
    }, 2500)
  }

  /** 0.11: the site's queue, worked out now (no network). */
  publishQueue(siteId: number) {
    return this.publisher.syncOrders(siteId).orders
  }

  /** 0.11: cancel an order (it comes back only if its item changes again). */
  cancelPublishOrder(siteId: number, orderId: number) {
    cancelOrder(this.need(), orderId)
    return this.publisher.syncOrders(siteId).orders
  }

  /** 0.11: Needs review → Ready. */
  markOrderReady(siteId: number, orderId: number) {
    markReady(this.need(), orderId)
    return this.publisher.syncOrders(siteId).orders
  }

  /** 0.11: the orders a job carried. */
  jobOrders(siteId: number, jobId: number) {
    return this.publisher.jobOrders(siteId, jobId)
  }

  /** 0.11: an urgent removal: delete the images now and publish only that order (runs in the background). */
  withdrawNow(siteId: number, orderId: number): { started: boolean } {
    keys()
    const lib = this.need()
    void this.publisher.withdrawNow(siteId, orderId).then((r) => lib.log(`Withdraw now: ${r.message}`), (e) => lib.log(`Withdraw now failed: ${(e as Error).message}`))
    return { started: true }
  }

  /** 0.11: Settings › Sites › Rules. */
  publishRules(siteId: number) {
    const set = readRules(this.need(), siteId)
    return RULES.map((r) => ({ code: r.code, text: r.text, scope: r.scope, default: r.default, locked: !!r.locked, setting: set[r.code] }))
  }

  setPublishRule(siteId: number, code: string, setting: Setting) {
    setRule(this.need(), siteId, code, setting)
    this.need().log(`Rule ${code} for site ${siteId} set to ${setting}`)
    this.scheduleOrders()
    return this.publishRules(siteId)
  }

  /** 0.11: every error code with its meaning (Help). */
  errorCodes(): { code: string; text: string }[] {
    return Object.entries(CODES).sort(([a], [b]) => a.localeCompare(b)).map(([code, text]) => ({ code, text }))
  }

  /**
   * 0.11: Editorial › Approve and queue: make sure the Story is ticked to publish, then its waiting order (on every site
   * its Collection is ticked for) comes from Editorial and needs no further review.
   */
  approveAndQueue(partId: number): ActionResult & { queued: number } {
    const lib = this.need()
    const row = lib.db.prepare('SELECT series_id, published FROM series_parts WHERE id = ?').get(partId) as { series_id: number; published: number } | undefined
    if (!row) throw new Error('That Story no longer exists.')
    const res = this.act('Publish this Story', (tx, l) => (row.published ? 0 : S.setStoryPublished(tx, l, row.series_id, [partId], true)), () => 'Story ticked to publish')
    let queued = 0
    for (const sid of (lib.db.prepare('SELECT site_id FROM series_sites WHERE series_id = ? AND ticked = 1').all(row.series_id) as { site_id: number }[]).map((r) => r.site_id)) {
      this.publisher.syncOrders(sid)
      queued += markSource(lib, sid, partId, 'editorial')
    }
    return { ...res, queued, message: queued ? `Queued for publishing (${queued} site${queued === 1 ? '' : 's'})` : 'Nothing to send: the Story is already on the site as it is (or its Collection is not ticked for a site).' }
  }

  /**
   * 0.13 (spec C.3): Approve and queue also marks the request's Image Objects Ready once all their proposals are dealt
   * with, and their orders (on every site that takes Image Objects) come from Editorial.
   */
  approveImageObjects(requestRow: number): ActionResult & { ready: number; queued: number; ids: number[] } {
    const lib = this.need()
    const rows = lib.db.prepare("SELECT obj_id AS id, SUM(status = 'pending') AS open, SUM(status = 'accepted') AS acc FROM editorial_items WHERE request_row = ? AND obj_kind = 'io' AND field != 'flag' GROUP BY obj_id").all(requestRow) as { id: number; open: number; acc: number }[]
    const ids = rows.filter((r) => !r.open && r.acc > 0).map((r) => r.id).filter((id) => IO.readImageObject(lib, id))
    if (!ids.length) return { ok: true, message: 'No Image Objects to queue', ready: 0, queued: 0, ids: [] }
    let ready = 0
    const res = this.act('Image Objects Ready (Editorial)', (tx, l) => { for (const id of ids) { if (IO.readImageObject(l, id)!.status !== 'ready') { IO.setIOStatus(tx, l, id, 'ready'); ready++ } } }, () => `${ids.length} Image Object${ids.length === 1 ? '' : 's'} Ready`)
    let queued = 0
    const ioIds = ids.map((id) => IO.readImageObject(lib, id)!.ioId)
    for (const s of W.readSites(lib).filter((x) => !x.retired && x.config.imageObjects)) {
      this.publisher.syncOrders(s.id)
      for (const io of ioIds) queued += markIOSource(lib, s.id, io, 'editorial')
    }
    return { ...res, ready, queued, ids }
  }

  async previewPublish(siteId: number) {
    keys()
    return this.publisher.preview(siteId)
  }

  /** Runs in the background; progress arrives as 'publish' events. */
  publishSite(siteId: number, note: string): { started: boolean } {
    keys()
    const lib = this.need()
    void this.publisher.publish(siteId, note).then(
      (r) => lib.log(`Publish ${r.publishId}: ${r.state}. ${r.message}`),
      (e) => lib.log(`Publish failed: ${(e as Error).message}`)
    ).finally(() => this.scheduleOrders())
    return { started: true }
  }

  stopPublish(): void {
    this.publisher.stop()
  }

  publishRunning(): { siteId: number; publishId: string } | null {
    return this.publisher.running ? { siteId: this.publisher.running.siteId, publishId: this.publisher.running.publishId } : null
  }

  async saveDeliveryToFolder(siteId: number, note: string): Promise<{ folder: string; publishId: string; message: string } | null> {
    keys()
    const s = this.site(siteId)
    const guess = s.config.localRepo ? path.join(s.config.localRepo, 'incoming') : undefined
    const r = await dialog.showOpenDialog(this.win()!, {
      title: `Save the delivery for ${s.name}`,
      defaultPath: guess && fs.existsSync(guess) ? guess : s.config.localRepo || undefined,
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Save here'
    })
    if (r.canceled || !r.filePaths[0]) return null
    try { return await this.publisher.saveToFolder(siteId, r.filePaths[0], note) } finally { this.scheduleOrders() }
  }


  /** 0.10.4: the log of one publish (empty when there is none). */
  publishLog(siteId: number, publishId: string): string {
    return this.publisher.readLog(siteId, publishId)
  }

  openPublishLogs(siteId: number): void {
    void shell.openPath(this.publisher.openLogs(siteId))
  }

  /** 0.10.4: did the website build for this publish (Cloudflare Pages, read from GitHub)? */
  async publishWebStatus(siteId: number, publishId: string) {
    keys()
    return this.publisher.webStatus(siteId, publishId)
  }

  publishHistory(siteId: number) {
    return this.publisher.history(siteId)
  }

  async refreshPublishes(siteId: number) {
    keys()
    await this.publisher.refresh(siteId)
    // 0.10.4: the latest live publish's website build, so a failed build shows on its jobs without opening it.
    const last = this.publisher.history(siteId).find((h) => h.state === 'live' && !h.rollbackOf)
    if (last && !this.publisher.running) await this.publisher.webStatus(siteId, last.publishId).catch(() => null)
    return this.publisher.history(siteId)
  }

  async rollbackPreview(siteId: number, to: string) {
    keys()
    return this.publisher.rollbackPreview(siteId, to)
  }

  async rollbackSite(siteId: number, to: string): Promise<string> {
    keys()
    return this.publisher.rollback(siteId, to)
  }

  async removeImagesNow(siteId: number, photoIds: string[]) {
    keys()
    return this.publisher.removeImagesNow(siteId, photoIds)
  }

  /** Check a delivery: a folder given, or one chosen (starting in the library's deliveries). */
  async checkDelivery(folder?: string) {
    let f = folder
    if (!f) {
      const start = path.join(this.need().dir, 'exports', 'sites')
      const r = await dialog.showOpenDialog(this.win()!, { title: 'Check a delivery: choose its folder (P-0001…)', defaultPath: fs.existsSync(start) ? start : undefined, properties: ['openDirectory'], buttonLabel: 'Check this delivery' })
      if (r.canceled || !r.filePaths[0]) return null
      f = r.filePaths[0]
    }
    return this.publisher.check(f)
  }

  openFolder(folder: string): void {
    void shell.openPath(folder)
  }

  openUrl(url: string): void {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
  }

  createFeature(title: string, slug?: string): ActionResult {
    return this.act('New Feature', (tx, lib) => Fe.createFeature(tx, lib, title, slug), () => `Feature "${title.trim()}" added`)
  }

  updateFeature(id: number, patch: { title?: string; slug?: string; notes?: string; retired?: boolean }): ActionResult {
    return this.act('Edit Feature', (tx, lib) => Fe.updateFeature(tx, lib, id, patch), () => 'Feature saved')
  }

  tagFeature(featureId: number, ids: number[], on: boolean): ActionResult {
    const f = Fe.readFeatures(this.need()).find((x) => x.id === featureId)
    return this.act(on ? `Tag for ${f?.title ?? 'Feature'}` : `Untag from ${f?.title ?? 'Feature'}`, (tx, lib) => Fe.tagFeature(tx, lib, featureId, ids, on),
      (n) => `${n} photo${n === 1 ? '' : 's'} ${on ? 'tagged for' : 'untagged from'} ${f?.title ?? 'the Feature'}`, ids.length)
  }

  saveSettings(patch: Partial<Settings>): ActionResult {
    const lib = this.need()
    const settings = lib.saveSettings(patch)
    if ('nameTemplate' in patch) {
      const ids = (lib.db.prepare('SELECT id FROM photos WHERE public_id IS NOT NULL AND exported_at IS NULL').all() as { id: number }[]).map((r) => r.id)
      if (ids.length) {
        const out = lib.action('Apply name template', (tx) => C.refreshPublishedNames(tx, lib, { ids }), { undoable: false })
        const d = C.deltaFor(lib, out, 'Settings saved')
        return { ok: true, message: 'Settings saved', delta: { ...d, settings } }
      }
    }
    return { ok: true, message: 'Settings saved', delta: { settings, canUndo: lib.undoLabel(), canRedo: lib.redoLabel() } }
  }


}

function fieldLabel(edits: FieldEdit[]): string {
  const names: Record<string, string> = { alt: 'Alt text', locationState: 'Location state', privatePlace: 'Private place', showElevation: 'Show elevation' }
  const list = edits.map((e) => names[e.field] ?? e.field.charAt(0).toUpperCase() + e.field.slice(1))
  return list.join(', ')
}
