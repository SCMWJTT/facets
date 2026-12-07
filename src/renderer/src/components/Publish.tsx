// The Publish module (0.6.0): sites on the left, this publish in the middle, history on the right.
// One button publishes: checks, images, upload to R2, one commit to GitHub, then the site's answer.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { act, bridge, call, thumbUrl } from '../api'
import { useStore } from '../store'
import { Icon } from './Icon'
import { Dialog, Splitter, confirm, prompt, openMenu } from './ui'
import type { CheckLine, PhotoRow } from '@shared/types'
import * as cmd from '../commands'
import { clickSelect } from './LibraryView'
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

/** 0.9: the item picked in this publish (shown by the Publish item Inspector) and the site's history (left pane). */
type PubItem =
  | { kind: 'photo'; id: number; list: 'new' | 'changed' }
  | { kind: 'blockedPhoto'; id: number; label: string; reason: string }
  | { kind: 'blockedCollection'; seriesId: number; publicId: string; title: string; reason: string; storyId?: number }
  | { kind: 'removed'; id: string; title: string; what: string }
  | { kind: 'warning'; text: string; photos: number[] }
const usePub = create<{ item: PubItem | null; hist: HistoryRow[]; reload: () => void }>(() => ({ item: null, hist: [], reload: () => {} }))

/** The Publish item Inspector: what will change for the item picked, why it is blocked, and a link to fix it. */
function PublishItem() {
  const item = usePub((s) => s.item)
  const byId = useStore((s) => s.byId)
  const series = useStore((s) => s.series)
  if (!item) return <div className="muted">Click an item in this publish (a photo, a blocked Collection or Story, a removal or a warning) to see what will happen to it and how to fix it.</div>
  const photoCard = (id: number): React.ReactNode => {
    const p = byId.get(id)
    const u = p ? thumbUrl(p.id, p.thumbVer) : null
    return p ? <div className="row" style={{ gap: 10 }}>{u && <img src={u} className="rec-img" style={{ maxHeight: 110 }} alt="" />}<div className="col" style={{ gap: 2 }}><b>{p.title || 'Untitled'}</b><span className="mono muted">{p.publicId ?? p.rawKey}</span></div></div> : null
  }
  const showPhoto = (id: number): void => { const st = useStore.getState(); st.set({ workspace: 'library' }); st.setSource({ kind: 'selection', ids: [id] }); st.select([id], id) }
  const openStory = (sid: number, partId?: number): void => { const st = useStore.getState(); st.set({ workspace: 'series', seriesTarget: sid, partFocus: partId ?? null }); st.openInspector('collection') }
  switch (item.kind) {
    case 'photo': return <>{photoCard(item.id)}<div>{item.list === 'new' ? 'New on the site: its image sizes are made and uploaded, and its page is added.' : 'Changed since the last publish: its record (and images, if the file changed) are sent again.'}</div><button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => showPhoto(item.id)}><Icon name="image" size={13} />Show in the Library</button></>
    case 'blockedPhoto': return <>{photoCard(item.id)}<div className="warnline"><Icon name="alert" size={12} /> Blocked: {item.reason}</div><div className="muted" style={{ fontSize: 12 }}>Fix it in the Library (Describe, Shoot or Locate tab), then press Check again.</div><button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => showPhoto(item.id)}><Icon name="pencil" size={13} />Fix in the Library</button></>
    case 'blockedCollection': {
      const x = series.find((y) => y.id === item.seriesId)
      const part = item.storyId ? x?.parts.find((p) => p.id === item.storyId) : undefined
      return <><div><b>{part ? `Story: ${part.name}` : `Collection: ${item.title}`}</b> <span className="mono muted">{item.publicId}</span></div><div className="warnline"><Icon name="alert" size={12} /> Blocked: {item.reason}</div><button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => openStory(item.seriesId, item.storyId)}><Icon name="series" size={13} />Fix in the Collections module</button></>
    }
    case 'removed': return <><div><b>{item.title || item.id}</b> <span className="mono muted">{item.id}</span></div><div>Removed from the site at this publish ({item.what}). Its address redirects to its Collection or Album.</div><div className="muted" style={{ fontSize: 12 }}>To keep it, put it back in a published Story (or make it Public again), then Check again.</div></>
    case 'warning': return <><div className="warnline"><Icon name="alert" size={12} /> {item.text}</div><div className="muted" style={{ fontSize: 12 }}>Warnings do not stop the publish.</div>{item.photos.length > 0 && <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => { const st = useStore.getState(); st.set({ workspace: 'library' }); st.setSource({ kind: 'selection', ids: item.photos }) }}><Icon name="image" size={13} />Show the {item.photos.length} photos</button>}</>
  }
}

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
      <div className="panel insp" style={{ width: Math.min(ui.inspWidth, 520) }}><Inspector custom={{ publishItem: <div className="col" style={{ gap: 10 }}><PublishItem /></div> }} /></div>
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

