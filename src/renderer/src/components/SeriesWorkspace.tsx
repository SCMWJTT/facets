// The Collections module (0.9, Overhaul 2 §4, Interface principles 1 and 7).
//
//  Left:   Collections grouped by Primary Facet; each opens into "Not in a Story" and its Story tree (reorder and nest
//          by dragging, F2 rename, Delete, Alt+Up/Down; drop photos on a row).
//  Middle: a Collection = "Not in a Story" then every Story as collapsible sections; a Story = its photos, then its
//          sub-Stories; "Not in a Story" = only those. Drag = move, Ctrl = copy, Shift = move, Alt = ask; Ctrl+X/C/V.
//  Right:  the Inspector (its Collection tab edits the Collection or the Story clicked on the left).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PhotoRow, Series, SeriesPart } from '@shared/types'
import { PART_MAX_DEPTH, STAGE_LABEL } from '@shared/types'
import { seriesNumber } from '@shared/shortname'
import { act, call, thumbUrl } from '../api'
import { editedStory, useStore } from '../store'
import { notInPart, partKids, partPath, partPhotos, pathLabel, useCtx, visibleTrees } from '../logic'
import { Icon, facetColor, treeIcon } from './Icon'
import { deletePart, deleteSeries, newPart, partTreeMenu, retireSeries } from './SeriesEditor'
import { clickSelect, selectMenu, startDrag } from './LibraryView'
import { Inspector } from './Inspector'
import { confirm, openMenu, openMenuAt, prompt, Splitter, type MenuItem } from './ui'
import { DRAG_TYPE, dragIds } from './Navigator'
import { PhotoTile, TILE_SIZES, tileHeight, useTileShared, rolesIn } from './Tile'
import { dropAction, dropBadge, dropPlan, type DropAction } from '../dragrules'
import { assemblePhotoMenu, capMenu } from '../menus'
import * as cmd from '../commands'
import { makeMapSet } from './ImageObjects'

const PART_DRAG = 'application/x-facets-part'
const FROM_PART = 'application/x-facets-from-part'
type EdState = 'needs' | 'requested' | 'review' | 'done'
const ED_WORDS: Record<EdState, string> = { needs: 'Needs text', requested: 'Text requested', review: 'Text to review', done: 'Text done' }

/** Section key: a Story id, or 'none' for "Not in a Story". */
type Sec = number | 'none'
const secFrom = (raw: string): number | null => (raw === '' || raw === 'none' || raw === 'series' ? null : Number(raw))

/** Ctrl+X / Ctrl+C in the middle pane (Overhaul 2 §4.4). */
let clip: { sid: number; ids: number[]; from: number | null; mode: 'move' | 'copy' } | null = null

/** Carry out a drop on a section (or a Story row). `raw` = the section dragged from ('' = from outside). */
async function doDrop(s: Series, ids: number[], raw: string, to: number | null, a: DropAction, at?: { x: number; y: number }): Promise<void> {
  let action = a
  if (action === 'ask') {
    action = await new Promise<DropAction>((res) => {
      const e = { clientX: at?.x ?? 200, clientY: at?.y ?? 200 }
      openMenu(e, [{ head: `${ids.length} photo${ids.length === 1 ? '' : 's'}` }, { label: 'Move here', icon: 'right', onClick: () => res('move') }, { label: 'Copy here', icon: 'copy', onClick: () => res('copy') }, { label: 'Cancel', icon: 'x', onClick: () => res('ask') }])
    })
    if (action === 'ask') return
  }
  const plan = dropPlan(action as Exclude<DropAction, 'ask'>, secFrom(raw), to)
  if (plan.kind === 'none') return
  if (plan.kind === 'addTo') { await cmd.addToSeries(s.id, ids, plan.to); return }
  if (plan.kind === 'copyTo') { await act('copyPhotosToPart', s.id, ids, plan.to); return }
  if (plan.to === null) { if (plan.from !== null) await act('movePhotosToPart', s.id, ids, plan.from, null); return }
  await act('movePhotosToPart', s.id, ids, plan.from, plan.to)
}

/** The live "Move 12" / "Copy 12" badge that follows the pointer during a drag. */
const badgeEl = (): HTMLDivElement => {
  let el = document.getElementById('drop-badge') as HTMLDivElement | null
  if (!el) { el = document.createElement('div'); el.id = 'drop-badge'; el.className = 'drop-badge'; document.body.appendChild(el) }
  return el
}
let dragCount = 0
function showBadge(e: React.DragEvent): DropAction {
  const outside = !e.dataTransfer.types.includes(FROM_PART)
  const a = dropAction({ ctrl: e.ctrlKey, shift: e.shiftKey, right: e.altKey, fromOutside: outside })
  e.dataTransfer.dropEffect = a === 'copy' || a === 'add' ? 'copy' : 'move'
  const el = badgeEl()
  el.textContent = dropBadge(a, dragCount || 1) + (a === 'ask' ? ' (choose on release)' : '')
  el.style.left = e.clientX + 14 + 'px'
  el.style.top = e.clientY + 12 + 'px'
  el.style.display = 'block'
  return a
}
const hideBadge = (): void => { const el = document.getElementById('drop-badge'); if (el) el.style.display = 'none' }

/** Editorial state of the Collection and its Stories (derived in the engine; refreshed when the Collection changes). */
function useEdStates(s: Series | undefined): { collection?: EdState; stories: Record<number, EdState> } {
  const [st, setSt] = useState<{ collection?: EdState; stories: Record<number, EdState> }>({ stories: {} })
  useEffect(() => {
    if (!s) return
    let live = true
    call<{ collection: EdState; stories: Record<number, EdState> }>('editorialState', s.id).then((r) => { if (live) setSt(r) }).catch(() => {})
    return () => { live = false }
  }, [s])
  return st
}

