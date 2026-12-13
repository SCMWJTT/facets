import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { ExifTool } from 'exiftool-vendored'

export const TMP = path.resolve(__dirname, 'tmp')

export function freshDir(name: string): string {
  const d = path.join(TMP, name)
  fs.rmSync(d, { recursive: true, force: true })
  fs.mkdirSync(d, { recursive: true })
  return d
}

/** Make a small JPEG with Lightroom-like embedded metadata (test fixtures only). */
export async function makeJpeg(file: string, tags: Record<string, unknown>, color = { r: 40, g: 90, b: 140 }): Promise<void> {
  await sharp({ create: { width: 640, height: 427, channels: 3, background: color } }).jpeg().toFile(file)
  const et = new ExifTool({ maxProcs: 1 })
  try {
    await et.write(file, tags as never, ['-overwrite_original'])
  } finally {
    await et.end()
  }
}

/** Undo the format-8 (0.10.0) additions in a closed library file, so it looks like a 0.9 library. */
export function stripFormat9(db: import('better-sqlite3').Database): void {
  stripFormat10(db)
  db.exec('DROP TABLE IF EXISTS publish_jobs')
}

/** Undo the format-10 (0.11) additions, so the library looks like a 0.10.4 library. */
export function stripFormat10(db: import('better-sqlite3').Database): void {
  stripFormat11(db)
  for (const t of ['publish_orders', 'published_records', 'site_rules']) db.exec(`DROP TABLE IF EXISTS ${t}`)
  db.exec('DROP INDEX IF EXISTS publish_orders_site')
  for (const c of ['job_no', 'result', 'result_code', 'build_url', 'info']) { try { db.exec(`ALTER TABLE publishes DROP COLUMN ${c}`) } catch { /* not there */ } }
}

/** Undo the format-11 (0.12) additions, so the library looks like a 0.11 library. */
export function stripFormat11(db: import('better-sqlite3').Database): void {
  stripFormat12(db)
  db.exec('DROP INDEX IF EXISTS image_objects_owner')
  db.exec('DROP TABLE IF EXISTS image_objects')
}

/** Undo the format-12 (0.14) additions, so the library looks like a 0.13 library. */
export function stripFormat12(db: import('better-sqlite3').Database): void {
  db.exec('DROP INDEX IF EXISTS object_sites_site')
  db.exec('DROP TABLE IF EXISTS object_sites')
}

export function stripFormat8(db: import('better-sqlite3').Database): void {
  stripFormat9(db)
  for (const t of ['story_needs', 'story_pins', 'perspectives', 'story_perspectives', 'story_perspective_photos', 'milestones']) db.exec(`DROP TABLE IF EXISTS ${t}`)
  for (const i of ['story_needs_part', 'story_perspective_photos_photo', 'milestones_owner']) db.exec(`DROP INDEX IF EXISTS ${i}`)
  for (const c of ['intention', 'stage', 'sources', 'lat', 'lon', 'origin_story', 'origin_milestone', 'review_changes']) db.exec(`ALTER TABLE series_parts DROP COLUMN ${c}`)
  for (const c of ['origin', 'wanted', 'stage', 'review_changes']) db.exec(`ALTER TABLE series DROP COLUMN ${c}`)
}

/** Undo the format-7 (0.9.0) additions in a closed library file, so it looks like a 0.8 library. */
export function stripFormat7(db: import('better-sqlite3').Database): void {
  stripFormat8(db)
  for (const t of ['story_nodes', 'story_photo_roles', 'feature_articles']) db.exec(`DROP TABLE IF EXISTS ${t}`)
  db.exec('DROP INDEX IF EXISTS story_photo_roles_photo')
  for (const c of ['published', 'slug_frozen']) db.exec(`ALTER TABLE series_parts DROP COLUMN ${c}`)
  db.exec("DELETE FROM meta WHERE key = 'v7_report'")
}

/** Undo the format-6 (0.8.0) additions in a closed library file, so it looks like a 0.7 library. */
export function stripFormat6(db: import('better-sqlite3').Database): void {
  stripFormat7(db)
  for (const t of ['photo_editorial', 'editorial_requests', 'editorial_items', 'editorial_provenance']) db.exec(`DROP TABLE IF EXISTS ${t}`)
  db.exec('DROP INDEX IF EXISTS editorial_items_req')
  db.exec('ALTER TABLE series DROP COLUMN brief')
  for (const c of ['brief', 'kind', 'slug']) db.exec(`ALTER TABLE series_parts DROP COLUMN ${c}`)
  db.exec('ALTER TABLE series_part_members DROP COLUMN is_key')
  db.exec('ALTER TABLE nodes DROP COLUMN brief')
}

/** Undo the format-5 (0.7.0) additions in a closed library file, so it looks like a 0.6 library. */
export function stripFormat5(db: import('better-sqlite3').Database): void {
  stripFormat6(db)
  for (const c of ['parent_id', 'sort_order', 'summary', 'writeup', 'date_label', 'primary_node_id', 'deleted']) db.exec(`ALTER TABLE series_parts DROP COLUMN ${c}`)
  db.exec('DROP INDEX IF EXISTS series_part_members_photo; DROP INDEX IF EXISTS working_group_members_photo')
  for (const t of ['series_part_members', 'working_groups', 'working_group_members']) db.exec(`DROP TABLE ${t}`)
  db.exec('ALTER TABLE series DROP COLUMN deleted')
  db.exec('ALTER TABLE nodes DROP COLUMN merged_into')
  db.exec('ALTER TABLE nodes DROP COLUMN merged_at')
}

/** Undo the format-4 (0.6.0) additions in a closed library file, so it looks like a 0.4/0.5 library. */
export function stripFormat4(db: import('better-sqlite3').Database): void {
  stripFormat5(db)
  for (const c of ['ticked', 'live_hash', 'live_image_hash', 'live_publish']) db.exec(`ALTER TABLE photo_sites DROP COLUMN ${c}`)
  for (const c of ['ticked', 'live_hash', 'live_publish']) db.exec(`ALTER TABLE series_sites DROP COLUMN ${c}`)
  for (const t of ['publishes', 'publish_items', 'features', 'photo_features']) db.exec(`DROP TABLE ${t}`)
  db.exec('DROP INDEX IF EXISTS photo_sites_site; DROP INDEX IF EXISTS series_sites_site')
}
