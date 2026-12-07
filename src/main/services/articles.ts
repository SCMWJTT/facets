// Feature articles (0.9, spec §5.4): a Feature package written outside Facets (normally returned in an editorial
// response under response/feature/<slug>/) is stored in the library at <library>/features/<slug>/ and published with
// the delivery. The previous version is kept as <slug>.prev/. Facets checks the package on import; a package with
// problems is Blocked at publish. Facets never edits the text.
import fs from 'fs'
import path from 'path'
import type { Library } from '../db/library'
import { readPhotos } from './catalog'
import { readSeriesFull } from './series'
import { storyBranch } from './publish/build'

export interface Article {
  storyId: number
  slug: string
  folder: string
  importedAt: string
  requestId: string | null
  words: number
  problems: string[]
  files: string[] // relative paths, forward slashes
}

export const featuresDir = (lib: Library): string => path.join(lib.dir, 'features')

function listFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string, rel: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(path.join(d, e.name), r)
      else out.push(r)
    }
  }
  if (fs.existsSync(dir)) walk(dir, '')
  return out.sort()
}

export function readArticle(lib: Library, storyId: number): Article | null {
  const r = lib.db.prepare('SELECT * FROM feature_articles WHERE story_id = ?').get(storyId) as Record<string, unknown> | undefined
  if (!r) return null
  const folder = path.join(featuresDir(lib), r.slug as string)
  if (!fs.existsSync(folder)) return null
  return {
    storyId,
    slug: r.slug as string,
    folder,
    importedAt: r.imported_at as string,
    requestId: (r.request_id as string) ?? null,
    words: r.words as number,
    problems: JSON.parse((r.problems as string) || '[]'),
    files: listFiles(folder)
  }
}

