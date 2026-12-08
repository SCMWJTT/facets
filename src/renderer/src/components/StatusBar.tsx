import { useEffect, useRef, useState } from 'react'
import { act, call, thumbUrl } from '../api'
import { PublishStrip } from './Publish'
import { editedStory, useStore, placeLabel } from '../store'
import { pinEntry } from '../buffer'
import { tabsFor, type ModuleKey } from '../inspectors'
import { notInPart, partPath } from '../logic'
import { Icon } from './Icon'
import { openMenu, prompt } from './ui'
import * as cmd from '../commands'
import { create } from 'zustand'

export const useShown = create<{ n: number }>(() => ({ n: 0 }))

/**
 * The status bar (0.9, Overhaul 2 §7): selection (with the buffer ▾), scope, what the Inspector is editing, one fact
 * about the module, the last action with Undo; then tasks, the library and shortcuts.
 */
export function StatusBar() {
  const p = useStore((s) => s.progress)
  const open = useStore((s) => s.openDialog)
  const library = useStore((s) => s.library)
  return (
    <div className="statusbar">
      <Selection />
      <Scope />
      <Editing />
      <ModuleFact />
      <TakeOutBar />
      <LastAction />
      <span className="grow" />
      <AnswerReady />
      <PublishStrip />
      {p.importTotal > 0 && (
        <span className="task">Importing {p.importDone}/{p.importTotal}<span className="bar"><i style={{ width: `${(100 * p.importDone) / p.importTotal}%` }} /></span></span>
      )}
      {p.thumbTotal > 0 && (
        <span className="task">
          {p.thumbPaused ? 'Thumbnails paused' : 'Making thumbnails'} {p.thumbDone}/{p.thumbTotal}
          <span className="bar"><i style={{ width: `${(100 * p.thumbDone) / Math.max(1, p.thumbTotal)}%` }} /></span>
          <button className="linkbtn" onClick={() => void call('pauseThumbs', !p.thumbPaused)}>{p.thumbPaused ? 'Resume' : 'Pause'}</button>
        </span>
      )}
      <span title={library?.path} style={{ color: 'var(--text4)' }}>Library: {library?.name}</span>
      <button className="linkbtn" onClick={() => open('shortcuts')}>Shortcuts ?</button>
    </div>
  )
}

/** "24 selected · 3 hidden ▾ ×": the buffer opens from the arrow (Overhaul 2 §6). */
function Selection() {
  const selected = useStore((s) => s.selected)
  const buffer = useStore((s) => s.buffer)
  const shown = cmd.useOnScreen((s) => s.ids)
  const [popup, setPopup] = useState(false)
  const n = selected.size
  let hidden = 0
  if (n && shown.size) for (const id of selected) if (!shown.has(id)) hidden++
  return (
    <span className="sel-count">
      <button className="linkbtn sel-btn" title="Recent selections (Ctrl+Alt+Z brings back the previous one)" onClick={() => setPopup(!popup)}>
        {n ? `${n.toLocaleString()} selected` : 'Nothing selected'}{hidden ? ` · ${hidden.toLocaleString()} hidden` : ''} <span className="caret">▾</span>{buffer.length ? <span className="buf-n">{buffer.length}</span> : null}
      </button>
      {n > 0 && <button className="sel-x" title="Select none (Ctrl+D). The selection goes into the buffer." onClick={() => useStore.getState().select([])}>×</button>}
      {popup && <BufferPopup close={() => setPopup(false)} />}
    </span>
  )
}

/** Restore a buffer entry; offer the Selection source when its photos are not in view. */
export function restoreSelection(ids: number[]): void {
  const st = useStore.getState()
  const live = ids.filter((id) => st.byId.has(id))
  st.select(live, live[0] ?? null)
  const shown = cmd.useOnScreen.getState().ids
  const out = live.filter((id) => !shown.has(id)).length
  st.noteAction(`Selection of ${live.length} brought back${out ? ` (${out} not in view: “Show these photos” in the buffer list)` : ''}`)
}

/** Ctrl+Alt+Z: the previous selection (the newest buffer entry that differs from the current one). */
export function previousSelection(): void {
  const st = useStore.getState()
  const cur = [...st.selected].sort((a, b) => a - b).join()
  const e = st.buffer.find((x) => x.ids.join() !== cur)
  if (!e) return void st.toast('No earlier selection to bring back', 'warn')
  restoreSelection(e.ids)
}

