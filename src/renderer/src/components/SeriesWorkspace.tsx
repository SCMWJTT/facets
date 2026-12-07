// The Series module (0.7.0): the Series list, the Series' Structure (its Part tree) above the photos of whatever is in
// focus, and the normal inspector (Details, Locate, Shoot) with a Series tab that edits the Series or the Part in focus.
//
//  Left:          every Series, grouped by Primary Facet. "New Series" makes an empty one and opens it.
//  Middle top:    Structure: the Series, "Not in a part", then Parts and sub-parts (three levels at most).
//  Middle bottom: Photos of what is selected in the Structure. Drag onto a Part = move, Ctrl+drag = copy.
//  Right:         the inspector, kept while working in Series (the owner asked for this).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PhotoRow, Series, SeriesPart } from '@shared/types'
import { PART_MAX_DEPTH } from '@shared/types'
import { seriesNumber } from '@shared/shortname'
import { act, thumbUrl } from '../api'
import { useStore, colorOf } from '../store'
import { notInPart, partBranch, partKids, partPath, partPhotos, partsOfPhoto, pathLabel, useCtx, visibleTrees } from '../logic'
import { Icon, facetColor, treeIcon } from './Icon'
import { deletePart, deleteSeries, newPart, partTreeMenu, retireSeries } from './SeriesEditor'
import { clickSelect, selectMenu, startDrag } from './LibraryView'
import { Inspector } from './Inspector'
import { confirm, openMenu, openMenuAt, prompt, Splitter, type MenuItem } from './ui'
import { DRAG_TYPE, dragIds } from './Navigator'
import * as cmd from '../commands'

const PART_DRAG = 'application/x-facets-part'
const FROM_PART = 'application/x-facets-from-part'

export function SeriesWorkspace() {
  const series = useStore((s) => s.series)
  const target = useStore((s) => s.seriesTarget)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const current = target !== null && series.some((s) => s.id === target) ? target : series[0]?.id ?? null
  const cur = current !== null ? series.find((s) => s.id === current) : undefined
  const maxW = Math.round(window.innerWidth * 0.55)
  return (
    <div className="main series-mod">
      <SeriesList current={current} />
      <Splitter side="l" onDrag={(dx) => setUi({ seriesListW: Math.max(240, Math.min(maxW, useStore.getState().ui.seriesListW + dx)) })} />
      <div className="sm-middle" style={{ width: ui.seriesPhotosW }}>
        {cur ? (
          <>
            <div className="panel sm-structure" style={{ height: ui.seriesTreeH }}><Structure s={cur} /></div>
            <HSplit onDrag={(dy) => setUi({ seriesTreeH: Math.max(120, Math.min(window.innerHeight - 260, useStore.getState().ui.seriesTreeH + dy)) })} />
            <div className="panel sm-photos"><SeriesPhotos s={cur} /></div>
          </>
        ) : <div className="panel grow"><div className="muted" style={{ padding: 20 }}>Choose a Collection on the left, or make a new one.</div></div>}
      </div>
      <Splitter side="l" onDrag={(dx) => setUi({ seriesPhotosW: Math.max(320, Math.min(maxW + 200, useStore.getState().ui.seriesPhotosW + dx)) })} />
      <div className={'panel insp sm-editor' + (ui.inspWidth > 620 ? ' wide' : '')}>
        <Inspector seriesModule={cur?.id ?? null} />
      </div>
    </div>
  )
}