export function SeriesWorkspace() {
  const series = useStore((s) => s.series)
  const target = useStore((s) => s.seriesTarget)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const current = target !== null && series.some((s) => s.id === target) ? target : series[0]?.id ?? null
  const cur = current !== null ? series.find((s) => s.id === current) : undefined
  const maxW = Math.round(window.innerWidth * 0.55)
  useEffect(() => {
    const end = (): void => { hideBadge(); dragCount = 0 }
    window.addEventListener('dragend', end)
    window.addEventListener('drop', end)
    return () => { window.removeEventListener('dragend', end); window.removeEventListener('drop', end) }
  }, [])
  return (
    <div className="main series-mod" onDragStart={(e) => { try { dragCount = JSON.parse(e.dataTransfer.getData(DRAG_TYPE) || '[]').length } catch { dragCount = 0 } }}>
      <SeriesList current={current} />
      <Splitter side="l" onDrag={(dx) => setUi({ seriesListW: Math.max(260, Math.min(maxW, useStore.getState().ui.seriesListW + dx)) })} />
      <div className="panel sm-middle sm-photos" style={{ width: ui.seriesPhotosW }}>
        {cur ? <Sections s={cur} /> : <div className="muted" style={{ padding: 20 }}>Choose a Collection on the left, or make a new one.</div>}
      </div>
      <Splitter side="l" onDrag={(dx) => setUi({ seriesPhotosW: Math.max(320, Math.min(maxW + 300, useStore.getState().ui.seriesPhotosW + dx)) })} />
      <div className={'panel insp sm-editor' + (ui.inspWidth > 620 ? ' wide' : '')}>
        <Inspector seriesModule={cur?.id ?? null} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- left: Collections and their Story trees

function SeriesList({ current }: { current: number | null }) {
  const series = useStore((s) => s.series)
  const byId = useStore((s) => s.byId)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const ctx = useCtx()
  const [q, setQ] = useState('')
  const facets = visibleTrees(ctx).filter((t) => t.kind === 'facet')
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return series
    return series.filter((s) =>
      [s.title, s.shortName, s.publicId, s.summary, s.narrative, ...s.parts.map((p) => p.name)].some((x) => x.toLowerCase().includes(t)) ||
      [s.primaryNodeId, ...s.supporting].some((id) => { const n = id !== null ? ctx.nodeById.get(id) : undefined; return !!n && (n.label.toLowerCase().includes(t) || n.aliases.some((a) => a.toLowerCase().includes(t))) })
    )
  }, [series, q, ctx])
  const groups: { key: string; name: string; color?: string; icon: string; list: Series[] }[] = [
    ...facets.map((t) => ({ key: t.key, name: t.name, color: facetColor(t.key), icon: treeIcon(t.key), list: shown.filter((s) => s.primaryNodeId !== null && ctx.nodeById.get(s.primaryNodeId)?.treeId === t.id) })),
    { key: 'none', name: 'No Primary Facet yet', icon: 'series', list: shown.filter((s) => s.primaryNodeId === null) }
  ].map((g) => ({ ...g, list: [...g.list].sort((a, b) => a.publicId.localeCompare(b.publicId)) }))
  const isOpen = (k: string): boolean => ui.seriesOpen[k] ?? true
  return (
    <div className="panel sm-list" style={{ width: ui.seriesListW }}>
      <div className="sm-bar">
        <div className="search">
          <Icon name="search" size={15} />
          <input className="field" placeholder="Search Collections and Stories…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn small primary" onClick={() => void cmd.newEmptySeries()} title="Make an empty Collection (Private, no photos) and open it"><Icon name="plus" size={13} />New Collection</button>
      </div>
      <div className="sm-scroll">
        {series.length === 0 && (
          <div className="empty" style={{ marginTop: 60, textAlign: 'center', padding: '0 20px' }}>
            <div style={{ color: 'var(--accent)', marginBottom: 12 }}><Icon name="series" size={34} stroke={1.2} /></div>
            <div style={{ fontSize: 15, color: 'var(--text)', marginBottom: 6 }}>No Collections yet</div>
            Press New Collection, or select photos in the Library (or a Working group) and press Ctrl+Shift+N.
          </div>
        )}
        {groups.filter((g) => g.list.length || (g.key !== 'none' && !q)).map((g) => (
          <div key={g.key} className="sm-group">
            <div className={'sm-ghead' + (isOpen(g.key) ? ' open' : '')} onClick={() => setUi({ seriesOpen: { ...ui.seriesOpen, [g.key]: !isOpen(g.key) } })}>
              <span className="caret"><Icon name={isOpen(g.key) ? 'down' : 'right'} size={12} stroke={2} /></span>
              <span style={{ color: g.color, display: 'grid' }}><Icon name={g.icon} size={15} /></span>
              {g.name}
              <span className="n">{g.list.length}</span>
            </div>
            {isOpen(g.key) && g.list.map((s) => <CollectionRow key={s.id} s={s} on={current === s.id} byId={byId} />)}
            {isOpen(g.key) && !g.list.length && <div className="muted sm-none">None</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Collection row menu (Overhaul 2 §3.4). */
function collectionMenu(s: Series): MenuItem[] {
  const st = useStore.getState()
  const choose = (): void => st.set({ workspace: 'series', seriesTarget: s.id, partFocus: null })
  return capMenu([
    { head: `COL-${seriesNumber(s.publicId)}: ${s.shortName}` },
    { label: 'Open', icon: 'series', onClick: choose },
    { label: 'Show photos in Library', icon: 'image', onClick: () => cmd.showSeriesInLibrary(s.id) },
    { label: 'Rename…', icon: 'pencil', onClick: async () => { const t = await prompt('Rename the Collection', s.title, 'The title must be unique among your Collections.', 'Rename'); if (t && t.trim() && t.trim() !== s.title) void act('updateSeries', s.id, { title: t }) } },
    { label: 'New Story', icon: 'plus', onClick: () => { choose(); void newPart(s, null) } },
    { label: 'Websites', icon: 'globe', sub: () => { const m = cmd.seriesSitesMenu(s.id); return m.length ? m : [{ label: 'No websites yet (Settings › Sites)', disabled: true }] } },
    { label: 'Editorial request (everything)…', icon: 'quill', onClick: () => st.openDialog('editorialRequest', { type: 'collection', seriesId: s.id }) },
    { label: s.reviewChanges > 0 ? `Ask a writer to review the Scope (${s.reviewChanges} change${s.reviewChanges === 1 ? '' : 's'})…` : 'Ask a writer to rewrite the Scope…', icon: 'quill', disabled: !s.parts.length, onClick: () => st.openDialog('editorialRequest', { type: 'scope', seriesId: s.id }) },
    { label: 'More', icon: 'more', sub: () => [
      { label: 'Duplicate structure', icon: 'copy', onClick: async () => { const r = await act('duplicateSeriesStructure', s.id); if (r?.data) st.set({ seriesTarget: r.data as number, partFocus: null }) } },
      { label: 'Retire…', onClick: () => void retireSeries(s) }
    ] }
  ], [{ label: 'Delete…', icon: 'trash', onClick: () => void deleteSeries(s) }])
}

/** Story row menu (Overhaul 2 §3.4). */
function storyMenu(s: Series, p: SeriesPart): MenuItem[] {
  const st = useStore.getState()
  return capMenu([
    { head: partPath(s, p.id) },
    { label: 'New sub-Story', icon: 'plus', disabled: p.depth >= PART_MAX_DEPTH, onClick: () => void newPart(s, p.id) },
    { label: 'Rename', icon: 'pencil', key: 'F2', onClick: () => st.set({ partRename: p.id }) },
    { label: 'Make a sub-Story from', icon: 'plus', disabled: p.depth >= PART_MAX_DEPTH, sub: () => makeStoryMenu(s, p.id) },
    { label: 'Select its photos', icon: 'check', onClick: () => st.select(partPhotos(s, p.id, true)) },
    { label: p.kind === 'feature' ? 'Make it an ordinary Story' : 'Make it a Feature Story', icon: 'book', onClick: () => void act('updateSeriesPart', s.id, p.id, { kind: p.kind === 'feature' ? 'part' : 'feature' }) },
    { label: 'Sites…', icon: 'globe', sub: () => [...cmd.chooseSitesMenu('story', [p.id]), { sep: true }, { label: 'Publish on all allowed sites', icon: 'globe', disabled: !s.sites.length, onClick: () => void cmd.publishStory(s.id, [p.id], true) }] },
    { label: 'Editorial request…', icon: 'quill', onClick: () => st.openDialog('editorialRequest', { type: 'story', seriesId: s.id, partId: p.id }) },
    { label: 'Make the map set…', icon: 'map', onClick: () => void makeMapSet(p.id) },
    { label: 'Identify every photo…', icon: 'eye', onClick: () => st.openDialog('identifyStory', { seriesId: s.id, partId: p.id }) },
    ...(p.reviewChanges > 0 && s.parts.some((x) => x.parentId === p.id) ? [{ label: 'Ask a writer to review its narrative…', icon: 'quill', onClick: () => st.openDialog('editorialRequest', { type: 'scope', seriesId: s.id, partId: p.id }) }] : [])
  ], [{ label: 'Delete Story…', icon: 'trash', onClick: () => void deletePart(s, p) }])
}

/** "Not in a Story" header menu. */
function restMenu(s: Series): MenuItem[] {
  const st = useStore.getState()
  return [
    { head: 'Collection pool (not in a Story)' },
    { label: 'Select all', icon: 'check', onClick: () => st.select(notInPart(s)) },
    { label: 'New Story from these…', icon: 'plus', onClick: () => { st.select([...st.selected].filter((id) => notInPart(s).includes(id)).length ? [...st.selected] : notInPart(s)); makeStoryMenu(s, null)[0].onClick?.() } },
    { label: 'Make Stories from keywords…', icon: 'tag', sub: () => makeStoryMenu(s, null)[1].sub!() }
  ]
}

function CollectionRow({ s, on, byId }: { s: Series; on: boolean; byId: Map<number, PhotoRow> }) {
  const ui = useStore((st) => st.ui)
  const setUi = useStore((st) => st.setUi)
  const focus = useStore((st) => st.partFocus)
  const rename = useStore((st) => st.partRename)
  const sites = useStore((st) => st.sites)
  const ctx = useCtx()
  const set = useStore.getState().set
  const [drop, setDrop] = useState<{ id: number | 'series' | 'none'; where: 'in' | 'before' | 'after' } | null>(null)
  const [pick, setPick] = useState<number[]>([]) // 0.14: Stories picked with Ctrl+click, for Sites… on many at once
  const openKey = `c${s.id}`
  const open = ui.seriesOpen[openKey] ?? on
  const ed = useEdStates(open ? s : undefined)
  const cover = s.coverPhotoId !== null ? byId.get(s.coverPhotoId) : s.members.length ? byId.get(s.members[0]) : undefined
  const url = cover ? thumbUrl(cover.id, cover.thumbVer) : null
  const live = s.sitesLive.length > 0
  const ticked = s.sites.length > 0
  const siteNames = sites.filter((x) => s.sites.includes(x.id) || s.sitesLive.includes(x.id)).map((x) => x.name).join(', ')
  const rest = notInPart(s).length
  const choose = (pf: number | 'none' | null): void => set({ seriesTarget: s.id, partFocus: pf })
  const focusPart = on && typeof focus === 'number' ? s.parts.find((p) => p.id === focus) : undefined
  useEffect(() => { if (on && typeof focus === 'number' && !focusPart) set({ partFocus: null }) }, [on, focus, focusPart, set])

  const dropPart = (e: React.DragEvent, target: SeriesPart | null, where: 'in' | 'before' | 'after'): boolean => {
    const raw = e.dataTransfer.getData(PART_DRAG)
    if (!raw) return false
    e.preventDefault()
    const id = Number(raw)
    if (!s.parts.some((x) => x.id === id)) return true
    if (target === null) { void act('moveSeriesPart', s.id, id, null, null); return true }
    if (target.id === id) return true
    if (where === 'in') void act('moveSeriesPart', s.id, id, target.id, null)
    else {
      const sibs = partKids(s, target.parentId)
      const i = sibs.findIndex((x) => x.id === target.id)
      const before = where === 'before' ? target.id : sibs[i + 1]?.id ?? null
      void act('moveSeriesPart', s.id, id, target.parentId, before === id ? null : before)
    }
    return true
  }
  const dropPhotos = (e: React.DragEvent, to: number | null): void => {
    const ids = dragIds(e)
    if (!ids) return
    e.preventDefault()
    const a = dropAction({ ctrl: e.ctrlKey, shift: e.shiftKey, right: e.altKey, fromOutside: !e.dataTransfer.types.includes(FROM_PART) })
    void doDrop(s, ids, e.dataTransfer.getData(FROM_PART), to, a, { x: e.clientX, y: e.clientY })
  }
  const zone = (e: React.DragEvent): 'in' | 'before' | 'after' => {
    if (!e.dataTransfer.types.includes(PART_DRAG)) return 'in'
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const y = (e.clientY - r.top) / r.height
    return y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'in'
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (!focusPart || rename !== null) return
    if (e.key === 'F2') { e.preventDefault(); set({ partRename: focusPart.id }) }
    else if (e.key === 'Delete') { e.preventDefault(); void deletePart(s, focusPart) }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const sibs = partKids(s, focusPart.parentId)
      const i = sibs.findIndex((x) => x.id === focusPart.id)
      if (e.key === 'ArrowUp' && i > 0) void act('moveSeriesPart', s.id, focusPart.id, focusPart.parentId, sibs[i - 1].id)
      if (e.key === 'ArrowDown' && i < sibs.length - 1) void act('moveSeriesPart', s.id, focusPart.id, focusPart.parentId, sibs[i + 2]?.id ?? null)
    }
  }
  const thumb = (id: number | null): React.ReactNode => {
    const p = id !== null ? byId.get(id) : undefined
    const u = p ? thumbUrl(p.id, p.thumbVer) : null
    return <span className="st-thumb">{u ? <img src={u} alt="" /> : null}</span>
  }
  const visibleParts = s.parts.filter((p) => {
    let x = p.parentId !== null ? s.parts.find((y) => y.id === p.parentId) : undefined
    while (x) { if (ui.seriesOpen[`p${x.id}`] === false) return false; x = x.parentId !== null ? s.parts.find((y) => y.id === x!.parentId) : undefined }
    return true
  })
  return (
    <div className="col-block" tabIndex={-1} onKeyDown={onKey}>
      <div className={'sm-row' + (on && focus === null ? ' on' : '') + (drop?.id === 'series' ? ' drop-in' : '')}
        onClick={() => { choose(null); if (!open) setUi({ seriesOpen: { ...ui.seriesOpen, [openKey]: true } }) }}
        onDoubleClick={() => cmd.showSeriesInLibrary(s.id)} onContextMenu={(e) => openMenu(e, collectionMenu(s))}
        onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE) || e.dataTransfer.types.includes(PART_DRAG)) { e.preventDefault(); showBadge(e); setDrop({ id: 'series', where: 'in' }) } }}
        onDragLeave={() => setDrop(null)}
        onDrop={(e) => { setDrop(null); hideBadge(); if (!dropPart(e, null, 'in')) { const ids = dragIds(e); if (ids) { e.preventDefault(); if (!e.dataTransfer.types.includes(FROM_PART)) void cmd.addToSeries(s.id, ids) } } }}
        title="Click to open · double-click to show its photos in the Library · right-click for more · drop photos from elsewhere to add them">
        <span className="caret" onClick={(e) => { e.stopPropagation(); setUi({ seriesOpen: { ...ui.seriesOpen, [openKey]: !open } }) }}><Icon name={open ? 'down' : 'right'} size={12} stroke={2} /></span>
        <div className="sm-thumb">{url ? <img src={url} alt="" /> : <div className="ph" />}
          {s.privacy === 'private' && <span className="badge private" title="Private Collection"><Icon name="lock" size={10} /></span>}
        </div>
        <div className="sm-text">
          <div className="sm-label"><span className="mono">COL-{seriesNumber(s.publicId)}</span> {s.shortName}
            {(live || ticked) && <span className={'sm-globe' + (live ? ' live' : '')} title={`${live ? 'Live' : 'Ticked'} on ${siteNames}`}><Icon name="globe" size={11} fill={live} /></span>}
            {ed.collection && open && <span className={'ed-dot ' + ed.collection} title={`Collection: ${ED_WORDS[ed.collection]}`} />}
            <span className={'sm-status ' + s.status}>{s.status}</span></div>
          <div className="sm-title">{s.title}</div>
          <div className="sm-meta">{s.members.length} photo{s.members.length === 1 ? '' : 's'} · {s.parts.length} {s.parts.length === 1 ? 'Story' : 'Stories'}{rest ? ` · ${rest} not in a Story` : ''} · {s.privacy}
            {s.primaryNodeId !== null && <> · <span title={pathLabel(s.primaryNodeId, ctx.nodeById)}>{ctx.nodeById.get(s.primaryNodeId)?.label}</span></>}</div>
        </div>
      </div>
      {open && (
        <div className="st-tree">
          <div className={'st-row rest' + (on && focus === 'none' ? ' on' : '') + (drop?.id === 'none' ? ' drop-in' : '')} onClick={() => choose('none')}
            onContextMenu={(e) => { choose('none'); openMenu(e, restMenu(s)) }}
            onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); showBadge(e); setDrop({ id: 'none', where: 'in' }) } }} onDragLeave={() => setDrop(null)}
            onDrop={(e) => { setDrop(null); hideBadge(); dropPhotos(e, null) }}
            title="The Collection pool: photos gathered for the Collection but not yet in a Story. They never publish. Drop photos here to take them out of the Story they came from.">
            <span className="st-thumb ghost"><Icon name="image" size={12} /></span>
            <span className="st-name muted">Collection pool</span>
            <span className="st-n">{rest}</span>
          </div>
          {visibleParts.map((p) => {
            const hasKids = s.parts.some((x) => x.parentId === p.id)
            const kOpen = ui.seriesOpen[`p${p.id}`] !== false
            const st = ed.stories[p.id]
            return (
              <div key={p.id} className={'st-row' + (on && focus === p.id ? ' on' : '') + (pick.includes(p.id) ? ' picked' : '') + (drop?.id === p.id ? ' drop-' + drop.where : '')} style={{ paddingLeft: 4 + p.depth * 16 }}
                draggable={rename !== p.id}
                onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(PART_DRAG, String(p.id)); e.dataTransfer.effectAllowed = 'move' }}
                onDragOver={(e) => { e.preventDefault(); if (e.dataTransfer.types.includes(DRAG_TYPE)) showBadge(e); const w = zone(e); if (drop?.id !== p.id || drop.where !== w) setDrop({ id: p.id, where: w }) }}
                onDragLeave={() => setDrop(null)}
                onDrop={(e) => { const w = zone(e); setDrop(null); hideBadge(); if (!dropPart(e, p, w)) dropPhotos(e, p.id) }}
                onClick={(e) => { if (e.ctrlKey || e.metaKey) { setPick((x) => { const base = x.length ? x : typeof focus === 'number' && s.parts.some((y) => y.id === focus) ? [focus] : []; return base.includes(p.id) ? base.filter((y) => y !== p.id) : [...base, p.id] }); return } setPick([]); choose(p.id) }}
                onDoubleClick={() => set({ partRename: p.id })}
                onContextMenu={(e) => {
                  if (pick.length > 1 && pick.includes(p.id)) { openMenu(e, [{ head: `${pick.length} Stories` }, { label: 'Sites…', icon: 'globe', sub: () => cmd.chooseSitesMenu('story', pick) }, { label: 'Clear the pick', icon: 'x', onClick: () => setPick([]) }]); return }
                  choose(p.id); openMenu(e, storyMenu(s, p))
                }}
                title={`${partPath(s, p.id)} · ${p.count} photo${p.count === 1 ? '' : 's'}${st ? ` · ${ED_WORDS[st]}` : ''}. Drag to reorder or nest (Alt+Up/Down); drop photos to move them here (Ctrl = copy, Alt = ask).`}>
                <span className="caret" style={{ visibility: hasKids ? 'visible' : 'hidden' }} onClick={(e) => { e.stopPropagation(); setUi({ seriesOpen: { ...ui.seriesOpen, [`p${p.id}`]: !kOpen } }) }}><Icon name={kOpen ? 'down' : 'right'} size={11} stroke={2} /></span>
                {thumb(p.cover)}
                {rename === p.id
                  ? <RenameBox value={p.name} onDone={(v) => { set({ partRename: null }); if (v !== null && v.trim() && v.trim() !== p.name) void act('updateSeriesPart', s.id, p.id, { name: v }) }} />
                  : <span className="st-name">{p.name}</span>}
                <StoryMarks p={p} />
                {st && <span className={'ed-dot ' + st} title={ED_WORDS[st]} />}
                {p.kind === 'feature' && <span className="st-feature" title={`Feature Story: ${p.slug}`}>Feature</span>}
                <span className="st-n" title={p.members.length !== p.count ? `${p.members.length} of its own, ${p.count} with sub-Stories` : undefined}>{p.count}</span>
              </div>
            )
          })}
          <div className="st-add">
            <button className="linkbtn" onClick={() => { choose(focusPart ? focusPart.id : null); void newPart(s, focusPart ? focusPart.parentId : null) }}><Icon name="plus" size={11} />New Story</button>
            {focusPart && focusPart.depth < PART_MAX_DEPTH && <button className="linkbtn" onClick={() => void newPart(s, focusPart.id)}><Icon name="plus" size={11} />New sub-Story in “{focusPart.name}”</button>}
          </div>
        </div>
      )}
    </div>
  )
}

