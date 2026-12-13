// The Publish module (0.11, docs/Facets_0.11_Publishing_Spec.md §7). Anything you want on or off a site is an order in its
// queue; Publish sends the Ready orders as one numbered job. Three parts as every module:
//   Left: the site (when there is more than one) and two tabs, Queue (with counts) and Jobs (newest first);
//   Middle: the queue (one row per order, the Publish button at the bottom) or the jobs (one row per job);
//   Right (Inspector › Details): the order picked (its changes, its checks with Go to, Cancel) or the job (result, next
//   step, each order, links, the full log).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { jobLine, runLine } from '@shared/joblines'
import { create } from 'zustand'
import { act, bridge, call } from '../api'
import { useStore } from '../store'
import { Icon } from './Icon'
import { Dialog, Splitter, confirm, openMenu } from './ui'
import type { CheckLine } from '@shared/types'
import * as cmd from '../commands'
import { Inspector } from './Inspector'

// ---------------------------------------------------------------- types from the main process

export interface Progress { siteId: number; publishId: string; step: string; done?: number; total?: number; text: string; finished?: boolean; error?: string; reportUrl?: string; code?: string; result?: string; jobNo?: number }
type Target = cmd.PublishTarget
interface Check { code: string; level: 'block' | 'warn' | 'held'; text: string; target?: Target; fix?: { label: string; storyId: number; siteId: number } }
interface Order {
  id: number; siteId: number; kind: 'story' | 'feature' | 'collection' | 'photo' | 'album' | 'io'; action: 'publish' | 'update' | 'remove'; itemKey: string
  seriesId: number | null; partId: number | null; photoId: number | null; nodeId: number | null; label: string; source: string
  changes: string[]; affects: string[]; photos: number; status: 'ready' | 'warn' | 'blocked' | 'review' | 'cancelled' | 'sent'; checks: Check[]
  urgent: boolean; created: string; updated: string; jobId: number | null; result: string; resultCode: string; jobNo: number | null; publishId: string | null
}
interface Preview {
  siteId: number; publishId: string; jobNo: number
  ledger: { read: boolean; message: string; latest: string | null; publishedAt: string | null }
  waiting: string[]; summary: string; counts: Record<string, number>
  audit: { passed: boolean; problems: string[] }
  canPublish: boolean; stops: { code: string; text: string }[]; orders: Order[]; relaxed: string[]
}
interface HistoryRow {
  id: number; publishId: string; jobNo: number | null; createdAt: string; state: string; result: string | null; resultCode: string | null; resultLabel: string
  counts: Record<string, number>; note: string; reportUrl: string | null; buildUrl: string | null; error: string | null; rollbackOf: string | null; folder: string | null; commit: string | null; hasLog: boolean; orders: number
  finishedAt: string | null
}
/** 0.13: the job's one-line status; the running job reads its live progress. */
function lineOf(h: HistoryRow, run: Progress | null): string {
  if (run && !run.finished && run.publishId === h.publishId) return runLine(run)
  return jobLine(h)
}
interface WebStatus { state: 'ok' | 'failed' | 'building' | 'unknown'; text: string; url: string | null; commit: string | null }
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
  bridge.on('orders', (p) => {
    const e = p as { siteId: number; ready: number; blocked: number; review: number; urgent: number }
    useQueueCounts.setState((s) => ({ bySite: { ...s.bySite, [e.siteId]: e } }))
    usePub.getState().quiet()
  })
}

/** Ready orders per site (the Publish tab and the status bar show them). */
export const useQueueCounts = create<{ bySite: Record<number, { ready: number; blocked: number; review: number; urgent: number }> }>(() => ({ bySite: {} }))


// ---------------------------------------------------------------- the module's state

type PubItem = { kind: 'order'; id: number } | { kind: 'job'; id: number }
const usePub = create<{
  siteId: number | null; tab: 'queue' | 'jobs'; item: PubItem | null
  pv: Preview | null; orders: Order[]; hist: HistoryRow[]; busy: boolean; err: string | null
  reload: () => void; quiet: () => void
}>(() => ({ siteId: null, tab: 'queue', item: null, pv: null, orders: [], hist: [], busy: false, err: null, reload: () => {}, quiet: () => {} }))

const pick = (item: PubItem): void => { usePub.setState({ item }); useStore.getState().openInspector('publishItem') }

