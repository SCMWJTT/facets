import { useEffect } from 'react'
import { IOEditor } from './components/ImageObjects'
import { act, bridge, call } from './api'
import { useStore, EMPTY_FILTERS, legacyGroups, legacyGroupKey, type Filters, type Source, type UiPrefs, type View } from './store'
import type { Delta, Snapshot } from '@shared/types'
import { FacetsMark, Icon } from './components/Icon'
import { MenuBar, WORKSPACES } from './components/MenuBar'
import { AskHost, MenuHost, Splitter, Toasts } from './components/ui'
import { Welcome } from './components/Welcome'
import { Navigator } from './components/Navigator'
import { LibraryView } from './components/LibraryView'
import { Inspector } from './components/Inspector'
import { Explorer } from './components/Explorer'
import { Registry } from './components/Registry'
import { PublishWorkspace } from './components/Publish'
import { SeriesWorkspace } from './components/SeriesWorkspace'
import { EditorialWorkspace } from './components/Editorial'
import { goBack, startNavHistory, useBackLabel } from './nav'
import { Dialogs } from './components/Dialogs'
import { PickerHost } from './components/NodePicker'
import { StatusBar, previousSelection } from './components/StatusBar'
import * as cmd from './commands'
import { useVisible } from './logic'
import { MapView } from './components/MapView'

export async function loadLibrary(): Promise<void> {
  const state = await call<{ library: { path: string; name: string } | null; recent: string[]; version: string }>('state')
  useStore.getState().setLibraryState(state)
  if (state.library) {
    const s = useStore.getState()
    s.loadSnapshot(await call<Snapshot>('snapshot'))
    await moveLegacyGroups(state.library.path)
    // Reopen where the owner left off: the last active Set (or other source), exactly as it was.
    try {
      const last = JSON.parse(localStorage.getItem('facets.last.' + state.library.path) ?? 'null') as Source | null
      const st = useStore.getState()
      const valid =
        last &&
        (last.kind === 'all' || last.kind === 'noShoot' || last.kind === 'locUnknown' || last.kind === 'pending' ||
          (last.kind === 'set' && st.sets.some((x) => x.id === last.id)) ||
          (last.kind === 'shoot' && st.shoots.some((x) => x.id === last.id)) ||
          (last.kind === 'series' && st.series.some((x) => x.id === last.id)) ||
          (last.kind === 'node' && st.nodes.some((x) => x.id === last.id)) ||
          (last.kind === 'group' && st.groups.some((x) => x.code === last.code)))
      if (valid) {
        st.setSource(last)
        if (last.kind === 'set') restoreSetState(last.id)
        st.set({ workspace: 'library' })
      }
    } catch {
      /* no remembered state */
    }
  }
}

/**
 * 0.7.0: working groups used to live on this computer only. On the first open in 0.7 they are copied into the library
 * once, the old copy is put aside, and the Map's layer choices follow the new codes (G1, G2…).
 */
async function moveLegacyGroups(path: string): Promise<void> {
  const old = legacyGroups(path)
  if (!old.length) return
  try {
    const r = await act('importLegacyGroups', old)
    const map = (r?.data ?? {}) as Record<string, string>
    localStorage.setItem(legacyGroupKey(path) + '.moved-0.7', localStorage.getItem(legacyGroupKey(path)) ?? '[]')
    localStorage.removeItem(legacyGroupKey(path))
    const s = useStore.getState()
    const m = s.ui.map
    s.setUi({ map: { ...m, primary: map[m.primary] ?? m.primary, secondary: m.secondary.map((c) => map[c] ?? c) } })
    const last = localStorage.getItem('facets.last.' + path)
    if (last) {
      const src = JSON.parse(last) as Source
      if (src.kind === 'group' && map[src.code]) localStorage.setItem('facets.last.' + path, JSON.stringify({ kind: 'group', code: map[src.code] }))
    }
  } catch {
    /* the old groups stay where they were; nothing is lost */
  }
}

