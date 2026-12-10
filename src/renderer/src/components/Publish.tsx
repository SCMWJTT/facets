// The Publish module (0.6.0): sites on the left, this publish in the middle, history on the right.
// One button publishes: checks, images, upload to R2, one commit to GitHub, then the site's answer.
import { useCallback, useEffect, useState } from 'react'
import { create } from 'zustand'
import { act, bridge, call } from '../api'
import { useStore } from '../store'
import { Icon } from './Icon'
import { Dialog, Splitter, confirm, openMenu } from './ui'
import type { CheckLine } from '@shared/types'
import * as cmd from '../commands'
import { Inspector } from './Inspector'

// ---------------------------------------------------------------- types from the main process (kept loose here)

export interface Progress { siteId: number; publishId: string; step: string; done?: number; total?: number; text: string; finished?: boolean; error?: string; reportUrl?: string }
interface Warning { kind: string; text: string; photos: number[]; pairs?: [number, number | null, string][] }
interface Preview {
  siteId: number
  publishId: string
  previousPublishId: string | null
  ledger: { read: boolean; message: string; latest: string | null; publishedAt: string | null }
  waiting: string[]
  summary: string
  counts: Record<string, number>
  lists: {
    newPhotos: number[]
    changedPhotos: number[]
    removed: { id: string; kind: 'photo' | 'series'; title: string; rowId: number | null }[]
    newSeries: string[]
    changedSeries: string[]
    blocked: { photoId: number; label: string; reason: string }[]
    blockedSeries: { seriesId: number; publicId: string; title: string; reason: string; storyId?: number }[]
    warnings: Warning[]
  }
  audit: { passed: boolean; problems: string[] }
  canPublish: boolean
  stops: string[]
  jobs: Job[]
  general: string[]
}
interface HistoryRow { id: number; publishId: string; createdAt: string; state: string; counts: Record<string, number>; note: string; reportUrl: string | null; error: string | null; rollbackOf: string | null; folder: string | null; commit: string | null }
export interface DeliveryReport {
  folder: string
  ok: boolean
  lines: CheckLine[]
  manifest: { publishId?: string; site?: { name: string } } | null
  files: { path: string; bytes: number }[]
  photos: { id: string; title: string; sizes: { size: number; width: number; height: number; bytes: number; gps: boolean; source: string }[] }[]
}

// ---------------------------------------------------------------- progress (shared with the status bar)

export const usePublishRun = create<{ run: Progress | null; log: Progress[]; listening: boolean }>(() => ({ run: null, log: [], listening: false }))

export function listenPublish(): void {
  if (usePublishRun.getState().listening) return
  usePublishRun.setState({ listening: true })
  bridge.on('publish', (p) => {
    const e = p as Progress
    const s = usePublishRun.getState()
    usePublishRun.setState({ run: e, log: [...s.log.slice(-200), e] })
  })
}

const STEPS: [string, string][] = [
  ['checking', 'Checking'],
  ['images', 'Making images'],
  ['uploading', 'Uploading images'],
  ['sending', 'Sending to GitHub'],
  ['processing', 'Site processing'],
  ['live', 'Live']
]

// ---------------------------------------------------------------- the module

/** 0.10.4: what the Publish Inspector shows: a job or a past publish (with its log and the website build). */
type PubItem = { kind: 'job'; id: number } | { kind: 'publish'; publishId: string }
const usePub = create<{ item: PubItem | null; hist: HistoryRow[]; jobs: Job[]; siteId: number | null; reload: () => void }>(() => ({ item: null, hist: [], jobs: [], siteId: null, reload: () => {} }))
interface WebStatus { state: 'ok' | 'failed' | 'building' | 'unknown'; text: string; url: string | null; commit: string | null }