const ACTION: Record<Order['action'], string> = { publish: 'Publish', update: 'Update', remove: 'Remove' }
const KIND: Record<Order['kind'], string> = { story: 'Story', feature: 'Feature Story', collection: 'Collection', photo: 'Photo', album: 'Album', io: 'Image Object' }
const SOURCE: Record<string, string> = { 'story sites': 'Story tab', 'image object sites': 'Image Objects', story: 'Story tab', collection: 'Collection tab', editorial: 'Editorial', library: 'Library', hierarchies: 'Hierarchies', auto: 'Edit to live content', 'image objects': 'Image Objects' }
const STATUS: Record<string, { text: string; cls: string }> = {
  ready: { text: 'Ready', cls: 'live' },
  warn: { text: 'Ready with warnings', cls: 'notes' },
  blocked: { text: 'Blocked', cls: 'failed' },
  review: { text: 'Needs review', cls: 'waiting' },
  sent: { text: 'Sent', cls: 'live' },
  cancelled: { text: 'Cancelled', cls: '' }
}
const RESULT_CLS: Record<string, string> = { live: 'live', received: 'waiting', build_failed: 'failed', refused: 'failed', failed: 'failed', waiting: 'waiting', saved: 'live', running: 'waiting' }
const jno = (n: number | null): string => (n ? `J-${String(n).padStart(4, '0')}` : '—')
const when = (iso: string): string => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** What to do next, after a job (shown first in its Details). */
function nextStep(h: HistoryRow): string {
  switch (h.result) {
    case 'live': return 'Nothing to do: the site shows this job.'
    case 'received': return 'The site has it, but Facets could not confirm the website build. Press Check again below; if it keeps saying this, give the GitHub key read access to Checks (Settings › Sites › Test connection explains how).'
    case 'build_failed': return 'Open the build page to see why; the live site still shows the previous version. Fix it (or ask for the site to be fixed) and publish again: the next job sends everything that is on the site.'
    case 'refused': return "Read the site's receiving report; the orders are back in the queue. Fix what it says and publish again."
    case 'failed': return 'Nothing was sent; the orders are back in the queue with the reason. Fix it and publish again.'
    case 'waiting': return 'The site has no receiving job yet, so the delivery waits in its incoming folder.'
    case 'saved': return 'Push the folder with GitHub Desktop into the site\'s incoming folder.'
    default: return h.rollbackOf ? 'The site is rolling back; Facets reads its version again before the next job.' : 'Still running, or not finished when Facets last looked. Check again later.'
  }
}

// ---------------------------------------------------------------- the module

export function PublishWorkspace() {
  const sites = useStore((s) => s.sites).filter((x) => !x.retired)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const focus = useStore((s) => s.publishFocus)
  const [cur, setCur] = useState<number | null>(focus?.siteId ?? sites[0]?.id ?? null)
  useEffect(() => { if (focus) { setCur(focus.siteId); usePub.setState({ tab: 'jobs' }) } }, [focus])
  const site = sites.find((x) => x.id === cur) ?? sites[0] ?? null
  useEffect(() => listenPublish(), [])
  // 0.14: "Where is it" › Go to the order / Go to the job.
  useEffect(() => {
    const on = (e: Event): void => {
      const d = (e as CustomEvent<{ siteId: number; orderId: number | null; jobId: number | null }>).detail
      setCur(d.siteId)
      setTimeout(() => {
        if (d.orderId !== null) { usePub.setState({ tab: 'queue' }); pick({ kind: 'order', id: d.orderId }) }
        else if (d.jobId !== null) { usePub.setState({ tab: 'jobs' }); pick({ kind: 'job', id: d.jobId }) }
      }, 600)
    }
    window.addEventListener('facets:publish-goto', on)
    return () => window.removeEventListener('facets:publish-goto', on)
  }, [])

  if (!sites.length)
    return (
      <div className="main"><div className="grow pub-empty">
        <Icon name="globe" size={38} />
        <h2>No website yet</h2>
        <p>Add your site once in Settings › Sites (address, GitHub repository, image store and keys). Then tick Collections and Stories for it; what you tick becomes orders in its queue here.</p>
        <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <button className="btn primary" onClick={() => cmd.openSites()}>Add a website…</button>
          <button className="btn" onClick={() => useStore.getState().openDialog('siteGuide')}>How to set up a website</button>
        </div>
      </div></div>
    )

  return (
    <div className="main series-mod pub-mod">
      <div className="panel sm-list" style={{ width: Math.min(ui.seriesListW, 280) }}>
        {site && <Left key={site.id} siteId={site.id} sites={sites.map((x) => ({ id: x.id, name: x.name }))} onSite={setCur} />}
      </div>
      <Splitter side="l" onDrag={(dx) => setUi({ seriesListW: Math.max(220, Math.min(420, useStore.getState().ui.seriesListW + dx)) })} />
      {site && <Middle key={site.id} siteId={site.id} />}
      <Splitter side="l" onDrag={(dx) => setUi({ inspWidth: Math.max(290, Math.min(700, useStore.getState().ui.inspWidth - dx)) })} />
      <div className="panel insp" style={{ width: Math.min(ui.inspWidth, 560) }}><Inspector custom={{ publishItem: <Details /> }} /></div>
    </div>
  )
}

