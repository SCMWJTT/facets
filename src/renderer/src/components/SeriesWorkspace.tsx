// The Series module (0.5.0): three resizable panes.
//  Left:   every Series, grouped by Primary Facet (expand a Facet to see its Series), each row with a thumbnail, title and summary.
//  Middle: the chosen Series' photos by part, with cover, representative (Rep), part (P2) and featured marks.
//  Right:  the full Series editor.
import { useMemo, useState } from 'react'
import type { Series } from '@shared/types'
import { seriesNumber } from '@shared/shortname'
import { thumbUrl } from '../api'
import { useStore } from '../store'
import { pathLabel, useCtx, visibleTrees } from '../logic'
import { Icon, facetColor, treeIcon } from './Icon'
import { SeriesEditor, SeriesMembers } from './SeriesEditor'
import { seriesMenu } from './Navigator'
import { selectMenu } from './LibraryView'
import { openMenu, openMenuAt, Splitter } from './ui'
import * as cmd from '../commands'

export function SeriesWorkspace() {
  const series = useStore((s) => s.series)
  const byId = useStore((s) => s.byId)
  const target = useStore((s) => s.seriesTarget)
  const selected = useStore((s) => s.selected)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const ctx = useCtx()
  const [q, setQ] = useState('')
  const facets = visibleTrees(ctx).filter((t) => t.kind === 'facet')
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return series
    return series.filter((s) =>
      [s.title, s.shortName, s.publicId, s.summary, s.narrative].some((x) => x.toLowerCase().includes(t)) ||
      [s.primaryNodeId, ...s.supporting].some((id) => { const n = id !== null ? ctx.nodeById.get(id) : undefined; return !!n && (n.label.toLowerCase().includes(t) || n.aliases.some((a) => a.toLowerCase().includes(t))) })
    )
  }, [series, q, ctx])
  const groups: { key: string; name: string; color?: string; icon: string; list: Series[] }[] = [
    ...facets.map((t) => ({ key: t.key, name: t.name, color: facetColor(t.key), icon: treeIcon(t.key), list: shown.filter((s) => s.primaryNodeId !== null && ctx.nodeById.get(s.primaryNodeId)?.treeId === t.id) })),
    { key: 'none', name: 'No Primary Facet yet', icon: 'series', list: shown.filter((s) => s.primaryNodeId === null) }
  ].map((g) => ({ ...g, list: [...g.list].sort((a, b) => a.publicId.localeCompare(b.publicId)) }))
  const current = target !== null && series.some((s) => s.id === target) ? target : series[0]?.id ?? null
  const cur = current !== null ? series.find((s) => s.id === current) : undefined
  cmd.setDisplayed('series', cur ? cur.members : [])
  const choose = (id: number): void => useStore.getState().set({ seriesTarget: id })
  const isOpen = (k: string): boolean => ui.seriesOpen[k] ?? true
  const selIn = cur ? cur.members.filter((id) => selected.has(id)).length : 0
  const maxW = Math.round(window.innerWidth * 0.6)

  return (
    <div className="main series-mod">
      {/* ---- left: the list ---- */}
      <div className="panel sm-list" style={{ width: ui.seriesListW }}>
        <div className="sm-bar">
          <div className="search">
            <Icon name="search" size={15} />
            <input className="field" placeholder="Search Series…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn small primary" onClick={cmd.newSeries} title="Select photos in the Library first (Ctrl+Shift+N)"><Icon name="plus" size={13} />New</button>
        </div>
        <div className="sm-scroll">
          {series.length === 0 && (
            <div className="empty" style={{ marginTop: 60, textAlign: 'center', padding: '0 20px' }}>
              <div style={{ color: 'var(--accent)', marginBottom: 12 }}><Icon name="series" size={34} stroke={1.2} /></div>
              <div style={{ fontSize: 15, color: 'var(--text)', marginBottom: 6 }}>No Series yet</div>
              In the Library, select the photos of one editorial story, then press Ctrl+Shift+N.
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
                return (
                  <div key={s.id} className={'sm-row' + (current === s.id ? ' on' : '')} onClick={() => choose(s.id)}
                    onDoubleClick={() => cmd.showSeriesInLibrary(s.id)} onContextMenu={(e) => openMenu(e, seriesMenu(s))}
                    title="Click to open · double-click to show its photos in the Library · right-click for more">
                    <div className="sm-thumb">{url ? <img src={url} alt="" /> : <div className="ph" />}
                      {s.privacy === 'private' && <span className="badge private" title="Private Series"><Icon name="lock" size={10} /></span>}
                    </div>
                    <div className="sm-text">
                      <div className="sm-label"><span className="mono">SER-{seriesNumber(s.publicId)}</span> {s.shortName}<span className={'sm-status ' + s.status}>{s.status}</span></div>
                      <div className="sm-title">{s.title}</div>
                      {s.summary ? <div className="sm-sum">{s.summary}</div> : <div className="sm-sum muted">No summary yet</div>}
                      <div className="sm-meta">{s.members.length} photo{s.members.length === 1 ? '' : 's'}{s.parts.length > 1 ? ` · ${s.parts.length} parts` : ''}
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
      <Splitter side="l" onDrag={(dx) => setUi({ seriesListW: Math.max(260, Math.min(maxW, useStore.getState().ui.seriesListW + dx)) })} />

      {/* ---- middle: the photos ---- */}
      <div className="panel sm-photos" style={{ width: ui.seriesPhotosW }}>
        {cur ? (
          <>
            <div className="sm-bar">
              <div className="sm-ptitle"><span className="mono">SER-{seriesNumber(cur.publicId)}</span> {cur.title}
                <span className="n">{cur.members.length}{selIn ? ` · ${selIn} sel.` : ''}</span></div>
              <span className="grow" />
              <button className="iconbtn" title="Select: all, none, or the inverse" onClick={(e) => openMenuAt(e.currentTarget, selectMenu())}><Icon name="check" /></button>
              <button className="btn small ghost" title="Show these photos in the Library module" onClick={() => cmd.showSeriesInLibrary(cur.id)}><Icon name="image" size={13} />Show in Library</button>
            </div>
            <div className="sm-scroll pad">
              <SeriesMembers id={cur.id} />
              <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>Click to select (Ctrl-click adds). Hover a photo for its buttons: cover, representative photo of its part, featured, remove. Drag to reorder or onto another part. Double-click opens it in the Library.</div>
            </div>
          </>
        ) : <div className="muted" style={{ padding: 20 }}>Choose a Series on the left.</div>}
      </div>
      <Splitter side="l" onDrag={(dx) => setUi({ seriesPhotosW: Math.max(260, Math.min(maxW, useStore.getState().ui.seriesPhotosW + dx)) })} />

      {/* ---- right: the editor ---- */}
      <div className="panel insp sm-editor">
        {cur ? (
          <>
            <div className="target-strip series plain"><span><Icon name="series" size={12} /> Editing the whole Series</span></div>
            <div className="insp-body" key={cur.id}><SeriesEditor id={cur.id} noMembers /></div>
          </>
        ) : <div className="insp-body muted" style={{ justifyContent: 'center', textAlign: 'center' }}>Choose a Series to edit it.</div>}
      </div>
    </div>
  )
}
