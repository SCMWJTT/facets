import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { TNode, Tree } from '@shared/types'
import { bestSimilarity } from '@shared/similar'
import { seriesNumber } from '@shared/shortname'
import * as cmd from '../commands'
import { act, call, thumbUrl } from '../api'
import { useStore, EMPTY_FILTERS } from '../store'
import { ancestors, descendants, kidsOf, pathLabel, useCtx, valueLabel, valuesOf, type Ctx } from '../logic'
import { Inspector } from './Inspector'
import { PhotoTile, tileHeight, useTileShared } from './Tile'
import { clickSelect, startDrag } from './LibraryView'
import { Icon, facetColor, treeIcon } from './Icon'
import { startTaxonomyImport } from './Dialogs2'
import { openPicker } from './NodePicker'
import { confirm, openMenu, prompt, Dialog, Splitter, type MenuItem } from './ui'
import { DRAG_TYPE, dragIds } from './Navigator'

const NODE_DRAG = 'application/x-facets-node'

/** Which column a tree (or the Unsorted branch) belongs to. */
type Col = 'facets' | 'keywords' | 'geo'

/** The Hierarchies module (0.7.0): every structure side by side, a Detail pane, and Cross view and Tidy-up as tabs. */
export function Explorer() {
  const ctx = useCtx()
  const [mode, setMode] = useState<'structures' | 'cross' | 'report'>('structures')
  const hid = useStore((s) => s.explorerTree)
  const h = ctx.trees.find((x) => x.id === hid) ?? null
  return (
    <div className="hier">
      <div className="hier-tabs">
        {([['structures', 'Structures'], ['cross', 'Cross view'], ['report', 'Tidy-up']] as const).map(([k, l]) => (
          <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>
        ))}
      </div>
      {mode === 'structures' ? <Structures ctx={ctx} /> : mode === 'cross' ? <div className="explorer one"><CrossView ctx={ctx} /></div> : <div className="explorer one"><Report ctx={ctx} h={h} /></div>}
    </div>
  )
}

interface Counts { photos: Map<number, number>; series: Map<number, number>; direct: Map<number, number> }

/** Photos (including sub-keywords) and Series using each keyword (or one below it). */
function useCounts(ctx: Ctx): Counts {
  const photos = useStore((s) => s.photos)
  const series = useStore((s) => s.series)
  return useMemo(() => {
    const p = new Map<number, number>()
    const direct = new Map<number, number>()
    for (const x of photos) {
      const seen = new Set<number>()
      for (const id of x.nodes) {
        direct.set(id, (direct.get(id) ?? 0) + 1)
        for (const a of ancestors(id, ctx.nodeById)) seen.add(a.id)
      }
      for (const id of seen) p.set(id, (p.get(id) ?? 0) + 1)
    }
    const sc = new Map<number, number>()
    for (const x of series) {
      const seen = new Set<number>()
      for (const id of [x.primaryNodeId, ...x.secondary, ...x.supporting, ...x.parts.map((pt) => pt.primaryNodeId)]) if (id !== null) for (const a of ancestors(id, ctx.nodeById)) seen.add(a.id)
      for (const id of seen) sc.set(id, (sc.get(id) ?? 0) + 1)
    }
    return { photos: p, series: sc, direct }
  }, [photos, series, ctx])
}

/** The Subject › Unsorted branch: quick keywords and flat Lightroom keywords, shown with the Keywords column. */
function unsortedOf(ctx: Ctx): TNode | undefined {
  const subj = ctx.trees.find((t) => t.key === 'subject')
  return subj ? kidsOf(ctx, subj.id, null).find((n) => n.label.toLowerCase() === 'unsorted' && !n.mergedInto) : undefined
}

/** Keywords not yet part of the Facet structure: keyword (legacy/custom) trees and Subject › Unsorted. */
function unplaced(ctx: Ctx): TNode[] {
  const kwTrees = new Set(ctx.trees.filter((t) => t.kind === 'legacy' && !t.archived).map((t) => t.id))
  const uns = unsortedOf(ctx)
  const under = uns ? descendants(uns.id, ctx) : new Set<number>()
  return [...ctx.nodeById.values()].filter((n) => !n.retired && !n.mergedInto && (kwTrees.has(n.treeId) || (under.has(n.id) && n.id !== uns!.id)))
}

interface Drag { ids: number[] }
let dragging: Drag | null = null