/** A publish's log, loaded when shown; selectable, with Copy. */
function LogBox({ siteId, publishId, tall }: { siteId: number; publishId: string; tall?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const run = usePublishRun((s) => s.run)
  useEffect(() => { void call<string>('publishLog', siteId, publishId).then(setText).catch(() => setText('')) }, [siteId, publishId, run?.finished, run?.step])
  if (text === null) return <div className="muted">Reading the log…</div>
  if (!text) return <div className="muted" style={{ fontSize: 12 }}>No log for {publishId} (logs are written from Facets 0.10.4 on).</div>
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 12 }}>
        <span className="muted" style={{ fontSize: 11.5 }}>Log of {publishId}</span><span className="grow" />
        <button className="linkbtn" onClick={() => { void navigator.clipboard.writeText(text); useStore.getState().toast('Log copied') }}>Copy</button>
        <button className="linkbtn" onClick={() => void call('openPublishLogs', siteId)}>Open the logs folder</button>
      </div>
      <pre className={'logbox' + (tall ? ' tall' : '')}>{text}</pre>
    </div>
  )
}

/** The website build of a publish (Cloudflare Pages, read on demand). */
function WebBuild({ siteId, publishId }: { siteId: number; publishId: string }) {
  const [w, setW] = useState<WebStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const check = useCallback(async () => {
    setBusy(true)
    try { setW(await call<WebStatus>('publishWebStatus', siteId, publishId)) } catch (e) { setW({ state: 'unknown', text: (e as Error).message, url: null, commit: null }) }
    setBusy(false)
    usePub.getState().reload()
  }, [siteId, publishId])
  useEffect(() => { void check() }, [check])
  const label = { ok: 'Built', failed: 'Build failed', building: 'Building', unknown: 'Not known' }
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <b style={{ fontSize: 12.5 }}>Website build</b>
        {w && <span className={'chip ' + (w.state === 'ok' ? 'live' : w.state === 'failed' ? 'failed' : 'waiting')}>{label[w.state]}</span>}
        <span className="grow" />
        <button className="linkbtn" disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check again'}</button>
      </div>
      {w && <div className={'sel' + (w.state === 'failed' ? ' bad' : ' muted')} style={{ fontSize: 12 }}>{w.text}</div>}
      {w?.url && <button className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => void call('openUrl', w.url)}>Open the build page</button>}
    </div>
  )
}

/** The Publish Inspector: the job or publish picked, its log and the website build. */
function PublishItem() {
  const item = usePub((s) => s.item)
  const jobs = usePub((s) => s.jobs)
  const hist = usePub((s) => s.hist)
  const siteId = usePub((s) => s.siteId)
  if (!item || siteId === null) return <div className="muted sel">Click a job (middle) or a past publish (left) to see its details and its log here. Only three things hold an item back: the site cannot be reached, a photo is Private (or its file is missing), or a photo has no Photo ID. Everything else publishes and is noted in the job's log. Logs are files in the library's exports\sites\&lt;site&gt;\logs folder.</div>
  const job = item.kind === 'job' ? jobs.find((j) => j.id === item.id) : undefined
  const pid = item.kind === 'publish' ? item.publishId : job?.publishId ?? null
  const h = pid ? hist.find((x) => x.publishId === pid) : undefined
  const st = job ? jobStatus(job) : null
  return (
    <div className="col sel" style={{ gap: 10 }}>
      {job && st && (
        <>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}><span className={'chip ' + st.cls}>{st.text}</span><span className="muted">{KIND[job.kind]} · job #{job.id}</span></div>
          <b>{job.label}</b>
          <div className="muted" style={{ fontSize: 12 }}>Queued {new Date(job.created).toLocaleString()}{job.publishId ? ` · taken by ${job.publishId}` : ''}</div>
          {st.why && <div className={st.cls === 'failed' ? 'bad' : ''}>{st.why}</div>}
          {job.notes.length > 0 && <div className="col" style={{ gap: 3, fontSize: 12.5 }}><b style={{ fontSize: 12 }}>Notes</b>{job.notes.map((n, i) => <div key={i}>• {n}</div>)}</div>}
          <div className="row" style={{ gap: 12 }}>
            <button className="linkbtn" onClick={() => openItem(job)}>Open it</button>
            {job.publishRow === null && <button className="linkbtn" onClick={() => void call('dropPublishJob', job.id).then(() => usePub.getState().reload())}>Take off the queue</button>}
          </div>
        </>
      )}
      {h && (
        <>
          <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: job ? 6 : 0 }}><b className="mono">{h.publishId}</b><span className={'chip ' + h.state}>{stateLabel(h.state)}</span><span className="grow" /><span className="muted" style={{ fontSize: 11.5 }}>{new Date(h.createdAt).toLocaleString()}</span></div>
          {h.note && <div>{h.note}</div>}
          {!h.rollbackOf && <div className="muted" style={{ fontSize: 12 }}>{h.counts.added ?? 0} new, {h.counts.changed ?? 0} changed, {h.counts.removed ?? 0} removed · {h.counts.photos ?? 0} photos, {h.counts.series ?? 0} Collections</div>}
          {h.error && <div className="bad">{h.error}</div>}
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            {h.reportUrl && <button className="linkbtn" onClick={() => void call('openUrl', h.reportUrl)}>Site's receiving report</button>}
            {h.folder && <button className="linkbtn" onClick={() => void call('openFolder', h.folder)}>Delivery folder</button>}
          </div>
          {(h.state === 'live' || h.state === 'processing') && <WebBuild key={h.publishId} siteId={siteId} publishId={h.publishId} />}
          <LogBox siteId={siteId} publishId={h.publishId} tall />
        </>
      )}
    </div>
  )
}
const openItem = (j: Job): void => { const st = useStore.getState(); st.set({ workspace: 'series', seriesTarget: j.seriesId, partFocus: j.partId }); st.openInspector('collection') }