/** Put back a Set's remembered filters, view, sort and grouping (or start it clean). */
function restoreSetState(id: number): void {
  const s = useStore.getState()
  const st = s.sets.find((x) => x.id === id)?.state as { filters?: Filters; view?: View; sort?: UiPrefs['sort']; groupBy?: string } | undefined
  s.set({ filters: st?.filters ?? EMPTY_FILTERS, ...(st?.view ? { view: st.view } : {}) })
  if (st?.sort || st?.groupBy) s.setUi({ ...(st.sort ? { sort: st.sort } : {}), ...(st.groupBy ? { groupBy: st.groupBy } : {}) })
}

/** Keep each Set's state and the last source saved as the owner works. */
let saveTimer: ReturnType<typeof setTimeout> | null = null
useStore.subscribe((now, prev) => {
  if (!now.library) return
  if (now.source !== prev.source) {
    localStorage.setItem('facets.last.' + now.library.path, JSON.stringify(now.source.kind === 'selection' ? { kind: 'all' } : now.source))
    if (now.source.kind === 'set' && !(prev.source.kind === 'set' && prev.source.id === now.source.id)) restoreSetState(now.source.id)
    else if (prev.source.kind === 'set' && now.source.kind !== 'set') useStore.getState().set({ filters: EMPTY_FILTERS })
  }
  const src = useStore.getState().source
  if (src.kind !== 'set') return
  const cur = useStore.getState()
  if (now.filters === prev.filters && now.view === prev.view && now.ui.sort === prev.ui.sort && now.ui.groupBy === prev.ui.groupBy && now.source === prev.source) return
  const id = src.id
  const state = { filters: cur.filters, view: cur.view, sort: cur.ui.sort, groupBy: cur.ui.groupBy }
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    void call('saveSetState', id, state).catch(() => undefined)
    useStore.setState({ sets: useStore.getState().sets.map((x) => (x.id === id ? { ...x, state } : x)) })
  }, 400)
})

export function App() {
  const library = useStore((s) => s.library)
  const workspace = useStore((s) => s.workspace)
  const ioEdit = useStore((s) => s.ioEdit)
  const theme = useStore((s) => s.ui.theme)
  useEffect(() => { document.documentElement.classList.toggle('light', theme === 'light') }, [theme])
  // 0.9: once, after the library was upgraded to Collections and Stories, say what the upgrade changed.
  useEffect(() => {
    if (!library) return
    void call<{ shown: boolean } | null>('upgradeReport').then((r) => { if (r && !r.shown) useStore.getState().openDialog('upgrade09') }).catch(() => {})
    void call<{ shown: boolean } | null>('upgradeReport14').then((r) => { if (r && !r.shown) setTimeout(() => useStore.getState().openDialog('upgrade14'), 400) }).catch(() => {})
  }, [library?.path]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadLibrary()
    const offs = [
      bridge.on('progress', (p) => {
        const e = p as { task: string; done: number; total: number; label: string }
        const s = useStore.getState()
        s.set({ progress: { ...s.progress, importDone: e.done, importTotal: e.total, importLabel: e.label } })
      }),
      bridge.on('thumbs', (p) => {
        const e = p as { updates: { id: number; ver: number }[]; done: number; total: number; paused: boolean }
        const s = useStore.getState()
        s.setThumbs(e.updates)
        s.set({ progress: { ...s.progress, thumbDone: e.done, thumbTotal: e.total, thumbPaused: e.paused } })
      }),
      bridge.on('delta', (d) => useStore.getState().applyDelta(d as Delta))
    ]
    return () => offs.forEach((o) => o())
  }, [])

  useGlobalKeys(!!library)

  if (!library) return <><Welcome /><Dialogs /><MenuHost /><Toasts /><AskHost /></>

  return (
    <div className="app">
      <TitleBar />
      {ioEdit !== null && <IOEditor key={ioEdit} />}
      {ioEdit === null && <>
      {(workspace === 'library' || workspace === 'map') && <LibraryWorkspace map={workspace === 'map'} />}
      {workspace === 'hierarchies' && <div className="main"><div className="grow" style={{ minWidth: 0 }}><Explorer /></div></div>}
      {workspace === 'registry' && <Registry />}
      {workspace === 'series' && <SeriesWorkspace />}
      {workspace === 'editorial' && <EditorialWorkspace />}
      {workspace === 'publish' && <PublishWorkspace />}
      {workspace === 'history' && <Coming icon="history" title="History" stage={9} text="Every operation, with filters, a preview and revert with conflict checks. Every change is already being recorded, so this history will reach back to today. Undo and redo work now (Ctrl+Z, Ctrl+Y)." />}
      </>}
      <StatusBar />
      <Dialogs />
      <PickerHost />
      <MenuHost />
      <AskHost />
      <Toasts />
    </div>
  )
}

