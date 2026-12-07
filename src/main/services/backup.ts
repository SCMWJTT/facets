// Backups that do not depend on Facets' database file (0.4.0):
//  - a complete JSON backup (format "facets-backup/1"): every table, row for row, plus a readable summary per photo.
//    A new library can be rebuilt from it with File › Restore from Backup.
//  - a CSV with one row per photo for spreadsheets (not a full backup: trees and Series structure don't fit in rows).
import fs from 'fs'
import path from 'path'
import { Library } from '../db/library'
import { readNodes, readPhotos, readTrees } from './catalog'
import { readSeriesFull } from './series'
import { seriesLabel } from '@shared/shortname'
import type { Series } from '@shared/types'

export const BACKUP_FORMAT = 'facets-backup/1'

/** Names of the Parts a photo is in, as paths ("Hummingbirds › In flight"). */
function partNames(s: Series, ids: number[]): string[] {
  const by = new Map(s.parts.map((p) => [p.id, p]))
  return ids.map((id) => {
    const out: string[] = []
    let p = by.get(id)
    while (p && out.length < 5) { out.unshift(p.name); p = p.parentId !== null ? by.get(p.parentId) : undefined }
    return out.join(' › ')
  })
}

/** Tables that hold derived data: rebuilt automatically, never backed up. */
const DERIVED = /^(sqlite_|photo_fts|photo_rtree|series_fts|node_closure)/

function userTables(lib: Library): string[] {
  return (
    lib.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string; sql: string | null }[]
  )
    .filter((t) => !DERIVED.test(t.name) && !/CREATE VIRTUAL TABLE/i.test(t.sql ?? ''))
    .map((t) => t.name)
}

/** Full paths of every keyword: node id → "Subject › Food › Bake and shark". */
export function nodePaths(lib: Library): Map<number, { tree: string; treeKey: string; path: string[] }> {
  const trees = new Map(readTrees(lib).map((t) => [t.id, t]))
  const nodes = readNodes(lib)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const out = new Map<number, { tree: string; treeKey: string; path: string[] }>()
  for (const n of nodes) {
    const p: string[] = []
    let c: typeof n | undefined = n
    let guard = 0
    while (c && guard++ < 50) {
      p.unshift(c.label)
      c = c.parentId !== null ? byId.get(c.parentId) : undefined
    }
    const t = trees.get(n.treeId)
    out.set(n.id, { tree: t?.name ?? '', treeKey: t?.key ?? '', path: p })
  }
  return out
}

export interface BackupResult {
  file: string
  photos: number
  tables: number
  rows: number
}

export function exportBackupJson(lib: Library, file: string, opts: { includeHistory?: boolean; appVersion?: string } = {}): BackupResult {
  const tables: Record<string, { columns: string[]; rows: unknown[][] }> = {}
  let rows = 0
  for (const name of userTables(lib)) {
    if (!opts.includeHistory && (name === 'operations' || name === 'changes')) continue
    const cols = (lib.db.prepare(`PRAGMA table_info("${name}")`).all() as { name: string }[]).map((c) => c.name)
    const data = lib.db.prepare(`SELECT * FROM "${name}"`).raw().all() as unknown[][]
    tables[name] = { columns: cols, rows: data }
    rows += data.length
  }
  const paths = nodePaths(lib)
  const series = readSeriesFull(lib)
  const seriesOf = new Map<number, { series: string; parts: string[] }[]>()
  for (const s of series)
    s.members.forEach((pid, i) => {
      let a = seriesOf.get(pid)
      if (!a) seriesOf.set(pid, (a = []))
      a.push({ series: `${seriesLabel(s)} · ${s.title}`, parts: partNames(s, s.memberParts[i] ?? []) })
    })
  const photos = readPhotos(lib)
  const doc = {
    format: BACKUP_FORMAT,
    app: `Facets ${opts.appVersion ?? ''}`.trim(),
    exportedAt: new Date().toISOString(),
    schemaVersion: lib.schemaVersion,
    libraryId: (lib.db.prepare("SELECT value FROM meta WHERE key = 'library_id'").get() as { value: string } | undefined)?.value ?? '',
    includesHistory: !!opts.includeHistory,
    note: 'Complete Facets backup. "tables" holds every row of the library and is what File › Restore from Backup reads. "photos" is a readable summary of the same data and is ignored on restore.',
    photos: photos.map((p) => ({
      file: p.filePath,
      rawKey: p.rawKey,
      publicId: p.publicId,
      title: p.title,
      caption: p.caption,
      description: p.note,
      rating: p.rating,
      captured: p.captured,
      lat: p.lat,
      lon: p.lon,
      keywords: p.nodes.map((id) => paths.get(id)).filter(Boolean).map((x) => `${x!.tree} › ${x!.path.join(' › ')}`),
      series: seriesOf.get(p.id) ?? []
    })),
    tables
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(doc))
  return { file, photos: photos.length, tables: Object.keys(tables).length, rows }
}