/** A horizontal splitter (drag up and down). */
function HSplit({ onDrag }: { onDrag: (dy: number) => void }) {
  const start = (e: React.MouseEvent): void => {
    e.preventDefault()
    let y = e.clientY
    const move = (ev: MouseEvent): void => { onDrag(ev.clientY - y); y = ev.clientY }
    const up = (): void => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  return <div className="hsplit" onMouseDown={start} title="Drag to resize" />
}

// ---------------------------------------------------------------- left: the list

function SeriesList({ current }: { current: number | null }) {
  const series = useStore((s) => s.series)
  const byId = useStore((s) => s.byId)
  const sites = useStore((s) => s.sites)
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
  const choose = (id: number): void => useStore.getState().set({ seriesTarget: id, partFocus: null })
  const isOpen = (k: string): boolean => ui.seriesOpen[k] ?? true
  const menu = (s: Series): MenuItem[] => [
    { head: `COL-${seriesNumber(s.publicId)}: ${s.shortName}` },
    { label: 'Open', icon: 'series', onClick: () => choose(s.id) },
    { label: 'Rename…', icon: 'pencil', onClick: async () => { const t = await prompt('Rename the Collection', s.title, 'The title must be unique among your Collections.', 'Rename'); if (t && t.trim() && t.trim() !== s.title) void act('updateSeries', s.id, { title: t }) } },
    { label: 'Duplicate structure', icon: 'copy', onClick: async () => { const r = await act('duplicateSeriesStructure', s.id); if (r?.data) choose(r.data as number) } },
    { label: 'Make a Story from', icon: 'plus', sub: () => makeStoryMenu(s, null) },
    { label: 'Editorial request (everything)…', icon: 'quill', onClick: () => useStore.getState().openDialog('editorialRequest', { type: 'collection', seriesId: s.id }) },
    { label: 'Retire…', onClick: () => void retireSeries(s) },
    { sep: true },
    { label: 'Delete…', icon: 'trash', onClick: () => void deleteSeries(s) },
    ...cmd.seriesSitesMenu(s.id)
  ]
  return (
    <div className="panel sm-list" style={{ width: ui.seriesListW }}>
      <div className="sm-bar">
        <div className="search">
          <Icon name="search" size={15} />
          <input className="field" placeholder="Search Collections…" value={q} onChange={(e) => setQ(e.target.value)} />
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
            {isOpen(g.key) && g.list.map((s) => {
              const cover = s.coverPhotoId !== null ? byId.get(s.coverPhotoId) : s.members.length ? byId.get(s.members[0]) : undefined
              const url = cover ? thumbUrl(cover.id, cover.thumbVer) : null
              const live = s.sitesLive.length > 0
              const ticked = s.sites.length > 0
              const siteNames = sites.filter((x) => s.sites.includes(x.id) || s.sitesLive.includes(x.id)).map((x) => x.name).join(', ')
              return (
                <div key={s.id} className={'sm-row' + (current === s.id ? ' on' : '')} onClick={() => choose(s.id)}
                  onDoubleClick={() => cmd.showSeriesInLibrary(s.id)} onContextMenu={(e) => openMenu(e, menu(s))}
                  onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault() }}
                  onDrop={(e) => { const ids = dragIds(e); if (ids) { e.preventDefault(); void cmd.addToSeries(s.id, ids) } }}
                  title="Click to open · double-click to show its photos in the Library · right-click for more · drop photos to add them">
                  <div className="sm-thumb">{url ? <img src={url} alt="" /> : <div className="ph" />}
                    {s.privacy === 'private' && <span className="badge private" title="Private Collection"><Icon name="lock" size={10} /></span>}
                  </div>
                  <div className="sm-text">
                    <div className="sm-label"><span className="mono">COL-{seriesNumber(s.publicId)}</span> {s.shortName}
                      {(live || ticked) && <span className={'sm-globe' + (live ? ' live' : '')} title={`${live ? 'Live' : 'Ticked'} on ${siteNames}`}><Icon name="globe" size={11} fill={live} /></span>}
                      <span className={'sm-status ' + s.status}>{s.status}</span></div>
                    <div className="sm-title">{s.title}</div>
                    {s.summary ? <div className="sm-sum">{s.summary}</div> : <div className="sm-sum muted">No summary yet</div>}
                    <div className="sm-meta">{s.members.length} photo{s.members.length === 1 ? '' : 's'}{s.parts.length ? ` · ${s.parts.length} ${s.parts.length === 1 ? 'Story' : 'Stories'}` : ''} · {s.privacy}
                      {s.primaryNodeId !== null && <> · <span title={pathLabel(s.primaryNodeId, ctx.nodeById)}>{ctx.nodeById.get(s.primaryNodeId)?.label}</span></>}</div>
                  </div>
                </div>
              )
            })}
            {isOpen(g.key) && !g.list.length && <div className="muted sm-none">None</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- middle top: the Structure

function Structure({ s }: { s: Series }) {
  const focus = useStore((st) => st.partFocus)
  const rename = useStore((st) => st.partRename)
  const byId = useStore((st) => st.byId)
  const [drop, setDrop] = useState<{ id: number | 'series'; where: 'in' | 'before' | 'after' } | null>(null)
  const set = useStore.getState().set
  const focusPart = focus !== null && focus !== 'none' ? s.parts.find((p) => p.id === focus) : undefined
  // A focused Part that no longer exists (deleted, undone) falls back to the whole Series.
  useEffect(() => { if (focus !== null && focus !== 'none' && !focusPart) set({ partFocus: null }) }, [focus, focusPart, set])
  const rest = notInPart(s).length
  const thumb = (id: number | null): React.ReactNode => {
    const p = id !== null ? byId.get(id) : undefined
    const u = p ? thumbUrl(p.id, p.thumbVer) : null
    return <span className="st-thumb">{u ? <img src={u} alt="" /> : null}</span>
  }
  // Photos dropped from the grid: onto a Part = move (Ctrl = copy); onto the Series line or "Not in a part" = out of the Part.
  const dropPhotos = (e: React.DragEvent, to: number | null): boolean => {
    const ids = dragIds(e)
    if (!ids) return false
    e.preventDefault()
    const raw = e.dataTransfer.getData(FROM_PART)
    const from = raw === '' ? null : raw === 'none' || raw === 'series' ? null : Number(raw)
    const outside = ids.filter((id) => !s.members.includes(id))
    if (to === null) {
      if (from !== null) void act('movePhotosToPart', s.id, ids, from, null)
      else if (outside.length) void cmd.addToSeries(s.id, outside)
      return true
    }
    if (e.ctrlKey || e.metaKey || raw === '') void act('copyPhotosToPart', s.id, ids, to)
    else void act('movePhotosToPart', s.id, ids, from, to)
    return true
  }
  const dropPart = (e: React.DragEvent, target: SeriesPart | null, where: 'in' | 'before' | 'after'): boolean => {
    const raw = e.dataTransfer.getData(PART_DRAG)
    if (!raw) return false
    e.preventDefault()
    const id = Number(raw)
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
  const zone = (e: React.DragEvent): 'in' | 'before' | 'after' => {
    if (!e.dataTransfer.types.includes(PART_DRAG)) return 'in'
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const y = (e.clientY - r.top) / r.height
    return y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'in'
  }
  const partMenu = (p: SeriesPart): MenuItem[] => {
    const sel = [...useStore.getState().selected].filter((id) => partPhotos(s, p.id, true).includes(id))
    return [
      { head: partPath(s, p.id) },
      { label: 'New sub-Story', icon: 'plus', disabled: p.depth >= PART_MAX_DEPTH, onClick: () => void newPart(s, p.id) },
      { label: 'Rename', icon: 'pencil', key: 'F2', onClick: () => set({ partRename: p.id }) },
      { label: p.published ? 'Do not publish this Story' : 'Publish this Story', icon: 'globe', onClick: () => void act('setStoryPublished', s.id, [p.id], !p.published) },
      ...(p.depth < PART_MAX_DEPTH ? [{ label: 'Make a sub-Story from', icon: 'plus', sub: () => makeStoryMenu(s, p.id) }] : []),
      { label: 'Select its photos', icon: 'check', onClick: () => useStore.getState().select(partPhotos(s, p.id, true)) },
      { label: p.kind === 'feature' ? 'Make it an ordinary Story' : 'Make it a Feature Story (long article)', icon: 'book', onClick: () => void act('updateSeriesPart', s.id, p.id, { kind: p.kind === 'feature' ? 'part' : 'feature' }) },
      { label: 'Editorial request…', icon: 'quill', onClick: () => useStore.getState().openDialog('editorialRequest', { type: 'story', seriesId: s.id, partId: p.id }) },
      { sep: true },
      { label: 'Delete Story…', icon: 'trash', onClick: () => void deletePart(s, p) }
    ]
  }
  const parentForNew = focusPart ? focusPart.parentId : null
  return (
    <div className="st" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'F2' && focusPart) { e.preventDefault(); set({ partRename: focusPart.id }) } else if (e.key === 'Delete' && focusPart) { e.preventDefault(); void deletePart(s, focusPart) } }}>
      <div className="sm-bar">
        <b style={{ fontSize: 13 }}>Structure</b>
        <span className="muted" style={{ fontSize: 11.5 }}>{s.parts.length ? `${s.parts.length} ${s.parts.length === 1 ? 'Story' : 'Stories'}` : 'no Stories yet'}</span>
        <span className="grow" />
        <button className="btn small ghost" title={focusPart ? 'A new Story at the top of the level of the selected Story' : 'A new Story at the top level'} onClick={() => void newPart(s, parentForNew)}><Icon name="plus" size={13} />New Story</button>
        <button className="btn small ghost" disabled={!focusPart || focusPart.depth >= PART_MAX_DEPTH} title={!focusPart ? 'Select a Story first' : focusPart.depth >= PART_MAX_DEPTH ? `Stories go at most ${PART_MAX_DEPTH} levels deep` : `A new Story inside "${focusPart.name}"`}
          onClick={() => focusPart && void newPart(s, focusPart.id)}><Icon name="plus" size={13} />New sub-Story</button>
      </div>
      <div className="st-scroll">
        <div className={'st-row series' + (focus === null ? ' on' : '') + (drop?.id === 'series' ? ' drop-in' : '')}
          onClick={() => set({ partFocus: null })}
          onDragOver={(e) => { e.preventDefault(); setDrop({ id: 'series', where: 'in' }) }} onDragLeave={() => setDrop(null)}
          onDrop={(e) => { setDrop(null); if (!dropPart(e, null, 'in')) dropPhotos(e, null) }}
          title="The whole Collection. Drop photos here to take them out of the Story they were shown in.">
          {thumb(s.coverPhotoId ?? s.members[0] ?? null)}
          <span className="st-name"><span className="mono">COL-{seriesNumber(s.publicId)}</span> {s.title}</span>
          <span className="st-n">{s.members.length}</span>
        </div>
        <div className={'st-row rest' + (focus === 'none' ? ' on' : '')} onClick={() => set({ partFocus: 'none' })}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => dropPhotos(e, null)}
          title="Photos of the Collection that are in no Story. New photos land here.">
          <span className="st-thumb ghost"><Icon name="image" size={12} /></span>
          <span className="st-name muted">Not in a Story</span>
          <span className="st-n">{rest}</span>
        </div>
        {s.parts.map((p) => (
          <div key={p.id} className={'st-row' + (focus === p.id ? ' on' : '') + (drop?.id === p.id ? ' drop-' + drop.where : '')} style={{ paddingLeft: 8 + p.depth * 18 }}
            draggable={rename !== p.id}
            onDragStart={(e) => { e.dataTransfer.setData(PART_DRAG, String(p.id)); e.dataTransfer.effectAllowed = 'move' }}
            onDragOver={(e) => { e.preventDefault(); const w = zone(e); if (drop?.id !== p.id || drop.where !== w) setDrop({ id: p.id, where: w }) }}
            onDragLeave={() => setDrop(null)}
            onDrop={(e) => { const w = zone(e); setDrop(null); if (!dropPart(e, p, w)) dropPhotos(e, p.id) }}
            onClick={() => set({ partFocus: p.id })}
            onDoubleClick={() => set({ partRename: p.id })}
            onContextMenu={(e) => { set({ partFocus: p.id }); openMenu(e, partMenu(p)) }}
            title={`${partPath(s, p.id)} · ${p.count} photo${p.count === 1 ? '' : 's'}. Drag to reorder or nest; drop photos to move them here (Ctrl = copy).`}>
            {thumb(p.cover)}
            {rename === p.id
              ? <RenameBox value={p.name} onDone={(v) => { set({ partRename: null }); if (v !== null && v.trim() && v.trim() !== p.name) void act('updateSeriesPart', s.id, p.id, { name: v }) }} />
              : <span className="st-name">{p.name}</span>}
            <StoryMarks p={p} />
            {p.kind === 'feature' && <span className="st-feature" title={`Feature Story: ${p.slug}`}>Feature</span>}
            {p.keyPhotos.length > 0 && <span className="st-has" title={`${p.keyPhotos.length} key photo${p.keyPhotos.length === 1 ? '' : 's'}`}><Icon name="star" size={10} /></span>}
            {p.summary && <span className="st-has" title="Has a summary"><Icon name="pencil" size={10} /></span>}
            <span className="st-n" title={p.members.length !== p.count ? `${p.members.length} of its own, ${p.count} with sub-Stories` : undefined}>{p.count}</span>
          </div>
        ))}
        {!s.parts.length && <div className="muted st-hint">Stories group the photos inside a Collection, e.g. Birds › Hummingbirds › In flight. Make one with New Story, then drag photos onto it.</div>}
      </div>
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

// ---------------------------------------------------------------- middle bottom: the photos

function SeriesPhotos({ s }: { s: Series }) {
  const focus = useStore((st) => st.partFocus)
  const byId = useStore((st) => st.byId)
  const selected = useStore((st) => st.selected)
  const incl = useStore((st) => st.ui.seriesInclSub)
  const setUi = useStore((st) => st.setUi)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const part = focus !== null && focus !== 'none' ? s.parts.find((p) => p.id === focus) : undefined
  const hasSub = part ? partBranch(s, part.id).length > 1 : false
  const ids = useMemo(() => {
    if (part) return partPhotos(s, part.id, incl)
    if (focus === 'none') return notInPart(s)
    return s.members
  }, [s, part, focus, incl])
  const list = useMemo(() => ids.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p), [ids, byId])
  cmd.setDisplayed('series', ids)
  const fromKey = part ? String(part.id) : focus === 'none' ? 'none' : 'series'
  const label = part ? partPath(s, part.id) : focus === 'none' ? 'Not in a Story' : 'All photos of the Collection'
  const selIn = ids.filter((id) => selected.has(id)).length
  // Reordering by dragging: within a Part (its own photos only), or the whole Series.
  const canReorder = part ? !(incl && hasSub) : focus === null
  const reorder = (moved: number[], beforeId: number): void => {
    const order = ids.filter((id) => !moved.includes(id))
    const at = order.indexOf(beforeId)
    order.splice(at < 0 ? order.length : at, 0, ...moved)
    if (part) void act('reorderSeriesPart', s.id, part.id, order)
    else void act('reorderSeries', s.id, order)
  }
  return (
    <>
      <div className="sm-bar">
        <div className="sm-ptitle" title={label}>{label}<span className="n">{ids.length}{selIn ? ` · ${selIn} selected` : ''}</span></div>
        <span className="grow" />
        {part && hasSub && <label className="check" title="Also show the photos of its sub-Stories"><input type="checkbox" checked={incl} onChange={(e) => setUi({ seriesInclSub: e.target.checked })} />Include sub-Stories</label>}
        <button className="iconbtn" title="Select: all, none, or the inverse" onClick={(e) => openMenuAt(e.currentTarget, selectMenu())}><Icon name="check" /></button>
        <button className="btn small ghost" title="Show the Collection's photos in the Library module" onClick={() => cmd.showSeriesInLibrary(s.id)}><Icon name="image" size={13} />Show in Library</button>
      </div>
      <div className="sm-scroll pad" tabIndex={0}
        onMouseDown={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('sgrid')) useStore.getState().select([]) }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault() }}
        onDrop={(e) => {
          // Photos from elsewhere (Library, a group) dropped here join the Series, and the Part shown.
          if (e.dataTransfer.getData(FROM_PART)) return
          const dropped = dragIds(e)
          if (!dropped) return
          e.preventDefault()
          void cmd.addToSeries(s.id, dropped, part?.id ?? null)
        }}>
        {!list.length && <div className="muted" style={{ padding: '24px 6px', fontSize: 12.5 }}>
          {s.members.length === 0 ? 'No photos yet. Drag photos here from the Library or a Working group, or use Add to Collection there.'
            : part ? 'No photos in this Story yet. Select photos (All photos or Not in a Story) and drag them onto it in the Structure.'
              : focus === 'none' ? 'Every photo is in a Story.' : ''}
        </div>}
        <div className="sgrid">
          {list.map((p) => (
            <SeriesTile key={p.id} p={p} s={s} part={part} list={list} fromKey={fromKey}
              dropMark={dragOver === p.id}
              onOver={(on) => setDragOver(on ? p.id : null)}
              onReorder={canReorder ? (moved) => reorder(moved, p.id) : null} />
          ))}
        </div>
      </div>
    </>
  )
}

