// Websites (0.6.0): site settings, and the per-site tick on photos, Series and Sets.
// Site settings live in the library (and its backups). Access keys never do: see keystore.ts.
import { queueJob } from './publish/jobs'
import type { Library, Tx } from '../db/library'
import { nowIso } from '../db/library'
import { SIZE_PRESETS, type Site, type SiteConfig, type SiteKeyState, type SitePatch } from '@shared/types'
import { slugify } from '@shared/naming'

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  url: '',
  repo: '',
  branch: 'main',
  localRepo: '',
  imageStore: 'r2',
  bucket: '',
  folder: '',
  publicBase: '',
  endpoint: '',
  sizesPreset: 'standard',
  sizes: [2000, 1200, 600],
  quality: 82,
  elevation: true,
  askBeforeRemoving: true,
  imageObjects: false
}

type KeyReader = (libraryId: string, siteKey: string) => SiteKeyState
let keyReader: KeyReader = () => ({ github: null, r2Id: null, r2Secret: null })
/** The main process plugs in the encrypted key store so site rows can say "Key saved (ends …4f2a)". */
export function setKeyReader(fn: KeyReader): void {
  keyReader = fn
}

const b = (v: unknown): boolean => v === 1 || v === true

export function readSites(lib: Library): Site[] {
  const rows = lib.db.prepare('SELECT * FROM sites ORDER BY retired, name COLLATE NOCASE').all() as Record<string, unknown>[]
  let libId = ''
  try {
    libId = lib.libraryId
  } catch {
    /* not set */
  }
  return rows.map((r) => {
    let cfg: Partial<SiteConfig> = {}
    try {
      cfg = JSON.parse((r.config as string) || '{}')
    } catch {
      cfg = {}
    }
    const config = normaliseConfig({ ...DEFAULT_SITE_CONFIG, ...cfg })
    let trees: string[] = []
    try {
      trees = JSON.parse((r.trees as string) || '[]')
    } catch {
      trees = []
    }
    return {
      id: r.id as number,
      key: r.key as string,
      name: r.name as string,
      decimals: r.decimals as number,
      trees,
      retired: b(r.retired),
      config,
      keys: keyReader(libId, r.key as string)
    }
  })
}