type Tab = 'new' | 'changed' | 'removed' | 'blocked' | 'warnings'

function ThisPublish({ siteId }: { siteId: number }) {
  const site = useStore((s) => s.sites.find((x) => x.id === siteId))!
  const byId = useStore((s) => s.byId)
  const [pv, setPv] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('new')
  const [note, setNote] = useState('')
  const run = usePublishRun((s) => s.run)
  const mine = run && run.siteId === siteId ? run : null
  const running = !!mine && !mine.finished

  const load = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const [p, h] = await Promise.all([call<Preview>('previewPublish', siteId), call<HistoryRow[]>('refreshPublishes', siteId)])
      setPv(p)
      usePub.setState({ hist: h })
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }, [siteId])
  useEffect(() => { void load() }, [load])
  useEffect(() => { usePub.setState({ reload: () => void load(), item: null }) }, [load])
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
  const showInLibrary = (ids: number[]): void => {
    if (!ids.length) return
    useStore.getState().set({ workspace: 'library' })
    useStore.getState().setSource({ kind: 'selection', ids })
  }

  const lists = pv?.lists
  const tabs: [Tab, string, number][] = pv ? [
    ['new', 'New', lists!.newPhotos.length],
    ['changed', 'Changed', lists!.changedPhotos.length],
    ['removed', 'Removed', lists!.removed.length],
    ['blocked', 'Blocked', lists!.blocked.length + lists!.blockedSeries.length],
    ['warnings', 'Warnings', lists!.warnings.length]
  ] : []

  return (
    <>
      <div className="panel sm-editor pub-mid">
        <div className="sm-bar">
          <Icon name="send" size={16} />
          <b style={{ fontSize: 14 }}>Publish to {site.name}</b>
          {pv && <span className="muted mono" style={{ fontSize: 12 }}>{pv.publishId}{pv.previousPublishId ? ` after ${pv.previousPublishId}` : ''}</span>}
          <span className="grow" />
          <button className="btn small" disabled={busy || running} onClick={() => void load()}><Icon name="reset" size={13} />{busy ? 'Checking…' : 'Check again'}</button>
        </div>
        <div className="sm-scroll pad">
          {err && <div className="pub-stop"><Icon name="x" size={14} />{err}</div>}
          {!pv && !err && <div className="muted" style={{ padding: 20 }}>Reading the site and checking…</div>}
          {pv && (
            <>
              <div className="pub-summary">{pv.summary}</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                {pv.ledger.message}{pv.waiting.length ? ` · Waiting in incoming/: ${pv.waiting.join(', ')} (replaced by this publish)` : ''}
                {pv.counts.imagesToMake > 0 && ` · ${pv.counts.imagesToMake} image${pv.counts.imagesToMake > 1 ? 's' : ''} to make`}
                {pv.counts.imagesToSend > 0 && ` · ${pv.counts.imagesToSend} photo${pv.counts.imagesToSend > 1 ? 's' : ''} to upload`}
              </div>
              {pv.stops.map((s, i) => <div key={i} className="pub-stop"><Icon name="x" size={14} />{s}</div>)}

              {(running || (mine && mine.finished)) && <Steps p={mine!} store={site.config.imageStore} />}

              <div className="pub-tabs">
                {tabs.map(([k, l, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}<span className="n">{n}</span></button>)}
              </div>
              <div className="pub-list">
                {tab === 'new' && <Thumbs ids={lists!.newPhotos} byId={byId} onShow={showInLibrary} extra={lists!.newSeries.length ? `New Collections: ${lists!.newSeries.join(', ')}` : ''} empty="Nothing new." onPick={(id) => usePub.setState({ item: { kind: 'photo', id, list: 'new' } })} />}
                {tab === 'changed' && <Thumbs ids={lists!.changedPhotos} byId={byId} onShow={showInLibrary} extra={lists!.changedSeries.length ? `Changed Collections: ${lists!.changedSeries.join(', ')}` : ''} empty="Nothing changed since the last publish." onPick={(id) => usePub.setState({ item: { kind: 'photo', id, list: 'changed' } })} />}
                {tab === 'removed' && (lists!.removed.length ? (
                  <div className="pub-rows">
                    {lists!.removed.map((r) => (
                      <div key={r.kind + r.id} className="clickable" onClick={() => usePub.setState({ item: { kind: 'removed', id: r.id, title: r.title, what: r.kind === 'series' ? 'Collection' : 'photo' } })}><span className="mono">{r.id}</span> {r.title} <span className="muted">{r.kind === 'series' ? 'Collection' : 'photo'}</span>
                        {r.kind === 'photo' && site.config.imageStore === 'r2' && <button className="linkbtn" onClick={() => void removeNow(siteId, [r.id])}>Remove images now</button>}
                      </div>
                    ))}
                  </div>
                ) : <div className="muted">Nothing to remove.</div>)}
                {tab === 'blocked' && (
                  <div className="pub-rows">
                    {!lists!.blocked.length && !lists!.blockedSeries.length && <div className="muted">Nothing blocked.</div>}
                    {lists!.blockedSeries.map((b) => <div key={'s' + b.seriesId + '-' + (b.storyId ?? 0)} className="clickable" onClick={() => usePub.setState({ item: { kind: 'blockedCollection', ...b } })}><span className="mono">{b.publicId}</span> {b.title} <span className="bad">· {b.reason}</span></div>)}
                    {lists!.blocked.map((b) => <div key={b.photoId} className="clickable" onClick={() => { useStore.getState().select([b.photoId], b.photoId); usePub.setState({ item: { kind: 'blockedPhoto', id: b.photoId, label: b.label, reason: b.reason } }) }} onDoubleClick={() => showInLibrary([b.photoId])}><span className="mono">{b.label}</span> <span className="bad">· {b.reason}</span></div>)}
                  </div>
                )}
                {tab === 'warnings' && (
                  <div className="pub-rows">
                    {!lists!.warnings.length && <div className="muted">No warnings.</div>}
                    {lists!.warnings.map((w, i) => (
                      <div key={i} className="clickable" onClick={() => usePub.setState({ item: { kind: 'warning', text: w.text, photos: w.photos } })}>
                        <div className="row" style={{ alignItems: 'center' }}><Icon name="alert" size={13} /><span className="grow">{w.text}</span>{w.photos.length > 0 && <button className="linkbtn" onClick={() => showInLibrary(w.photos)}>Show</button>}</div>
                        {w.pairs && <div className="pub-pairs">{w.pairs.slice(0, 20).map(([a, b, why], j) => <Pair key={j} a={byId.get(a)} b={b !== null ? byId.get(b) : undefined} why={why} />)}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="label" style={{ marginTop: 12 }}>Note for this publish (optional)</div>
              <input className="field" value={note} placeholder="For example: Cocoa Collection, first batch" onChange={(e) => setNote(e.target.value)} />
              <div className="row" style={{ marginTop: 12, gap: 8, alignItems: 'center' }}>
                <button className="btn primary big" disabled={!pv.canPublish || running || busy} onClick={() => void publish()}><Icon name="send" size={14} />Publish to {site.name}</button>
                <button className="btn" disabled={running || busy || !pv.audit.passed} onClick={() => void saveFolder()}>Save to folder…</button>
                {running && <button className="btn ghost" onClick={() => void call('stopPublish')}>Stop</button>}
              </div>
            </>
          )}
        </div>
      </div>
    </>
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

/** A Publish list (0.7.0: click selects, Ctrl-click adds, Shift-click a range; Ctrl+A, Ctrl+Shift+I and Ctrl+D work here;
 *  double-click shows the photo in the Library). */
function Thumbs({ ids, byId, onShow, extra, empty, onPick }: { ids: number[]; byId: Map<number, PhotoRow>; onShow: (ids: number[]) => void; extra: string; empty: string; onPick?: (id: number) => void }) {
  const selected = useStore((s) => s.selected)
  cmd.setDisplayed('publish', ids)
  if (!ids.length && !extra) return <div className="muted">{empty}</div>
  const order = ids.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p)
  return (
    <>
      {extra && <div style={{ fontSize: 12.5, marginBottom: 6 }}>{extra}</div>}
      <div className="pub-thumbs">
        {ids.slice(0, 300).map((id) => {
          const p = byId.get(id)
          const url = p ? thumbUrl(p.id, p.thumbVer) : null
          return <div key={id} className={'t' + (selected.has(id) ? ' sel' : '')} title={`${p?.publicId ?? ''} ${p?.title ?? ''} (double-click to show it in the Library)`}
            onMouseDown={(e) => { if (e.button === 0) { clickSelect(e, id, order); onPick?.(id) } }} onDoubleClick={() => onShow([id])}>{url ? <img src={url} loading="lazy" /> : <Icon name="image" size={16} />}<span>{p?.publicId}</span></div>
        })}
      </div>
      {ids.length > 300 && <div className="muted" style={{ fontSize: 12 }}>…and {ids.length - 300} more</div>}
      {ids.length > 0 && <button className="linkbtn" onClick={() => onShow(ids)}>Show all {ids.length} in the Library</button>}
    </>
  )
}

function Pair({ a, b, why }: { a?: PhotoRow; b?: PhotoRow; why: string }) {
  const img = (p?: PhotoRow) => { const u = p ? thumbUrl(p.id, p.thumbVer) : null; return <div className="t">{u ? <img src={u} /> : <Icon name="image" size={14} />}<span>{p?.publicId ?? 'on the site'}</span></div> }
  return <div className="pair">{img(a)}{img(b)}<span className="muted">{why}</span></div>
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
              onClick={() => { if (focus) useStore.getState().set({ publishFocus: null }) }}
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