/** Rebuild a new library folder from a JSON backup. The backup may come from this or any earlier library format. */
export function restoreBackupJson(file: string, newDir: string): { lib: Library; rows: number; skipped: string[] } {
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    format: string
    schemaVersion: number
    tables: Record<string, { columns: string[]; rows: unknown[][] } | Record<string, unknown>[]>
  }
  if (doc.format !== BACKUP_FORMAT) throw new Error('That file is not a Facets backup.')
  const lib = Library.create(newDir)
  if (doc.schemaVersion > lib.schemaVersion) {
    lib.close()
    throw new Error('That backup was made by a newer version of Facets. Update Facets first.')
  }
  const have = new Set(userTables(lib))
  const skipped: string[] = []
  let rows = 0
  lib.db.transaction(() => {
    for (const [name, raw] of Object.entries(doc.tables)) {
      // 0.1–0.3 backups stored rows as objects; 0.4 stores columns + rows.
      const t = Array.isArray(raw)
        ? (() => { const columns = [...new Set(raw.flatMap((r) => Object.keys(r)))]; return { columns, rows: raw.map((r) => columns.map((c) => r[c] ?? null)) } })()
        : raw
      if (!have.has(name)) {
        skipped.push(name)
        continue
      }
      const cols = new Set((lib.db.prepare(`PRAGMA table_info("${name}")`).all() as { name: string }[]).map((c) => c.name))
      const keep = t.columns.map((c, i) => [c, i] as const).filter(([c]) => cols.has(c))
      lib.db.prepare(`DELETE FROM "${name}"`).run()
      if (!t.rows.length) continue
      const ins = lib.db.prepare(`INSERT INTO "${name}" (${keep.map(([c]) => `"${c}"`).join(',')}) VALUES (${keep.map(() => '?').join(',')})`)
      for (const r of t.rows) {
        ins.run(...keep.map(([, i]) => r[i] as never))
        rows++
      }
    }
    // The library format is the current one; thumbnails are made again from the photo files.
    lib.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)").run(String(lib.schemaVersion))
    lib.db.prepare('UPDATE photos SET thumb_ver = 0').run()
    // Search index and map index are derived: rebuild them.
    try {
      lib.db.prepare("INSERT INTO photo_fts(photo_fts) VALUES ('rebuild')").run()
    } catch {
      /* not present */
    }
  })()
  return { lib, rows, skipped }
}

const csvCell = (v: unknown): string => {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** One row per photo, for Excel. Keywords are grouped by tree, full paths joined with "; ". */
export function exportCsv(lib: Library, file: string, ids?: number[]): { file: string; photos: number } {
  const trees = readTrees(lib).filter((t) => t.kind !== 'legacy')
  const paths = nodePaths(lib)
  const series = readSeriesFull(lib)
  const shoots = new Map((lib.db.prepare('SELECT id, code, name FROM shoots').all() as { id: number; code: string; name: string }[]).map((s) => [s.id, s]))
  const seriesOf = new Map<number, string[]>()
  for (const s of series)
    s.members.forEach((pid, i) => {
      let a = seriesOf.get(pid)
      if (!a) seriesOf.set(pid, (a = []))
      const parts = partNames(s, s.memberParts[i] ?? [])
      a.push(`${seriesLabel(s)}${parts.length ? ` (${parts.join(', ')})` : ''}`)
    })
  const photos = readPhotos(lib, ids)
  const head = ['Filename', 'Photo ID', 'Title', 'Caption', 'Description', 'Alt text', 'Rating', 'Status', 'Captured', 'Latitude', 'Longitude', 'Location state', 'Shoot', 'Collection', ...trees.map((t) => t.name), 'Full path']
  const lines = [head.map(csvCell).join(',')]
  for (const p of photos) {
    const sh = p.shootId ? shoots.get(p.shootId) : undefined
    const byTree = trees.map((t) =>
      p.nodes
        .map((id) => paths.get(id))
        .filter((x) => x && x.tree === t.name)
        .map((x) => x!.path.join(' › '))
        .join('; ')
    )
    lines.push(
      [path.basename(p.filePath), p.publicId ?? '', p.title, p.caption, p.note, p.alt, p.rating, p.status, p.captured ?? '', p.lat ?? '', p.lon ?? '', p.locationState, sh ? `${sh.code} · ${sh.name}` : '', (seriesOf.get(p.id) ?? []).join('; '), ...byTree, p.filePath]
        .map(csvCell)
        .join(',')
    )
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  // A byte-order mark so Excel reads accents correctly.
  fs.writeFileSync(file, '﻿' + lines.join('\r\n'))
  return { file, photos: photos.length }
}