function RenameBox({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  const finish = (v: string | null): void => { if (done.current) return; done.current = true; onDone(v) }
  return (
    <input ref={ref} className="field st-rename" defaultValue={value} onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finish((e.target as HTMLInputElement).value); if (e.key === 'Escape') finish(null) }}
      onBlur={(e) => finish(e.target.value)} />
  )
}

// ---------------------------------------------------------------- middle: sections

function Sections({ s }: { s: Series }) {
  const focus = useStore((st) => st.partFocus)
  const byId = useStore((st) => st.byId)
  const selected = useStore((st) => st.selected)
  const ui = useStore((st) => st.ui)
  const setUi = useStore((st) => st.setUi)
  const profile = ui.tiles.collections
  const ctx = useCtx()
  const shared = useTileShared()
  const [active, setActive] = useState<Sec | null>(null)
  const [width, setWidth] = useState(600)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const part = typeof focus === 'number' ? s.parts.find((p) => p.id === focus) : undefined
  // Which sections: a Collection = Not in a Story + every Story; a Story = its own photos + its sub-Stories; Not in a Story = only it.
  const secs: { key: Sec; part?: SeriesPart; ids: number[]; depth: number }[] = useMemo(() => {
    if (focus === 'none') return [{ key: 'none', ids: notInPart(s), depth: 0 }]
    if (part) {
      const out: { key: Sec; part?: SeriesPart; ids: number[]; depth: number }[] = [{ key: part.id, part, ids: part.members, depth: 0 }]
      const walk = (pid: number, d: number): void => { for (const k of partKids(s, pid)) { out.push({ key: k.id, part: k, ids: k.members, depth: d }); walk(k.id, d + 1) } }
      walk(part.id, 1)
      return out
    }
    return [{ key: 'none' as Sec, ids: notInPart(s), depth: 0 }, ...s.parts.map((p) => ({ key: p.id as Sec, part: p, ids: p.members, depth: p.depth - 1 }))]
  }, [s, part, focus])
  const allIds = useMemo(() => [...new Set(secs.flatMap((x) => x.ids))], [secs])
  cmd.setDisplayed('series', allIds)
  const openKey = (k: Sec): string => `s${s.id}:${k}`
  const isOpen = (sec: { key: Sec; ids: number[] }): boolean => ui.seriesOpen[openKey(sec.key)] ?? (sec.key === 'none' ? sec.ids.length > 0 : true)
  const setAll = (v: boolean): void => setUi({ seriesOpen: { ...ui.seriesOpen, ...Object.fromEntries(secs.map((x) => [openKey(x.key), v])) } })
  const tileW = TILE_SIZES[profile.size] ?? 205
  const cols = Math.max(1, Math.floor((width - 28) / tileW))
  const w = Math.min(Math.round(tileW * 1.25), Math.floor((width - 28) / cols))
  const h = tileHeight(w, profile)
  const label = part ? partPath(s, part.id) : focus === 'none' ? 'Collection pool' : s.title
  const edPart = useStore((st) => editedStory(st)?.part)
  const edKey: Sec | null = edPart ? edPart.id : null
  const selIn = allIds.filter((id) => selected.has(id)).length
  // Ctrl+X / Ctrl+C / Ctrl+V on the section in focus.
  const onKey = (e: React.KeyboardEvent): void => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
    const k = e.key.toLowerCase()
    const ids = [...useStore.getState().selected].filter((id) => s.members.includes(id))
    if ((k === 'x' || k === 'c') && ids.length) {
      e.preventDefault()
      clip = { sid: s.id, ids, from: typeof active === 'number' ? active : null, mode: k === 'x' ? 'move' : 'copy' }
      useStore.getState().noteAction(`${k === 'x' ? 'Cut' : 'Copied'} ${ids.length} photo${ids.length === 1 ? '' : 's'}: click a section and press Ctrl+V`)
    } else if (k === 'v' && clip && clip.sid === s.id && active !== null) {
      e.preventDefault()
      const c = clip
      void doDrop(s, c.ids, c.from === null ? 'none' : String(c.from), active === 'none' ? null : active, c.mode)
      if (c.mode === 'move') clip = null
    }
  }
  return (
    <>
      <div className="sm-bar">
        <div className="sm-ptitle" title={label}>{label}<span className="n">{allIds.length}{selIn ? ` · ${selIn} selected` : ''}</span></div>
        <span className="grow" />
        {secs.length > 1 && <><button className="linkbtn" onClick={() => setAll(true)}>Expand all</button><button className="linkbtn" onClick={() => setAll(false)}>Collapse all</button></>}
        <input className="slider" type="range" min={0} max={6} value={profile.size} style={{ width: 70 }} title="Thumbnail size (Settings › Thumbnails for what they show)" onChange={(e) => useStore.getState().setTile('collections', { size: Number(e.target.value) })} />
        <button className="iconbtn" title="Select: all, none, or the inverse" onClick={(e) => openMenuAt(e.currentTarget, selectMenu())}><Icon name="check" /></button>
        <button className="iconbtn" title="Show the Collection's photos in the Library" onClick={() => cmd.showSeriesInLibrary(s.id)}><Icon name="image" /></button>
      </div>
      <div className="sm-scroll pad" ref={ref} tabIndex={0} onKeyDown={onKey}
        onMouseDown={(e) => { if (e.target === e.currentTarget) useStore.getState().select([]) }}>
        {s.members.length === 0 && <div className="muted" style={{ padding: '24px 6px', fontSize: 12.5 }}>No photos yet. Drag photos here from the Library or a Working group, or use Add to › Collection there.</div>}
        {secs.map((sec) => (
          <Section key={String(sec.key)} s={s} sec={sec} open={isOpen(sec)} active={active === sec.key} edited={edKey === sec.key}
            onActivate={() => {
              // 0.9.1: whatever you click in the middle pane is what the Collection/Story tab edits.
              setActive(sec.key)
              const want = sec.part ? sec.part.id : 'collection'
              const stt = useStore.getState()
              if (stt.storyEdit !== want) stt.set({ storyEdit: want })
            }}
            onEdit={() => {
              setActive(sec.key)
              const stt = useStore.getState()
              stt.set({ storyEdit: sec.part ? sec.part.id : 'collection' })
              if (!isOpen(sec)) setUi({ seriesOpen: { ...ui.seriesOpen, [openKey(sec.key)]: true } })
              // 0.10: a Story heading brings the Story tab forward; the Collection pool the Collection tab.
              stt.openInspector(sec.part ? 'story' : 'collection')
            }}
            onToggle={() => setUi({ seriesOpen: { ...ui.seriesOpen, [openKey(sec.key)]: !isOpen(sec) } })}
            w={w} h={h} byId={byId} ctx={ctx} shared={shared} />
        ))}
      </div>
    </>
  )
}