function TitleBar() {
  const library = useStore((s) => s.library)!
  const workspace = useStore((s) => s.workspace)
  const canUndo = useStore((s) => s.canUndo)
  const back = useBackLabel()
  const canRedo = useStore((s) => s.canRedo)
  const set = useStore((s) => s.set)
  const open = useStore((s) => s.openDialog)
  return (
    <div className="titlebar">
      <div className="brand" title={`Library: ${library.path}`}>
        <FacetsMark size={17} />
        Facets
      </div>
      <MenuBar />
      <div className="spacer" />
      <div className="tb-actions">
        <button className="iconbtn" title={back ? `Back to ${back} (Alt+Left)` : 'Nothing to go back to'} disabled={!back} onClick={goBack}><Icon name="back" /></button>
        <button className="iconbtn" title={canUndo ? `Undo ${canUndo} (Ctrl+Z)` : 'Nothing to undo'} disabled={!canUndo} onClick={() => void cmd.undo()}><Icon name="undo" /></button>
        <button className="iconbtn" title={canRedo ? `Redo ${canRedo} (Ctrl+Y)` : 'Nothing to redo'} disabled={!canRedo} onClick={() => void cmd.redo()}><Icon name="redo" /></button>
        <button className="btn small" style={{ marginLeft: 6 }} onClick={() => open('import')}><Icon name="import" size={14} />Import</button>
      </div>
      <nav className="modules">
        {WORKSPACES.map(([w, l], i) => (
          <button key={w} className={workspace === w ? 'on' : ''} title={`${l} (Ctrl+${i + 1})`} onClick={() => set({ workspace: w })}>{l}</button>
        ))}
      </nav>
    </div>
  )
}

/** A workspace that arrives in a later build stage. */
function Coming({ icon, title, stage, text }: { icon: string; title: string; stage: number; text: string }) {
  return (
    <div className="main">
      <div className="grow coming">
        <div className="card">
          <div style={{ color: 'var(--accent)', marginBottom: 14 }}><Icon name={icon} size={38} stroke={1.2} /></div>
          <h2>{title}</h2>
          <div className="muted" style={{ marginBottom: 14 }}>Arrives in build stage {stage}.</div>
          <div>{text}</div>
        </div>
      </div>
    </div>
  )
}

/** Shortcuts that work in every workspace. */
function useGlobalKeys(active: boolean) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent): void => {
      const s = useStore.getState()
      if (s.dialog) return
      const t = e.target as HTMLElement
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (ctrl && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key) && Number(e.key) <= WORKSPACES.length) { e.preventDefault(); s.set({ workspace: WORKSPACES[Number(e.key) - 1][0] }); return }
      if (e.altKey && !ctrl && e.key === 'ArrowLeft' && !typing) { e.preventDefault(); goBack(); return }
      if (ctrl && e.altKey && !e.shiftKey && k === 'z' && !typing) { e.preventDefault(); previousSelection(); return }
      if (ctrl && !e.shiftKey && k === 'z' && !typing) { e.preventDefault(); void cmd.undo(); return }
      if (ctrl && (k === 'y' || (e.shiftKey && k === 'z')) && !typing) { e.preventDefault(); void cmd.redo(); return }
      if (ctrl && e.shiftKey && k === 'i' && !typing) { e.preventDefault(); cmd.invertSelection(); return }
      if (ctrl && !e.shiftKey && k === 'a' && !typing && s.workspace !== 'hierarchies' && s.workspace !== 'registry' && s.workspace !== 'history') { e.preventDefault(); cmd.selectAll(); return }
      if (ctrl && !e.shiftKey && k === 'd' && !typing) { e.preventDefault(); s.select([]); return }
      if (ctrl && !e.shiftKey && k === 'i') { e.preventDefault(); s.openDialog('import'); return }
      if (ctrl && e.key === ',') { e.preventDefault(); s.openDialog('settings'); return }
      if (ctrl && k === 'f') { e.preventDefault(); cmd.focusSearch(); return }
      if (e.key === 'F11') { e.preventDefault(); bridge.window('fullscreen'); return }
      if (ctrl && e.shiftKey && k === 'n') { e.preventDefault(); cmd.newSeries(); return }
      if (ctrl && !e.shiftKey && k === 't' && !typing) { e.preventDefault(); cmd.newGroup(); return }
      if (ctrl && k === 'p') { e.preventDefault(); s.toast('Palettes arrive in build stage 5', 'warn'); return }
      if (!typing && !ctrl && !e.altKey && e.key === '?') { s.openDialog('shortcuts') }
    }
    const onMouse = (e: MouseEvent): void => { if (e.button === 3) { e.preventDefault(); goBack() } }
    const stop = startNavHistory()
    window.addEventListener('keydown', onKey)
    window.addEventListener('mouseup', onMouse)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mouseup', onMouse); stop() }
  }, [active])
}