function BufferPopup({ close }: { close: () => void }) {
  const buffer = useStore((s) => s.buffer)
  const byId = useStore((s) => s.byId)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: MouseEvent): void => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    setTimeout(() => window.addEventListener('mousedown', down), 0)
    return () => window.removeEventListener('mousedown', down)
  }, [close])
  const st = useStore.getState()
  const remember = (): void => { st.remember(false) }
  return (
    <div className="buffer-pop" ref={ref}>
      <div className="bp-head">Recent selections <span className="muted">the last five, plus pinned ★ · kept with this library</span></div>
      {!buffer.length && <div className="muted bp-empty">None yet. When a selection of two or more photos is replaced, it is kept here.</div>}
      {buffer.map((e, i) => (
        <div key={i} className="bp-row" onClick={() => { restoreSelection(e.ids); close() }} title="Click to bring this selection back">
          <span className="bp-thumbs">{e.ids.slice(0, 3).map((id) => { const p = byId.get(id); const u = p ? thumbUrl(p.id, p.thumbVer) : null; return u ? <img key={id} src={u} alt="" /> : <i key={id} /> })}</span>
          <span className="bp-text"><b>{e.ids.length} photos</b><span className="muted">{e.where} · {new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></span>
          <button className={'iconbtn small' + (e.pinned ? ' on' : '')} title={e.pinned ? 'Unpin (it can drop off)' : 'Pin: keep it until you unpin it'} onClick={(ev) => { ev.stopPropagation(); st.setBuffer(pinEntry(buffer, i, !e.pinned)) }}><Icon name="star" size={12} fill={e.pinned} /></button>
          <button className="linkbtn" title="Show only these photos (the Selection source)" onClick={(ev) => { ev.stopPropagation(); st.setSource({ kind: 'selection', ids: e.ids }); restoreSelection(e.ids); close() }}>Show</button>
          <button className="linkbtn" title="Make a Set of these photos (permanent)" onClick={async (ev) => { ev.stopPropagation(); close(); const name = await prompt('Save as Set', e.where.replace(/^[^:]*: /, ''), `${e.ids.length} photos.`, 'Save'); if (name?.trim()) { await act('createSet', name.trim(), e.ids); st.setBuffer(pinEntry(useStore.getState().buffer, i, true)) } }}>Save as Set…</button>
        </div>
      ))}
      <div className="bp-foot">
        <button className="linkbtn" disabled={st.selected.size < 2} onClick={() => { st.remember(true); close() }}>Remember this selection ★</button>
        <button className="linkbtn" disabled={st.selected.size < 2} onClick={() => { remember(); close() }}>Keep without pin</button>
        <span className="grow" />
        <button className="linkbtn" disabled={!buffer.some((x) => !x.pinned)} onClick={() => st.setBuffer(buffer.filter((x) => x.pinned))}>Clear unpinned</button>
      </div>
    </div>
  )
}

/** What is shown and how many. */
function Scope() {
  const workspace = useStore((s) => s.workspace)
  const shown = cmd.useOnScreen((s) => s.ids.size)
  const source = useStore((s) => s.source)
  const series = useStore((s) => s.series)
  const seriesTarget = useStore((s) => s.seriesTarget)
  const partFocus = useStore((s) => s.partFocus)
  const sets = useStore((s) => s.sets)
  const shoots = useStore((s) => s.shoots)
  const groups = useStore((s) => s.groups)
  const st = { workspace, source, series, seriesTarget, partFocus, sets, shoots, groups }
  if (workspace === 'library' || workspace === 'map') return <Shown />
  if (workspace === 'series') return <span><b className="sb-scope">{placeLabel(st)}</b> · {shown.toLocaleString()} photos</span>
  return null
}

/** What the Inspector is changing (it replaced the bar above the tabs). */
function Editing() {
  const workspace = useStore((s) => s.workspace) as ModuleKey
  const inspOpen = useStore((s) => s.ui.inspOpen)
  const chosen = useStore((s) => s.ui.inspTabs)
  const curBy = useStore((s) => s.ui.inspCur)
  const n = useStore((s) => s.selected.size)
  const series = useStore((s) => s.series)
  const target = useStore((s) => s.seriesTarget)
  const edPart = useStore((s) => editedStory(s)?.part)
  const edSeries = useStore((s) => editedStory(s)?.s)
  if (!inspOpen) return null
  const tabs = tabsFor(workspace, chosen)
  const cur = tabs.includes(curBy[workspace] as never) ? curBy[workspace] : tabs[0]
  let text = ''
  if (cur === 'collection') {
    if (workspace === 'series') {
      const x = edSeries ?? series.find((y) => y.id === target) ?? series[0]
      const p = edPart
      text = x ? (p ? `Editing: Story ${partPath(x, p.id)}` : `Editing: Collection ${x.title}`) : ''
    } else text = n ? `Editing: the Collection of ${n === 1 ? '1 photo' : `${n.toLocaleString()} photos`}` : ''
  } else if (['keyword', 'publishItem', 'idRecord'].includes(cur ?? '')) text = ''
  else if (n) text = `Editing: ${n === 1 ? '1 photo' : `${n.toLocaleString()} photos`}`
  return text ? <span className="sb-edit">{text}</span> : null
}