function Section({ s, sec, open, active, edited, onActivate, onEdit, onToggle, w, h, byId, ctx, shared }: {
  s: Series; sec: { key: Sec; part?: SeriesPart; ids: number[]; depth: number }; open: boolean; active: boolean; edited: boolean
  onActivate: () => void; onEdit: () => void; onToggle: () => void; w: number; h: number; byId: Map<number, PhotoRow>; ctx: ReturnType<typeof useCtx>; shared: ReturnType<typeof useTileShared>
}) {
  const [over, setOver] = useState(false)
  const [mark, setMark] = useState<number | null>(null)
  const list = useMemo(() => sec.ids.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p), [sec.ids, byId])
  const p = sec.part
  const raw = p ? String(p.id) : 'none'
  const to = p ? p.id : null
  const cover = p?.cover != null ? byId.get(p.cover) : undefined
  const cu = cover ? thumbUrl(cover.id, cover.thumbVer) : null
  const onDrop = (e: React.DragEvent): void => {
    setOver(false)
    hideBadge()
    const ids = dragIds(e)
    if (!ids) return
    e.preventDefault()
    const a = dropAction({ ctrl: e.ctrlKey, shift: e.shiftKey, right: e.altKey, fromOutside: !e.dataTransfer.types.includes(FROM_PART) })
    void doDrop(s, ids, e.dataTransfer.getData(FROM_PART), to, a, { x: e.clientX, y: e.clientY })
  }
  const reorder = (moved: number[], beforeId: number): void => {
    const order = sec.ids.filter((id) => !moved.includes(id))
    const at = order.indexOf(beforeId)
    order.splice(at < 0 ? order.length : at, 0, ...moved)
    if (p) void act('reorderSeriesPart', s.id, p.id, order)
  }
  const allSel = (): void => { const st = useStore.getState(); st.select(sec.ids) }
  return (
    <div className={'sec' + (active ? ' active' : '') + (edited ? ' edited' : '') + (over ? ' drop-in' : '')} style={{ marginLeft: sec.depth * 18 }}
      onMouseDown={onActivate}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); showBadge(e); if (!over) setOver(true) } }}
      onDragLeave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={onDrop}>
      <div className="sec-head" onClick={onEdit} onContextMenu={(e) => { e.preventDefault(); onActivate(); openMenu(e, p ? storyMenu(s, p) : restMenu(s)) }}
        title={p ? 'Click to edit this Story on the right · the arrow folds it' : 'The arrow folds this section'}>
        <span className="caret" onClick={(e) => { e.stopPropagation(); onToggle() }}><Icon name={open ? 'down' : 'right'} size={12} stroke={2} /></span>
        {p ? <span className="st-thumb">{cu ? <img src={cu} alt="" /> : null}</span> : <span className="st-thumb ghost"><Icon name="image" size={12} /></span>}
        <span className={'sec-name' + (p ? '' : ' muted')}>{p ? partPath(s, p.id) : 'Collection pool'}</span>
        {p && <StoryMarks p={p} />}
        {p && p.pins.length > 0 && <span className="sec-pins" title={`${p.pins.length} photo${p.pins.length === 1 ? '' : 's'} pinned for the writer (never published)`}><Icon name="pushpin" size={11} fill />{p.pins.length}</span>}
        {!p && sec.ids.length > 0 && <span className="muted" style={{ fontSize: 11 }}>not in a Story yet · never publishes</span>}
        <span className="st-n">{sec.ids.length}</span>
        <span className="grow" />
        {p && <button className="iconbtn small sec-edit" title="Edit this Story (Story tab on the right)" onClick={(e) => { e.stopPropagation(); onEdit() }}><Icon name="pencil" size={12} /></button>}
        <button className="linkbtn" title="Select every photo in this section" onClick={(e) => { e.stopPropagation(); allSel() }}><Icon name="check" size={11} />Select all</button>
      </div>
      {open && (
        <div className="sec-body">
          {!list.length && <div className="sec-empty">Drop photos here</div>}
          {list.map((ph) => (
            <PhotoTile key={ph.id} p={ph} w={w} h={h} place="collections" ctx={ctx} className={mark === ph.id ? 'drop-before' : undefined}
              extras={{ ...shared.extras(ph), roles: rolesIn(ph, s, p) }}
              pin={p ? { on: p.pins.some((x) => x.photoId === ph.id), note: p.pins.find((x) => x.photoId === ph.id)?.note ?? '', toggle: () => {
                const st = useStore.getState()
                const on = p.pins.some((x) => x.photoId === ph.id)
                const ids = st.selected.has(ph.id) ? [...st.selected].filter((id) => sec.ids.includes(id)) : [ph.id]
                void act('setPins', p.id, ids, !on)
              } } : undefined}
              dnd={{
                draggable: true,
                onDragStart: (e) => { startDrag(e, ph.id); e.dataTransfer.setData(FROM_PART, raw); try { dragCount = JSON.parse(e.dataTransfer.getData(DRAG_TYPE)).length } catch { dragCount = 1 } },
                onDragOver: (e) => { if (p && e.dataTransfer.types.includes(FROM_PART) && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); showBadge(e); setMark(ph.id) } },
                onDragLeave: () => setMark(null),
                onDrop: (e) => {
                  setMark(null)
                  // Same section, no keys: reorder. Otherwise the section's drop does the move or copy.
                  if (!p || e.dataTransfer.getData(FROM_PART) !== raw || e.ctrlKey || e.altKey) return
                  const ids = dragIds(e)
                  if (!ids) return
                  e.preventDefault(); e.stopPropagation(); hideBadge(); setOver(false)
                  if (!ids.includes(ph.id)) reorder(ids.filter((id) => sec.ids.includes(id)), ph.id)
                }
              }}
              onMouseDown={(e) => { if (e.button === 0) clickSelect(e, ph.id, list) }}
              onDoubleClick={() => { const st = useStore.getState(); st.set({ workspace: 'library', view: 'single' }); st.setSource({ kind: 'series', id: s.id }); st.select([ph.id], ph.id) }}
              onContextMenu={(e) => { const st = useStore.getState(); if (!st.selected.has(ph.id)) st.select([ph.id], ph.id); openMenu(e, gridMenu(s, p)) }} />
          ))}
        </div>
      )}
    </div>
  )
}