function LibraryWorkspace({ map }: { map: boolean }) {
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const visible = useVisible()
  const ids = visible.list.map((p) => p.id)
  cmd.setVisibleIds(ids)
  useKeys(ids)
  return (
    <div className="main">
      {ui.navOpen && (
        <>
          <div className="panel nav" style={{ width: ui.navWidth }}>
            <Navigator />
          </div>
          <Splitter side="l" onDrag={(dx) => setUi({ navWidth: Math.max(190, Math.min(480, useStore.getState().ui.navWidth + dx)) })} />
        </>
      )}
      <div className="center">
        {map ? <MapView visible={visible} /> : <LibraryView visible={visible} />}
      </div>
      {ui.inspOpen && (
        <>
          <Splitter side="r" onDrag={(dx) => setUi({ inspWidth: Math.max(290, Math.min(Math.round(window.innerWidth * 0.75), useStore.getState().ui.inspWidth + dx)) })} />
          <div className={'panel insp' + (ui.inspWidth > 620 ? ' wide' : '')} style={{ width: Math.min(ui.inspWidth, Math.round(window.innerWidth * 0.75)) }}>
            <Inspector />
          </div>
        </>
      )}
    </div>
  )
}

/** Library keyboard shortcuts. Arrow keys are handled by the grid itself. */
function useKeys(order: number[]) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const s = useStore.getState()
      if (s.dialog) return
      const t = e.target as HTMLElement
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (typing) return
      if (ctrl && e.shiftKey && k === 'c') { e.preventDefault(); cmd.copyFields(); return }
      if (ctrl && e.shiftKey && k === 'v') { e.preventDefault(); cmd.pasteFields(false); return }
      if (ctrl && e.altKey && k === 'v') { e.preventDefault(); cmd.pasteFields(true); return }
      if (ctrl && !e.shiftKey && k === 'n') { e.preventDefault(); cmd.newShoot(); return }
      if (ctrl || e.altKey) return
      if (/^[0-5]$/.test(e.key)) { cmd.setRating(Number(e.key)); return }
      if (s.workspace === 'map') {
        if (k === 'escape' && s.selected.size) s.select([])
        return
      }
      if (k === 'g') s.set({ view: 'grid' })
      else if (k === 'e' || k === ' ') { e.preventDefault(); s.set({ view: s.view === 'single' ? 'grid' : 'single' }) }
      else if (k === 't') s.set({ view: 'table' })
      else if (k === 'tab') { e.preventDefault(); s.setUi({ navOpen: !(s.ui.navOpen && s.ui.inspOpen), inspOpen: !(s.ui.navOpen && s.ui.inspOpen) }) }
      else if (k === 'f') s.setUi({ showFacets: !s.ui.showFacets })
      else if (k === 'escape') {
        if (s.view === 'single') s.set({ view: 'grid' })
        else if (s.selected.size) s.select([])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [order])
}
