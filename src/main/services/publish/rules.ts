// 0.11: the publishing rules (spec §8) and the error codes (§9). Each check has a code, a plain description and a
// setting per site: Block, Warn or Off. Locked rules cannot be changed because there is no way to publish around them.
import type { Library } from '../../db/library'

export type Setting = 'block' | 'warn' | 'off'

export interface Rule {
  code: string
  text: string
  /** What Block holds: the whole job, one photo (the rest goes), or the order (Story, Collection, photo, Album). */
  scope: 'job' | 'photo' | 'order'
  default: Setting
  locked?: boolean
}

export const RULES: Rule[] = [
  { code: 'PUB-001', text: 'The site cannot be reached or its last version cannot be read', scope: 'job', default: 'block', locked: true },
  { code: 'PUB-002', text: 'The image store cannot be reached', scope: 'job', default: 'block', locked: true },
  { code: 'PUB-010', text: "A photo's image file is missing", scope: 'photo', default: 'block', locked: true },
  { code: 'PUB-011', text: 'A photo has no Photo ID', scope: 'photo', default: 'block', locked: true },
  { code: 'PUB-012', text: 'A GPS position, camera file name or other private detail would leave (privacy check)', scope: 'job', default: 'block', locked: true },
  { code: 'PUB-020', text: 'A photo is Private', scope: 'photo', default: 'block' },
  { code: 'PUB-021', text: 'A photo is Internal', scope: 'photo', default: 'block' },
  { code: 'PUB-022', text: 'The Collection is Private or Internal', scope: 'order', default: 'block', locked: true },
  { code: 'PUB-030', text: 'Text has a [VERIFY] marker (removed when sent)', scope: 'order', default: 'warn' },
  { code: 'PUB-031', text: 'Text names a camera file (swapped for its Photo ID when sent)', scope: 'order', default: 'warn' },
  { code: 'PUB-040', text: 'No cover, or the cover is not in what is sent (first photo used)', scope: 'order', default: 'warn' },
  { code: 'PUB-041', text: "The Collection has no usable Primary Facet (its first Story's is used)", scope: 'order', default: 'warn' },
  { code: 'PUB-042', text: 'A Story has no Primary Facet (it appears in no Album)', scope: 'order', default: 'warn' },
  { code: 'PUB-043', text: 'A photo has no alt text', scope: 'order', default: 'off' },
  { code: 'PUB-044', text: 'A photo has no caption', scope: 'order', default: 'off' },
  { code: 'PUB-046', text: 'The Collection has no Primary Facet at all (none of its Stories has one to borrow)', scope: 'order', default: 'block', locked: true },
  { code: 'PUB-050', text: 'A Feature article has problems (the article is held, its Story goes)', scope: 'order', default: 'warn' },
  { code: 'PUB-051', text: 'A Story is under a Story that is not published', scope: 'order', default: 'block' },
  { code: 'PUB-052', text: 'Nothing in it can go (no photos, or every photo is held)', scope: 'order', default: 'block', locked: true },
  { code: 'PUB-060', text: 'Edits to live content need review before they go', scope: 'order', default: 'off' },
  // 0.12: Image Objects (docs/Facets_0.12_IO_Build_1.md §5).
  { code: 'PUB-070', text: "An Image Object's Story or Collection page is not on this site and not set to Publish there (the Image Object is held)", scope: 'order', default: 'block', locked: true },
  { code: 'PUB-071', text: 'A photo of an Image Object is not in this delivery (left out; held when too few are left)', scope: 'order', default: 'warn' },
  { code: 'PUB-072', text: 'An Image Object is incomplete or its words are longer than their guide (required words empty, no marks, no page to open, a long headline or supporting line)', scope: 'order', default: 'warn' },
  { code: 'PUB-073', text: "An Image Object's paragraph is not in the write-up (the site puts it after the write-up)", scope: 'order', default: 'warn' },
  { code: 'PUB-074', text: 'The page an Image Object opens or shows is not delivered (it goes without it)', scope: 'order', default: 'warn' },
  { code: 'PUB-075', text: "An Image Object's text box is smaller than 15% of the crop's width or height (the site may not fit the words)", scope: 'order', default: 'warn' },
  { code: 'PUB-076', text: 'A photo in a Map Group has no published position (it is in the list but has no marker)', scope: 'order', default: 'warn' },
  { code: 'PUB-077', text: 'An Image Object links to another (Map Group, Story Bar) that does not go to this site (the link is left out)', scope: 'order', default: 'warn' },
  { code: 'PUB-078', text: 'A Comparison Pair set to Slider has two crops of different shapes', scope: 'order', default: 'warn' }
]

/** Codes that are not checks: sending (1xx) and the site (2xx). Listed in Help and docs/Error_Codes.md. */
export const CODES: Record<string, string> = {
  'PUB-100': 'Nothing is Ready to publish',
  'PUB-101': 'GitHub refused the key (check the key and its permissions)',
  'PUB-102': 'The branch moved while sending (Facets tried again)',
  'PUB-103': 'Uploading images failed, so nothing was sent',
  'PUB-104': 'The commit to GitHub failed, so nothing was sent',
  'PUB-105': 'Images could not be made, so nothing was sent',
  'PUB-106': 'Stopped by you before anything was sent',
  'PUB-201': 'The site refused the delivery (its receiving job said no); nothing changed',
  'PUB-202': 'The website build failed; the live site still shows the previous version',
  'PUB-203': 'Received, but the website build could not be confirmed (the GitHub key needs read access to Checks)',
  'PUB-204': 'The site has no receiving job yet; the delivery waits in incoming/',
  ...Object.fromEntries(RULES.map((r) => [r.code, r.text]))
}

export type Rules = Record<string, Setting>

export function ruleOf(code: string): Rule | undefined {
  return RULES.find((r) => r.code === code)
}

/** The site's rule settings (defaults for anything not set; locked rules always at their default). */
export function readRules(lib: Library, siteId: number): Rules {
  const out: Rules = {}
  for (const r of RULES) out[r.code] = r.default
  const rows = lib.db.prepare('SELECT code, setting FROM site_rules WHERE site_id = ?').all(siteId) as { code: string; setting: Setting }[]
  for (const x of rows) {
    const r = ruleOf(x.code)
    if (r && !r.locked && ['block', 'warn', 'off'].includes(x.setting)) out[x.code] = x.setting
  }
  return out
}

export function setRule(lib: Library, siteId: number, code: string, setting: Setting): void {
  const r = ruleOf(code)
  if (!r) throw new Error(`Unknown rule ${code}.`)
  if (r.locked) throw new Error(`${code} is locked: there is no way to publish around it.`)
  if (!['block', 'warn', 'off'].includes(setting)) throw new Error('A rule is Block, Warn or Off.')
  if (setting === r.default) lib.db.prepare('DELETE FROM site_rules WHERE site_id = ? AND code = ?').run(siteId, code)
  else lib.db.prepare('INSERT OR REPLACE INTO site_rules (site_id, code, setting) VALUES (?,?,?)').run(siteId, code, setting)
}

/** Rules changed from their defaults, for the job log ("PUB-020 is Warn"). */
export function relaxed(rules: Rules): { code: string; setting: Setting; default: Setting }[] {
  return RULES.filter((r) => rules[r.code] !== r.default).map((r) => ({ code: r.code, setting: rules[r.code], default: r.default }))
}

/** For the photo-level rules: does this rule hold the photo back? */
export const holdsPhoto = (rules: Rules | undefined, code: string): boolean => !rules || rules[code] === 'block'