/** "Make a Story from…" (spec §4): the selected photos, a keyword its photos carry, or a Working group. `parentId` null = top level. */
export function makeStoryMenu(s: Series, parentId: number | null): MenuItem[] {
  const st = useStore.getState()
  const sel = [...st.selected].filter((id) => s.members.includes(id))
  const fromPhotos = async (): Promise<void> => {
    const name = await prompt('New Story from these photos', '', `${sel.length} selected photo${sel.length === 1 ? '' : 's'} of this Collection go into it.`, 'Make Story')
    if (!name?.trim()) return
    const r = await act('storyFromPhotos', s.id, sel, name.trim(), parentId)
    if (r?.data) st.set({ partFocus: r.data as number })
  }
  return [
    { label: `These ${sel.length} photo${sel.length === 1 ? '' : 's'}…`, icon: 'image', disabled: !sel.length, onClick: () => void fromPhotos() },
    {
      label: 'A keyword', icon: 'tag', sub: () => {
        // Facet keywords its photos carry, most used first (counted on the photos themselves).
        const facet = new Set(st.trees.filter((t) => t.kind === 'facet').map((t) => t.id))
        const nodes = new Map(st.nodes.map((n) => [n.id, n]))
        const count = new Map<number, number>()
        for (const id of s.members) for (const nid of st.byId.get(id)?.nodes ?? []) { const n = nodes.get(nid); if (n && facet.has(n.treeId) && !n.retired && n.label.toLowerCase() !== 'unsorted') count.set(nid, (count.get(nid) ?? 0) + 1) }
        const list = [...count].sort((a, b) => b[1] - a[1]).slice(0, 24)
        if (!list.length) return [{ head: 'No Facet keywords on these photos yet' }]
        return [{ head: 'Its Primary Facet will be the keyword' }, ...list.map(([nid, n]) => ({ label: `${nodes.get(nid)!.label} (${n})`, onClick: async () => { const r = await act('storyFromKeyword', s.id, nid, parentId); if (r?.data) st.set({ partFocus: r.data as number }) } }))]
      }
    },
    {
      label: 'A Working group', icon: 'group', disabled: !st.groups.length, sub: () => st.groups.map((g) => {
        const n = g.ids.filter((id) => s.members.includes(id)).length
        return { label: `${g.code}${g.name ? ` ${g.name}` : ''} (${n} in this Collection)`, disabled: !n, onClick: async () => { const r = await act('storyFromGroup', s.id, g.id, parentId); if (r?.data) st.set({ partFocus: r.data as number }) } }
      })
    }
  ]
}