function SeriesTile({ p, s, part, list, fromKey, dropMark, onOver, onReorder }: {
  p: PhotoRow; s: Series; part: SeriesPart | undefined; list: PhotoRow[]; fromKey: string; dropMark: boolean
  onOver: (on: boolean) => void; onReorder: ((moved: number[]) => void) | null
}) {
  const selected = useStore((st) => st.selected.has(p.id))
  const focus = useStore((st) => st.focusId === p.id)
  const groups = useStore((st) => st.groups)
  const u = thumbUrl(p.id, p.thumbVer)
  const featured = s.featured.includes(p.id)
  const inParts = partsOfPhoto(s, p.id)
  const gs = p.groups.map((id) => groups.find((g) => g.id === id)).filter((g): g is NonNullable<typeof g> => !!g)
  return (
    <div className={'stile' + (selected ? ' sel' : '') + (focus ? ' focus' : '') + (dropMark ? ' drop-before' : '')}
      draggable
      onDragStart={(e) => { startDrag(e, p.id); e.dataTransfer.setData(FROM_PART, fromKey) }}
      onDragOver={(e) => { if (onReorder && e.dataTransfer.types.includes(FROM_PART)) { e.preventDefault(); onOver(true) } }}
      onDragLeave={() => onOver(false)}
      onDrop={(e) => {
        onOver(false)
        if (!onReorder || !e.dataTransfer.getData(FROM_PART)) return
        const ids = dragIds(e)
        if (!ids) return
        e.preventDefault()
        e.stopPropagation()
        if (!ids.includes(p.id)) onReorder(ids.filter((id) => list.some((x) => x.id === id)))
      }}
      onMouseDown={(e) => { if (e.button === 0) clickSelect(e, p.id, list) }}
      onDoubleClick={() => { const st = useStore.getState(); st.set({ workspace: 'library', view: 'single' }); st.setSource({ kind: 'series', id: s.id }); st.select([p.id], p.id) }}
      onContextMenu={(e) => { const st = useStore.getState(); if (!st.selected.has(p.id)) st.select([p.id], p.id); openMenu(e, gridMenu(s, part)) }}
      title={`${p.title || p.publicId || p.rawKey}${inParts.length ? `\nIn: ${inParts.map((x) => partPath(s, x.id)).join('; ')}` : '\nNot in a Story'}`}>
      <div className="stile-img">
        {u ? <img src={u} alt="" draggable={false} loading="lazy" /> : <div className="ph" />}
        {s.coverPhotoId === p.id && <span className="cover-mark" title="Collection cover">Cover</span>}
        {part && part.cover === p.id && <span className="rep-mark" title="Cover of this Story">Story cover</span>}
        {s.parts.some((x) => x.keyPhotos.includes(p.id) && (!part || x.id === part.id)) && <span className="key-mark" title={`Key photo${part ? ' of this Story' : ''}`}>Key</span>}
        {featured && <span className="feat-mark" title="Featured"><Icon name="star" size={10} fill stroke={0} /></span>}
        {gs.length > 0 && <span className="gdots" title={'Working groups: ' + gs.map((g) => g.code).join(', ')}>{gs.slice(0, 4).map((g) => <i key={g.id} style={{ color: colorOf(g) }} />)}{gs.length > 4 && <b>+{gs.length - 4}</b>}</span>}
      </div>
      <div className="stile-cap">
        <span className="t">{p.title || <span className="muted">Untitled</span>}</span>
        <span className="pp">{inParts.length ? inParts.map((x) => x.name).join(' · ') : s.parts.length ? 'Not in a Story' : ''}</span>
      </div>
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

/** Right-click on photos in the Collections module: what makes sense here (at most eight items). */
function gridMenu(s: Series, part: SeriesPart | undefined): MenuItem[] {
  const ids = [...useStore.getState().selected].filter((id) => s.members.includes(id))
  const from = part?.id ?? null
  const n = ids.length
  const key = part ? ids.every((id) => part.keyPhotos.includes(id)) : false
  const noteOf = async (): Promise<void> => {
    if (!part) return
    const v = await prompt('Feature note', part.featureNotes[ids[0]] ?? '', `A note on this photo for the Feature Story "${part.name}" only. It is sent to writers; it is not shown anywhere else.`, 'Save')
    if (v !== null) void act('setFeatureNote', s.id, part.id, ids[0], v)
  }
  return [
    { head: n === 1 ? '1 photo' : `${n} photos` },
    { label: 'Move to Story', icon: 'right', sub: () => [{ head: part ? `Out of "${part.name}", into…` : 'Out of their other Stories, into…' }, ...partTreeMenu(s, (pid) => void act('movePhotosToPart', s.id, ids, from, pid), from)] },
    { label: 'Copy to Story', icon: 'copy', sub: () => [{ head: 'Also into… (they stay where they are)' }, ...partTreeMenu(s, (pid) => void act('copyPhotosToPart', s.id, ids, pid), from)] },
    ...(part ? [{ label: 'Take out of this Story', icon: 'x', onClick: () => void act('takeOutOfPart', s.id, part.id, ids) }] : []),
    ...(part ? [{
      label: 'Role in this Story', icon: 'star', sub: () => [
        { head: `In "${part.name}" only` },
        { label: 'Cover', icon: 'image', disabled: n !== 1, onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'cover') },
        { label: key ? 'Key (already)' : 'Key', icon: 'star', disabled: key, onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'key') },
        { label: 'Supporting', disabled: !ids.some((id) => part.keyPhotos.includes(id)), onClick: () => void act('setPhotoRole', s.id, part.id, ids, 'supporting') },
        ...(part.kind === 'feature' ? [{ label: 'Feature note…', icon: 'pencil', disabled: n !== 1, onClick: () => void noteOf() }] : [])
      ]
    }] : []),
    { label: 'Make a Story from these…', icon: 'plus', disabled: !n, sub: () => makeStoryMenu(s, part && part.depth < PART_MAX_DEPTH ? part.id : null).slice(0, 1) },
    { label: 'Make the Collection cover', icon: 'image', disabled: n !== 1, onClick: () => void act('updateSeries', s.id, { coverPhotoId: ids[0] }) },
    { label: 'Editorial request…', icon: 'quill', onClick: () => useStore.getState().openDialog('editorialRequest', { type: 'photos', photoIds: ids }) },
    { sep: true },
    { label: 'Remove from Collection…', icon: 'trash', onClick: async () => {
      if (await confirm(`Remove ${n === 1 ? 'this photo' : `${n} photos`} from the Collection?`, 'They leave the Collection and every Story in it. The photos themselves are not affected. You can undo this.', 'Remove', true)) void act('removeFromSeries', s.id, ids)
    } }
  ]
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
      {p.published && <span className="st-has" title="Published (with its Collection)"><Icon name="globe" size={10} /></span>}
    </>
  )
}