/** Left: the site (only when there are several), the Queue and Jobs tabs with their counts, and the tools. */
function Left({ siteId, sites, onSite }: { siteId: number; sites: { id: number; name: string }[]; onSite: (id: number) => void }) {
  const tab = usePub((s) => s.tab)
  const orders = usePub((s) => s.orders)
  const hist = usePub((s) => s.hist)
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const n = (st: string): number => orders.filter((o) => o.status === st).length
  const last = hist.find((h) => !h.rollbackOf)
  return (
    <>
      <div className="sm-bar"><b style={{ fontSize: 13 }}>{sites.length > 1 ? 'Websites' : site.name}</b><span className="grow" />
        {site.config.url && <button className="btn small" title="Open the site" onClick={() => void call('openUrl', site.config.url)}><Icon name="globe" size={13} /></button>}
        <button className="btn small" onClick={() => cmd.openSites()}><Icon name="settings" size={13} />Settings…</button></div>
      <div className="sm-scroll">
        {sites.length > 1 && (
          <div className="pub-sitepick">
            {sites.map((x) => <button key={x.id} className={x.id === siteId ? 'on' : ''} onClick={() => onSite(x.id)}><Icon name="globe" size={13} />{x.name}</button>)}
          </div>
        )}
        <button className={'pub-ltab' + (tab === 'queue' ? ' on' : '')} onClick={() => usePub.setState({ tab: 'queue', item: null })}>
          <b>Queue</b>
          <span className="pub-counts">
            <span className="c live">{n('ready')} Ready</span>
            {n('warn') > 0 && <span className="c notes">{n('warn')} with warnings</span>}
            {n('blocked') > 0 && <span className="c failed">{n('blocked')} Blocked</span>}
            {n('review') > 0 && <span className="c waiting">{n('review')} Needs review</span>}
            {orders.some((o) => o.urgent) && <span className="c failed">Urgent</span>}
          </span>
        </button>
        <button className={'pub-ltab' + (tab === 'jobs' ? ' on' : '')} onClick={() => usePub.setState({ tab: 'jobs', item: null })}>
          <b>Jobs</b>
          <span className="pub-counts">{last ? <span className={'c ' + (RESULT_CLS[last.result ?? ''] ?? '')}>{jno(last.jobNo)} · {last.resultLabel}</span> : <span className="c">None yet</span>}</span>
        </button>
        <div className="pub-tools">
          <button className="linkbtn" onClick={() => void runCheck()}><Icon name="check" size={13} /> Check a delivery…</button>
          <button className="linkbtn" onClick={() => useStore.getState().openDialog('errorCodes')}><Icon name="info" size={13} /> Error codes</button>
          <button className="linkbtn" onClick={() => useStore.getState().openDialog('siteGuide')}><Icon name="info" size={13} /> Setting up a website</button>
        </div>
      </div>
    </>
  )
}

/** Middle: the queue or the jobs; loads and keeps the module's state. */
function Middle({ siteId }: { siteId: number }) {
  const tab = usePub((s) => s.tab)
  const run = usePublishRun((s) => s.run)
  const mine = run && run.siteId === siteId ? run : null

  const load = useCallback(async () => {
    usePub.setState({ busy: true, err: null })
    try {
      const hist = await call<HistoryRow[]>('refreshPublishes', siteId)
      const pv = await call<Preview>('previewPublish', siteId)
      usePub.setState({ pv, orders: pv.orders, hist })
    } catch (e) {
      usePub.setState({ err: (e as Error).message })
      try { usePub.setState({ orders: await call<Order[]>('publishQueue', siteId), hist: await call<HistoryRow[]>('publishHistory', siteId) }) } catch { /* shown above */ }
    }
    usePub.setState({ busy: false })
  }, [siteId])
  /** After edits elsewhere: the queue again, without reading the site. */
  const quiet = useCallback(async () => {
    if (usePublishRun.getState().run?.finished === false) return
    try { usePub.setState({ orders: await call<Order[]>('publishQueue', siteId) }) } catch { /* ignore */ }
  }, [siteId])
  useEffect(() => { usePub.setState({ siteId, item: null, reload: () => void load(), quiet: () => void quiet() }); void load() }, [siteId, load, quiet])
  useEffect(() => { if (mine?.finished) void load() }, [mine?.finished, load])

  return (
    <div className="panel sm-editor pub-mid">
      {mine && <div className="pub-topline"><RunLine p={mine} /></div>}
      {tab === 'queue' ? <QueueView siteId={siteId} /> : <JobsView siteId={siteId} />}
    </div>
  )
}