/** Right-click on photos in the Collections module: the photo menu everywhere, with this place's block (Overhaul 2 §3.3). */
function gridMenu(s: Series, part: SeriesPart | undefined): MenuItem[] {
  const ids = [...useStore.getState().selected].filter((id) => s.members.includes(id))
  const from = part?.id ?? null
  const n = ids.length
  const key = part ? ids.every((id) => part.keyPhotos.includes(id)) : false
  const place: MenuItem[] = [
    { label: 'Move to Story', icon: 'right', sub: () => [{ head: part ? `Out of "${part.name}", into…` : 'Out of their other Stories, into…' }, ...partTreeMenu(s, (pid) => void act('movePhotosToPart', s.id, ids, from, pid), from)] },
    { label: 'Copy to Story', icon: 'copy', sub: () => [{ head: 'Also into… (they stay where they are)' }, ...partTreeMenu(s, (pid) => void act('copyPhotosToPart', s.id, ids, pid), from)] },
    ...(part ? [{ label: 'Take out of this Story', icon: 'x', onClick: () => void act('takeOutOfPart', s.id, part.id, ids) }] : []),
    ...(part ? [{
      label: 'Role in this Story', icon: 'star', sub: () => [
        { head: `In "${part.name}" only` },
        { label: 'Cover', icon: 'image', disabled: n !== 1, onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'cover') },
        { label: key ? 'Key (already)' : 'Key', icon: 'star', disabled: key, onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'key') },
        { label: 'Supporting', disabled: !ids.some((id) => part.keyPhotos.includes(id)), onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'supporting') },
        ...(part.kind === 'feature' ? [{ label: 'Feature note… (Collection tab)', icon: 'pencil', disabled: n !== 1, onClick: () => useStore.getState().openInspector('collection') }] : [])
      ]
    }] : []),
    ...(part ? [{ label: ids.every((id) => part.pins.some((x) => x.photoId === id)) ? 'Editorial › Unpin' : 'Editorial › Pin for writer', icon: 'pushpin', disabled: !n, onClick: () => void act('setPins', part.id, ids, !ids.every((id) => part.pins.some((x) => x.photoId === id))) }] : []),
    { label: 'Make a Story from these…', icon: 'plus', disabled: !n, onClick: () => makeStoryMenu(s, part && part.depth < PART_MAX_DEPTH ? part.id : null)[0].onClick?.() },
    { label: 'Make the Collection cover', icon: 'image', disabled: n !== 1, onClick: () => void act('updateSeries', s.id, { coverPhotoId: ids[0] }) }
  ]
  const remove: MenuItem[] = [{ label: 'Remove from Collection…', icon: 'trash', onClick: async () => {
    if (await confirm(`Remove ${n === 1 ? 'this photo' : `${n} photos`} from the Collection?`, 'They leave the Collection and every Story in it. The photos themselves are not affected. You can undo this.', 'Remove', true)) void act('removeFromSeries', s.id, ids)
  } }]
  return assemblePhotoMenu(n === 1 ? '1 photo' : `${n} photos`, part ? 'In this Story' : 'In this Collection', place, cmd.photoAlways(ids), remove)
}