function Structures({ ctx }: { ctx: Ctx }) {
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const sites = useStore((s) => s.sites).filter((x) => !x.retired)
  const counts = useCounts(ctx)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [showRetired, setShowRetired] = useState(false)
  const [web, setWeb] = useState<number | null>(null)
  const [webData, setWebData] = useState<Map<number, { photoCount: number; seriesCount: number; storyCount?: number; hasDescription: boolean }> | null>(null)
  const [onlyUnplaced, setOnlyUnplaced] = useState(false)
  const [picker, setPicker] = useState<{ mode: 'place' | 'merge'; ids: number[] } | null>(null)
  const nodeRev = useStore((s) => s.nodes)
  const photosRev = useStore((s) => s.rev)
  const focusNode = useStore((s) => s.explorerNode)
  // A keyword opened from elsewhere ("Show in Hierarchies") becomes the selection.
  useEffect(() => { if (focusNode !== null && !sel.has(focusNode)) setSel(new Set([focusNode])) }, [focusNode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (web === null) { setWebData(null); return }
    void call<{ nodes: { nodeId: number; photoCount: number; seriesCount: number; hasDescription: boolean }[] }>('websiteView', web)
      .then((r) => setWebData(new Map(r.nodes.map((n) => [n.nodeId, n]))))
      .catch((e) => { useStore.getState().toast((e as Error).message, 'error'); setWeb(null) })
  }, [web, nodeRev, photosRev])
  const facets = ctx.trees.filter((t) => t.kind === 'facet' && !t.archived)
  const kwTrees = ctx.trees.filter((t) => t.kind === 'legacy' && !t.archived)
  const geo = ctx.trees.filter((t) => t.kind === 'location' && !t.archived)
  const uns = unsortedOf(ctx)
  const loose = useMemo(() => unplaced(ctx), [ctx])
  const looseWithPhotos = loose.filter((n) => (counts.direct.get(n.id) ?? 0) > 0)
  const loosePhotos = useMemo(() => {
    const ids = new Set(loose.map((n) => n.id))
    return useStore.getState().photos.filter((p) => p.nodes.some((id) => ids.has(id))).length
  }, [loose, counts])
  const pick = (id: number, e: React.MouseEvent, order: number[]): void => {
    const st = useStore.getState()
    if (e.shiftKey && st.explorerNode !== null && order.includes(st.explorerNode)) {
      const a = order.indexOf(st.explorerNode)
      const b = order.indexOf(id)
      setSel(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1)))
      return
    }
    if (e.ctrlKey || e.metaKey) {
      const n = new Set(sel)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      setSel(n)
    } else setSel(new Set([id]))
    const n = ctx.nodeById.get(id)
    st.set({ explorerNode: id, explorerTree: n?.treeId ?? null })
  }
  // Create by path: "Living things > Birds > Hummingbirds" (a leading tree name chooses the tree).
  const pathParts = q.includes('>') || q.includes('›') ? q.split(/\s*(?:>|›)\s*/).map((x) => x.trim()).filter(Boolean) : []
  const pathTree = pathParts.length ? ctx.trees.find((t) => t.name.toLowerCase() === pathParts[0].toLowerCase()) ?? ctx.trees.find((t) => t.id === useStore.getState().explorerTree) ?? facets[0] : undefined
  const pathLabels = pathTree && pathParts[0]?.toLowerCase() === pathTree.name.toLowerCase() ? pathParts.slice(1) : pathParts
  const common = { ctx, counts, q: pathParts.length ? '' : q, sel, pick, showRetired, setPicker }
  const maxW = Math.round(window.innerWidth * 0.4)
  const left = ui.hierLeft ?? ['facets']
  return (
    <>
      <div className="hier-bar">
        <div className="search" style={{ maxWidth: 420 }}>
          <Icon name="search" size={15} />
          <input className="field" placeholder="Find a keyword, or type a path with > to create it" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && pathTree && pathLabels.length) void createPath() }} />
        </div>
        {pathTree && pathLabels.length > 0 && <button className="btn small primary" onClick={() => void createPath()}>Create in {pathTree.name}: {pathLabels.join(' › ')}</button>}
        <div className="seg" title="What the left side shows (one or more)">
          {([['facets', 'Facets'], ['keywords', 'Keywords'], ['geo', 'Places']] as const).map(([k, l]) => (
            <button key={k} className={left.includes(k) ? 'on' : ''} onClick={() => { const n = left.includes(k) ? left.filter((x) => x !== k) : [...left, k]; if (n.length) setUi({ hierLeft: n }) }}>{l}</button>
          ))}
        </div>
        <span className="grow" />
        <label className="check" title="Also show retired keywords"><input type="checkbox" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} />Retired</label>
        <div className="seg" title={sites.length ? 'Show each Facet tree as the website will show it' : 'Add a website in Settings › Sites first'}>
          <button className={web === null ? 'on' : ''} onClick={() => setWeb(null)}>All keywords</button>
          {sites.map((x) => <button key={x.id} className={web === x.id ? 'on' : ''} onClick={() => setWeb(x.id)}><Icon name="globe" size={12} /> Website view: {x.name}</button>)}
          {!sites.length && <button disabled>Website view</button>}
        </div>
        <button className="iconbtn" title="Tree files and new trees" onClick={(e) => openMenu(e, [
          { label: 'Import tree file (JSON)…', icon: 'import', onClick: () => void startTaxonomyImport() },
          { label: 'Export all trees (JSON)…', icon: 'save', onClick: async () => { const p = await call<string | null>('exportTaxonomy', null); if (p) useStore.getState().toast(`Saved ${p}`) } },
          { sep: true },
          { label: 'New keyword tree…', icon: 'plus', onClick: () => useStore.getState().openDialog('tree') },
          { label: 'Add a Facet (advanced)…', onClick: () => useStore.getState().openDialog('newFacet') }
        ])}><Icon name="more" /></button>
      </div>
      <div className="hier-cols">
        {left.includes('facets') && <>
          <Column title="Facets" hint={web !== null ? 'As the website shows it: Public keywords with publishable photos' : 'The structure the website publishes as Albums'} style={{ width: ui.hierW[0] }}
            sections={facets.map((t) => ({ tree: t, hideRoot: uns?.treeId === t.id ? uns.id : null }))} web={webData} col="facets" {...common} />
          <Splitter side="l" onDrag={(dx) => setUi({ hierW: [Math.max(240, Math.min(maxW, useStore.getState().ui.hierW[0] + dx)), ui.hierW[1]] })} />
        </>}
        {left.includes('keywords') && <>
          <Column title="Keywords" hint="Not in a Facet yet: show Facets too and drag them across" style={{ width: ui.hierW[1] }}
            head={<button className={'unplaced-head' + (onlyUnplaced ? ' on' : '')} title="Show only the keywords that are not in a Facet yet and have photos, largest first"
              onClick={() => setOnlyUnplaced(!onlyUnplaced)}>{looseWithPhotos.length} keyword{looseWithPhotos.length === 1 ? '' : 's'} not in a Facet yet ({loosePhotos.toLocaleString()} photo{loosePhotos === 1 ? '' : 's'}){onlyUnplaced ? ' · show all' : ''}</button>}
            flat={onlyUnplaced ? [...looseWithPhotos].sort((a, b) => (counts.direct.get(b.id) ?? 0) - (counts.direct.get(a.id) ?? 0)) : null}
            sections={[...(uns ? [{ tree: ctx.trees.find((t) => t.id === uns.treeId)!, root: uns.id, title: 'Subject › Unsorted' }] : []), ...kwTrees.map((t) => ({ tree: t }))]}
            web={null} col="keywords" grey {...common} />
          <Splitter side="l" onDrag={(dx) => setUi({ hierW: [ui.hierW[0], Math.max(220, Math.min(maxW, useStore.getState().ui.hierW[1] + dx))] })} />
        </>}
        {left.includes('geo') && <>
          <Column title="Places on the map" hint="The Location tree, with positions" style={{ width: 300 }} sections={geo.map((t) => ({ tree: t }))} web={null} col="geo" {...common} />
          <Splitter side="l" onDrag={() => {}} />
        </>}
        <div className="hier-middle"><Branch ctx={ctx} counts={counts} /></div>
        <Splitter side="l" onDrag={(dx) => setUi({ hierDetailW: Math.max(300, Math.min(760, useStore.getState().ui.hierDetailW - dx)) })} />
        <div className="panel insp hier-detail" style={{ width: ui.hierDetailW }}><Inspector custom={{ keyword: <DetailPane ctx={ctx} counts={counts} /> }} /></div>
      </div>
      {picker && <KeywordPicker ctx={ctx} mode={picker.mode} ids={picker.ids} close={() => setPicker(null)} />}
    </>
  )

  async function createPath(): Promise<void> {
    if (!pathTree || !pathLabels.length) return
    const r = await act('createPath', pathTree.id, pathLabels, [])
    const id = r?.data as number | undefined
    if (id) { useStore.getState().set({ explorerNode: id, explorerTree: pathTree.id }); setSel(new Set([id])); setQ('') }
  }
}

interface Section { tree: Tree; root?: number; title?: string; hideRoot?: number | null }

