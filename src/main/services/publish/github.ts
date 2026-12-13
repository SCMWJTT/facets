// The GitHub side of a site: reading what the site holds, and (0.6.0) sending deliveries.
// Uses only the REST API with a repository-only key. No Git program, no local copy.
import type { CheckLine, SiteContents } from '@shared/types'
import { plainNetError, type FetchFn } from './net'

export const API = 'https://api.github.com'

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

export class GitHub {
  constructor(
    public repo: string, // owner/name
    public branch: string,
    private token: string,
    private fetchFn: FetchFn
  ) {}

  private async req(method: string, p: string, body?: unknown, accept = 'application/vnd.github+json'): Promise<Response> {
    let res: Response
    try {
      res = await this.fetchFn(`${API}${p}`, {
        method,
        headers: {
          accept,
          authorization: `Bearer ${this.token}`,
          'x-github-api-version': '2022-11-28',
          'user-agent': 'Facets (Cynmark Systems Limited)',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
      })
    } catch (e) {
      throw new GitHubError(plainNetError(e, 'GitHub'), 0)
    }
    return res
  }

  async json<T>(method: string, p: string, body?: unknown): Promise<T> {
    const res = await this.req(method, p, body)
    if (!res.ok) throw new GitHubError(await explain(res), res.status)
    if (res.status === 204) return null as T
    return (await res.json()) as T
  }

  /** 0.10.4: the site's own commit for a publish ("Publish P-0012: …", made by its receiving job), newest first. */
  async siteCommitFor(publishId: string): Promise<{ sha: string; url: string } | null> {
    const r = await this.json<{ sha: string; html_url: string; commit: { message: string } }[]>('GET', `/repos/${this.repo}/commits?sha=${encodeURIComponent(this.branch)}&per_page=30`)
    const c = r.find((x) => x.commit.message.startsWith(`Publish ${publishId}:`) || x.commit.message.startsWith(`Publish ${publishId} `))
    return c ? { sha: c.sha, url: c.html_url } : null
  }

  /** 0.10.4: the checks on a commit (Cloudflare Pages reports its website build here). */
  async checkRuns(sha: string): Promise<{ name: string; status: string; conclusion: string | null; title: string; url: string }[]> {
    const r = await this.json<{ check_runs: { name: string; status: string; conclusion: string | null; output?: { title?: string | null }; details_url?: string; html_url?: string }[] }>('GET', `/repos/${this.repo}/commits/${sha}/check-runs`)
    return r.check_runs.map((c) => ({ name: c.name, status: c.status, conclusion: c.conclusion, title: c.output?.title ?? '', url: c.details_url || c.html_url || '' }))
  }

  /** A file's text from the branch, or null when it does not exist. */
  async readText(file: string): Promise<string | null> {
    const res = await this.req('GET', `/repos/${this.repo}/contents/${encodePath(file)}?ref=${encodeURIComponent(this.branch)}`, undefined, 'application/vnd.github.raw')
    if (res.status === 404) return null
    if (!res.ok) throw new GitHubError(await explain(res), res.status)
    return await res.text()
  }

  async exists(file: string): Promise<boolean> {
    const res = await this.req('GET', `/repos/${this.repo}/contents/${encodePath(file)}?ref=${encodeURIComponent(this.branch)}`)
    if (res.status === 404) return false
    if (!res.ok) throw new GitHubError(await explain(res), res.status)
    return true
  }

  async readJson<T>(file: string): Promise<T | null> {
    const t = await this.readText(file)
    if (t === null) return null
    try {
      return JSON.parse(t) as T
    } catch {
      throw new GitHubError(`${file} on the site is not readable (it is not valid JSON).`, 0)
    }
  }
}

function encodePath(p: string): string {
  return p.split('/').map(encodeURIComponent).join('/')
}

/** GitHub's reply turned into a plain sentence for the owner. */
export async function explain(res: Response): Promise<string> {
  let msg = ''
  try {
    msg = ((await res.json()) as { message?: string }).message ?? ''
  } catch {
    /* no body */
  }
  if (res.status === 401) return 'The access key was refused (it may be mistyped, expired or deleted). Open Settings › Sites and replace it.'
  if (res.status === 403 && /rate limit/i.test(msg)) return 'GitHub says too many requests were made. Wait a few minutes and try again.'
  if (res.status === 403) return 'The access key lacks permission for this. Open Settings › Sites and check the key has Contents and Actions: read and write.'
  if (res.status === 404) return 'Not found on GitHub (or the key cannot see it).'
  return `GitHub answered ${res.status}${msg ? `: ${msg}` : ''}.`
}

interface Ledger {
  site?: string
  latest?: string
  publishedAt?: string
  images?: Record<string, string>
  records?: Record<string, string>
  history?: { id: string; at: string; added?: number; changed?: number; removed?: number; rollbackOf?: unknown }[]
}

/** Test connection: one plain line per check (spec §3.3). Never writes anything a person would see. */
export async function testGitHub(gh: GitHub): Promise<CheckLine[]> {
  const out: CheckLine[] = []
  // 1. Key and repository.
  try {
    const repo = await gh.json<{ full_name: string; private: boolean; default_branch: string }>('GET', `/repos/${gh.repo}`)
    out.push({ ok: true, text: `Key accepted; repository ${repo.full_name} found (${repo.private ? 'private' : 'public'}).` })
  } catch (e) {
    const err = e as GitHubError
    out.push({ ok: false, text: err.status === 404 ? `Repository ${gh.repo} not found, or the key does not include it.` : err.message })
    return out
  }
  // 2. Branch.
  let branchOk = true
  try {
    await gh.json('GET', `/repos/${gh.repo}/git/ref/heads/${encodeURIComponent(gh.branch)}`)
    out.push({ ok: true, text: `Branch ${gh.branch} found.` })
  } catch (e) {
    branchOk = false
    const err = e as GitHubError
    out.push({ ok: false, text: err.status === 404 || err.status === 409 ? `Branch ${gh.branch} not found (an empty repository has no branch yet).` : err.message })
  }
  // 3. Writing files: making an unattached blob proves Contents: write and changes nothing anyone sees.
  try {
    await gh.json('POST', `/repos/${gh.repo}/git/blobs`, { content: 'Facets connection test', encoding: 'utf-8' })
    out.push({ ok: true, text: 'Permission to write files: yes.' })
  } catch (e) {
    const err = e as GitHubError
    out.push({ ok: false, text: err.status === 403 || err.status === 404 ? 'Permission to write files: no. The key needs Contents: read and write. On github.com › Settings › Developer settings › Fine-grained tokens, open this token, add the repository under Repository access, and set Contents to Read and write.' : err.message })
  }
  // 4. Site jobs.
  try {
    await gh.json('GET', `/repos/${gh.repo}/actions/runs?per_page=1`)
    out.push({ ok: true, text: 'Permission to read site jobs: yes. (Running them is checked at the first publish; the key needs Actions: read and write.)' })
  } catch (e) {
    const err = e as GitHubError
    out.push({ ok: false, text: err.status === 403 || err.status === 404 ? 'Permission to read site jobs: no. The key needs Actions: read and write.' : err.message })
  }
  if (!branchOk) return out
  // 5–6. The site's receiving and rollback jobs.
  for (const [file, name] of [
    ['.github/workflows/receive.yml', 'receiving job'],
    ['.github/workflows/rollback.yml', 'rollback job']
  ] as const) {
    try {
      const has = await gh.exists(file)
      out.push(
        has
          ? { ok: true, text: `Site's ${name} found (${file}).` }
          : { ok: null, text: `Site's ${name}: not yet${name === 'receiving job' ? ' (deliveries will wait in incoming/ until the site is built)' : ''}.` }
      )
    } catch (e) {
      out.push({ ok: false, text: (e as Error).message })
    }
  }
  // 7. Last publish.
  try {
    const l = await gh.readJson<Ledger>('content/published.json')
    out.push({ ok: null, text: l?.latest ? `Site's last publish: ${l.latest}${l.publishedAt ? ` on ${fmtDay(l.publishedAt)}` : ''}.` : "Site's last publish: none yet." })
  } catch (e) {
    out.push({ ok: false, text: (e as Error).message })
  }
  return out
}

const fmtDay = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

interface SiteSeries {
  id: string
  label?: string
  title?: string
  members?: string[]
  parts?: { no: number; label?: string; count?: number; members?: string[] }[]
}
interface SiteFacets {
  trees?: { key: string; name: string; order?: number }[]
  nodes?: { id: string; tree: string; parent: string | null; label: string; order?: number; photoCount?: number }[]
}

/** What the site holds now, read from its content folder (spec §0 A6). */
export async function readSiteContents(gh: GitHub): Promise<SiteContents> {
  const empty: SiteContents = { read: true, message: '', latest: null, publishedAt: null, photos: 0, images: 0, series: [], albums: [], history: [] }
  try {
    const [ledger, series, facets, photos] = await Promise.all([
      gh.readJson<Ledger>('content/published.json'),
      gh.readJson<SiteSeries[]>('content/series.json'),
      gh.readJson<SiteFacets>('content/facets.json'),
      gh.readJson<unknown[]>('content/photos.json')
    ])
    const out = { ...empty }
    if (!ledger && !series && !facets && !photos) {
      out.message = 'Nothing has been published to this site yet.'
      return out
    }
    out.latest = ledger?.latest ?? null
    out.publishedAt = ledger?.publishedAt ?? null
    out.images = ledger?.images ? Object.keys(ledger.images).length : 0
    out.photos = Array.isArray(photos) ? photos.length : out.images
    out.history = (ledger?.history ?? []).map((h) => ({ id: h.id, at: h.at, added: h.added ?? 0, changed: h.changed ?? 0, removed: h.removed ?? 0, rollbackOf: h.rollbackOf ?? null }))
    out.series = (series ?? []).map((s) => ({
      id: s.id,
      label: s.label ?? s.id,
      title: s.title ?? '',
      count: s.members?.length ?? 0,
      parts: (s.parts ?? []).map((p) => ({ no: p.no, label: p.label ?? '', count: p.count ?? p.members?.length ?? 0 }))
    }))
    out.albums = albumTree(facets)
    out.message = out.latest ? `Live: ${out.latest}` : 'The site has content but no publish record.'
    return out
  } catch (e) {
    return { ...empty, read: false, message: (e as Error).message }
  }
}

/** Albums by tree, nested in tree order, with photo counts. */
export function albumTree(f: SiteFacets | null): SiteContents['albums'] {
  if (!f?.nodes?.length) return []
  const trees = [...(f.trees ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const known = new Set(trees.map((t) => t.key))
  for (const n of f.nodes) if (!known.has(n.tree)) (trees.push({ key: n.tree, name: n.tree }), known.add(n.tree))
  const kids = new Map<string, typeof f.nodes>()
  for (const n of f.nodes) {
    const k = `${n.tree}|${n.parent ?? ''}`
    kids.set(k, [...(kids.get(k) ?? []), n])
  }
  for (const list of kids.values()) list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label))
  return trees
    .map((t) => {
      const nodes: SiteContents['albums'][number]['nodes'] = []
      const ids = new Set(f.nodes!.filter((n) => n.tree === t.key).map((n) => n.id))
      const walk = (parent: string | null, depth: number): void => {
        for (const n of kids.get(`${t.key}|${parent ?? ''}`) ?? []) {
          nodes.push({ id: n.id, label: n.label, depth, photoCount: n.photoCount ?? 0 })
          walk(n.id, depth + 1)
        }
      }
      walk(null, 0)
      // Nodes whose parent is not published hang at the top.
      for (const n of f.nodes!) if (n.tree === t.key && n.parent && !ids.has(n.parent) && !nodes.some((x) => x.id === n.id)) {
        nodes.push({ id: n.id, label: n.label, depth: 0, photoCount: n.photoCount ?? 0 })
        walk(n.id, 1)
      }
      return { tree: t.key, name: t.name, nodes }
    })
    .filter((t) => t.nodes.length)
}

// ---------------------------------------------------------------- sending (standard 10.2 step 5)

export interface CommitFile {
  path: string // repository path
  content: Buffer
  text: boolean // text files go inline in the tree; binary files become blobs first
}

export interface WorkflowRun {
  id: number
  path: string
  status: string // queued | in_progress | completed
  conclusion: string | null // success | failure | cancelled | …
  html_url: string
  head_sha: string
  created_at: string
}

const TREE_CHUNK = 400

export class Sender {
  constructor(private gh: GitHub) {}