/** A Story row's marks (0.9): its Primary Facet in that Facet's colour (hover: all its Facets) and whether it publishes. */
function StoryMarks({ p }: { p: SeriesPart }) {
  const ctx = useCtx()
  const n = p.primaryNodeId !== null ? ctx.nodeById.get(p.primaryNodeId) : undefined
  const t = n ? ctx.trees.find((x) => x.id === n.treeId) : undefined
  const names = (ids: number[]): string => ids.map((id) => ctx.nodeById.get(id)?.label).filter(Boolean).join(', ')
  const tip = n ? `Primary: ${pathLabel(n.id, ctx.nodeById)}${p.secondary.length ? `\nSecondary: ${names(p.secondary)}` : ''}${p.supporting.length > p.secondary.length ? `\nKeywords: ${names(p.supporting.filter((x) => !p.secondary.includes(x)))}` : ''}` : 'No Primary Facet yet'
  return (
    <>
      <span className="st-facet" title={tip} style={{ color: t ? facetColor(t.key) : 'var(--muted)' }}>{t ? <Icon name={treeIcon(t.key, t.icon)} size={11} /> : <span className="st-nofacet">?</span>}</span>
      {p.published && <span className="st-has" title="Set to Publish on at least one site (Story tab › Sites)"><Icon name="globe" size={10} /></span>}
      {p.stage !== 'growing' && <span className={'st-stage ' + p.stage} title={`Stage: ${STAGE_LABEL[p.stage]}${p.stage === 'seed' ? ' (an idea; never publishes)' : ''}`}>{STAGE_LABEL[p.stage][0]}</span>}
      {p.reviewChanges > 0 && <span className="st-review" title={`Needs review: ${p.reviewChanges} change${p.reviewChanges === 1 ? '' : 's'} below since its narrative was written`} />}
    </>
  )
}