/** The middle of Hierarchies (0.9): the keyword in focus, its sub-keywords, the Collections and Stories using it, and its photos. */
function Branch({ ctx, counts }: { ctx: Ctx; counts: Counts }) {
  const nodeId = useStore((s) => s.explorerNode)
  const photos = useStore((s) => s.photos)
  const series = useStore((s) => s.series)
  const shared = useTileShared()
  const n = nodeId !== null ? ctx.nodeById.get(nodeId) : undefined
  const list = useMemo(() => {
    if (!n) return []
    const ids = descendants(n.id, ctx)
    return photos.filter((p) => p.nodes.some((id) => ids.has(id)))
  }, [n, ctx, photos])
  cmd.setDisplayed('hierarchies', list.map((p) => p.id))
  if (!n) return <div className="muted" style={{ padding: 30, textAlign: 'center' }}>Choose a keyword on the left. Its sub-keywords, the Stories that use it and its photos show here; edit it in the Keyword tab on the right.</div>
  const kids = kidsOf(ctx, n.treeId, n.id).filter((k) => !k.retired && !k.mergedInto)
  const using: { label: string; how: string; open: () => void }[] = []
  for (const s of series) {
    const how = s.primaryNodeId === n.id ? 'Primary' : s.secondary.includes(n.id) ? 'Secondary' : s.supporting.includes(n.id) ? 'keyword' : ''
    if (how) using.push({ label: s.title, how: `Collection · ${how}`, open: () => useStore.getState().set({ workspace: 'series', seriesTarget: s.id, partFocus: null }) })
    for (const p of s.parts) {
      const h2 = p.primaryNodeId === n.id ? 'Primary' : p.secondary.includes(n.id) ? 'Secondary' : p.supporting.includes(n.id) ? 'keyword' : ''
      if (h2) using.push({ label: `${s.title} › ${p.name}`, how: `Story · ${h2}`, open: () => useStore.getState().set({ workspace: 'series', seriesTarget: s.id, partFocus: p.id }) })
    }
  }
  const order = list
  return (
    <div className="branch">
      <div className="sm-bar">
        <div className="sm-ptitle">{pathLabel(n.id, ctx.nodeById)}<span className="n">{list.length} photo{list.length === 1 ? '' : 's'}</span></div>
        <span className="grow" />
        <button className="btn small ghost" onClick={() => useStore.getState().setSource({ kind: 'node', id: n.id })}><Icon name="image" size={13} />Show in Library</button>
      </div>
      <div className="branch-scroll">
        {kids.length > 0 && <div className="branch-kids">{kids.map((k) => <button key={k.id} className="chip" onClick={() => useStore.getState().set({ explorerNode: k.id, explorerTree: k.treeId })}>{k.label} <span className="muted">{counts.photos.get(k.id) ?? 0}</span></button>)}</div>}
        {using.length > 0 && <div className="branch-using"><div className="label">Used by</div>{using.map((u, i) => <button key={i} className="linkbtn" onClick={u.open}>{u.label} <span className="muted">({u.how})</span></button>)}</div>}
        <div className="sec-body">
          {list.slice(0, 600).map((p) => (
            <PhotoTile key={p.id} p={p} w={150} h={tileHeight(150, useStore.getState().ui.tiles.strip)} place="strip" ctx={ctx} extras={shared.extras(p)}
              dnd={{ draggable: true, onDragStart: (e) => startDrag(e, p.id) }}
              onMouseDown={(e) => { if (e.button === 0) clickSelect(e, p.id, order) }}
              onContextMenu={(e) => { const st = useStore.getState(); if (!st.selected.has(p.id)) st.select([p.id], p.id); openMenu(e, cmd.photoMenu()) }} />
          ))}
          {list.length > 600 && <div className="muted" style={{ padding: 10 }}>{list.length - 600} more: Show in Library to see them all.</div>}
        </div>
      </div>
    </div>
  )
}