/** One fact about the module. */
function ModuleFact() {
  const workspace = useStore((s) => s.workspace)
  const series = useStore((s) => s.series)
  const target = useStore((s) => s.seriesTarget)
  const photos = useStore((s) => s.photos)
  if (workspace === 'series') {
    const x = series.find((y) => y.id === target) ?? series[0]
    if (!x) return null
    const rest = notInPart(x).length
    return <span className="sb-fact">{rest ? `${rest} not in a Story (never publish)` : 'every photo is in a Story'}</span>
  }
  if (workspace === 'map') {
    const n = photos.filter((p) => p.lat === null).length
    return n ? <span className="sb-fact">{n.toLocaleString()} without position</span> : null
  }
  return null
}

/** The last change or message, with Undo; click it for the last ten. */
function LastAction() {
  const last = useStore((s) => s.lastActions)
  const canUndo = useStore((s) => s.canUndo)
  const a = last[0]
  if (!a) return null
  const list = (e: React.MouseEvent): void => openMenu(e, [{ head: 'Last ten' }, ...last.map((x) => ({ label: `${new Date(x.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}  ${x.text}`, disabled: true }))])
  return (
    <span className={'sb-last ' + a.kind}>
      <button className="linkbtn" title="The last ten messages" onClick={list}>{a.text}</button>
      {a.undo && canUndo && <button className="linkbtn sb-undo" title={`Undo ${canUndo} (Ctrl+Z)`} onClick={() => void cmd.undo()}>Undo</button>}
    </span>
  )
}

/** After photos went from a Working group into a Series: "Take these n photos out of the group" (offered once). */
function TakeOutBar() {
  const offer = useStore((s) => s.takeOutOffer)
  const groups = useStore((s) => s.groups)
  if (!offer) return null
  const g = groups.find((x) => x.code === offer.code)
  const n = g ? offer.ids.filter((id) => g.ids.includes(id)).length : 0
  if (!g || !n) return null
  const close = (): void => useStore.getState().set({ takeOutOffer: null })
  return (
    <span className="takeout">
      Added to the Collection.
      <button className="linkbtn" onClick={async () => { close(); await cmd.removeFromGroup(g.code, offer.ids) }}>Take these {n} photo{n === 1 ? '' : 's'} out of {g.code}</button>
      <button className="sel-x" title="No thanks" onClick={close}>×</button>
    </span>
  )
}

function Shown() {
  const n = useShown((s) => s.n)
  const total = useStore((s) => s.photos.length)
  const source = useStore((s) => s.source)
  const sets = useStore((s) => s.sets)
  const shoots = useStore((s) => s.shoots)
  const series = useStore((s) => s.series)
  let scope = 'All library'
  if (source.kind === 'set') scope = `Set: ${sets.find((x) => x.id === source.id)?.name ?? ''}`
  else if (source.kind === 'shoot') { const sh = shoots.find((x) => x.id === source.id); scope = `Shoot: ${sh ? `${sh.code} · ${sh.name}` : ''}` }
  else if (source.kind === 'node') scope = 'Keyword'
  else if (source.kind === 'noShoot') scope = 'Not in a Shoot'
  else if (source.kind === 'locUnknown') scope = 'Location unknown'
  else if (source.kind === 'pending') scope = 'Pending review'
  else if (source.kind === 'series') scope = `Collection: ${series.find((x) => x.id === source.id)?.title ?? ''}`
  else if (source.kind === 'selection') scope = 'Selection'
  else if (source.kind === 'group') { const g = useStore.getState().groups.find((x) => x.code === source.code); scope = `Working group: ${g ? `${g.code}${g.name && g.name !== g.code ? ` · ${g.name}` : ''}` : source.code}` }
  return (
    <span>
      <b style={{ color: 'var(--text2)', fontWeight: 500 }}>{scope}</b> · {n === total ? `${total.toLocaleString()} photos` : `${n.toLocaleString()} of ${total.toLocaleString()} photos shown`}
    </span>
  )
}

/** 0.9: an editorial answer has arrived in a request's response folder (checked every few seconds). */
function AnswerReady() {
  const library = useStore((s) => s.library)
  const [ready, setReady] = useState<string[]>([])
  useEffect(() => {
    if (!library) return
    const look = (): void => { void call<{ requestId: string }[]>('editorialAnswers').then((a) => setReady(a.map((x) => x.requestId))).catch(() => {}) }
    look()
    const t = setInterval(look, 6000)
    return () => clearInterval(t)
  }, [library])
  if (!ready.length) return null
  return (
    <button className="linkbtn answer-ready" title="Open the Editorial module to import it" onClick={() => useStore.getState().set({ workspace: 'editorial' })}>
      Answer ready: {ready.slice(0, 3).join(', ')}{ready.length > 3 ? '…' : ''}
    </button>
  )
}