export function PublishWorkspace() {
  const sites = useStore((s) => s.sites).filter((x) => !x.retired)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const focus = useStore((s) => s.publishFocus)
  const [cur, setCur] = useState<number | null>(focus?.siteId ?? sites[0]?.id ?? null)
  useEffect(() => { if (focus) setCur(focus.siteId) }, [focus])
  const site = sites.find((x) => x.id === cur) ?? sites[0] ?? null
  useEffect(() => listenPublish(), [])

  if (!sites.length)
    return (
      <div className="main"><div className="grow pub-empty">
        <Icon name="globe" size={38} />
        <h2>No website yet</h2>
        <p>Add your site once in Settings › Sites (address, GitHub repository, image store and keys). Then tick Collection and photos for it, and publish from here.</p>
        <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <button className="btn primary" onClick={() => cmd.openSites()}>Add a website…</button>
          <button className="btn" onClick={() => useStore.getState().openDialog('siteGuide')}>How to set up a website</button>
        </div>
      </div></div>
    )

  return (
    <div className="main series-mod pub-mod">
      <div className="panel sm-list" style={{ width: Math.min(ui.seriesListW, 300) }}>
        <div className="sm-bar"><b style={{ fontSize: 13 }}>Websites</b><span className="grow" /><button className="btn small" onClick={() => cmd.openSites()}><Icon name="settings" size={13} />Settings…</button></div>
        <div className="sm-scroll">
          {sites.map((x) => <SiteCard key={x.id} id={x.id} on={site?.id === x.id} onClick={() => setCur(x.id)} />)}
          <div className="pub-tools">
            <button className="linkbtn" onClick={() => void runCheck()}><Icon name="check" size={13} /> Check a delivery…</button>
            <button className="linkbtn" onClick={() => useStore.getState().openDialog('siteGuide')}><Icon name="info" size={13} /> Setting up a website</button>
          </div>
          {site && <History siteId={site.id} />}
        </div>
      </div>
      <Splitter side="l" onDrag={(dx) => setUi({ seriesListW: Math.max(220, Math.min(420, useStore.getState().ui.seriesListW + dx)) })} />
      {site && <ThisPublish key={site.id} siteId={site.id} />}
      <Splitter side="l" onDrag={(dx) => setUi({ inspWidth: Math.max(290, Math.min(700, useStore.getState().ui.inspWidth - dx)) })} />
      <div className="panel insp" style={{ width: Math.min(ui.inspWidth, 520) }}><Inspector custom={{ publishItem: <PublishItem /> }} /></div>
    </div>
  )
}