/** Sizes follow the preset unless it is custom; quality stays within 50–100; no trailing slashes on addresses. */
export function normaliseConfig(c: SiteConfig): SiteConfig {
  const out = { ...c }
  if (out.sizesPreset !== 'custom') out.sizes = [...SIZE_PRESETS[out.sizesPreset].sizes]
  out.sizes = [...new Set(out.sizes.map((n) => Math.round(Number(n))).filter((n) => n >= 100 && n <= 8000))].sort((a, b) => b - a)
  if (!out.sizes.length) out.sizes = [2000, 1200, 600]
  out.quality = Math.min(100, Math.max(50, Math.round(Number(out.quality) || 82)))
  for (const k of ['url', 'publicBase', 'endpoint'] as const) out[k] = (out[k] ?? '').trim().replace(/\/+$/, '')
  out.repo = (out.repo ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
  out.branch = (out.branch ?? '').trim() || 'main'
  out.bucket = (out.bucket ?? '').trim()
  out.folder = (out.folder ?? '').trim().replace(/^\/+|\/+$/g, '')
  return out
}

/** A site key: lower-case letters, digits and hyphens. Used in folder names and the site's ledger. */
export function siteKeyFrom(name: string): string {
  return slugify(name) || 'site'
}

export function createSite(tx: Tx, lib: Library, name: string, patch: SitePatch = {}): number {
  const clean = name.trim()
  if (!clean) throw new Error('A site needs a name.')
  let key = patch.key ? siteKeyFrom(patch.key) : siteKeyFrom(clean)
  const base = key
  for (let n = 2; lib.db.prepare('SELECT 1 FROM sites WHERE key = ?').get(key); n++) key = `${base}-${n}`
  const config = normaliseConfig({
    ...DEFAULT_SITE_CONFIG,
    folder: key,
    ...(patch.config ?? {})
  })
  return tx.insert('sites', {
    key,
    name: clean,
    decimals: patch.decimals ?? 6,
    trees: JSON.stringify(patch.trees ?? []),
    config: JSON.stringify(config),
    export_folder: config.localRepo,
    retired: 0
  })
}

export function updateSite(tx: Tx, lib: Library, id: number, patch: SitePatch): void {
  const cur = readSites(lib).find((s) => s.id === id)
  if (!cur) throw new Error('That site no longer exists.')
  if (patch.name !== undefined) {
    if (!patch.name.trim()) throw new Error('A site needs a name.')
    tx.set('sites', id, 'name', patch.name.trim())
  }
  if (patch.key !== undefined && patch.key !== cur.key) {
    if (hasPublished(lib, id)) throw new Error('The site key cannot change after the first publish: the site records it.')
    const key = siteKeyFrom(patch.key)
    if (lib.db.prepare('SELECT 1 FROM sites WHERE key = ? AND id <> ?').get(key, id)) throw new Error(`Another site already uses the key "${key}".`)
    tx.set('sites', id, 'key', key)
  }
  if (patch.decimals !== undefined) {
    if (![2, 3, 6].includes(patch.decimals)) throw new Error('Position accuracy must be full, about 100 m or about 1 km.')
    tx.set('sites', id, 'decimals', patch.decimals)
  }
  if (patch.trees !== undefined) tx.set('sites', id, 'trees', JSON.stringify(patch.trees))
  if (patch.config) {
    const config = normaliseConfig({ ...cur.config, ...patch.config })
    tx.set('sites', id, 'config', JSON.stringify(config))
    tx.set('sites', id, 'export_folder', config.localRepo)
  }
}

export function setSiteRetired(tx: Tx, id: number, retired: boolean): void {
  tx.set('sites', id, 'retired', retired ? 1 : 0)
}

export function hasPublished(lib: Library, siteId: number): boolean {
  return !!lib.db.prepare("SELECT 1 FROM publishes WHERE site_id = ? AND state IN ('live','rolled_back','rollback','by_hand') LIMIT 1").get(siteId)
}

// ---------------------------------------------------------------- the tick

/**
 * Tick or untick photos for a site. A row is kept while a photo is ticked or live there:
 * unticking a photo that was never live removes its row; unticking a live photo keeps it (it will be removed at the next publish).
 */
export function tickPhotos(tx: Tx, lib: Library, siteId: number, ids: number[], on: boolean): number {
  assertSite(lib, siteId)
  const get = lib.db.prepare('SELECT id, ticked, state FROM photo_sites WHERE photo_id = ? AND site_id = ?')
  let n = 0
  for (const pid of ids) {
    const row = get.get(pid, siteId) as { id: number; ticked: number; state: string } | undefined
    if (on) {
      if (!row) {
        tx.insert('photo_sites', { photo_id: pid, site_id: siteId, state: 'selected', ticked: 1 })
        n++
      } else if (!row.ticked) {
        tx.set('photo_sites', row.id, 'ticked', 1)
        n++
      }
    } else if (row && row.ticked) {
      if (row.state === 'selected') tx.delete('photo_sites', row.id)
      else tx.set('photo_sites', row.id, 'ticked', 0)
      n++
    }
  }
  return n
}

/** Tick or untick Series for a site. Only Public Series can be ticked. */
export function tickSeries(tx: Tx, lib: Library, siteId: number, ids: number[], on: boolean): number {
  assertSite(lib, siteId)
  const get = lib.db.prepare('SELECT id, ticked, state FROM series_sites WHERE series_id = ? AND site_id = ?')
  const priv = lib.db.prepare('SELECT privacy, public_id FROM series WHERE id = ?')
  let n = 0
  for (const sid of ids) {
    const row = get.get(sid, siteId) as { id: number; ticked: number; state: string } | undefined
    if (on) {
      const s = priv.get(sid) as { privacy: string; public_id: string } | undefined
      if (!s) continue
      if (s.privacy !== 'public') throw new Error(`${s.public_id} is ${s.privacy === 'internal' ? 'Internal' : 'Private'}. Set it to Public first.`)
      if (!row) {
        tx.insert('series_sites', { series_id: sid, site_id: siteId, state: 'selected', ticked: 1 })
        n++
        queueJob(tx, lib, sid, null, true, siteId)
      } else if (!row.ticked) {
        tx.set('series_sites', row.id, 'ticked', 1)
        n++
        queueJob(tx, lib, sid, null, true, siteId)
      }
    } else if (row && row.ticked) {
      queueJob(tx, lib, sid, null, false, siteId)
      if (row.state === 'selected') tx.delete('series_sites', row.id)
      else tx.set('series_sites', row.id, 'ticked', 0)
      n++
    }
  }
  return n
}

/** A Set ticks its current photos once (not a live link). */
export function tickSet(tx: Tx, lib: Library, siteId: number, setId: number, on: boolean): number {
  const ids = (lib.db.prepare('SELECT photo_id FROM set_members WHERE set_id = ?').all(setId) as { photo_id: number }[]).map((r) => r.photo_id)
  return tickPhotos(tx, lib, siteId, ids, on)
}

function assertSite(lib: Library, siteId: number): void {
  const s = lib.db.prepare('SELECT retired, name FROM sites WHERE id = ?').get(siteId) as { retired: number; name: string } | undefined
  if (!s) throw new Error('That site no longer exists.')
  if (s.retired) throw new Error(`${s.name} is retired. Bring it back in Settings › Sites first.`)
}

/** Record that a site published something (used by the Publish module and tests). */
export function markLive(tx: Tx, lib: Library, siteId: number, photoIds: number[], publishId: string): void {
  const at = nowIso()
  const get = lib.db.prepare('SELECT id FROM photo_sites WHERE photo_id = ? AND site_id = ?')
  for (const pid of photoIds) {
    const row = get.get(pid, siteId) as { id: number } | undefined
    const id = row ? row.id : tx.insert('photo_sites', { photo_id: pid, site_id: siteId, state: 'published', ticked: 0 })
    tx.set('photo_sites', id, 'state', 'published')
    tx.set('photo_sites', id, 'published_at', at)
    tx.set('photo_sites', id, 'live_publish', publishId)
  }
}