function Column({ title, hint, head, sections, ctx, counts, q, sel, pick, showRetired, web, col, grey, flat, setPicker, style }: {
  title: string; hint: string; head?: ReactNode; sections: Section[]; ctx: Ctx; counts: Counts; q: string; sel: Set<number>
  pick: (id: number, e: React.MouseEvent, order: number[]) => void; showRetired: boolean
  web: Map<number, { photoCount: number; seriesCount: number; storyCount?: number; hasDescription: boolean }> | null; col: Col; grey?: boolean; flat?: TNode[] | null
  setPicker: (p: { mode: 'place' | 'merge'; ids: number[] } | null) => void; style: React.CSSProperties
}) {
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<number | null>(null)
  const [drop, setDrop] = useState<{ id: number | string; where: 'in' | 'before' | 'after' } | null>(null)
  const focus = useStore((s) => s.explorerNode)
  // Reveal the keyword in focus (e.g. after "Show in Hierarchies").
  useEffect(() => {
    if (focus === null) return
    const chain = ancestors(focus, ctx.nodeById).slice(0, -1).map((n) => n.id)
    if (chain.some((id) => !open.has(id))) setOpen(new Set([...open, ...chain]))
    setTimeout(() => document.querySelector(`.hier-col [data-node="${focus}"]`)?.scrollIntoView({ block: 'nearest' }), 50)
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  const visible = (n: TNode): boolean => (showRetired || !n.retired) && !n.mergedInto
  const query = q.trim().toLowerCase()
  const matches = (n: TNode): boolean => n.label.toLowerCase().includes(query) || n.aliases.some((a) => a.toLowerCase().includes(query)) || (!!n.shortCode && n.shortCode.toLowerCase() === query)
  const inWeb = (n: TNode): boolean => !web || web.has(n.id)

  type Row = { kind: 'head'; s: Section; key: string } | { kind: 'node'; n: TNode; depth: number; hasKids: boolean; path?: string }
  const rows: Row[] = []
  if (flat) {
    for (const n of flat) rows.push({ kind: 'node', n, depth: 0, hasKids: false, path: pathLabel(n.id, ctx.nodeById) })
  } else {
    for (const s of sections) {
      const key = `${s.tree.id}:${s.root ?? 0}`
      rows.push({ kind: 'head', s, key })
      if (closed.has(key)) continue
      if (query) {
        const base = s.root !== undefined ? descendants(s.root, ctx) : null
        for (const n of ctx.nodeById.values()) {
          if (n.treeId !== s.tree.id || !visible(n) || !matches(n) || !inWeb(n)) continue
          if (base && (!base.has(n.id) || n.id === s.root)) continue
          if (s.hideRoot && descendants(s.hideRoot, ctx).has(n.id)) continue
          rows.push({ kind: 'node', n, depth: 0, hasKids: false, path: pathLabel(n.id, ctx.nodeById) })
        }
        continue
      }
      const walk = (parent: number | null, depth: number): void => {
        for (const n of kidsOf(ctx, s.tree.id, parent)) {
          if (!visible(n) || n.id === s.hideRoot || !inWeb(n)) continue
          const kids = kidsOf(ctx, s.tree.id, n.id).filter((k) => visible(k) && inWeb(k))
          rows.push({ kind: 'node', n, depth, hasKids: kids.length > 0 })
          if (open.has(n.id)) walk(n.id, depth + 1)
        }
      }
      walk(s.root ?? null, 0)
    }
  }
  const order = rows.filter((r): r is Extract<Row, { kind: 'node' }> => r.kind === 'node').map((r) => r.n.id)
  const toggle = (id: number): void => { const n = new Set(open); if (n.has(id)) n.delete(id); else n.add(id); setOpen(n) }
  const expandAll = (on: boolean): void => setOpen(on ? new Set([...ctx.nodeById.values()].filter((n) => sections.some((s) => s.tree.id === n.treeId)).map((n) => n.id)) : new Set())

  const startDrag = (e: React.DragEvent, n: TNode): void => {
    const ids = sel.has(n.id) ? [...sel] : [n.id]
    dragging = { ids }
    e.dataTransfer.setData(NODE_DRAG, JSON.stringify(ids))
    e.dataTransfer.effectAllowed = 'copyMove'
  }
  const zone = (e: React.DragEvent): 'in' | 'before' | 'after' => {
    if (e.altKey || !e.dataTransfer.types.includes(NODE_DRAG)) return 'in'
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const y = (e.clientY - r.top) / r.height
    return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'in'
  }
  const dropOnNode = async (e: React.DragEvent, n: TNode, where: 'in' | 'before' | 'after'): Promise<void> => {
    const photos = dragIds(e)
    if (photos?.length) { void act('assignNode', photos, n.id); return }
    const raw = e.dataTransfer.getData(NODE_DRAG)
    if (!raw) return
    const ids = (JSON.parse(raw) as number[]).filter((id) => id !== n.id)
    dragging = null
    if (!ids.length) return
    if (e.altKey) {
      if (await confirm(`Merge ${ids.length === 1 ? `"${ctx.nodeById.get(ids[0])?.label}"` : `${ids.length} keywords`} into "${pathLabel(n.id, ctx.nodeById)}"?`, 'Photos, Collections and sub-keywords move to it; the merged names become its alternate names. You can undo this.', 'Merge'))
        void act('mergeNodes', ids, n.id)
      return
    }
    if (where === 'in') { await act('moveNodes', ids, n.id, null); setOpen(new Set([...open, n.id])) }
    else {
      const sibs = kidsOf(ctx, n.treeId, n.parentId).filter((x) => !ids.includes(x.id))
      const i = sibs.findIndex((x) => x.id === n.id)
      const before = where === 'before' ? n.id : sibs[i + 1]?.id ?? null
      void act('moveNodes', ids, n.parentId, before, n.treeId)
    }
  }
  const dropOnTree = (e: React.DragEvent, s: Section): void => {
    const raw = e.dataTransfer.getData(NODE_DRAG)
    if (!raw) return
    e.preventDefault()
    const ids = JSON.parse(raw) as number[]
    void act('moveNodes', ids, s.root ?? null, null, s.tree.id)
  }
  const menu = (e: React.MouseEvent, n: TNode): void => {
    if (!sel.has(n.id)) pick(n.id, e, order)
    const ids = sel.has(n.id) && sel.size > 1 ? [...sel] : [n.id]
    const many = ids.length > 1
    const el = e.currentTarget as HTMLElement
    const facetTrees = ctx.trees.filter((t) => t.kind === 'facet' && !t.archived)
    const used = (counts.direct.get(n.id) ?? 0) > 0 || (counts.series.get(n.id) ?? 0) > 0
    const hasKids = kidsOf(ctx, n.treeId, n.id).some((k) => !k.mergedInto)
    const head: MenuItem = { head: many ? `${ids.length} keywords` : pathLabel(n.id, ctx.nodeById) }
    const del: MenuItem = {
      label: hasKids ? 'Delete branch…' : 'Delete…', icon: 'trash', disabled: many || used,
      onClick: async () => { if (await confirm(`Delete "${n.label}"${hasKids ? ' and everything under it' : ''}?`, 'Only keywords nothing uses can be deleted. You can undo this.', 'Delete', true)) void act('deleteNode', n.id, hasKids) }
    }
    if (col === 'keywords') {
      openMenu(e, [
        head,
        { label: 'Place under…', icon: 'right', onClick: () => setPicker({ mode: 'place', ids }) },
        { label: 'Merge into…', icon: 'merge', onClick: () => setPicker({ mode: 'merge', ids }) },
        { label: 'Make it a top-level keyword of', icon: 'up', sub: () => facetTrees.map((t) => ({ label: t.name, icon: treeIcon(t.key, t.icon), onClick: () => void act('moveNodes', ids, null, null, t.id) })) },
        { label: 'Rename', icon: 'pencil', key: 'F2', disabled: many, onClick: () => setEditing(n.id) },
        { ...del, label: used ? 'Delete (only unused keywords)' : del.label }
      ])
      return
    }
    openMenu(e, [
      head,
      { label: 'New keyword under it…', icon: 'plus', disabled: many, onClick: async () => { const l = await prompt(`New keyword under "${n.label}"`, '', 'Type a path with > to make several levels.', 'Add'); if (l) { await act('createPath', n.treeId, l.split(/\s*(?:>|›)\s*/).filter(Boolean), [], n.id); setOpen(new Set([...open, n.id])) } } },
      { label: 'Rename', icon: 'pencil', key: 'F2', disabled: many, onClick: () => setEditing(n.id) },
      { label: 'Merge into…', icon: 'merge', onClick: () => setPicker({ mode: 'merge', ids }) },
      { label: 'Visibility', icon: 'eye', sub: () => (['public', 'private', 'internal'] as const).map((d) => ({ label: `${d[0].toUpperCase()}${d.slice(1)}${d === 'public' ? ' (published)' : d === 'private' ? ' (never published)' : ' (provisional)'}`, icon: n.domain === d ? 'check' : undefined, onClick: () => void act('setNodeVisibility', ids, d) })) },
      n.retired ? { label: 'Bring back', onClick: () => void act('retireNodes', ids, false) } : { label: 'Retire (hide from pickers, keep on photos)', onClick: () => void act('retireNodes', ids, true) },
      { sep: true },
      { label: 'Album intro request…', icon: 'quill', onClick: () => useStore.getState().openDialog('editorialRequest', { type: 'album', nodeIds: ids }) },
      { label: 'Show photos in the Library', icon: 'image', disabled: many, onClick: () => { const s = useStore.getState(); s.setSource({ kind: 'node', id: n.id }); s.setFilters(EMPTY_FILTERS) } },
      { label: 'Add to selected photos', icon: 'tag', onClick: () => { const ph = [...useStore.getState().selected]; if (ph.length) for (const id of ids) void act('assignNode', ph, id); else useStore.getState().toast('No photos are selected in the Library', 'warn') } },
      { sep: true },
      { ...del, label: used ? 'Delete (in use: retire or merge instead)' : del.label }
    ])
    void el
  }

  return (
    <div className={'hier-col' + (grey ? ' grey' : '')} style={style}>
      <div className="hc-head">
        <b>{title}</b>
        <span className="grow" />
        <button className="iconbtn small" title="Expand all" onClick={() => expandAll(true)}><Icon name="down" size={13} /></button>
        <button className="iconbtn small" title="Collapse all" onClick={() => expandAll(false)}><Icon name="up" size={13} /></button>
      </div>
      <div className="hc-hint muted">{hint}</div>
      {head}
      <div className="hc-scroll" tabIndex={0}
        onKeyDown={(e) => { const f = useStore.getState().explorerNode; if (e.key === 'F2' && f !== null && order.includes(f)) { e.preventDefault(); setEditing(f) } }}>
        {rows.length === 0 && <div className="empty">Nothing here.</div>}
        {rows.map((r) => {
          if (r.kind === 'head') {
            const key = r.key
            const isClosed = closed.has(key)
            return (
              <div key={'h' + key} className={'hc-tree' + (drop?.id === key ? ' drop-in' : '')}
                onClick={() => { const c = new Set(closed); if (c.has(key)) c.delete(key); else c.add(key); setClosed(c) }}
                onContextMenu={(e) => openMenu(e, [
                  { head: r.s.title ?? r.s.tree.name },
                  { label: 'New keyword…', icon: 'plus', onClick: async () => { const l = await prompt(`New ${r.s.tree.name} keyword`, '', 'Added at the top. Type a path with > to make several levels.', 'Add'); if (l) void act('createPath', r.s.tree.id, l.split(/\s*(?:>|›)\s*/).filter(Boolean), [], r.s.root ?? null) } },
                  { label: 'Tree settings…', icon: 'settings', onClick: () => useStore.getState().set({ explorerTree: r.s.tree.id, explorerNode: null }) },
                  { label: 'Export this tree (JSON)…', icon: 'save', onClick: async () => { const p = await call<string | null>('exportTaxonomy', r.s.tree.id); if (p) useStore.getState().toast(`Saved ${p}`) } },
                  { label: 'Export outline (.txt)…', icon: 'save', onClick: async () => { const p = await call<string | null>('exportOutline', r.s.tree.id); if (p) useStore.getState().toast(`Saved ${p}`) } },
                  { label: 'Import outline (.txt)…', icon: 'import', onClick: () => void act('importOutline', r.s.tree.id) }
                ])}
                onDragOver={(e) => { if (e.dataTransfer.types.includes(NODE_DRAG)) { e.preventDefault(); setDrop({ id: key, where: 'in' }) } }}
                onDragLeave={() => setDrop(null)}
                onDrop={(e) => { setDrop(null); dropOnTree(e, r.s) }}
                style={{ color: col === 'facets' ? facetColor(r.s.tree.key) : undefined }}
                title={`${r.s.tree.definition || r.s.tree.name}. Drop keywords here to make them top-level.`}>
                <span className="tw"><Icon name={isClosed ? 'right' : 'down'} size={11} stroke={2.2} /></span>
                <Icon name={treeIcon(r.s.tree.key, r.s.tree.icon)} size={14} />
                <span className="lbl">{r.s.title ?? r.s.tree.name}</span>
              </div>
            )
          }
          const n = r.n
          const pc = web ? web.get(n.id)?.photoCount ?? 0 : counts.photos.get(n.id) ?? 0
          const sc = web ? web.get(n.id)?.seriesCount ?? 0 : counts.series.get(n.id) ?? 0
          const stc = web ? web.get(n.id)?.storyCount ?? 0 : 0
          const faint = !pc && !sc
          const noDesc = web && web.get(n.id) && !web.get(n.id)!.hasDescription
          const dom = n.domain
          return (
            <div key={n.id} data-node={n.id}
              className={'tree-row' + (sel.has(n.id) ? ' on' : '') + (focus === n.id ? ' focus' : '') + (n.retired ? ' retired' : '') + (faint ? ' faint' : '') + (drop?.id === n.id ? ' drop-' + drop.where : '')}
              style={{ '--d': r.depth } as React.CSSProperties}
              draggable={editing !== n.id}
              onDragStart={(e) => startDrag(e, n)}
              onDragEnd={() => { dragging = null; setDrop(null) }}
              onDragOver={(e) => {
                const isNode = e.dataTransfer.types.includes(NODE_DRAG)
                if (!isNode && !e.dataTransfer.types.includes(DRAG_TYPE)) return
                e.preventDefault()
                e.dataTransfer.dropEffect = e.altKey ? 'link' : 'move'
                const w = zone(e)
                if (drop?.id !== n.id || drop.where !== w) setDrop({ id: n.id, where: w })
              }}
              onDragLeave={() => setDrop(null)}
              onDrop={(e) => { e.preventDefault(); const w = zone(e); setDrop(null); void dropOnNode(e, n, w) }}
              onClick={(e) => pick(n.id, e, order)}
              onDoubleClick={() => setEditing(n.id)}
              onContextMenu={(e) => menu(e, n)}
              title={`${pathLabel(n.id, ctx.nodeById)}${n.aliases.length ? `\nAlso: ${n.aliases.join(', ')}` : ''}\n${pc} photo${pc === 1 ? '' : 's'} · ${sc} Collection${sc === 1 ? '' : 's'}${web ? ` · ${stc} Stor${stc === 1 ? 'y' : 'ies'}` : ''}${dragging ? '' : '\nDrag to move (Alt+drag merges); drop between keywords to reorder'}`}>
              <span className="tw" onClick={(e) => { e.stopPropagation(); toggle(n.id) }}>{r.hasKids && <Icon name={open.has(n.id) ? 'down' : 'right'} size={11} stroke={2.2} />}</span>
              {editing === n.id ? (
                <input autoFocus defaultValue={n.label} onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => { const v = e.target.value.trim(); setEditing(null); if (v && v !== n.label) void act('updateNode', n.id, { label: v, aliases: [...new Set([...n.aliases, n.label])] }) }}
                  onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(null) }} />
              ) : (
                <span className="lbl">{r.path ? <><span className="muted">{r.path.split(' › ').slice(0, -1).join(' › ')}{r.path.includes(' › ') ? ' › ' : ''}</span>{n.label}</> : n.label}</span>
              )}
              {dom === 'private' && <span className="dom private" title="Private: never published" />}
              {dom === 'internal' && <span className="dom internal" title="Internal: provisional" />}
              {noDesc && <span className="nodesc" title="No description yet: the website shows the description as the Album introduction"><Icon name="alert" size={11} /></span>}
              {n.lat !== null && <Icon name="pin" size={11} />}
              <span className="n" title={`${pc} photos (with sub-keywords) · ${sc} Collection${sc === 1 ? '' : 's'}${web ? ` · ${stc} Stor${stc === 1 ? 'y' : 'ies'} on the website` : ''}`}>{pc.toLocaleString()}{sc ? <span className="sn"> · {sc} Coll.</span> : null}{stc ? <span className="sn"> · {stc} Stor{stc === 1 ? 'y' : 'ies'}</span> : null}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Place under… / Merge into… : a search over the Facet keywords (and the Geo tree for its own entries), suggestions first. */
function KeywordPicker({ ctx, mode, ids, close }: { ctx: Ctx; mode: 'place' | 'merge'; ids: number[]; close: () => void }) {
  const [q, setQ] = useState('')
  const nodes = ids.map((id) => ctx.nodeById.get(id)).filter((n): n is TNode => !!n)
  const fromLoc = nodes.some((n) => ctx.trees.find((t) => t.id === n.treeId)?.kind === 'location')
  const block = new Set(nodes.flatMap((n) => [...descendants(n.id, ctx)]))
  const pool = useMemo(() => [...ctx.nodeById.values()].filter((n) => {
    const t = ctx.trees.find((x) => x.id === n.treeId)
    if (!t || t.archived || n.retired || n.mergedInto || block.has(n.id)) return false
    if (fromLoc) return t.kind === 'location'
    return t.kind === 'facet' || (mode === 'merge' && t.kind === 'legacy')
  }), [ctx]) // eslint-disable-line react-hooks/exhaustive-deps
  const uns = unsortedOf(ctx)
  const underUns = uns ? descendants(uns.id, ctx) : new Set<number>()
  const sugg = useMemo(() => pool
    .filter((n) => !underUns.has(n.id))
    .map((n) => ({ n, d: bestSimilarity(nodes.flatMap((x) => [x.label, ...x.aliases]), [n.label, ...n.aliases]) }))
    .filter((x): x is { n: TNode; d: number } => x.d !== null)
    .sort((a, b) => a.d - b.d || a.n.label.localeCompare(b.n.label))
    .slice(0, 8), [pool]) // eslint-disable-line react-hooks/exhaustive-deps
  const query = q.trim().toLowerCase()
  const hits = query ? pool.filter((n) => n.label.toLowerCase().includes(query) || n.aliases.some((a) => a.toLowerCase().includes(query))).slice(0, 60) : []
  const go = async (target: TNode): Promise<void> => {
    close()
    if (mode === 'merge') {
      if (await confirm(`Merge ${nodes.length === 1 ? `"${nodes[0].label}"` : `${nodes.length} keywords`} into "${pathLabel(target.id, ctx.nodeById)}"?`, 'Photos, Collections and sub-keywords move to it; the merged names become its alternate names. You can undo this.', 'Merge'))
        void act('mergeNodes', ids, target.id)
    } else void act('moveNodes', ids, target.id, null)
  }
  const row = (n: TNode, tag?: string): ReactNode => {
    const t = ctx.trees.find((x) => x.id === n.treeId)
    return (
      <div key={n.id} className="kp-row" onClick={() => void go(n)}>
        {t && <span style={{ color: facetColor(t.key) ?? 'var(--text3)', display: 'grid' }}><Icon name={treeIcon(t.key, t.icon)} size={13} /></span>}
        <span className="grow"><span className="muted">{pathLabel(n.id, ctx.nodeById).split(' › ').slice(0, -1).join(' › ')}{n.parentId ? ' › ' : ''}</span>{n.label}</span>
        {tag && <span className="kp-tag">{tag}</span>}
      </div>
    )
  }
  return (
    <Dialog title={mode === 'merge' ? `Merge ${nodes.length === 1 ? `"${nodes[0].label}"` : `${nodes.length} keywords`} into…` : `Place ${nodes.length === 1 ? `"${nodes[0].label}"` : `${nodes.length} keywords`} under…`} onClose={close} className="kp">
      <input className="field" autoFocus placeholder="Search keywords…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="kp-list">
        {!query && sugg.length > 0 && <div className="label" style={{ marginTop: 10 }}>Suggestions (same or similar names)</div>}
        {!query && sugg.map((x) => row(x.n, x.d === 0 ? 'same name' : 'similar'))}
        {!query && !sugg.length && <div className="muted" style={{ padding: 10 }}>No similar names. Type to search{mode === 'place' ? ' the Facets' : ''}.</div>}
        {query && hits.map((n) => row(n))}
        {query && !hits.length && <div className="muted" style={{ padding: 10 }}>Nothing found.</div>}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{mode === 'merge' ? 'Merging moves the photos, Collections and sub-keywords; the merged keyword is kept as an alternate name and its website address redirects.' : 'The keyword moves with its sub-keywords and all its photos and Collections. Lightroom (Internal) tags become Public in a Facet.'}</div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- details

function DetailPane({ ctx, counts }: { ctx: Ctx; counts: Counts }) {
  const nodeId = useStore((s) => s.explorerNode)
  const hid = useStore((s) => s.explorerTree)
  const node = nodeId ? ctx.nodeById.get(nodeId) : undefined
  const h = node ? ctx.trees.find((t) => t.id === node.treeId) : ctx.trees.find((t) => t.id === hid)
  if (node && h) return <NodeDetails key={node.id} n={node} ctx={ctx} h={h} counts={counts} />
  if (h) return <TreeSettings h={h} />
  return <section><div className="insp-body muted" style={{ paddingTop: 30, textAlign: 'center' }}>Select a keyword to see and edit its details.<br /><br />Drag keywords to move them (also between columns), Alt+drag to merge. Right-click for more.</div></section>
}

function Field({ label, value, onCommit, multiline, placeholder }: { label: string; value: string; onCommit: (v: string) => void; multiline?: boolean; placeholder?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const props = { className: 'field', value: v, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV(e.target.value), onBlur: () => v !== value && onCommit(v) }
  return (
    <div>
      <div className="label">{label}</div>
      {multiline ? <textarea {...props} rows={4} /> : <input {...props} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />}
    </div>
  )
}

function BigField({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <div>
      <div className="label">{label}</div>
      <textarea className="field" rows={8} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} />
    </div>
  )
}

function NodeDetails({ n, ctx, h, counts }: { n: TNode; ctx: Ctx; h: Tree; counts: Counts }) {
  const photos = useStore((s) => s.photos)
  const series = useStore((s) => s.series)
  const using = useMemo(() => {
    const d = descendants(n.id, ctx)
    return series.map((x) => ({ x, role: x.primaryNodeId !== null && d.has(x.primaryNodeId) ? 'Primary' : x.secondary.some((id) => d.has(id)) ? 'Secondary' : x.supporting.some((id) => d.has(id)) ? 'supporting' : x.parts.some((p) => p.primaryNodeId !== null && d.has(p.primaryNodeId)) ? 'a Story' : '' })).filter((y) => y.role)
  }, [series, n.id, ctx])
  const cover = n.coverPhotoId !== null ? useStore.getState().byId.get(n.coverPhotoId) : undefined
  const below = useMemo(() => {
    const d = descendants(n.id, ctx)
    return photos.filter((p) => p.nodes.some((id) => d.has(id)))
  }, [photos, n.id, ctx])
  const direct = below.filter((p) => p.nodes.includes(n.id)).length
  const chain = ancestors(n.id, ctx.nodeById)
  const level = h.levels[chain.length - 1]
  const [pos, setPos] = useState('')
  useEffect(() => setPos(n.lat !== null ? `${n.lat}, ${n.lon}` : ''), [n.lat, n.lon, n.id])
  const centre = (): { lat: number; lon: number } | null => {
    const ps = below.filter((p) => p.lat !== null)
    if (!ps.length) return null
    return { lat: +(ps.reduce((a, p) => a + p.lat!, 0) / ps.length).toFixed(6), lon: +(ps.reduce((a, p) => a + p.lon!, 0) / ps.length).toFixed(6) }
  }
  return (
    <section>
      <div className="ex-head" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
        <div className="muted" style={{ fontSize: 12 }}>{chain.slice(0, -1).map((a) => a.label).join(' › ') || h.name}{level ? ` · ${level}` : ''}</div>
        <h3 style={{ fontSize: 17 }}>{n.label}</h3>
        <div className="muted mono" style={{ fontSize: 11 }}>{h.name} · public ID {n.publicId}{n.shortCode ? ` · ${n.shortCode}` : ''}{n.retired ? ' · retired' : ''}</div>
        <div className="muted" style={{ fontSize: 11.5 }}>{(counts.photos.get(n.id) ?? 0).toLocaleString()} photos (with sub-keywords) · {(counts.direct.get(n.id) ?? 0).toLocaleString()} directly · {counts.series.get(n.id) ?? 0} Collection</div>
      </div>
      <div className="insp-body" style={{ paddingTop: 4 }}>
        <Field label="Label" value={n.label} onCommit={(v) => v.trim() && void act('updateNode', n.id, { label: v })} />
        <Field label="Aliases (comma separated)" value={n.aliases.join(', ')} onCommit={(v) => void act('updateNode', n.id, { aliases: v.split(',').map((x) => x.trim()).filter(Boolean) })} />
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div style={{ width: 130 }}><Field label="Short code" value={n.shortCode} placeholder="e.g. QPKS" onCommit={(v) => void act('updateNode', n.id, { shortCode: v.trim().toUpperCase() })} /></div>
          <div className="grow">
            <div className="label">Domain</div>
            <div className="seg">
              {(['', 'public', 'internal', 'private'] as const).map((d) => (
                <button key={d || 'default'} className={n.domain === d ? 'on' : ''} title={d === '' ? `Use the tree's default (${h.domainDefault})` : undefined}
                  onClick={() => void act('updateNode', n.id, { domain: d })}>{d === '' ? 'Default' : d.charAt(0).toUpperCase() + d.slice(1)}</button>
              ))}
            </div>
          </div>
        </div>
        <BigField label="Description (the Album introduction on the website; paragraphs, *italic*, **bold**, links)" value={n.description} onCommit={(v) => void act('updateNode', n.id, { description: v })} />
        <BigField label="Brief for writers (private: sent with an Album intro request)" value={n.brief} onCommit={(v) => void act('updateNode', n.id, { brief: v })} />
        <div>
          <div className="label">Cover photo <span className="hint">double-click a photo below to choose it</span></div>
          <div className="row" style={{ alignItems: 'center', gap: 10 }}>
            <div className="Story-cover small">{cover && thumbUrl(cover.id, cover.thumbVer) ? <img src={thumbUrl(cover.id, cover.thumbVer)!} alt="" /> : <div className="ph" />}</div>
            <span className="muted" style={{ fontSize: 12 }}>{cover ? cover.title || cover.publicId : 'None chosen: the website uses its best photo'}</span>
            {cover && <button className="linkbtn" onClick={() => void act('updateNode', n.id, { coverPhotoId: null })}>Clear</button>}
          </div>
        </div>
        <div>
          <div className="label">Collections that use it <span className="hint">{using.length}</span></div>
          {using.length === 0 ? <div className="muted" style={{ fontSize: 12 }}>None.</div> : using.map(({ x, role }) => (
            <div key={x.id} className="nav-item" onClick={() => cmd.openSeriesModule(x.id)} title="Open in the Collections module">
              <span className="sernum mono">COL-{seriesNumber(x.publicId)}</span><span className="lbl">{x.title}</span><span className="muted" style={{ fontSize: 11 }}>{role}</span>
            </div>
          ))}
        </div>
        {h.hasPosition && (
          <div>
            <div className="label">Map position</div>
            <div className="row">
              <input className="field mono" value={pos} placeholder="lat, lon" onChange={(e) => setPos(e.target.value)}
                onBlur={() => {
                  const m = pos.match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/)
                  if (!pos.trim()) { if (n.lat !== null) void act('updateNode', n.id, { lat: null, lon: null }) }
                  else if (m) void act('updateNode', n.id, { lat: Number(m[1]), lon: Number(m[2]), zoom: n.zoom ?? 15 })
                }} />
              <button className="btn small ghost" title="Centre of its photos" onClick={() => { const c = centre(); if (c) void act('updateNode', n.id, { lat: c.lat, lon: c.lon, zoom: n.zoom ?? 15 }); else useStore.getState().toast('None of its photos has a position', 'warn') }}>
                <Icon name="crosshair" size={13} />From photos
              </button>
            </div>
          </div>
        )}
        <Field label="External references (one per line: name = value)" multiline value={Object.entries(n.refs).map(([k, v]) => `${k} = ${v}`).join('\n')}
          onCommit={(v) => void act('updateNode', n.id, { refs: Object.fromEntries(v.split('\n').map((l) => l.split('=').map((x) => x.trim())).filter((a) => a[0] && a[1] !== undefined).map((a) => [a[0], a.slice(1).join('=')])) })} />
        <div>
          <div className="label">Cross-references <span className="hint">related entries in other trees</span></div>
          <div className="chips">
            {n.xrefs.map((x) => {
              const o = ctx.nodeById.get(x)
              const ot = o ? ctx.trees.find((t) => t.id === o.treeId) : undefined
              return (
                <span key={x} className="chip" title={pathLabel(x, ctx.nodeById)}>
                  {ot && <span style={{ color: facetColor(ot.key) ?? 'var(--text3)', display: 'grid' }}><Icon name={treeIcon(ot.key, ot.icon)} size={11} /></span>}
                  <button className="linkbtn" style={{ padding: 0 }} onClick={() => o && useStore.getState().set({ explorerTree: o.treeId, explorerNode: o.id })}>{o?.label ?? '?'}</button>
                  <button className="x" title="Remove" onClick={() => void act('removeXref', n.id, x)}><Icon name="x" size={10} stroke={2.2} /></button>
                </span>
              )
            })}
            <button className="btn small ghost" onClick={(e) => {
              const el = e.currentTarget
              openMenu(e, [
                { head: 'Link to an entry in…' },
                ...ctx.trees.filter((t) => t.id !== n.treeId && !t.archived).map((t) => ({
                  label: t.name, icon: treeIcon(t.key, t.icon),
                  onClick: () => openPicker(el, t, (oid) => void act('addXref', n.id, oid), async (labels) => {
                    const r = await act('createPath', t.id, labels, [])
                    const oid = r?.data as number | undefined
                    if (oid) void act('addXref', n.id, oid)
                  })
                }))
              ])
            }}><Icon name="plus" size={13} /> Link</button>
          </div>
        </div>
        <div>
          <div className="label">Photos <span className="hint">{direct} directly · {below.length} at or below</span></div>
          <div className="minigrid">
            {below.slice(0, 48).map((p) => {
              const u = thumbUrl(p.id, p.thumbVer)
              return u ? <img key={p.id} src={u} title={p.title || p.rawKey} alt=""
                onClick={() => { const s = useStore.getState(); s.setSource({ kind: 'node', id: n.id }); s.setFilters(EMPTY_FILTERS); s.select([p.id], p.id) }}
                onDoubleClick={() => void act('updateNode', n.id, { coverPhotoId: p.id })} /> : null
            })}
          </div>
          {below.length > 0 && (
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small" onClick={() => { const s = useStore.getState(); s.setSource({ kind: 'node', id: n.id }); s.setFilters(EMPTY_FILTERS) }}>Show all in library</button>
              <span className="muted" style={{ fontSize: 11.5 }}>Double-click a photo to make it the cover{n.coverPhotoId ? ' (cover set)' : ''}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function TreeSettings({ h }: { h: Tree }) {
  return (
    <section>
      <div className="ex-head"><h3>{h.name} settings</h3></div>
      <div className="insp-body" style={{ paddingTop: 4 }}>
        <Field label="Name" value={h.name} onCommit={(v) => v.trim() && void act('updateTree', h.id, { name: v.trim() })} />
        <div>
          <div className="label">Key (permanent, used in exports)</div>
          <div className="mono muted">{h.key}</div>
        </div>
        <div>
          <div className="label">Entries per photo</div>
          <div className="seg">
            <button className={!h.multi ? 'on' : ''} onClick={() => void act('updateTree', h.id, { multi: false })}>One</button>
            <button className={h.multi ? 'on' : ''} onClick={() => void act('updateTree', h.id, { multi: true })}>Many</button>
          </div>
        </div>
        <Field label="Level names (comma separated, top first)" value={h.levels.join(', ')} placeholder="e.g. Country, Island, Location, Sublocation"
          onCommit={(v) => void act('updateTree', h.id, { levels: v.split(',').map((x) => x.trim()).filter(Boolean) })} />
        <label className="check"><input type="checkbox" checked={h.hasPosition} onChange={(e) => void act('updateTree', h.id, { hasPosition: e.target.checked })} />Entries carry a map position</label>
        <div>
          <div className="label">Kind</div>
          <div className="muted">{h.kind === 'facet' ? `Facet — ${h.definition}` : h.kind === 'location' ? 'Location (separate from the Facets, optional)' : h.hidden ? 'Legacy tree: hidden from pickers, still searchable' : 'Custom tree'}</div>
        </div>
        {h.kind === 'legacy' && <label className="check"><input type="checkbox" checked={h.hidden} onChange={(e) => void act('updateTree', h.id, { hidden: e.target.checked })} />Hidden from pickers and the navigator</label>}
        <label className="check"><input type="checkbox" checked={h.archived} disabled={h.kind !== 'legacy'} onChange={(e) => void act('updateTree', h.id, { archived: e.target.checked })} />Archived (hidden from the library and pickers)</label>
        <div className="muted" style={{ fontSize: 12 }}>Select a keyword to edit it. Drag keywords to move them, also into another tree; drop near the top or bottom edge of another keyword to place it before or after it; Alt+drag merges. Drop photos from the Library onto a keyword to tag them.</div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- cross view

function CrossView({ ctx }: { ctx: Ctx }) {
  const photos = useStore((s) => s.photos)
  const opts = useMemo(() => {
    const out: { key: string; label: string }[] = []
    for (const h of ctx.trees.filter((x) => !x.archived && !x.hidden)) for (let d = 1; d <= Math.max(2, Math.min(4, h.levels.length || 3)); d++) out.push({ key: `h:${h.key}:${d}`, label: `${h.name} · ${h.levels[d - 1] ?? `level ${d}`}` })
    out.push({ key: 'shoot', label: 'Shoot' }, { key: 'year', label: 'Year' }, { key: 'month', label: 'Month' }, { key: 'tod', label: 'Time of day' }, { key: 'rating', label: 'Rating' }, { key: 'status', label: 'Status' })
    return out
  }, [ctx])
  const [rowDim, setRow] = useState(opts.find((o) => o.key === 'h:location:3')?.key ?? opts[0]?.key ?? 'year')
  const [colDim, setCol] = useState(opts.find((o) => o.key.startsWith('h:subject:1'))?.key ?? 'year')

  // Values at a given depth for hierarchy dims.
  const vals = (p: (typeof photos)[number], dim: string): string[] => {
    if (!dim.startsWith('h:')) return valuesOf(p, dim, ctx)
    const [, key, d] = dim.split(':')
    const all = valuesOf(p, `h:${key}`, ctx)
    if (all[0] === '0') return ['0']
    const at = all.filter((v) => ancestors(Number(v), ctx.nodeById).length === Number(d))
    return at.length ? at : ['0']
  }
  const label = (dim: string, v: string): string => valueLabel(dim.startsWith('h:') ? `h:${dim.split(':')[1]}` : dim, v, ctx)

  const { rows, cols, cells, max } = useMemo(() => {
    const cells = new Map<string, number[]>()
    const rs = new Map<string, number>()
    const cs = new Map<string, number>()
    for (const p of photos) {
      const rv = vals(p, rowDim)
      const cv = vals(p, colDim)
      for (const r of rv) {
        rs.set(r, (rs.get(r) ?? 0) + 1)
        for (const c of cv) {
          const k = r + '|' + c
          const a = cells.get(k) ?? []
          a.push(p.id)
          cells.set(k, a)
        }
      }
      for (const c of cv) cs.set(c, (cs.get(c) ?? 0) + 1)
    }
    const order = (m: Map<string, number>, dim: string) => [...m.keys()].sort((a, b) => (a === '0' ? 1 : b === '0' ? -1 : label(dim, a).localeCompare(label(dim, b))))
    let max = 1
    for (const a of cells.values()) max = Math.max(max, a.length)
    return { rows: order(rs, rowDim), cols: order(cs, colDim), cells, max }
  }, [photos, rowDim, colDim, ctx]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section style={{ gridColumn: 'span 2' }}>
      <div className="ex-head">
        <h3>Cross view</h3>
        <span className="muted">Rows</span>
        <select className="select" style={{ width: 220 }} value={rowDim} onChange={(e) => setRow(e.target.value)}>{opts.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
        <span className="muted">Columns</span>
        <select className="select" style={{ width: 220 }} value={colDim} onChange={(e) => setCol(e.target.value)}>{opts.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
      </div>
      <div className="muted" style={{ padding: '0 12px 10px', fontSize: 12 }}>Counts of photos for each pair. Click a cell to see those photos in the library. Empty cells show where coverage is missing.</div>
      <div className="cross">
        <table>
          <thead><tr><th style={{ writingMode: 'horizontal-tb', transform: 'none', height: 'auto' }} />{cols.map((c) => <th key={c}>{label(colDim, c)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r}>
                <th>{label(rowDim, r)}</th>
                {cols.map((c) => {
                  const ids = cells.get(r + '|' + c) ?? []
                  const a = ids.length / max
                  return (
                    <td key={c} className={ids.length ? '' : 'z'} style={ids.length ? { background: `rgba(224,168,94,${0.1 + a * 0.55})`, color: a > 0.5 ? '#1a1408' : 'var(--text)' } : { background: 'var(--bg2)' }}
                      title={`${label(rowDim, r)} × ${label(colDim, c)}: ${ids.length}`}
                      onClick={() => {
                        if (!ids.length) return
                        const s = useStore.getState()
                        const setName = `${label(rowDim, r)} × ${label(colDim, c)}`
                        s.setSource({ kind: 'all' })
                        s.set({ filters: { ...EMPTY_FILTERS, facets: facetFor(rowDim, r, colDim, c) } })
                        s.toast(`Showing ${setName}`)
                      }}>
                      {ids.length || '·'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function facetFor(rowDim: string, r: string, colDim: string, c: string): Record<string, string[]> {
  const key = (d: string) => (d.startsWith('h:') ? `h:${d.split(':')[1]}` : d)
  const out: Record<string, string[]> = {}
  out[key(rowDim)] = [r]
  out[key(colDim)] = [...(out[key(colDim)] ?? []), c]
  return out
}

// ---------------------------------------------------------------- tidy-up report

function Report({ ctx, h }: { ctx: Ctx; h: Tree | null }) {
  const photos = useStore((s) => s.photos)
  const set = useStore((s) => s.set)
  const used = useMemo(() => {
    const u = new Set<number>()
    for (const p of photos) for (const id of p.nodes) for (const a of ancestors(id, ctx.nodeById)) u.add(a.id)
    return u
  }, [photos, ctx])
  const nodes = [...ctx.nodeById.values()].filter((n) => !n.retired && (!h || n.treeId === h.id))
  const unused = nodes.filter((n) => !used.has(n.id))
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/s$/, '')
  const groups = new Map<string, TNode[]>()
  for (const n of nodes) {
    const k = norm(n.label)
    const a = groups.get(k) ?? []
    a.push(n)
    groups.set(k, a)
  }
  const similar = [...groups.values()].filter((g) => g.length > 1)
  const go = (n: TNode): void => set({ explorerTree: n.treeId, explorerNode: n.id })
  const List = ({ items }: { items: ReactNode[] }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{items}</div>
  return (
    <section>
      <div className="ex-head"><h3>Tidy-up report{h ? ` · ${h.name}` : ''}</h3></div>
      <div className="insp-body">
        <div>
          <div className="label">Similar labels <span className="hint">{similar.length}</span></div>
          {similar.length === 0 ? <div className="muted">None found.</div> : <List items={similar.map((g, i) => (
            <div key={i} className="hsec">{g.map((n) => <div key={n.id} className="nav-item" onClick={() => go(n)}><span className="lbl">{pathLabel(n.id, ctx.nodeById)}</span></div>)}</div>
          ))} />}
        </div>
        <div>
          <div className="label">Unused entries <span className="hint">{unused.length}</span></div>
          {unused.length === 0 ? <div className="muted">Every entry is used.</div> : <List items={unused.slice(0, 300).map((n) => (
            <div key={n.id} className="nav-item" onClick={() => go(n)}><span className="lbl">{pathLabel(n.id, ctx.nodeById)}</span></div>
          ))} />}
        </div>
      </div>
    </section>
  )
}