function SiteCard({ id, on, onClick }: { id: number; on: boolean; onClick: () => void }) {
  const site = useStore((s) => s.sites.find((x) => x.id === id))!
  const [last, setLast] = useState<HistoryRow | null>(null)
  const run = usePublishRun((s) => s.run)
  useEffect(() => { void call<HistoryRow[]>('publishHistory', id).then((h) => setLast(h.find((x) => !x.rollbackOf) ?? null)).catch(() => {}) }, [id, run?.finished])
  const light = !site.keys.github ? 'off' : last?.state === 'live' ? 'ok' : last?.state === 'failed' ? 'bad' : last ? 'wait' : 'off'
  return (
    <button className={'pub-site' + (on ? ' on' : '')} onClick={onClick}>
      <span className={'light ' + light} />
      <span className="grow">
        <b>{site.name}</b>
        <span className="muted mono">{site.config.url.replace(/^https?:\/\//, '') || 'no address yet'}</span>
        <span className="muted">{last ? `${last.publishId} · ${stateLabel(last.state)} · ${new Date(last.createdAt).toLocaleDateString()}` : 'Not published yet'}</span>
      </span>
    </button>
  )
}

const stateLabel = (s: string): string =>
  ({ live: 'Live', failed: 'Failed', waiting: 'Waiting in incoming/', processing: 'Sent, site processing', sending: 'Sending', uploading: 'Uploading', building: 'Building', by_hand: 'Saved to folder', rollback: 'Rolling back', rolled_back: 'Rolled back' } as Record<string, string>)[s] ?? s

interface Job {
  id: number; siteId: number; seriesId: number; partId: number | null; kind: 'story' | 'feature' | 'collection' | 'remove'; label: string; created: string
  publishRow: number | null; publishId: string | null; publishState: string | null; publishedAt: string | null; error: string | null; notes: string[]; held: string; ready: string
}

/** 0.10.3: one plain status per job. */
function jobStatus(j: Job): { text: string; cls: string; why: string } {
  if (j.publishRow === null) {
    if (j.ready) return { text: 'Held', cls: 'failed', why: j.ready }
    if (j.held.startsWith('The last publish stopped')) return { text: 'Failed', cls: 'failed', why: `${j.held} It goes again at the next publish.` }
    return { text: 'Waiting', cls: 'waiting', why: 'Goes at the next publish.' }
  }
  if (j.publishState === 'failed') return { text: 'Failed', cls: 'failed', why: `${j.error ?? 'The publish failed.'} It goes again at the next publish.` }
  if (j.publishState === 'live' && j.error) return { text: 'Site build failed', cls: 'failed', why: j.error }
  if (j.publishState === 'live' || j.publishState === 'by_hand') return j.notes.length ? { text: 'Published with notes', cls: 'notes', why: '' } : { text: 'Published', cls: 'live', why: '' }
  return { text: stateLabel(j.publishState ?? ''), cls: 'waiting', why: '' }
}
const KIND: Record<Job['kind'], string> = { story: 'Story', feature: 'Feature', collection: 'Collection', remove: 'Remove from site' }

function ThisPublish({ siteId }: { siteId: number }) {
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const [pv, setPv] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [more, setMore] = useState(false)
  const [other, setOther] = useState(false)
  const [note, setNote] = useState('')
  const run = usePublishRun((s) => s.run)
  const mine = run && run.siteId === siteId ? run : null
  const running = !!mine && !mine.finished

  const load = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const h = await call<HistoryRow[]>('refreshPublishes', siteId) // first: it may record a failed website build
      const p = await call<Preview>('previewPublish', siteId)
      setPv(p)
      usePub.setState({ hist: h, jobs: p.jobs, siteId })
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }, [siteId])
  useEffect(() => { void load() }, [load])
  useEffect(() => { usePub.setState({ reload: () => void load(), item: null, siteId }) }, [load, siteId])
  useEffect(() => { if (mine?.finished) void load() }, [mine?.finished, load])

  const publish = async (): Promise<void> => {
    if (!pv) return
    const removing = pv.counts.removedPhotos + pv.counts.removedSeries
    if (removing && site.config.askBeforeRemoving) {
      const names = pv.lists.removed.slice(0, 8).map((r) => `${r.id}${r.title ? ` (${r.title})` : ''}`).join(', ')
      if (!(await confirm(`Remove ${removing} item${removing > 1 ? 's' : ''} from ${site.name}?`, `${names}${pv.lists.removed.length > 8 ? '…' : ''}. They get a redirect to their Collection or Album.`, 'Publish and remove'))) return
    }
    usePublishRun.setState({ run: { siteId, publishId: pv.publishId, step: 'checking', text: 'Starting…' } })
    await call('publishSite', siteId, note)
    setNote('')
  }
  const saveFolder = async (): Promise<void> => {
    const r = await call<{ message: string } | null>('saveDeliveryToFolder', siteId, note).catch((e) => { setErr((e as Error).message); return null })
    if (r) useStore.getState().toast(r.message)
    void load()
  }
  const drop = async (j: Job): Promise<void> => { await call('dropPublishJob', j.id); void load() }
  const toggle = (id: number): void => {
    usePub.setState({ item: { kind: 'job', id } })
    useStore.getState().openInspector('publishItem')
    setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  const jobs = pv?.jobs ?? []
  const waiting = jobs.filter((j) => j.publishRow === null || j.publishState === 'failed')
  const done = jobs.filter((j) => !waiting.includes(j))
  const shown = [...waiting, ...(more ? done : done.slice(0, 12))]
  const goes = waiting.filter((j) => !j.ready).length
  const otherNotes = pv ? [...pv.general, ...pv.lists.blocked.map((b) => `${b.label}: ${b.reason} (this photo stays off the site)`)] : []

  return (
    <div className="panel sm-editor pub-mid">
      <div className="sm-bar">
        <Icon name="send" size={16} />
        <b style={{ fontSize: 14 }}>Publish to {site.name}</b>
        {pv && <span className="muted mono" style={{ fontSize: 12 }}>next: {pv.publishId}</span>}
        <span className="grow" />
        <button className="btn small" disabled={busy || running} onClick={() => void load()}><Icon name="reset" size={13} />{busy ? 'Checking…' : 'Check again'}</button>
      </div>
      <div className="sm-scroll pad">
        {err && <div className="pub-stop"><Icon name="x" size={14} />{err}</div>}
        {!pv && !err && <div className="muted" style={{ padding: 20 }}>Reading the site and checking…</div>}
        {pv && (
          <>
            {pv.stops.map((s, i) => <div key={i} className="pub-stop"><Icon name="x" size={14} />{s}</div>)}
            {(running || (mine && mine.finished)) && <Steps p={mine!} store={site.config.imageStore} />}

            <div className="label" style={{ marginTop: 4 }}>Jobs {waiting.length ? `· ${goes} of ${waiting.length} waiting go at the next publish` : '· none waiting'}</div>
            <div className="job-list">
              {!jobs.length && <div className="muted" style={{ padding: 8 }}>No jobs yet. Tick "Publish this Story" on a Story (or tick a Collection for this site) and it appears here.</div>}
              {shown.map((j) => {
                const st = jobStatus(j)
                const isOpen = open.has(j.id)
                const has = j.notes.length > 0 || !!st.why
                return (
                  <div key={j.id} className={'job ' + st.cls}>
                    <div className="job-line" onClick={() => toggle(j.id)}>
                      <span className={'chip ' + st.cls}>{st.text}</span>
                      <span className="muted job-kind">{KIND[j.kind]}</span>
                      <span className="grow job-label">{j.label}</span>
                      <span className="muted job-when">{j.publishId ? `${j.publishId} · ` : ''}{new Date(j.publishedAt ?? j.created).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                      <Icon name={isOpen ? 'down' : 'right'} size={12} />
                    </div>
                    {isOpen && (
                      <div className="job-log">
                        {st.why && <div className={st.cls === 'failed' ? 'bad' : ''}>{st.why}</div>}
                        {j.notes.map((n, i) => <div key={i}>• {n}</div>)}
                        {!has && <div className="muted">Nothing to note.</div>}
                        {j.publishId && <LogBox siteId={siteId} publishId={j.publishId} />}
                        <div className="row" style={{ gap: 12 }}>
                          <button className="linkbtn" onClick={() => openItem(j)}>Open it</button>
                          {j.publishRow === null && <button className="linkbtn" onClick={() => void drop(j)}>Take off the queue</button>}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
              {done.length > 12 && <button className="linkbtn" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show ${done.length - 12} earlier jobs`}</button>}
            </div>

            <div className="pub-summary" style={{ marginTop: 12 }}>Also in this publish: {pv.summary}</div>
            <div className="muted" style={{ fontSize: 12 }}>
              Every publish sends the site's full list, so the site always matches Facets; only new or changed images are uploaded.
              {pv.waiting.length ? ` Waiting in incoming/: ${pv.waiting.join(', ')} (replaced by this publish).` : ''}
            </div>
            {otherNotes.length > 0 && (
              <>
                <button className="linkbtn" style={{ marginTop: 4 }} onClick={() => setOther(!other)}>{other ? 'Hide' : 'Show'} {otherNotes.length} other note{otherNotes.length === 1 ? '' : 's'}</button>
                {other && <div className="job-log">{otherNotes.map((n, i) => <div key={i}>• {n}</div>)}</div>}
              </>
            )}

            <div className="label" style={{ marginTop: 12 }}>Note for this publish (optional)</div>
            <input className="field" value={note} placeholder="For example: Mot Mot, first version" onChange={(e) => setNote(e.target.value)} />
            <div className="row" style={{ marginTop: 12, gap: 8, alignItems: 'center' }}>
              <button className="btn primary big" disabled={!pv.canPublish || running || busy} onClick={() => void publish()}><Icon name="send" size={14} />Publish to {site.name}</button>
              <button className="btn" disabled={running || busy || !pv.audit.passed} onClick={() => void saveFolder()}>Save to folder…</button>
              {running && <button className="btn ghost" onClick={() => void call('stopPublish')}>Stop</button>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Steps({ p, store }: { p: Progress; store: string }) {
  const steps = STEPS.filter(([k]) => k !== 'uploading' || store === 'r2')
  const at = steps.findIndex(([k]) => k === p.step)
  const failed = p.step === 'failed'
  const waiting = p.step === 'waiting'
  return (
    <div className={'pub-steps' + (failed ? ' failed' : '')}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {steps.map(([k, l], i) => {
          const done = p.step === 'live' || (at > i) || (waiting && i < steps.length - 2)
          const now = at === i && !p.finished
          return <span key={k} className={'st' + (done ? ' done' : '') + (now ? ' now' : '')}>{done ? <Icon name="check" size={12} stroke={2.4} /> : null}{l}{now && p.total ? ` (${p.done} of ${p.total})` : ''}{i < steps.length - 1 && <span className="sep">›</span>}</span>
        })}
      </div>
      {p.total ? <div className="bar"><i style={{ width: `${(100 * (p.done ?? 0)) / p.total}%` }} /></div> : null}
      <div className={'msg' + (failed ? ' bad' : p.step === 'live' ? ' ok' : '')}>{p.text}{p.reportUrl && <> · <button className="linkbtn" onClick={() => void call('openUrl', p.reportUrl)}>Site's report</button></>}</div>
    </div>
  )
}

function History({ siteId }: { siteId: number }) {
  const rows = usePub((s) => s.hist)
  const reload = usePub((s) => s.reload)
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const focus = useStore((s) => s.publishFocus)
  const rollback = async (to: string): Promise<void> => {
    let undoes: string[] = []
    try { undoes = (await call<{ undoes: string[] }>('rollbackPreview', siteId, to)).undoes } catch { /* shown below */ }
    if (!undoes.length) { useStore.getState().toast(`${to} is already the site's latest publish.`); return }
    if (!(await confirm(`Roll ${site.name} back to ${to}?`, `This undoes ${undoes.join(', ')} on the site. The site makes a new publish that restores its content exactly as it was at ${to}; images stay in the store. Nothing changes in Facets: undone items show as new or changed at the next publish.`, 'Roll back'))) return
    try { useStore.getState().toast(await call<string>('rollbackSite', siteId, to)) } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
    reload()
  }
  return (
    <>
      <div className="pub-hist">
        <div className="sm-bar"><b style={{ fontSize: 13 }}>Past publishes</b><span className="grow" />{site.config.url && <button className="btn small" onClick={() => void call('openUrl', site.config.url)}><Icon name="globe" size={13} />Open site</button>}</div>
        <div className="sm-scroll">
          {!rows.length && <div className="muted" style={{ padding: 10, fontSize: 12.5 }}>No publishes yet.</div>}
          {rows.map((h) => (
            <div key={h.id} className={'hrow ' + h.state + (focus?.siteId === siteId && focus.publishId === h.publishId ? ' focus' : '')}
              ref={(el) => { if (el && focus?.siteId === siteId && focus.publishId === h.publishId) el.scrollIntoView({ block: 'center' }) }}
              onClick={() => { if (focus) useStore.getState().set({ publishFocus: null }); usePub.setState({ item: { kind: 'publish', publishId: h.publishId } }); useStore.getState().openInspector('publishItem') }}
              onContextMenu={(e) => openMenu(e, [
              { head: h.publishId },
              ...(h.folder ? [{ label: 'Check this delivery', icon: 'check', onClick: () => void runCheck(h.folder!) }, { label: 'Open its folder', icon: 'folder', onClick: () => void call('openFolder', h.folder) }] : []),
              ...(h.reportUrl ? [{ label: "Site's report", icon: 'globe', onClick: () => void call('openUrl', h.reportUrl) }] : []),
              ...(h.state === 'live' ? [{ sep: true } as const, { label: `Roll the site back to ${h.publishId}…`, icon: 'reset', onClick: () => void rollback(h.publishId) }] : [])
            ])}>
              <div className="row" style={{ alignItems: 'center', gap: 6 }}>
                <span className="mono">{h.rollbackOf ? `Rollback to ${h.rollbackOf}` : h.publishId}</span>
                <span className={'chip ' + h.state}>{stateLabel(h.state)}</span>
                <span className="grow" />
                <span className="muted" style={{ fontSize: 11 }}>{new Date(h.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              {!h.rollbackOf && <div className="muted" style={{ fontSize: 11.5 }}>{h.counts.added ?? 0} new, {h.counts.changed ?? 0} changed, {h.counts.removed ?? 0} removed · {h.counts.photos ?? 0} photos, {h.counts.series ?? 0} Collection</div>}
              {h.note && <div style={{ fontSize: 12 }}>{h.note}</div>}
              {h.error && <div className="bad" style={{ fontSize: 12 }}>{h.error}</div>}
              <HistJobs row={h.id} />
              <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                {h.folder && <button className="linkbtn" onClick={() => void runCheck(h.folder!)}>Check</button>}
                {h.reportUrl && <button className="linkbtn" onClick={() => void call('openUrl', h.reportUrl)}>Report</button>}
                {h.state === 'live' && h !== rows.find((x) => x.state === 'live') && <button className="linkbtn" onClick={() => void rollback(h.publishId)}>Roll the site back to here</button>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/** 0.10.4: the jobs a past publish took. */
function HistJobs({ row }: { row: number }) {
  const jobs = usePub((s) => s.jobs).filter((j) => j.publishRow === row)
  if (!jobs.length) return null
  return (
    <div className="hist-jobs">
      {jobs.map((j) => {
        const st = jobStatus(j)
        return <div key={j.id} className="hist-job" onClick={(e) => { e.stopPropagation(); usePub.setState({ item: { kind: 'job', id: j.id } }); useStore.getState().openInspector('publishItem') }}><span className={'dot ' + st.cls} />{KIND[j.kind]}: {j.label}{j.notes.length ? <span className="muted"> · {j.notes.length} note{j.notes.length === 1 ? '' : 's'}</span> : null}</div>
      })}
    </div>
  )
}

async function removeNow(siteId: number, ids: string[]): Promise<void> {
  if (!(await confirm(`Delete the images of ${ids.join(', ')} from the image store now?`, 'For urgent privacy cases. The site still lists the photo until the next publish (which removes it); a rollback to an earlier publish will show a broken image.', 'Delete images', true))) return
  try {
    const r = await call<{ message: string }>('removeImagesNow', siteId, ids)
    useStore.getState().toast(r.message)
  } catch (e) {
    useStore.getState().toast((e as Error).message, 'error')
  }
}

// ---------------------------------------------------------------- Check a delivery

export async function runCheck(folder?: string): Promise<void> {
  try {
    useStore.getState().toast('Checking the delivery…')
    const r = await call<DeliveryReport | null>('checkDelivery', folder)
    if (r) useStore.getState().openDialog('deliveryCheck', { report: r })
  } catch (e) {
    useStore.getState().toast((e as Error).message, 'error')
  }
}

export function DeliveryCheckDialog({ close, report }: { close: () => void; report: DeliveryReport }) {
  const kb = (n: number): string => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`)
  return (
    <Dialog title={`Check a delivery${report.manifest?.publishId ? `: ${report.manifest.publishId}` : ''}`} wide onClose={close}
      foot={<><span className="left muted mono" style={{ fontSize: 11.5 }}>{report.folder}</span><button className="btn" onClick={() => void call('openFolder', report.folder)}>Open folder</button><button className="btn primary" onClick={close}>Done</button></>}>
      <div className={'pub-verdict ' + (report.ok ? 'ok' : 'bad')}><Icon name={report.ok ? 'check' : 'x'} size={16} stroke={2.4} />{report.ok ? 'This delivery is right.' : 'This delivery has problems (below).'}</div>
      <div style={{ marginBottom: 10 }}>
        {report.lines.map((l, i) => (
          <div key={i} className={'checkline ' + (l.ok === true ? 'ok' : l.ok === false ? 'bad' : 'note')}><Icon name={l.ok === true ? 'check' : l.ok === false ? 'x' : 'info'} size={13} stroke={2} /><span>{l.text}</span></div>
        ))}
      </div>
      {report.photos.length > 0 && (
        <>
          <div className="label">Images</div>
          <table className="pub-table">
            <thead><tr><th>Photo</th><th>Title</th>{report.photos[0].sizes.map((s) => <th key={s.size}>{s.size} px</th>)}<th>GPS inside</th></tr></thead>
            <tbody>
              {report.photos.map((p) => (
                <tr key={p.id}><td className="mono">{p.id}</td><td>{p.title}</td>
                  {p.sizes.map((s) => <td key={s.size} className="mono">{s.width}×{s.height} · {kb(s.bytes)}</td>)}
                  <td className={p.sizes.some((s) => s.gps) ? 'bad' : 'ok'}>{p.sizes.some((s) => s.gps) ? 'Yes' : 'No'}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <details style={{ marginTop: 10 }}>
        <summary className="label" style={{ cursor: 'pointer' }}>Files ({report.files.length})</summary>
        <div className="site-tree mono" style={{ fontSize: 11.5 }}>{report.files.map((f) => <div key={f.path}>{f.path} <span className="muted">· {kb(f.bytes)}</span></div>)}</div>
      </details>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Feature tags


/** Status bar strip while a publish runs (the owner may leave the module). */
export function PublishStrip() {
  const run = usePublishRun((s) => s.run)
  useEffect(() => listenPublish(), [])
  if (!run || run.finished) return null
  return (
    <span className="task" onClick={() => useStore.getState().set({ workspace: 'publish' })} style={{ cursor: 'pointer' }}>
      Publishing {run.publishId}: {run.text}
      {run.total ? <span className="bar"><i style={{ width: `${(100 * (run.done ?? 0)) / run.total}%` }} /></span> : null}
    </span>
  )
}