/** Front matter of index.md as simple key: value lines (enough for the checks). */
function frontMatter(md: string): { fm: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(md.replace(/^﻿/, ''))
  if (!m) return { fm: {}, body: md }
  const fm: Record<string, string> = {}
  for (const line of m[1].split(/\r?\n/)) {
    const k = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (k) fm[k[1]] = k[2].replace(/\s+#.*$/, '').replace(/^["']|["']$/g, '').trim()
  }
  return { fm, body: m[2] }
}

const PHOTO_TAGS = /\{\{\s*(photo|photos|gallery|compare)\s+([^}]*)\}\}/g
const FILE_TAGS = /\{\{\s*(illustration|diagram|figure|chart)\s+("([^"]+)"|(\S+))/g
const MEDIA_TAGS = /\{\{\s*(video|audio)\s+(\S+)/g

/**
 * Check a Feature package against its Feature Story (spec §5.4) and turn photo refs into Photo IDs. Returns the checked
 * text of index.md (refs replaced) and the problems found. Problems: index.md missing or without a title; a photo that
 * is not in the Feature Story (or has no Photo ID yet); a file or media key referred to that is not in the package;
 * [VERIFY or {{brief …}} left in the text. [test]
 */
export function checkPackage(dir: string, members: { ref: string; rawKey: string; publicId: string | null }[]): { md: string | null; problems: string[]; words: number } {
  const problems: string[] = []
  const file = ['index.md', 'article.md'].map((n) => path.join(dir, n)).find((f) => fs.existsSync(f))
  if (!file) return { md: null, problems: ['index.md is missing'], words: 0 }
  let md = fs.readFileSync(file, 'utf8')
  const byRef = new Map<string, string | null>()
  for (const m of members) { byRef.set(m.ref, m.publicId); byRef.set(m.rawKey, m.publicId); if (m.publicId) byRef.set(m.publicId, m.publicId) }
  const notIn = new Set<string>()
  const noId = new Set<string>()
  // Replace refs (raw names) by Photo IDs: raw names never leave the owner's computer.
  const fix = (tok: string): string => {
    const t = tok.replace(/\.jpe?g$/i, '')
    if (!byRef.has(t)) { if (/^[A-Za-z0-9]{2,}-[A-Za-z0-9-]+$/.test(t)) notIn.add(t); return tok }
    const id = byRef.get(t)
    if (!id) { noId.add(t); return tok }
    return id
  }
  md = md.replace(PHOTO_TAGS, (_all, kind: string, args: string) => {
    const parts = args.match(/"[^"]*"|\S+/g) ?? []
    const out = parts.map((x) => (x.startsWith('"') || /^(wide|full|inline|[a-z]+=)/.test(x) ? x : fix(x)))
    return `{{${kind} ${out.join(' ')}}}`
  })
  md = md.replace(/^(cover:\s*)(\S+)/m, (_a, k: string, v: string) => (v.startsWith('illustrations/') ? `${k}${v}` : `${k}${fix(v)}`))
  const { fm, body } = frontMatter(md)
  if (!fm.title) problems.push('index.md has no title in its front matter')
  if (notIn.size) problems.push(`photo${notIn.size > 1 ? 's' : ''} not in the Feature Story: ${[...notIn].slice(0, 6).join(', ')}`)
  if (noId.size) problems.push(`photo${noId.size > 1 ? 's' : ''} without a Photo ID yet: ${[...noId].slice(0, 6).join(', ')}`)
  const files = new Set(listFiles(dir))
  const missing = new Set<string>()
  for (const m of md.matchAll(FILE_TAGS)) {
    const name = m[3] ?? m[4]
    const cand = [name, `illustrations/${name}`, `data/${name}`]
    if (!cand.some((c) => files.has(c))) missing.add(name)
  }
  if (missing.size) problems.push(`file${missing.size > 1 ? 's' : ''} referred to but not in the package: ${[...missing].slice(0, 6).join(', ')}`)
  let media: { key?: string }[] = []
  try { media = JSON.parse(fs.readFileSync(path.join(dir, 'media', 'media.json'), 'utf8')) } catch { media = [] }
  const keys = new Set(media.map((x) => x.key))
  const noMedia = [...md.matchAll(MEDIA_TAGS)].map((m) => m[2]).filter((k) => !keys.has(k))
  if (noMedia.length) problems.push(`media not listed in media/media.json: ${noMedia.slice(0, 6).join(', ')}`)
  if (md.includes('[VERIFY')) problems.push('the text still has a [VERIFY] marker')
  if (/\{\{\s*brief\s/.test(md)) problems.push('the text still has a {{brief …}} placeholder')
  const words = body.replace(/\{\{[^}]*\}\}/g, ' ').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
  return { md, problems, words }
}

/**
 * Store a Feature package in the library for a Feature Story (from a response folder or any folder the owner picks).
 * The previous version is kept as <slug>.prev/. Not an undoable action (files). [test]
 */
export function storeArticle(lib: Library, storyId: number, src: string, requestId: string | null = null): Article {
  const row = lib.db.prepare("SELECT id, series_id, slug, kind FROM series_parts WHERE id = ? AND deleted = 0").get(storyId) as { id: number; series_id: number; slug: string; kind: string } | undefined
  if (!row) throw new Error('That Story no longer exists.')
  if (row.kind !== 'feature') throw new Error('Only a Feature Story holds an article. Mark the Story as a Feature first.')
  if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) throw new Error(`No Feature package found at ${src}.`)
  const s = readSeriesFull(lib, [row.series_id])[0]
  const ids = storyBranch(s, storyId)
  const photos = readPhotos(lib, ids)
  const members = photos.map((p) => ({ ref: p.variantNo > 1 ? `${p.rawKey}-v${p.variantNo}` : p.rawKey, rawKey: p.rawKey, publicId: p.publicId }))
  const checked = checkPackage(src, members)
  const root = featuresDir(lib)
  fs.mkdirSync(root, { recursive: true })
  const dest = path.join(root, row.slug)
  const prev = path.join(root, `${row.slug}.prev`)
  if (fs.existsSync(dest)) {
    fs.rmSync(prev, { recursive: true, force: true })
    fs.renameSync(dest, prev)
  }
  fs.cpSync(src, dest, { recursive: true })
  for (const n of ['article.md']) if (fs.existsSync(path.join(dest, n)) && !fs.existsSync(path.join(dest, 'index.md'))) fs.renameSync(path.join(dest, n), path.join(dest, 'index.md'))
  if (checked.md !== null) fs.writeFileSync(path.join(dest, 'index.md'), checked.md)
  const at = new Date().toISOString()
  lib.db.prepare('INSERT INTO feature_articles (story_id, slug, imported_at, request_id, words, problems) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(story_id) DO UPDATE SET slug = excluded.slug, imported_at = excluded.imported_at, request_id = excluded.request_id, words = excluded.words, problems = excluded.problems')
    .run(storyId, row.slug, at, requestId, checked.words, JSON.stringify(checked.problems))
  lib.log(`Feature article for ${row.slug} stored (${checked.words} words, ${checked.problems.length} problem(s))`)
  return readArticle(lib, storyId)!
}

/** Look at a stored article again (after photos were added to the Story, say). */
export function recheckArticle(lib: Library, storyId: number): Article | null {
  const a = readArticle(lib, storyId)
  if (!a) return null
  const tmp = `${a.folder}.check`
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.cpSync(a.folder, tmp, { recursive: true })
  try {
    const row = lib.db.prepare('SELECT series_id FROM series_parts WHERE id = ?').get(storyId) as { series_id: number }
    const s = readSeriesFull(lib, [row.series_id])[0]
    const photos = readPhotos(lib, storyBranch(s, storyId))
    const c = checkPackage(tmp, photos.map((p) => ({ ref: p.variantNo > 1 ? `${p.rawKey}-v${p.variantNo}` : p.rawKey, rawKey: p.rawKey, publicId: p.publicId })))
    if (c.md !== null) fs.writeFileSync(path.join(a.folder, 'index.md'), c.md)
    lib.db.prepare('UPDATE feature_articles SET words = ?, problems = ? WHERE story_id = ?').run(c.words, JSON.stringify(c.problems), storyId)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  return readArticle(lib, storyId)
}