function RunLine({ p }: { p: Progress }) {
  const failed = p.step === 'failed'
  return (
    <div className={'pub-runline' + (failed ? ' failed' : p.finished ? ' done' : '')}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        {!p.finished && <span className="spin" />}
        {p.jobNo ? <b className="mono">{jno(p.jobNo)}</b> : null}
        <b className="sel">{runLine(p)}</b>
        <span className="grow" />
        {p.reportUrl && <button className="linkbtn" onClick={() => void call('openUrl', p.reportUrl)}>Site's report</button>}
        {p.finished && <button className="linkbtn" title="Hide this line" onClick={() => usePublishRun.setState({ run: null })}><Icon name="x" size={12} /></button>}
      </div>
      {!p.finished ? <div className="bar"><i style={{ width: p.total ? `${(100 * (p.done ?? 0)) / p.total}%` : '100%' }} className={p.total ? '' : 'indef'} /></div> : null}
      {p.finished && p.result !== 'live' && p.text.length > 120 ? <div className="sel muted" style={{ fontSize: 12 }}>{p.text}</div> : null}
    </div>
  )
}

function QueueView({ siteId }: { siteId: number }) {
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const { pv, orders, busy, err, item, hist } = usePub()
  const lastJob = hist.find((h) => !h.rollbackOf)
  const [note, setNote] = useState('')
  const run = usePublishRun((s) => s.run)
  const mine = run && run.siteId === siteId ? run : null
  const running = !!mine && !mine.finished
  const ready = orders.filter((o) => o.status === 'ready' || o.status === 'warn')
  const sorted = useMemo(() => {
    const rank: Record<string, number> = { blocked: 2, review: 1, warn: 0, ready: 0 }
    return [...orders].sort((a, b) => Number(b.urgent) - Number(a.urgent) || (rank[a.status] ?? 0) - (rank[b.status] ?? 0) || a.id - b.id)
  }, [orders])
  const stops = pv?.stops ?? []

  const publish = async (): Promise<void> => {
    const removing = ready.filter((o) => o.action === 'remove')
    if (removing.length && site.config.askBeforeRemoving) {
      if (!(await confirm(`This job removes ${removing.length} item${removing.length > 1 ? 's' : ''} from ${site.name}`, removing.slice(0, 8).map((o) => o.label).join(', ') + (removing.length > 8 ? '…' : '') + '. They get a redirect to their Collection or Album.', `Publish ${ready.length} order${ready.length === 1 ? '' : 's'}`))) return
    }
    usePublishRun.setState({ run: { siteId, publishId: pv?.publishId ?? 'P-…', jobNo: pv?.jobNo, step: 'checking', text: 'Starting…' } })
    await call('publishSite', siteId, note)
    setNote('')
  }
  const saveFolder = async (): Promise<void> => {
    try {
      const r = await call<{ message: string } | null>('saveDeliveryToFolder', siteId, note)
      if (r) useStore.getState().toast(r.message)
    } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
    usePub.getState().reload()
  }

  return (
    <>
      <div className="sm-bar">
        <Icon name="send" size={16} />
        <b style={{ fontSize: 14 }}>Queue for {site.name}</b>
        {pv && <span className="muted mono" style={{ fontSize: 12 }}>next: {jno(pv.jobNo)} · {pv.publishId}</span>}
        <span className="grow" />
        <button className="btn small" disabled={busy || running} onClick={() => usePub.getState().reload()}><Icon name="reset" size={13} />{busy ? 'Checking…' : 'Check again'}</button>
      </div>
      <div className="sm-scroll pad">
        {err && <div className="pub-stop"><Icon name="x" size={14} />{err}</div>}
        {stops.map((s, i) => <div key={i} className="pub-stop"><Icon name="x" size={14} /><span className="sel"><span className="mono">{s.code}</span> {s.text}</span></div>)}
        {pv?.relaxed.length ? <div className="muted sel" style={{ fontSize: 12, margin: '2px 0 6px' }}>Rules changed for this site: {pv.relaxed.join(', ')} (noted in every job).</div> : null}
        <HeldNotices siteId={siteId} siteName={site.name} stamp={orders.map((o) => o.id).join(',')} />
        <table className="pub-orders">
          <thead><tr><th>Action</th><th>Title</th><th>From</th><th>Status</th><th className="num">Photos</th><th /></tr></thead>
          <tbody>
            {sorted.map((o) => {
              const st = STATUS[o.status] ?? { text: o.status, cls: '' }
              const on = item?.kind === 'order' && item.id === o.id
              return (
                <tr key={o.id} className={(on ? 'on ' : '') + (o.urgent ? 'urgent' : '')} onClick={() => pick({ kind: 'order', id: o.id })}
                  onContextMenu={(e) => openMenu(e, [
                    { head: o.label },
                    ...(o.status === 'review' ? [{ label: 'Mark ready', icon: 'check', onClick: () => void markReady(siteId, o.id) }] : []),
                    ...(goToOf(o) ? [{ label: 'Go to it', icon: 'right', onClick: () => cmd.goTo(goToOf(o)!) }] : []),
                    { sep: true },
                    { label: 'Cancel order', icon: 'x', onClick: () => void cancel(siteId, o) }
                  ])}>
                  <td><span className={'act ' + o.action}>{ACTION[o.action]}</span>{o.urgent && <span className="act urgent">Urgent</span>}</td>
                  <td className="ttl"><span className="muted">{KIND[o.kind]}</span> {o.label}{o.result && <div className="bad" style={{ fontSize: 11.5 }}>{o.resultCode && <span className="mono">{o.resultCode} </span>}{o.result}</div>}</td>
                  <td className="muted">{SOURCE[o.source] ?? o.source}</td>
                  <td><span className={'chip ' + st.cls}>{st.text}</span>{o.checks.length > 0 && <span className="muted" style={{ fontSize: 11 }}> {o.checks.length}</span>}</td>
                  <td className="num muted">{o.photos || ''}</td>
                  <td>{o.urgent && o.action === 'remove' && <button className="btn small danger" disabled={running} onClick={(e) => { e.stopPropagation(); void withdraw(siteId, o) }}>Withdraw now</button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!orders.length && !busy && <div className="muted" style={{ padding: '14px 4px', fontSize: 12.5 }}>Nothing waiting. Set a Story or an Image Object to Publish on {site.name} (its Sites, in the Story tab or the Image Object editor), or edit anything that is live: it appears here as an order. Allowing a Collection on {site.name} sends nothing by itself.</div>}
        {pv && ready.length > 0 && <div className="pub-summary">{pv.summary}</div>}
      </div>
      <div className="pub-foot">
        <input className="field" value={note} placeholder="Note for this job (optional), e.g. Mot Mot, first version" onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <button className="btn primary big" disabled={!ready.length || running || busy || stops.length > 0} onClick={() => void publish()}><Icon name="send" size={14} />{ready.length ? `Publish ${ready.length} order${ready.length === 1 ? '' : 's'} to ${site.name}` : `Nothing Ready for ${site.name}`}</button>
          <button className="btn" disabled={!ready.length || running || busy || !(pv?.audit.passed ?? true)} onClick={() => void saveFolder()}>Save to folder…</button>
          {running && <button className="btn ghost" onClick={() => void call('stopPublish')}>Stop</button>}
        </div>
        {lastJob && (
          <button className={'linkbtn pub-lastjob' + (['failed', 'refused', 'build_failed'].includes(lastJob.result ?? '') ? ' bad' : '')} title="Show this job"
            onClick={() => { usePub.setState({ tab: 'jobs' }); pick({ kind: 'job', id: lastJob.id }) }}>
            Last job {jno(lastJob.jobNo)}: {lineOf(lastJob, mine)}
          </button>
        )}
      </div>
    </>
  )
}

async function cancel(siteId: number, o: Order): Promise<void> {
  try { usePub.setState({ orders: await call<Order[]>('cancelPublishOrder', siteId, o.id), item: null }); useStore.getState().toast(`Order cancelled: ${o.label}. It comes back if the item changes again.`) } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
}
async function markReady(siteId: number, id: number): Promise<void> {
  try { usePub.setState({ orders: await call<Order[]>('markOrderReady', siteId, id) }) } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
}
async function withdraw(siteId: number, o: Order): Promise<void> {
  if (!(await confirm(`Withdraw ${o.label} now?`, "Its images are deleted from the image store at once, then a job with only this order removes it from the site's pages. A rollback to an earlier publish would show a broken image.", 'Withdraw now', true))) return
  usePublishRun.setState({ run: { siteId, publishId: 'P-…', step: 'checking', text: 'Withdrawing…' } })
  await call('withdrawNow', siteId, o.id)
}
function goToOf(o: Order): Target | null {
  if (o.kind === 'story' || o.kind === 'feature') return o.seriesId !== null && o.partId !== null ? { kind: 'story', seriesId: o.seriesId, partId: o.partId } : null
  if (o.kind === 'collection') return o.seriesId !== null ? { kind: 'collection', seriesId: o.seriesId } : null
  if (o.kind === 'photo') return o.photoId !== null ? { kind: 'photo', photoId: o.photoId } : null
  if (o.kind === 'album') return o.nodeId !== null ? { kind: 'album', nodeId: o.nodeId } : null
  if (o.kind === 'io') return { kind: 'io', ioId: o.itemKey.slice(3) }
  return null
}

function JobsView({ siteId }: { siteId: number }) {
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const { hist, item, busy } = usePub()
  const run = usePublishRun((s) => s.run)
  const focus = useStore((s) => s.publishFocus)
  useEffect(() => {
    if (!focus || focus.siteId !== siteId) return
    const h = hist.find((x) => x.publishId === focus.publishId)
    if (h) { pick({ kind: 'job', id: h.id }); useStore.getState().set({ publishFocus: null }) }
  }, [focus, hist, siteId])
  return (
    <>
      <div className="sm-bar">
        <Icon name="history" size={16} />
        <b style={{ fontSize: 14 }}>Jobs for {site.name}</b>
        <span className="grow" />
        <button className="btn small" disabled={busy} onClick={() => usePub.getState().reload()}><Icon name="reset" size={13} />{busy ? 'Checking…' : 'Check again'}</button>
      </div>
      <div className="sm-scroll pad">
        <table className="pub-orders jobs">
          <thead><tr><th>Job</th><th>Date</th><th>Status</th><th className="num">Orders</th><th className="num">Photos affected</th><th className="num">Images uploaded</th></tr></thead>
          <tbody>
            {hist.map((h) => (
              <tr key={h.id} className={item?.kind === 'job' && item.id === h.id ? 'on' : ''} onClick={() => pick({ kind: 'job', id: h.id })}
                onContextMenu={(e) => openMenu(e, [
                  { head: `${jno(h.jobNo)} · ${h.publishId}` },
                  ...(h.folder ? [{ label: 'Check this delivery', icon: 'check', onClick: () => void runCheck(h.folder!) }, { label: 'Open its folder', icon: 'folder', onClick: () => void call('openFolder', h.folder) }] : []),
                  ...(h.reportUrl ? [{ label: "Site's receiving report", icon: 'globe', onClick: () => void call('openUrl', h.reportUrl) }] : []),
                  ...(h.state === 'live' && !h.rollbackOf ? [{ sep: true } as const, { label: `Roll the site back to ${h.publishId}…`, icon: 'reset', onClick: () => void rollback(siteId, site.name, h.publishId) }] : [])
                ])}>
                <td className="mono">{h.rollbackOf ? `Rollback to ${h.rollbackOf}` : <>{jno(h.jobNo)} <span className="muted">· {h.publishId}</span></>}</td>
                <td className="muted">{when(h.createdAt)}</td>
                <td><div className="pub-jline"><span className={'dot ' + (RESULT_CLS[h.result ?? ''] ?? '')} /><span className="txt" title={h.error ?? lineOf(h, run)}>{lineOf(h, run)}</span></div></td>
                <td className="num">{h.rollbackOf ? '' : h.orders || (h.jobNo ? 0 : '—')}</td>
                <td className="num">{h.rollbackOf ? '' : h.counts.photosAffected ?? ((h.counts.added ?? 0) + (h.counts.changed ?? 0) + (h.counts.removed ?? 0))}</td>
                <td className="num">{h.rollbackOf ? '' : h.counts.imagesSent ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!hist.length && <div className="muted" style={{ padding: 14, fontSize: 12.5 }}>No jobs yet. Each press of Publish makes one numbered job here, with its result and its log.</div>}
      </div>
    </>
  )
}

async function rollback(siteId: number, name: string, to: string): Promise<void> {
  let undoes: string[] = []
  try { undoes = (await call<{ undoes: string[] }>('rollbackPreview', siteId, to)).undoes } catch { /* shown below */ }
  if (!undoes.length) { useStore.getState().toast(`${to} is already the site's latest publish.`); return }
  if (!(await confirm(`Roll ${name} back to ${to}?`, `This undoes ${undoes.join(', ')} on the site. The site makes a new publish that restores its content exactly as it was at ${to}; images stay in the store. Facets reads the site's version again before the next job, so what was undone shows as orders again.`, 'Roll back'))) return
  try { useStore.getState().toast(await call<string>('rollbackSite', siteId, to)) } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
  usePub.getState().reload()
}

// ---------------------------------------------------------------- Details (Inspector)

function Details() {
  const { item, orders, hist, siteId } = usePub()
  if (!item || siteId === null) return <div className="muted sel" style={{ fontSize: 12.5 }}>Click an order in the queue, or a job in Jobs, to see its details here: what it changes, its checks (each with an error code and Go to), and for a job its result, each order, and its full log.</div>
  if (item.kind === 'order') {
    const o = orders.find((x) => x.id === item.id)
    return o ? <OrderDetails siteId={siteId} o={o} /> : <div className="muted">That order is no longer in the queue.</div>
  }
  const h = hist.find((x) => x.id === item.id)
  return h ? <JobDetails key={h.id} siteId={siteId} h={h} latestLive={hist.find((x) => x.state === 'live' && !x.rollbackOf)?.id === h.id} /> : <div className="muted">That job is not in the list.</div>
}

function OrderDetails({ siteId, o }: { siteId: number; o: Order }) {
  const st = STATUS[o.status] ?? { text: o.status, cls: '' }
  const g = goToOf(o)
  const lv = { block: 'Blocks', warn: 'Warning', held: 'Held' }
  return (
    <div className="col sel" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className={'act ' + o.action}>{ACTION[o.action]}</span>{o.urgent && <span className="act urgent">Urgent</span>}
        <span className={'chip ' + st.cls}>{st.text}</span>
        <span className="muted" style={{ fontSize: 11.5 }}>{KIND[o.kind]} · from {SOURCE[o.source] ?? o.source} · #{o.id}</span>
      </div>
      <b style={{ fontSize: 14 }}>{o.label}</b>
      {o.result && <div className="bad" style={{ fontSize: 12.5 }}>{o.resultCode && <span className="mono">{o.resultCode} </span>}{o.result}</div>}
      <div className="col" style={{ gap: 3 }}>
        <div className="label">What it changes</div>
        {o.changes.map((c, i) => <div key={i} style={{ fontSize: 12.5 }}>• {c}</div>)}
      </div>
      {o.affects.length > 0 && (
        <div className="col" style={{ gap: 3 }}>
          <div className="label">Pages it affects</div>
          {o.affects.slice(0, 12).map((c, i) => <div key={i} className="muted" style={{ fontSize: 12 }}>{c}</div>)}
          {o.affects.length > 12 && <div className="muted" style={{ fontSize: 12 }}>and {o.affects.length - 12} more</div>}
        </div>
      )}
      <div className="col" style={{ gap: 4 }}>
        <div className="label">Checks {o.checks.length ? `(${o.checks.length})` : ''}</div>
        {!o.checks.length && <div className="muted" style={{ fontSize: 12.5 }}>Nothing to note: it goes as it is.</div>}
        {o.checks.map((c, i) => (
          <div key={i} className={'pub-check ' + c.level}>
            <span className="mono">{c.code}</span>
            <span className="grow"><span className="lv">{lv[c.level]}</span> {c.text}</span>
            {c.fix && <button className="linkbtn" onClick={() => void call('publishStoryOn', c.fix!.storyId, c.fix!.siteId).then(() => usePub.getState().reload())}>{c.fix.label}</button>}
            {c.target && <button className="linkbtn" onClick={() => cmd.goTo(c.target!)}>Go to</button>}
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
        {o.status === 'review' && <button className="btn small primary" onClick={() => void markReady(siteId, o.id)}>Mark ready</button>}
        {o.urgent && o.action === 'remove' && <button className="btn small danger" onClick={() => void withdraw(siteId, o)}>Withdraw now</button>}
        {g && <button className="linkbtn" onClick={() => cmd.goTo(g)}>Open it</button>}
        <button className="linkbtn" onClick={() => void cancel(siteId, o)}>Cancel order</button>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>Queued {new Date(o.created).toLocaleString()}{o.updated !== o.created ? ` · worked out again ${new Date(o.updated).toLocaleString()}` : ''}. A cancelled order comes back only if its item changes again.</div>
    </div>
  )
}

function JobDetails({ siteId, h, latestLive }: { siteId: number; h: HistoryRow; latestLive: boolean }) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  useEffect(() => { void call<Order[]>('jobOrders', siteId, h.id).then(setOrders).catch(() => setOrders([])) }, [siteId, h.id, h.result])
  return (
    <div className="col sel" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b className="mono">{h.rollbackOf ? `Rollback to ${h.rollbackOf}` : `${jno(h.jobNo)} · ${h.publishId}`}</b>
        <span className={'chip ' + (RESULT_CLS[h.result ?? ''] ?? '')}>{h.resultLabel}</span>
        {h.resultCode && <span className="chip mono">{h.resultCode}</span>}
        <span className="grow" />
        <span className="muted" style={{ fontSize: 11.5 }}>{new Date(h.createdAt).toLocaleString()}</span>
      </div>
      <div className="sel" style={{ fontSize: 13 }}><b>{lineOf(h, usePublishRun.getState().run)}</b></div>
      <div style={{ fontSize: 12.5 }}>{nextStep(h)}</div>
      {h.error && <div className="bad" style={{ fontSize: 12.5 }}>{h.error}</div>}
      {h.note && <div style={{ fontSize: 12.5 }}>Note: {h.note}</div>}
      {!h.rollbackOf && <div className="muted" style={{ fontSize: 12 }}>{h.orders} order{h.orders === 1 ? '' : 's'} · {h.counts.photosAffected ?? 0} photos affected · {h.counts.imagesSent ?? 0} images uploaded · the site now has {h.counts.photos ?? 0} photos in {h.counts.series ?? 0} Collection{h.counts.series === 1 ? "" : "s"}</div>}
      {orders && orders.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          <div className="label">Orders in this job</div>
          {orders.map((o) => (
            <div key={o.id} className="pub-jorder">
              <div><span className={'act ' + o.action}>{ACTION[o.action]}</span> <span className="muted">{KIND[o.kind]}</span> {o.label}</div>
              {o.result && <div className="muted" style={{ fontSize: 11.5 }}>{o.result}</div>}
            </div>
          ))}
        </div>
      )}
      <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
        {h.reportUrl && <button className="linkbtn" onClick={() => void call('openUrl', h.reportUrl)}>Site's receiving report</button>}
        {h.buildUrl && <button className="linkbtn" onClick={() => void call('openUrl', h.buildUrl)}>Build page</button>}
        {h.folder && <button className="linkbtn" onClick={() => void call('openFolder', h.folder)}>Delivery folder</button>}
        {h.folder && <button className="linkbtn" onClick={() => void runCheck(h.folder!)}>Check this delivery</button>}
        {h.state === 'live' && !h.rollbackOf && !latestLive && <button className="linkbtn" onClick={() => void rollback(siteId, site.name, h.publishId)}>Roll the site back to here</button>}
      </div>
      {(h.state === 'live' || h.state === 'processing') && !h.rollbackOf && <WebBuild siteId={siteId} publishId={h.publishId} />}
      {!h.rollbackOf && <LogBox siteId={siteId} publishId={h.publishId} />}
    </div>
  )
}

/** The website build of a job (Cloudflare Pages, read on demand): Check again. */
function WebBuild({ siteId, publishId }: { siteId: number; publishId: string }) {
  const [w, setW] = useState<WebStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const check = useCallback(async () => {
    setBusy(true)
    try { setW(await call<WebStatus>('publishWebStatus', siteId, publishId)) } catch (e) { setW({ state: 'unknown', text: (e as Error).message, url: null, commit: null }) }
    setBusy(false)
    try { usePub.setState({ hist: await call<HistoryRow[]>('publishHistory', siteId) }) } catch { /* ignore */ }
  }, [siteId, publishId])
  const label = { ok: 'Built', failed: 'Build failed', building: 'Building', unknown: 'Not confirmed' }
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

/** A job's log, loaded when shown; selectable, with Copy. */
function LogBox({ siteId, publishId }: { siteId: number; publishId: string }) {
  const [text, setText] = useState<string | null>(null)
  const run = usePublishRun((s) => s.run)
  const live = !!run && !run.finished && run.publishId === publishId
  const box = useRef<HTMLPreElement>(null)
  const load = useCallback(() => { void call<string>('publishLog', siteId, publishId).then(setText).catch(() => setText('')) }, [siteId, publishId])
  useEffect(load, [load, run?.finished, run?.step])
  // 0.13: while this job runs, read the log again every two seconds.
  useEffect(() => { if (!live) return; const t = setInterval(load, 2000); return () => clearInterval(t) }, [live, load])
  // Newest line at the bottom, scrolled to the end.
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [text])
  if (text === null) return <div className="muted">Reading the log…</div>
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 12, alignItems: 'center' }}>
        <div className="label" style={{ margin: 0, whiteSpace: 'nowrap' }}>Log of {publishId}</div><span className="grow" />
        <button className="btn small" disabled={!text} onClick={() => { void navigator.clipboard.writeText(text); useStore.getState().toast('Log copied') }}>Copy log</button>
        <button className="linkbtn" onClick={() => void call('openPublishLogs', siteId)}>Open the logs folder</button>
      </div>
      {text ? <pre ref={box} className="logbox tall">{text}</pre> : <div className="muted" style={{ fontSize: 12 }}>No log for {publishId} (logs are written from Facets 0.10.4 on).</div>}
    </div>
  )
}

// ---------------------------------------------------------------- Error codes (Help)

export function ErrorCodesDialog({ close }: { close: () => void }) {
  const [rows, setRows] = useState<{ code: string; text: string }[]>([])
  useEffect(() => { void call<{ code: string; text: string }[]>('errorCodes').then(setRows).catch(() => {}) }, [])
  const group = (p: string): { code: string; text: string }[] => rows.filter((r) => r.code.startsWith(p))
  return (
    <Dialog title="Publishing error codes" onClose={close} foot={<button className="btn primary" onClick={close}>Done</button>}>
      <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>Every check, stop and result in Publish carries one of these codes: in the order or job row, in Details and in the log. Checks (PUB-0xx) are set per site in Settings › Sites › Rules.</div>
      {[['PUB-0', 'Checks'], ['PUB-1', 'Sending'], ['PUB-2', 'The site']].map(([p, t]) => (
        <div key={p} style={{ marginBottom: 8 }}>
          <div className="label">{t}</div>
          <table className="rules-table sel"><tbody>{group(p).map((r) => <tr key={r.code}><td className="mono">{r.code}</td><td>{r.text}</td></tr>)}</tbody></table>
        </div>
      ))}
    </Dialog>
  )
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

/** Status bar: the running job's stage (the owner may leave the module), else Ready orders waiting. */
export function PublishStrip() {
  const run = usePublishRun((s) => s.run)
  const counts = useQueueCounts((s) => s.bySite)
  useEffect(() => listenPublish(), [])
  if (run && !run.finished)
    return (
      <span className="task" onClick={() => useStore.getState().set({ workspace: 'publish' })} style={{ cursor: 'pointer' }}>
        {run.jobNo ? `${jno(run.jobNo)} · ` : ''}{runLine(run)}
        {run.total ? <span className="bar"><i style={{ width: `${(100 * (run.done ?? 0)) / run.total}%` }} /></span> : null}
      </span>
    )
  const ready = Object.values(counts).reduce((n, c) => n + c.ready, 0)
  const urgent = Object.values(counts).reduce((n, c) => n + c.urgent, 0)
  if (!ready && !urgent) return null
  return (
    <span className={'task' + (urgent ? ' urgent' : '')} title="Orders waiting in the publishing queue" onClick={() => useStore.getState().set({ workspace: 'publish' })} style={{ cursor: 'pointer' }}>
      <Icon name="send" size={12} /> {urgent ? `${urgent} urgent · ` : ''}{ready} order{ready === 1 ? '' : 's'} ready to publish
    </span>
  )
}

// ---------------------------------------------------------------- 0.14: a Collection no longer allowed (spec §A.3)

interface HeldItem { kind: 'story' | 'io'; id: number; label: string; choice: string | null }
interface HeldNotice { seriesId: number; collection: string; title: string; stories: HeldItem[]; ios: HeldItem[]; key: string }

/** One notice per Collection no longer allowed on the site that still has Stories or Image Objects there: never orders. */
function HeldNotices({ siteId, siteName, stamp }: { siteId: number; siteName: string; stamp: string }) {
  const [list, setList] = useState<HeldNotice[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [ticks, setTicks] = useState<Set<string>>(new Set())
  const series = useStore((s) => s.series)
  useEffect(() => { void call<HeldNotice[]>('heldNotices', siteId).then(setList).catch(() => setList([])) }, [siteId, stamp, series])
  if (!list.length) return null
  const n = (k: number, one: string, many: string): string => `${k} ${k === 1 ? one : many}`
  const remove = async (x: HeldNotice): Promise<void> => {
    const items = [...x.stories, ...x.ios].filter((i) => ticks.has(`${i.kind}${i.id}`)).map((i) => ({ kind: i.kind, id: i.id }))
    if (!items.length) return
    if (!(await confirm(`Remove ${n(items.length, 'item', 'items')} from ${siteName}?`, 'Each becomes a Remove order in this queue; nothing leaves the site until you press Publish.', 'Remove', true))) return
    await act('removeHeld', siteId, items)
    setOpen(null); setTicks(new Set())
    usePub.getState().reload()
  }
  return (
    <>
      {list.map((x) => (
        <div key={x.key} className="held-notice">
          <Icon name="alert" size={13} />
          <span className="grow"><i>{x.title}</i> is no longer allowed on {siteName}, but {[x.stories.length ? n(x.stories.length, 'Story', 'Stories') : '', x.ios.length ? n(x.ios.length, 'Image Object', 'Image Objects') : ''].filter(Boolean).join(' and ')} {x.stories.length + x.ios.length === 1 ? 'is' : 'are'} still on it.</span>
          <button className="btn small" onClick={() => void call<HeldNotice[]>('leaveHeld', siteId, x.key).then(setList)}>Leave them</button>
          <button className="btn small" onClick={() => { setOpen(open === x.key ? null : x.key); setTicks(new Set()) }}>Choose what to remove…</button>
          {open === x.key && (
            <div className="col" style={{ width: '100%', gap: 4, paddingLeft: 22 }}>
              {[...x.stories, ...x.ios].map((i) => {
                const k = `${i.kind}${i.id}`
                return (
                  <label key={k} className="check">
                    <input type="checkbox" checked={ticks.has(k)} onChange={(e) => { const t = new Set(ticks); if (e.target.checked) t.add(k); else t.delete(k); setTicks(t) }} />
                    {i.kind === 'story' ? 'Story' : 'Image Object'}: {i.label}{i.choice === 'hold' ? <span className="muted"> (Held)</span> : null}
                  </label>
                )
              })}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn small danger" disabled={!ticks.size} onClick={() => void remove(x)}>Remove the ticked ones…</button>
                <button className="linkbtn" onClick={() => setOpen(null)}>Close</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </>
  )
}