  /** Deliveries still waiting in incoming/ (not yet processed by the site), with their tree ids. */
  async waiting(): Promise<{ name: string; sha: string }[]> {
    try {
      const list = await this.gh.json<{ name: string; type: string; sha: string }[] | { type: string }>('GET', `/repos/${this.gh.repo}/contents/incoming?ref=${encodeURIComponent(this.gh.branch)}`)
      if (!Array.isArray(list)) return []
      return list.filter((x) => x.type === 'dir').map((x) => ({ name: x.name, sha: x.sha }))
    } catch (e) {
      if ((e as GitHubError).status === 404) return []
      throw e
    }
  }

  async filesUnder(treeSha: string, prefix: string): Promise<string[]> {
    const t = await this.gh.json<{ tree: { path: string; type: string }[] }>('GET', `/repos/${this.gh.repo}/git/trees/${treeSha}?recursive=1`)
    return t.tree.filter((x) => x.type === 'blob').map((x) => `${prefix}/${x.path}`)
  }

  /**
   * One commit adding `files` and deleting `deletes`, on top of the branch. If the branch moved meanwhile
   * (someone else pushed), the commit is rebuilt on the new head; three tries.
   */
  async commit(files: CommitFile[], deletes: string[], message: string, progress?: (done: number, total: number) => void): Promise<{ sha: string; url: string }> {
    const repo = this.gh.repo
    // Binary files first: one blob each (reused across retries).
    const blobs = new Map<string, string>()
    const bins = files.filter((f) => !f.text)
    let done = 0
    const total = files.length
    for (const f of bins) {
      const b = await this.gh.json<{ sha: string }>('POST', `/repos/${repo}/git/blobs`, { content: f.content.toString('base64'), encoding: 'base64' })
      blobs.set(f.path, b.sha)
      progress?.(++done, total)
    }
    for (let attempt = 1; ; attempt++) {
      const ref = await this.gh.json<{ object: { sha: string } }>('GET', `/repos/${repo}/git/ref/heads/${encodeURIComponent(this.gh.branch)}`)
      const head = ref.object.sha
      const headCommit = await this.gh.json<{ tree: { sha: string } }>('GET', `/repos/${repo}/git/commits/${head}`)
      let base = headCommit.tree.sha
      type Entry = { path: string; mode: '100644'; type: 'blob'; content?: string; sha?: string | null }
      const entries: Entry[] = [
        ...deletes.map((p) => ({ path: p, mode: '100644' as const, type: 'blob' as const, sha: null })),
        ...files.map((f) => (f.text ? { path: f.path, mode: '100644' as const, type: 'blob' as const, content: f.content.toString('utf8') } : { path: f.path, mode: '100644' as const, type: 'blob' as const, sha: blobs.get(f.path)! }))
      ]
      // The manifest goes in the last part, so it is written last.
      const isManifest = (e: Entry): boolean => /\/manifest\.json$/.test(e.path)
      entries.sort((a, b) => Number(isManifest(a)) - Number(isManifest(b)))
      let sent = done
      for (let i = 0; i < entries.length; i += TREE_CHUNK) {
        const part = entries.slice(i, i + TREE_CHUNK)
        const t = await this.gh.json<{ sha: string }>('POST', `/repos/${repo}/git/trees`, { base_tree: base, tree: part })
        base = t.sha
        sent += part.filter((e) => e.content !== undefined).length
        progress?.(Math.min(total, sent), total)
      }
      const c = await this.gh.json<{ sha: string; html_url: string }>('POST', `/repos/${repo}/git/commits`, { message, tree: base, parents: [head] })
      try {
        await this.gh.json('PATCH', `/repos/${repo}/git/refs/heads/${encodeURIComponent(this.gh.branch)}`, { sha: c.sha, force: false })
        return { sha: c.sha, url: c.html_url }
      } catch (e) {
        const err = e as GitHubError
        if (err.status === 422 && attempt < 3) continue // the branch moved: rebuild on the new head
        throw e
      }
    }
  }

  async runsFor(sha: string): Promise<WorkflowRun[]> {
    const r = await this.gh.json<{ workflow_runs: WorkflowRun[] }>('GET', `/repos/${this.gh.repo}/actions/runs?head_sha=${sha}&per_page=20`)
    return r.workflow_runs
  }

  async latestRuns(workflowFile: string, n = 5): Promise<WorkflowRun[]> {
    try {
      const r = await this.gh.json<{ workflow_runs: WorkflowRun[] }>('GET', `/repos/${this.gh.repo}/actions/workflows/${workflowFile}/runs?per_page=${n}`)
      return r.workflow_runs
    } catch (e) {
      if ((e as GitHubError).status === 404) return []
      throw e
    }
  }

  /** Start the site's rollback job (standard 11): workflow_dispatch with input "to". */
  async dispatchRollback(to: string): Promise<void> {
    await this.gh.json<unknown>('POST', `/repos/${this.gh.repo}/actions/workflows/rollback.yml/dispatches`, { ref: this.gh.branch, inputs: { to } }).catch((e: GitHubError) => {
      if (e.status === 404) throw new GitHubError("The site's rollback job (rollback.yml) was not found.", 404)
      throw e
    })
  }
}
