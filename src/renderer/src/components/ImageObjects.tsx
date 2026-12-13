// 0.12: Image Objects (docs/Facets_0.12_IO_Build_1.md §3). The Inspector tab lists a page's Image Objects (or the
// uses of one photo) and creates new ones; the editor opens over the workspace: photos, a canvas for crop, keep-visible
// area and marks, the words and options of the type, a rough preview, and Save / Mark Ready / Draft / Duplicate / Delete.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PhotoRow, Series, SeriesPart } from '@shared/types'
import { IO_LIMITS, IO_TYPES, MARK_COLOURS, TEXTBOX_DEFAULTS, cropToPhoto, photoToCrop, type IOTextBox, MARK_HEX, SHAPE_NAMES, SLOT_NAMES, clampBox, fitLine, ioProblems, ioType, markAnchor, moveMark, optSet, optShown, optVal, paragraphs, plainText, quoteOf, type Box, type ImageObject, type IOData, type IOItem, type IOMark, type IOOption, type IOOwnerKind, type IORef, type IOSlot, type IOType, type MarkColour, type Pt } from '@shared/io-types'
import { WordsLayer, readWordsView, saveWordsView, wordsOn, type WordsView } from './IOStyle'
import { useStore, editedStory } from '../store'
import { act, thumbUrl } from '../api'
import * as mgOps from './MapGroupEditor'
import { Icon } from './Icon'
import { choose, confirm, openMenu, openMenuAt, type MenuItem } from './ui'
import * as cmd from '../commands'
import { ObjectSites, WhereIsIt } from './Websites'
import { ComparisonPreview, MapGroupCenter, MapGroupPhotos, MapGroupPreview, MapGroupRight, MapInsetRight, StoryBarPreview, StoryBarRight, StoryIconPreview, mapGroupLine, type MGSel } from './MapGroupEditor'

// ---------------------------------------------------------------- helpers

/** A Story and everything below it (its own photos first). */
function branchOf(s: Series, partId: number): number[] {
  const out: number[] = []
  const walk = (id: number): void => {
    const p = s.parts.find((x) => x.id === id)
    if (!p) return
    for (const m of p.members) if (!out.includes(m)) out.push(m)
    for (const k of s.parts.filter((x) => x.parentId === id)) walk(k.id)
  }
  walk(partId)
  return out
}

function ownerName(series: Series[], sites: { id: number; name: string }[], o: Pick<ImageObject, 'ownerKind' | 'seriesId' | 'partId' | 'siteId'>): string {
  if (o.ownerKind === 'site') return `${sites.find((x) => x.id === o.siteId)?.name ?? 'Site'} · home page`
  const s = series.find((x) => x.id === o.seriesId)
  if (!s) return 'Collection'
  if (o.ownerKind === 'collection') return s.title
  const p = s.parts.find((x) => x.id === o.partId)
  return `${p?.name ?? 'Story'} · ${s.title}`
}

export function refName(series: Series[], r: IORef | null | undefined): string {
  if (!r) return 'nothing'
  const s = series.find((x) => x.id === r.seriesId)
  if (!s) return 'a deleted Collection'
  if (r.kind === 'collection') return `Collection: ${s.title}`
  return `Story: ${s.parts.find((x) => x.id === r.partId)?.name ?? '?'} · ${s.title}`
}

/** The photos that belong to the IO's page (for the picker). */
function pagePhotos(series: Series[], o: Pick<ImageObject, 'ownerKind' | 'seriesId' | 'partId'>): number[] {
  const s = series.find((x) => x.id === o.seriesId)
  if (!s) return []
  if (o.ownerKind === 'story' && o.partId) return branchOf(s, o.partId)
  return s.members
}

const statusWords = (o: ImageObject): { text: string; cls: string } => {
  if (o.waiting.length) return { text: 'Waiting to publish', cls: 'warn' }
  if (o.status === 'kept') return { text: o.live.length ? 'Kept · site has an earlier version' : 'Kept with its Story', cls: '' }
  if (o.status === 'ready' && o.live.length) return { text: 'Ready · on site', cls: 'ok' }
  if (o.status === 'ready') return { text: 'Ready', cls: 'ok' }
  if (o.live.length) return { text: 'Draft · site has an earlier version', cls: '' }
  return { text: 'Draft', cls: '' }
}

/** 0.14: keep an Image Object with its Story (sent nowhere); a published one asks whether to remove it from its sites. */
export async function keepIO(o: ImageObject): Promise<void> {
  let how: 'remove' | 'hold' = 'hold'
  if (o.live.length) {
    const names = useStore.getState().sites.filter((x) => o.live.includes(x.id)).map((x) => x.name).join(', ')
    const a = await choose('Keep it with its Story?', `It is on ${names}. Remove it from ${o.live.length === 1 ? 'that site' : 'those sites'} (Remove orders go into the queue), or leave the published version there (Hold)?`, 'Remove from the site', 'Leave it there')
    if (!a) return
    how = a === 'ok' ? 'remove' : 'hold'
  }
  void act('ioSetStatus', o.id, 'kept', how)
}

/** Which sites it is set to Publish on (short). */
function sitesLine(o: ImageObject, sites: { id: number; name: string }[]): string {
  const on = sites.filter((x) => o.siteChoice[x.id] === 'publish').map((x) => x.name)
  const hold = sites.filter((x) => o.siteChoice[x.id] === 'hold').map((x) => x.name)
  return [on.length ? `Publish: ${on.join(', ')}` : '', hold.length ? `Hold: ${hold.join(', ')}` : ''].filter(Boolean).join(' · ') || 'No sites chosen'
}

export function openIO(id: number): void {
  const st = useStore.getState()
  if (st.dialog) st.closeDialog()
  st.set({ ioEdit: id })
}

async function createIO(spec: { type: IOType; ownerKind: IOOwnerKind; seriesId?: number | null; partId?: number | null; siteId?: number | null; slot?: IOSlot; photos?: number[] }, open = true): Promise<void> {
  const r = await act('ioCreate', spec)
  const d = r?.data as { id: number } | undefined
  if (d && open) openIO(d.id)
}

/** "Add Image Object" menu for one page. */
export function addMenu(owner: { ownerKind: IOOwnerKind; seriesId?: number | null; partId?: number | null; siteId?: number | null }, photos: number[] = []): MenuItem[] {
  return [
    { head: 'Add Image Object' },
    ...IO_TYPES.filter((d) => d.owners.includes(owner.ownerKind)).map((d) => ({ label: d.name, onClick: () => void createIO({ ...owner, type: d.type, photos: photos.length ? photos : undefined }) }))
  ]
}

function Thumb({ id, size = 40, round }: { id: number | undefined; size?: number; round?: boolean }) {
  const p = useStore((s) => (id !== undefined ? s.byId.get(id) : undefined))
  const u = p ? thumbUrl(p.id, p.thumbVer) : null
  return <div className="io-thumb" style={{ width: size, height: size, borderRadius: round ? size / 2 : 4 }}>{u ? <img src={u} alt="" /> : <Icon name="image" size={14} />}</div>
}

// ---------------------------------------------------------------- the Inspector tab

export function ImageObjectsTab({ seriesId, photos }: { seriesId: number | null; photos: PhotoRow[] }) {
  const workspace = useStore((s) => s.workspace)
  const all = useStore((s) => s.imageObjects)
  const series = useStore((s) => s.series)
  const sites = useStore((s) => s.sites)
  const focus = useStore((s) => { const ed = editedStory(s); return ed && ed.s.id === seriesId ? (ed.part?.id ?? 'collection') : null })
  const s = series.find((x) => x.id === seriesId)
  const ioSites = sites.filter((x) => !x.retired && x.config.imageObjects)
  const noSite = ioSites.length === 0 && (
    <div className="ed-note"><Icon name="alert" size={12} /> No site takes Image Objects yet. Turn on <b>Send Image Objects</b> for a site in Settings › Sites; until then they are kept but never sent.</div>
  )

  // The Collections module with a Story or Collection in focus: that page's Image Objects.
  if (workspace === 'series' && s && focus !== null) {
    const part = focus === 'collection' ? undefined : s.parts.find((x) => x.id === focus)
    const owner = part ? { ownerKind: 'story' as const, seriesId: s.id, partId: part.id } : { ownerKind: 'collection' as const, seriesId: s.id }
    const mine = all.filter((o) => o.ownerKind === owner.ownerKind && o.seriesId === s.id && (owner.ownerKind === 'collection' || o.partId === owner.partId))
    return (
      <div className="col">
        <div className="ser-head">{part ? <>Story: <b>{part.name}</b></> : <>Collection: <b>{s.title}</b></>}</div>
        {noSite}
        <IOList list={mine} />
        <div className="row">
          <button className="btn small primary" onClick={(e) => openMenuAt(e.currentTarget, addMenu(owner, photos.map((p) => p.id)))}><Icon name="plus" size={12} />Add Image Object</button>
          {part && <button className="btn small" title="A Map Group, a Story Icon and a Story Bar, linked, all Draft (one Undo)" onClick={() => void makeMapSet(part.id)}><Icon name="map" size={12} />Make the map set…</button>}
          {photos.length > 0 && <span className="muted" style={{ fontSize: 11.5 }}>uses the {photos.length} selected photo{photos.length === 1 ? '' : 's'}</span>}
        </div>
        <Help />
      </div>
    )
  }
  // One photo: every Image Object that uses it.
  if (photos.length === 1) {
    const uses = all.filter((o) => o.items.some((i) => i.photo === photos[0].id))
    return (
      <div className="col">
        <div className="hname">Used in {uses.length} Image Object{uses.length === 1 ? '' : 's'}</div>
        {uses.length ? <IOList list={uses} showOwner /> : <div className="muted">This photo is not used in any Image Object yet.</div>}
        <CreateFromSelection photos={photos} />
      </div>
    )
  }
  if (photos.length > 1) return <div className="col"><CreateFromSelection photos={photos} />{noSite}</div>
  return <div className="muted" style={{ lineHeight: 1.5 }}>In Collections, click a Story or the Collection to see its Image Objects. Select a photo to see where it is used, or several to make an Image Object from them.</div>
}

/** 0.15: "Make the map set…" (spec §D.2): opens the new Map Group. */
export async function makeMapSet(partId: number): Promise<void> {
  const r = await act('ioMakeMapSet', partId)
  const d = r?.data as { mapGroup: number } | undefined
  if (d) openIO(d.mapGroup)
}

function Help() {
  return <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>An Image Object says what photos <i>do</i> on this page: a lead image, an inset beside a paragraph, a card, a poster, a grid, a sequence, a comparison, an annotated detail, a small map, or a Story on a map (Map Group, Story Icon, Story Bar), each with its own crop and words. Draft is never sent; <b>Ready</b> goes to the sites it is set to Publish on (its own <b>Sites</b>, in the editor); <b>Kept</b> stays with the Story and goes nowhere.</div>
}

function CreateFromSelection({ photos }: { photos: PhotoRow[] }) {
  const series = useStore((s) => s.series)
  const sites = useStore((s) => s.sites)
  const ids = photos.map((p) => p.id)
  const owners = (): { label: string; owner: { ownerKind: IOOwnerKind; seriesId?: number; partId?: number; siteId?: number } }[] => {
    const out: { label: string; owner: { ownerKind: IOOwnerKind; seriesId?: number; partId?: number; siteId?: number } }[] = []
    const st = useStore.getState()
    const ed = editedStory(st)
    if (ed) out.push({ label: ed.part ? `This Story: ${ed.part.name}` : `This Collection: ${ed.s.title}`, owner: ed.part ? { ownerKind: 'story', seriesId: ed.s.id, partId: ed.part.id } : { ownerKind: 'collection', seriesId: ed.s.id } })
    for (const s of series) {
      for (const p of s.parts) if (ids.some((id) => p.members.includes(id)) && !(ed?.part?.id === p.id)) out.push({ label: `Story: ${p.name} · ${s.title}`, owner: { ownerKind: 'story', seriesId: s.id, partId: p.id } })
      if (ids.some((id) => s.members.includes(id)) && !(ed && !ed.part && ed.s.id === s.id)) out.push({ label: `Collection: ${s.title}`, owner: { ownerKind: 'collection', seriesId: s.id } })
    }
    for (const x of sites.filter((y) => !y.retired && y.config.imageObjects)) out.push({ label: `${x.name} · home page`, owner: { ownerKind: 'site', siteId: x.id } })
    return out.slice(0, 30)
  }
  const menu = (e: React.MouseEvent<HTMLElement>): void => {
    openMenuAt(e.currentTarget, [
      { head: 'Create Image Object from selection' },
      ...IO_TYPES.filter((d) => !d.maxPhotos || ids.length <= d.maxPhotos).map((d) => ({
        label: d.name,
        sub: () => {
          const os = owners().filter((o) => d.owners.includes(o.owner.ownerKind))
          return [{ head: `${d.name}: which page?` }, ...(os.length ? os.map((o) => ({ label: o.label, onClick: () => void createIO({ ...o.owner, type: d.type, photos: ids }) })) : [{ label: 'No page holds these photos', disabled: true }])]
        }
      }))
    ])
  }
  return <div className="row"><button className="btn small" onClick={menu}><Icon name="plus" size={12} />Create Image Object from selection ({ids.length})</button></div>
}

function IOList({ list, showOwner }: { list: ImageObject[]; showOwner?: boolean }) {
  const byId = useStore((s) => s.byId)
  const series = useStore((s) => s.series)
  const sites = useStore((s) => s.sites)
  const [pick, setPick] = useState<number[]>([]) // 0.14: Ctrl+click several, then Sites…
  if (!list.length) return <div className="muted">No Image Objects on this page yet.</div>
  const slots: (IOSlot | 'kept')[] = ['lead', 'body', 'end', 'atlas', 'kept']
  return (
    <div className="io-list">
      {slots.map((slot) => {
        const xs = list.filter((o) => (slot === 'kept' ? o.status === 'kept' : o.slot === slot && o.status !== 'kept')).sort((a, b) => a.order - b.order || a.ioId.localeCompare(b.ioId))
        if (!xs.length) return null
        return (
          <div key={slot}>
            <div className="io-slot">{slot === 'kept' ? 'Kept (with the Story, sent nowhere)' : SLOT_NAMES[slot]}</div>
            {xs.map((o, i) => {
              const d = ioType(o.type)
              const st = statusWords(o)
              const probs = ioProblems(o)
              const move = (dir: -1 | 1): void => { const ids = xs.map((x) => x.id); const j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; void act('ioReorder', ids) }
              const many = pick.length > 1 && pick.includes(o.id)
              const menu: MenuItem[] = many ? [
                { head: `${pick.length} Image Objects` },
                { label: 'Sites…', icon: 'globe', sub: () => cmd.chooseSitesMenu('io', pick) },
                { label: 'Clear the pick', icon: 'x', onClick: () => setPick([]) }
              ] : [
                { label: 'Edit…', icon: 'pencil', onClick: () => openIO(o.id) },
                o.status === 'ready' ? { label: 'Back to Draft', onClick: () => void act('ioSetStatus', o.id, 'draft') } : o.status === 'kept' ? { label: 'Back to Draft', onClick: () => void act('ioSetStatus', o.id, 'draft') } : { label: 'Mark Ready', onClick: () => void act('ioSetStatus', o.id, 'ready') },
                ...(o.status !== 'kept' ? [{ label: 'Keep with the Story…', icon: 'lock', onClick: () => void keepIO(o) }] : []),
                { label: 'Sites…', icon: 'globe', sub: () => cmd.chooseSitesMenu('io', [o.id]) },
                { label: 'Duplicate', onClick: () => void act('ioDuplicate', o.id) },
                { sep: true },
                { label: 'Move up', icon: 'up', disabled: i === 0, onClick: () => move(-1) },
                { label: 'Move down', icon: 'down', disabled: i === xs.length - 1, onClick: () => move(1) },
                { sep: true },
                { label: 'Delete', icon: 'trash', onClick: () => void act('ioDelete', [o.id]) }
              ]
              return (
                <div key={o.id} className={'io-row' + (pick.includes(o.id) ? ' picked' : '')} onDoubleClick={() => openIO(o.id)} onContextMenu={(e) => openMenu(e, menu)}
                  onClick={(e) => { if (e.ctrlKey || e.metaKey) setPick((x) => (x.includes(o.id) ? x.filter((y) => y !== o.id) : [...x, o.id])); else if (pick.length) setPick([]) }}
                  title="Double-click to edit · Ctrl+click several, then right-click › Sites…">
                  <Thumb id={o.items[0]?.photo} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="io-name">{d?.name ?? o.type}{o.text.headline ? <span className="muted"> · {o.text.headline}</span> : o.type === 'map-group' && o.items[0]?.title ? <span className="muted"> · {o.items[0].title}</span> : null}</div>
                    {o.type === 'map-group' && <div className="muted" style={{ fontSize: 11 }}>{mapGroupLine(o, byId)}</div>}
                    <div className="io-meta">
                      <span className={'io-pill ' + st.cls}>{st.text}</span>
                      {probs.length > 0 && <span className="io-warn" title={probs.join('\n')}><Icon name="alert" size={11} /> {probs.length}</span>}
                      {showOwner && <span className="muted">{ownerName(series, sites, o)}</span>}
                      {o.status !== 'kept' && <span className="muted" style={{ fontSize: 11 }}>{sitesLine(o, sites.filter((x) => !x.retired))}</span>}
                    </div>
                  </div>
                  <button className="iconbtn small" title="Edit" onClick={() => openIO(o.id)}><Icon name="pencil" size={13} /></button>
                  <button className="iconbtn small" title="More" onClick={(e) => openMenu(e, menu)}><Icon name="more" size={13} /></button>
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

/** Settings › Sites: the site's home-page Image Objects. */
export function SiteIOList({ siteId }: { siteId: number }) {
  const all = useStore((s) => s.imageObjects)
  const mine = all.filter((o) => o.ownerKind === 'site' && o.siteId === siteId)
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="hname">Home page Image Objects <span className="meta">belong to this site only</span></div>
      <IOList list={mine} />
      <div className="row"><button className="btn small" onClick={(e) => openMenuAt(e.currentTarget, addMenu({ ownerKind: 'site', siteId }))}><Icon name="plus" size={12} />Add Image Object</button></div>
    </div>
  )
}

// ---------------------------------------------------------------- the editor

type Tool = 'select' | 'crop' | 'keep' | 'text' | 'point' | 'rect' | 'arrow' | 'circle' | 'line'
const MARK_TOOLS: [Tool, string, string][] = [
  ['point', 'Point', 'Click to place a numbered point'],
  ['rect', 'Rectangle', 'Drag to draw a numbered rectangle'],
  ['arrow', 'Arrow', 'Drag from the tail to the head'],
  ['circle', 'Circle', 'Drag a box; the circle fills it'],
  ['line', 'Freehand', 'Draw while the mouse button is held']
]
type Sel = { kind: 'crop' } | { kind: 'keep' } | { kind: 'text' } | { kind: 'mark'; i: number } | null

const ASPECTS: [string, number | null][] = [['Free', null], ['16:9', 16 / 9], ['3:2', 3 / 2], ['1:1', 1], ['4:5', 4 / 5]]

export function IOEditor() {
  const id = useStore((s) => s.ioEdit)!
  const io = useStore((s) => s.imageObjects.find((o) => o.id === s.ioEdit))
  const series = useStore((s) => s.series)
  const sites = useStore((s) => s.sites)
  const byId = useStore((s) => s.byId)
  const selected = useStore((s) => s.selected)
  const close = (): void => useStore.getState().set({ ioEdit: null })

  const [data, setData] = useState<IOData | null>(null)
  const [slot, setSlot] = useState<IOSlot>('end')
  const [dirty, setDirty] = useState(false)
  const [cur, setCur] = useState(0) // the photo shown on the canvas
  const [tool, setTool] = useState<Tool>('select')
  const [sel, setSel] = useState<Sel>(null)
  const [aspect, setAspect] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [narrow, setNarrow] = useState(false)
  const [view, setView] = useState<WordsView>(readWordsView()) // 0.14: Words view, remembered on this computer
  const [mgSel, setMgSel] = useState<MGSel>({ kind: 'cover' }) // 0.15: what is picked in the Map Group outline

  // Load (and reload after Undo, Redo or a save) when the stored IO changes and nothing is being edited.
  const stamp = io ? `${io.updated}|${io.status}|${io.slot}` : ''
  useEffect(() => {
    if (!io) return
    if (dirty) return
    setData({ items: io.items, text: io.text, destination: io.destination ?? null, source: io.source ?? null, anchor: io.anchor ?? null, options: io.options, textBox: io.textBox ?? null, groups: io.groups, mapAnchor: io.mapAnchor, atlas: io.atlas, links: io.links, showCount: io.showCount, thumbs: io.thumbs })
    setSlot(io.slot)
    setCur((c) => Math.min(c, Math.max(0, io.items.length - 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, id])

  // Leaving the editor another way (a module button, Go to) keeps the changes: they are saved as one step.
  const pending = useRef<{ dirty: boolean; slot: IOSlot; data: IOData | null }>({ dirty: false, slot: 'end', data: null })
  pending.current = { dirty, slot, data }
  useEffect(() => () => { const p = pending.current; if (p.dirty && p.data) void act('ioUpdate', id, { slot: p.slot, data: p.data }) }, [id])

  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (!io || !data || useStore.getState().dialog) return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return
      if (e.key === 'Escape') { if (tool !== 'select') setTool('select'); else if (sel) setSel(null); else void tryClose() }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); removeSel() }
      if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); void save() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!io) return <div className="main"><div className="grow coming"><div className="card"><h2>Image Object not found</h2><div className="muted">It may have been deleted (Undo brings it back).</div><button className="btn" style={{ marginTop: 12 }} onClick={close}>Close</button></div></div></div>
  if (!data) return <div className="main" />
  const d = ioType(io.type)!
  const isMG = io.type === 'map-group'
  const change = (p: Partial<IOData>): void => { setData({ ...data, ...p }); setDirty(true) }
  const item = data.items[cur] as IOItem | undefined
  const setItem = (p: Partial<IOItem>): void => { if (!item) return; const items = data.items.slice(); items[cur] = { ...item, ...p }; change({ items }) }
  const photo = item ? byId.get(item.photo) : undefined
  const problems = ioProblems({ ...io, ...data, slot })

  async function save(): Promise<boolean> {
    if (!dirty && slot === io!.slot) return true
    const r = await act('ioUpdate', id, { slot, data })
    if (r) setDirty(false)
    return !!r
  }
  async function tryClose(): Promise<void> {
    if (dirty && !(await confirm('Close without saving?', 'Your changes to this Image Object are not saved yet.', 'Close without saving', true))) return
    pending.current.dirty = false
    close()
  }
  function removeSel(): void {
    if (!item || !sel) return
    if (sel.kind === 'crop') setItem({ crop: undefined })
    else if (sel.kind === 'keep') setItem({ keep: undefined })
    else if (sel.kind === 'text') change({ textBox: null })
    else { const i0 = sel.i; setItem({ marks: (item.marks ?? []).filter((_, i) => i !== i0) }) }
    setSel(null)
  }

  const owners = pagePhotos(series, io)
  const addPhotos = (ids: number[]): void => {
    const have = new Set(data.items.map((i) => i.photo))
    let items = [...data.items, ...ids.filter((x) => !have.has(x)).map((photo) => ({ photo }))]
    if (d.maxPhotos) items = items.slice(-d.maxPhotos)
    change({ items })
    setCur(Math.max(0, items.length - 1))
  }
  const movePhoto = (i: number, dir: -1 | 1): void => { const j = i + dir; if (j < 0 || j >= data.items.length) return; const items = data.items.slice(); [items[i], items[j]] = [items[j], items[i]]; change({ items }); setCur(j) }
  const s = series.find((x) => x.id === io.seriesId)
  const part = s && io.partId ? s.parts.find((p) => p.id === io.partId) : undefined
  const st = statusWords(io)

  return (
    <div className="main io-editor">
      {/* Left: photos */}
      <div className="panel nav io-left">
        <div className="io-head-l">
          <button className="btn small ghost" onClick={() => void tryClose()}><Icon name="back" size={13} />Back</button>
        </div>
        {isMG && <>
          <div className="hname" style={{ padding: '0 12px' }}>This page's photos <span className="meta">drag into the outline</span></div>
          <MapGroupPhotos photos={owners} data={data} onPick={(ph, e) => openMenu(e, [
            { head: byId.get(ph)?.publicId ?? 'Photo' },
            { label: 'Make Cover', icon: 'image', onClick: () => { const x = mgOps.makeCover(data, ph); change({ items: x.items, groups: x.groups }) } },
            ...((data.groups ?? []).length ? [{ label: 'Add to group', icon: 'right', sub: () => (data.groups ?? []).map((g, i) => ({ label: `${i + 1}. ${g.representative.title || 'Untitled group'}`, onClick: () => { const x = mgOps.addToGroup(data, ph, i); change({ items: x.items, groups: x.groups }) } })) }] : []),
            { label: 'Start a new group with it', icon: 'plus', onClick: () => { const x = mgOps.newGroup(data, ph); change({ items: x.items, groups: x.groups }) } }
          ])} />
        </>}
        {!isMG && <><div className="hname" style={{ padding: '0 12px' }}>Photos <span className="meta">{d.maxPhotos === 1 ? 'one photo' : d.maxPhotos && d.maxPhotos === d.minPhotos ? `${d.maxPhotos === 2 ? 'two' : d.maxPhotos}, in order (first = left)` : d.minPhotos > 1 ? `at least ${d.minPhotos}, in order` : 'in order'}</span></div>
        <div className="io-photos">
          {data.items.map((it, i) => {
            const p = byId.get(it.photo)
            return (
              <div key={it.photo} className={'io-ph' + (i === cur ? ' on' : '')} onClick={() => { setCur(i); setSel(null) }}>
                <Thumb id={it.photo} size={52} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="mono" style={{ fontSize: 11 }}>{p?.publicId ?? 'no Photo ID'}</div>
                  <div className="muted ellipsis" style={{ fontSize: 11 }}>{it.caption || p?.title || ' '}</div>
                  {owners.length > 0 && !owners.includes(it.photo) && <div className="io-warn" title="Not one of this page's photos: it only goes if it is delivered with another page">not on this page</div>}
                </div>
                <div className="col" style={{ gap: 0 }}>
                  <button className="iconbtn small" title="Earlier" disabled={i === 0} onClick={(e) => { e.stopPropagation(); movePhoto(i, -1) }}><Icon name="up" size={11} /></button>
                  <button className="iconbtn small" title="Later" disabled={i === data.items.length - 1} onClick={(e) => { e.stopPropagation(); movePhoto(i, 1) }}><Icon name="down" size={11} /></button>
                  <button className="iconbtn small" title="Take out" onClick={(e) => { e.stopPropagation(); change({ items: data.items.filter((_, j) => j !== i) }); setCur(Math.max(0, Math.min(cur, data.items.length - 2))) }}><Icon name="x" size={11} /></button>
                </div>
              </div>
            )
          })}
          {!data.items.length && <div className="muted" style={{ padding: 12 }}>{d.source ? 'No photos chosen: it shows the Story or Collection chosen on the right.' : d.type === 'map-inset' ? 'No photos chosen: the map shows every photo of the page that has a position.' : 'No photos yet.'}</div>}
        </div>
        <div className="col" style={{ gap: 6, padding: 12 }}>
          <button className="btn small" disabled={!selected.size} onClick={() => addPhotos([...selected])}><Icon name="plus" size={12} />Add selected photos ({selected.size})</button>
          {owners.length > 0 && <button className="btn small ghost" onClick={(e) => openMenuAt(e.currentTarget, [{ head: "Add one of this page's photos" }, ...owners.slice(0, 60).map((pid) => ({ label: `${byId.get(pid)?.publicId ?? pid} ${byId.get(pid)?.title ?? ''}`, onClick: () => addPhotos([pid]) }))])}>Add a photo of this page…</button>}
          {io.type === 'comparison-pair' && data.items.length === 2 && <button className="btn small ghost" onClick={() => { change({ items: [data.items[1], data.items[0]] }); setCur(cur === 0 ? 1 : 0) }}>Swap the two photos</button>}
        </div></>}
      </div>

      {/* Centre: canvas (0.15: the Map Group's outline and map instead) */}
      {isMG ? <div className="center io-center"><MapGroupCenter io={io} data={data} change={change} sel={mgSel} setSel={setMgSel} /></div> :
      <div className="center io-center">
        <div className="io-toolbar">
          <b>{d.name}</b><span className="muted"> · {ownerName(series, sites, io)}</span>
          <span className="grow" />
          {d.tools.length > 0 && item && (
            <>
              <div className="seg">
                <button className={tool === 'select' ? 'on' : ''} onClick={() => setTool('select')} title="Select and move">Select</button>
                {d.tools.includes('crop') && <button className={tool === 'crop' ? 'on' : ''} onClick={() => setTool('crop')} title="Drag to draw the crop">Crop</button>}
                {d.tools.includes('keep') && <button className={tool === 'keep' ? 'on' : ''} onClick={() => setTool('keep')} title="Drag to draw the area that must stay visible and free of words">Keep visible</button>}
                {cur === 0 && wordsOn(io.type, data.options) && <button className={tool === 'text' ? 'on' : ''} onClick={() => setTool('text')} title="Drag to draw where the words go (then move and resize it with Select)">Text box</button>}
                {d.tools.includes('marks') && MARK_TOOLS.map(([t, n, h]) => <button key={t} className={tool === t ? 'on' : ''} onClick={() => setTool(t)} title={h}>{n}</button>)}
              </div>
              {d.tools.includes('crop') && (
                <select className="select" style={{ width: 90 }} value={d.aspect ? '1:1' : ASPECTS.find(([, v]) => v === aspect)?.[0] ?? 'Free'} disabled={!!d.aspect} title="Crop shape" onChange={(e) => setAspect(ASPECTS.find(([n]) => n === e.target.value)?.[1] ?? null)}>
                  {ASPECTS.map(([n]) => <option key={n}>{n}</option>)}
                </select>
              )}
            </>
          )}
          {cur === 0 && wordsOn(io.type, data.options) && (
            <div className="seg" title="Words view: see the photo and boxes under the words (remembered on this computer)">
              {(['show', 'faint', 'hide'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => { setView(v); saveWordsView(v) }}>{v === 'show' ? 'Words: Show' : v === 'faint' ? 'Faint' : 'Hide'}</button>)}
            </div>
          )}
          <select className="select" style={{ width: 80 }} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} title="Zoom">{[1, 1.5, 2, 3].map((z) => <option key={z} value={z}>{z * 100}%</option>)}</select>
        </div>
        {item && photo ? (
          <Canvas key={`${item.photo}`} photo={photo} item={item} tool={tool} aspect={d.aspect ? 1 : aspect} zoom={zoom} sel={sel} setSel={setSel} onItem={setItem} marksTool={d.tools.includes('marks')}
            words={cur === 0 && wordsOn(io.type, data.options) ? { type: io.type, options: data.options, text: data.text } : null}
            textBox={cur === 0 && wordsOn(io.type, data.options) ? data.textBox ?? null : null} onTextBox={(textBox) => change({ textBox })} onDrawn={() => setTool('select')} view={view} />
        ) : (
          <div className="grow coming"><div className="muted">{d.tools.length ? 'Add a photo on the left to frame it here.' : 'This type has nothing to draw: choose the photos and words.'}</div></div>
        )}
        {item && <BoxFields item={item} sel={sel} onItem={setItem} onClear={removeSel} textBox={data.textBox} />}
      </div>}

      {/* Right: words, options, preview, actions */}
      <div className="panel insp io-right">
        <div className="insp-body col">
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span className={'io-pill ' + st.cls}>{st.text}</span>
            <span className="muted mono" style={{ fontSize: 11 }}>{io.ioId.slice(0, 13)}… · revision {io.revision}</span>
            {dirty && <span className="io-pill warn">Not saved</span>}
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            <button className="btn small primary" disabled={!dirty} onClick={() => void save()}>Save</button>
            <div className="seg" title="Draft: not sent (what a site has stays) · Ready: goes to the sites it is set to Publish on · Kept: stays with its Story, sent nowhere">
              <button className={io.status === 'draft' ? 'on' : ''} onClick={async () => { if (io.status !== 'draft' && await save()) void act('ioSetStatus', id, 'draft') }}>Draft</button>
              <button className={io.status === 'ready' ? 'on' : ''} onClick={async () => { if (io.status !== 'ready' && await save()) void act('ioSetStatus', id, 'ready') }}>Ready</button>
              <button className={io.status === 'kept' ? 'on' : ''} onClick={async () => { if (io.status !== 'kept' && await save()) void keepIO(io) }}>Kept</button>
            </div>
            <button className="btn small ghost" onClick={async () => { if (await save()) { const r = await act('ioDuplicate', id); const x = r?.data as { id: number } | undefined; if (x) useStore.getState().set({ ioEdit: x.id }) } }}>Duplicate</button>
            <button className="btn small ghost danger" onClick={async () => { if (await confirm('Delete this Image Object?', 'Undo brings it back. If it is on a site, the next publish takes it off.', 'Delete', true)) { pending.current.dirty = false; setDirty(false); await act('ioDelete', [id]); close() } }}>Delete</button>
          </div>
          {problems.length > 0 && <div className="ed-note warn">{problems.map((p) => <div key={p}><Icon name="alert" size={11} /> {p}</div>)}</div>}

          {io.status === 'kept'
            ? <div className="ed-note">Kept with its Story: it is sent nowhere. Choose Draft or Ready to use it again.</div>
            : <ObjectSites kind="io" ids={[io.id]} seriesId={io.seriesId} homeSite={io.ownerKind === 'site' ? io.siteId : null} />}
          <details className="hsec">
            <summary className="hname" style={{ cursor: 'pointer' }}>Where is it</summary>
            <WhereIsIt target={{ kind: 'io', id: io.id }} />
          </details>

          <div className="hsec">
            <div className="hname">Place on the page</div>
            <select className="select" value={slot} onChange={(e) => { setSlot(e.target.value as IOSlot); setDirty(true) }}>
              {d.slots.map((x) => <option key={x} value={x}>{SLOT_NAMES[x]}</option>)}
            </select>
            {slot === 'atlas' && <div className="muted" style={{ fontSize: 11.5 }}>Not on the page: the site uses it on its Atlas for this Story (one per Story; the lowest order wins).</div>}
            {slot === 'body' && <AnchorPicker part={part} anchor={data.anchor ?? null} onChange={(anchor) => change({ anchor })} />}
          </div>

          {d.text.length > 0 && (
            <div className="hsec">
              <div className="hname">Words for this use <span className="meta">plain text</span></div>
              {d.text.map((f) => (
                <label key={f.key} className="col" style={{ gap: 3 }}>
                  <span className="label">{f.label}{f.required ? ' *' : ''}{f.hint ? <span className="muted"> · {f.hint}</span> : null}{IO_LIMITS[f.key] ? <LenTag n={(data.text[f.key] ?? '').length} max={IO_LIMITS[f.key]} /> : null}</span>
                  {f.long
                    ? <textarea className="field" rows={3} value={data.text[f.key] ?? ''} onChange={(e) => change({ text: { ...data.text, [f.key]: e.target.value } })} />
                    : <input className="field" value={data.text[f.key] ?? ''} onChange={(e) => change({ text: { ...data.text, [f.key]: e.target.value } })} />}
                </label>
              ))}
            </div>
          )}

          {isMG && <MapGroupRight io={io} data={data} change={change} sel={mgSel} />}
          {io.type === 'story-bar' && <StoryBarRight io={io} data={data} change={change} pagePhotos={owners} />}
          {io.type === 'map-inset' && <MapInsetRight io={io} data={data} change={change} />}
          {io.type === 'story-icon' && <div className="hsec"><label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={!!data.showCount} onChange={(e) => change({ showCount: e.target.checked })} />Show the number of photos</label><div className="muted" style={{ fontSize: 11.5 }}>A small square marker on the Atlas, labelled with the Story's title. Crop it square on the canvas.</div></div>}
          {!isMG && item && d.itemText.length > 0 && photo && (
            <div className="hsec">
              <div className="hname">This photo, in this use <span className="meta">empty = the photo's own text</span></div>
              {d.itemText.map((f) => (
                <label key={f} className="col" style={{ gap: 3 }}>
                  <span className="label">{f === 'alt' ? 'Alt text' : f === 'caption' ? (d.type === 'photo-sequence' ? 'Step caption' : 'Caption') : d.type === 'comparison-pair' ? <>Label * <span className="muted">e.g. Before, Male</span>{d.itemLimits?.title ? <LenTag n={(item.title ?? '').length} max={d.itemLimits.title} /> : null}</> : 'Title'}</span>
                  <input className="field" placeholder={(f === 'alt' ? photo.alt : f === 'caption' ? photo.caption : photo.title) || ''} value={item[f] ?? ''} onChange={(e) => setItem({ [f]: e.target.value || undefined })} />
                </label>
              ))}
            </div>
          )}

          {item?.marks && item.marks.length > 0 && <MarksList item={item} sel={sel} setSel={setSel} onItem={setItem} />}

          {(d.destination || d.source) && (
            <div className="hsec">
              {d.destination && <RefPicker label="Opens" value={data.destination ?? null} storyOnly={d.destination === 'story'} onChange={(destination) => change({ destination })} />}
              {d.source && <RefPicker label="Shows" value={data.source ?? null} allowNone noneLabel="The photos chosen on the left" onChange={(source) => change({ source })} />}
            </div>
          )}

          {d.options.some((o) => !o.style) && (
            <div className="hsec">
              {d.options.filter((o) => !o.style).map((o) => <OptionControl key={o.key} def={o} options={data.options} onChange={(options) => change({ options })} />)}
            </div>
          )}

          {d.options.some((o) => o.style) && (
            <div className="hsec">
              <div className="row"><div className="hname grow">Style <span className="meta">words on the photo</span></div>
                {d.options.some((o) => o.style && optHas(data.options, o)) && <button className="linkbtn" onClick={() => change({ options: d.options.filter((o) => o.style).reduce((acc, o) => optSet(acc, o.key, undefined), data.options) })}>Back to defaults</button>}</div>
              {d.options.filter((o) => o.style && optShown(data.options, o, d.options)).map((o) => (o.key === 'textPosition' && data.textBox && wordsOn(io.type, data.options)
                ? <div key={o.key} className="col" style={{ gap: 2, opacity: 0.55 }}><span className="label">{o.label}</span><span className="muted" style={{ fontSize: 11.5 }}>The text box decides</span></div>
                : <OptionControl key={o.key} def={o} options={data.options} onChange={(options) => change({ options })} />))}
              {wordsOn(io.type, data.options) && (data.textBox
                ? <TextBoxStyle t={data.textBox} poster={io.type === 'gallery-poster'} onChange={(textBox) => change({ textBox })} />
                : <div className="muted" style={{ fontSize: 11.5 }}>Draw a <b>Text box</b> on the photo (tool above) to place the words yourself, with a panel behind them.</div>)}
              {!d.options.some((o) => o.style && o.when && optShown(data.options, o, d.options)) && <div className="muted" style={{ fontSize: 11.5 }}>{io.type === 'full-width' ? 'Put the caption on the photo to choose its shade, place and colour.' : 'Set Words to overlay to choose the shade, place and colour of the words.'}</div>}
            </div>
          )}

          <div className="hsec">
            <div className="row"><div className="hname grow">Rough preview <span className="meta">the site decides the final look</span></div>
              <div className="seg"><button className={!narrow ? 'on' : ''} onClick={() => setNarrow(false)}>Wide</button><button className={narrow ? 'on' : ''} onClick={() => setNarrow(true)}>Narrow</button></div></div>
            <Preview io={io} data={data} narrow={narrow} series={series} part={part} slot={slot} />
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- canvas

/** 0.14: "212 of 160" beside a word box with a guide length. */
function LenTag({ n, max }: { n: number; max: number }) {
  if (!n) return null
  return <span className={'io-len' + (n > max ? ' over' : '')} title={n > max ? 'Longer than the guide: allowed, but flagged when published' : 'Guide length'}>{n} of {max}</span>
}

/** 0.14 (IO Standard 0.3 §2): the text box's panel, alignment, sizes and supporting line fit. */
function TextBoxStyle({ t, poster, onChange }: { t: IOTextBox; poster: boolean; onChange: (t: IOTextBox | null) => void }) {
  const set = (p: Partial<IOTextBox>): void => onChange({ ...t, ...p })
  const panel = (p: Partial<IOTextBox['panel']>): void => onChange({ ...t, panel: { ...t.panel, ...p } })
  const seg = <T extends string>(label: string, v: T, opts: [T, string][], on: (x: T) => void) => (
    <div className="col" style={{ gap: 3 }}><span className="label">{label}</span>
      <div className="seg">{opts.map(([k, n]) => <button key={k} className={v === k ? 'on' : ''} onClick={() => on(k)}>{n}</button>)}</div></div>
  )
  return (
    <div className="col" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
      <div className="hname">Text box <span className="meta">IO Standard 0.3</span></div>
      {seg('Panel behind the words', t.panel.colour, [['none', 'None'], ['dark', 'Dark'], ['light', 'Light']], (colour) => panel({ colour }))}
      {t.panel.colour !== 'none' && (
        <>
          <label className="col" style={{ gap: 3 }}><span className="label">See-through: {Math.round((1 - t.panel.opacity) * 100)}% <span className="muted">(panel {Math.round(t.panel.opacity * 100)}% solid)</span></span>
            <input type="range" min={0} max={100} step={5} value={Math.round(t.panel.opacity * 100)} onChange={(e) => panel({ opacity: Number(e.target.value) / 100 })} /></label>
          {seg('Corners', t.panel.corners, [['square', 'Square'], ['rounded', 'Rounded']], (corners) => panel({ corners }))}
        </>
      )}
      {seg('Align', t.align, [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], (align) => set({ align }))}
      {seg(poster ? 'Headline size' : 'Caption size', t.size, [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], (size) => set({ size }))}
      {poster && seg('Supporting line', t.deck, [['full', 'Show all'], ['shorten', 'Let the site shorten it']], (deck) => set({ deck }))}
      <button className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => onChange(null)}>Remove the text box</button>
    </div>
  )
}

function Canvas({ photo, item, tool, aspect, zoom, sel, setSel, onItem, marksTool, words, textBox, onTextBox, onDrawn, view }: {
  photo: PhotoRow; item: IOItem; tool: Tool; aspect: number | null; zoom: number; sel: Sel; setSel: (s: Sel) => void; onItem: (p: Partial<IOItem>) => void; marksTool: boolean
  words: { type: string; options: IOData['options']; text: Record<string, string> } | null
  textBox: IOTextBox | null; onTextBox: (t: IOTextBox) => void; onDrawn: () => void; view: WordsView
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(photo.width && photo.height ? photo.width / photo.height : 1.5) // width / height of the upright photo
  const [fit, setFit] = useState({ w: 600, h: 400 })
  const url = thumbUrl(photo.id, photo.thumbVer, 'p') ?? thumbUrl(photo.id, photo.thumbVer)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = (): void => {
      const W = el.clientWidth - 32
      const H = el.clientHeight - 32
      const w = Math.min(W, H * ratio)
      setFit({ w: Math.max(100, w * zoom), h: Math.max(60, (w / ratio) * zoom) })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ratio, zoom])

  const drag = useRef<null
    | { kind: 'new'; what: 'crop' | 'keep' | 'text' | 'rect' | 'circle' | 'arrow'; x0: number; y0: number; moved: boolean; hit: Sel }
    | { kind: 'draw'; pts: Pt[] }
    | { kind: 'move'; target: Sel; dx: number; dy: number; box?: Box; at?: [number, number] }
    | { kind: 'shift'; i: number; x0: number; y0: number; m: IOMark }
    | { kind: 'end'; i: number; end: 'from' | 'to' }
    | { kind: 'resize'; target: Sel; corner: number; box: Box }>(null)
  const [drawing, setDrawing] = useState<Pt[] | null>(null)
  const colourRef = useRef<MarkColour | undefined>(undefined)
  colourRef.current = (item.marks ?? [])[item.marks?.length ? item.marks.length - 1 : 0]?.colour
  const pos = (e: React.MouseEvent | MouseEvent): [number, number] => {
    const svg = wrap.current!.querySelector('svg')!.getBoundingClientRect()
    return [Math.max(0, Math.min(1, (e.clientX - svg.left) / svg.width)), Math.max(0, Math.min(1, (e.clientY - svg.top) / svg.height))]
  }
  // A box with the crop shape (aspect is width / height in pixels).
  const shaped = (x0: number, y0: number, x1: number, y1: number, want: number | null): Box => {
    let w = Math.abs(x1 - x0)
    let h = Math.abs(y1 - y0)
    if (want) {
      const k = want / ratio // in fractions: w / h
      if (w / Math.max(h, 1e-6) > k) w = h * k
      else h = w / k
      if (w > 1) { w = 1; h = w / k }
      if (h > 1) { h = 1; w = h * k }
    }
    const x = x1 >= x0 ? x0 : x0 - w
    const y = y1 >= y0 ? y0 : y0 - h
    return clampBox([x, y, w, h], 0.005)
  }
  // 0.14: the text box is stored in fractions of the crop; on the canvas it is drawn in fractions of the photo.
  const textPhoto = textBox ? cropToPhoto(textBox.box, item.crop) : undefined
  const boxOf = (t: Sel): Box | undefined => (t?.kind === 'crop' ? item.crop : t?.kind === 'keep' ? item.keep : t?.kind === 'text' ? textPhoto : t?.kind === 'mark' ? item.marks?.[t.i]?.box : undefined)
  const setText = (b: Box): void => onTextBox({ ...(textBox ?? { ...TEXTBOX_DEFAULTS, panel: { ...TEXTBOX_DEFAULTS.panel } }), box: photoToCrop(b, item.crop) })
  // 0.14: a click with a box tool on an existing box selects it (a box is only made by a drag of at least 1%).
  const hitAt = (x: number, y: number): Sel => {
    const inside = (b?: Box): boolean => !!b && x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]
    if (inside(textPhoto)) return { kind: 'text' }
    if (inside(item.keep)) return { kind: 'keep' }
    const mi = (item.marks ?? []).findIndex((m) => (m.shape === 'rect' || m.shape === 'circle') && inside(m.box))
    if (mi >= 0) return { kind: 'mark', i: mi }
    if (inside(item.crop)) return { kind: 'crop' }
    return null
  }
  const setBox = (t: Sel, b: Box): void => {
    if (t?.kind === 'crop') onItem({ crop: b })
    else if (t?.kind === 'keep') onItem({ keep: b })
    else if (t?.kind === 'text') setText(b)
    else if (t?.kind === 'mark') { const marks = (item.marks ?? []).slice(); marks[t.i] = { ...marks[t.i], box: b }; onItem({ marks }) }
  }

  const down = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    const [x, y] = pos(e)
    if (tool === 'crop' || tool === 'keep' || tool === 'text' || tool === 'rect' || tool === 'circle' || tool === 'arrow') { drag.current = { kind: 'new', what: tool, x0: x, y0: y, moved: false, hit: tool === 'arrow' ? null : hitAt(x, y) }; e.preventDefault() }
    else if (tool === 'line' && marksTool) { drag.current = { kind: 'draw', pts: [[x, y]] }; setDrawing([[x, y]]); e.preventDefault() }
    else if (tool === 'point' && marksTool) {
      const marks = [...(item.marks ?? []), { shape: 'point' as const, at: [x, y] as [number, number], label: '', note: '', ...(colourRef.current ? { colour: colourRef.current } : {}) }]
      onItem({ marks })
      setSel({ kind: 'mark', i: marks.length - 1 })
    } else setSel(null)
  }
  const startMove = (e: React.MouseEvent, target: Sel): void => {
    if (tool !== 'select' || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    setSel(target)
    const [x, y] = pos(e)
    const b = boxOf(target)
    const m = target?.kind === 'mark' ? item.marks?.[target.i] : undefined
    // 0.13: any mark moves as a whole (arrows and freehand lines too).
    if (m && target?.kind === 'mark') drag.current = { kind: 'shift', i: target.i, x0: x, y0: y, m }
    else if (b) drag.current = { kind: 'move', target, dx: x - b[0], dy: y - b[1], box: b }
  }
  const startEnd = (e: React.MouseEvent, i: number, end: 'from' | 'to'): void => {
    e.stopPropagation()
    e.preventDefault()
    setSel({ kind: 'mark', i })
    drag.current = { kind: 'end', i, end }
  }
  const startResize = (e: React.MouseEvent, target: Sel, corner: number): void => {
    e.stopPropagation()
    e.preventDefault()
    const b = boxOf(target)
    if (b) drag.current = { kind: 'resize', target, corner, box: b }
  }
  useEffect(() => {
    const move = (e: MouseEvent): void => {
      const g = drag.current
      if (!g || !wrap.current) return
      const [x, y] = pos(e)
      if (g.kind === 'draw') {
        const last = g.pts[g.pts.length - 1]
        if (Math.hypot(x - last[0], y - last[1]) > 0.002) { g.pts.push([x, y]); setDrawing(g.pts.slice()) }
      } else if (g.kind === 'shift') {
        const marks = (item.marks ?? []).slice()
        marks[g.i] = moveMark(g.m, x - g.x0, y - g.y0)
        onItem({ marks })
      } else if (g.kind === 'end') {
        const marks = (item.marks ?? []).slice()
        marks[g.i] = { ...marks[g.i], [g.end]: [x, y] as Pt }
        onItem({ marks })
      } else if (g.kind === 'new') {
        if (!g.moved && Math.abs(x - g.x0) < 0.01 && Math.abs(y - g.y0) < 0.01) return // not a drag yet: nothing is replaced
        g.moved = true
        const b = shaped(g.x0, g.y0, x, y, g.what === 'crop' ? aspect : null)
        if (g.what === 'crop') onItem({ crop: b })
        else if (g.what === 'keep') onItem({ keep: b })
        else if (g.what === 'text') setText(b)
        else {
          const marks = (item.marks ?? []).slice()
          const last = marks[marks.length - 1]
          const geo: Partial<IOMark> = g.what === 'arrow' ? { from: [g.x0, g.y0], to: [x, y] } : { box: b }
          if (last && (last as IOMark & { _new?: boolean })._new) marks[marks.length - 1] = { ...last, ...geo }
          else marks.push({ shape: g.what, ...geo, label: '', note: '', ...(colourRef.current ? { colour: colourRef.current } : {}), _new: true } as IOMark)
          onItem({ marks })
        }
      } else if (g.kind === 'move') {
        if (g.at && g.target?.kind === 'mark') {
          const marks = (item.marks ?? []).slice()
          marks[g.target.i] = { ...marks[g.target.i], at: [Math.max(0, Math.min(1, x - g.dx)), Math.max(0, Math.min(1, y - g.dy))] }
          onItem({ marks })
        } else if (g.box) setBox(g.target, clampBox([x - g.dx, y - g.dy, g.box[2], g.box[3]], 0.005))
      } else if (g.kind === 'resize') {
        const [bx, by, bw, bh] = g.box
        const ox = g.corner === 0 || g.corner === 3 ? bx + bw : bx // the opposite corner stays
        const oy = g.corner === 0 || g.corner === 1 ? by + bh : by
        setBox(g.target, shaped(ox, oy, x, y, g.target?.kind === 'crop' ? aspect : null))
      }
    }
    const up = (): void => {
      const g = drag.current
      drag.current = null
      if (g?.kind === 'draw') {
        setDrawing(null)
        const pts = fitLine(g.pts)
        if (pts.length >= 2 && g.pts.length > 2) {
          const marks = [...(item.marks ?? []), { shape: 'line' as const, points: pts, label: '', note: '', ...(colourRef.current ? { colour: colourRef.current } : {}) }]
          onItem({ marks })
          setSel({ kind: 'mark', i: marks.length - 1 })
        }
      }
      if (g?.kind === 'new' && !g.moved) { setSel(g.hit); return } // a click: select what is under it, replace nothing
      if (g?.kind === 'new') {
        if (g.what !== 'arrow') onDrawn() // 0.14: after drawing a box the tool goes back to Select
        if (g.what === 'rect' || g.what === 'circle' || g.what === 'arrow') {
          let marks = (item.marks ?? []).map((m) => { const { _new, ...rest } = m as IOMark & { _new?: boolean }; void _new; return rest })
          // A click without a drag makes no arrow.
          const last = marks[marks.length - 1]
          if (last?.shape === 'arrow' && Math.hypot(last.to![0] - last.from![0], last.to![1] - last.from![1]) < 0.01) marks = marks.slice(0, -1)
          onItem({ marks })
          setSel(marks.length ? { kind: 'mark', i: marks.length - 1 } : null)
        } else setSel({ kind: g.what })
      }
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  })

  const handles = (t: Sel, b: Box): React.ReactNode => {
    if (tool !== 'select' || JSON.stringify(sel) !== JSON.stringify(t)) return null
    const pts: [number, number][] = [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]]
    return pts.map(([hx, hy], i) => <div key={i} className="io-handle" style={{ left: `${hx * 100}%`, top: `${hy * 100}%`, cursor: i % 2 === 0 ? 'nwse-resize' : 'nesw-resize' }} onMouseDown={(e) => startResize(e, t, i)} />)
  }
  const c = item.crop
  const cursor = tool === 'select' ? 'default' : 'crosshair'
  return (
    <div className="io-canvas" ref={wrap}>
      <div className="io-stage" style={{ width: fit.w, height: fit.h }}>
        {url ? <img src={url} alt="" draggable={false} onLoad={(e) => { const im = e.currentTarget; if (im.naturalWidth && im.naturalHeight) setRatio(im.naturalWidth / im.naturalHeight) }} /> : <div className="ph" />}
        {/* 0.14: the words and shade go under the boxes, so the crop and keep-visible boxes are always on top. */}
        {words && <WordsLayer type={words.type} options={words.options} text={words.text} crop={c} keep={item.keep} guide textBox={textBox} view={view} />}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" style={{ cursor }} onMouseDown={down}>
          {c && <path className="io-mask" fillRule="evenodd" d={`M0 0H1V1H0Z M${c[0]} ${c[1]}h${c[2]}v${c[3]}h${-c[2]}Z`} />}
          {c && <rect className={'io-crop' + (sel?.kind === 'crop' ? ' on' : '')} x={c[0]} y={c[1]} width={c[2]} height={c[3]} onMouseDown={(e) => startMove(e, { kind: 'crop' })} />}
          {item.keep && <rect className={'io-keep' + (sel?.kind === 'keep' ? ' on' : '')} x={item.keep[0]} y={item.keep[1]} width={item.keep[2]} height={item.keep[3]} onMouseDown={(e) => startMove(e, { kind: 'keep' })} />}
          {textPhoto && <rect className={'io-text' + (sel?.kind === 'text' ? ' on' : '')} x={textPhoto[0]} y={textPhoto[1]} width={textPhoto[2]} height={textPhoto[3]} onMouseDown={(e) => startMove(e, { kind: 'text' })} />}
          {(item.marks ?? []).map((m, i) => <MarkShapeSvg key={i} m={m} sx={ratio} sy={1} on={sel?.kind === 'mark' && sel.i === i} onDown={(e) => startMove(e, { kind: 'mark', i })} />)}
          {drawing && drawing.length > 1 && <polyline className="io-mark-line" points={drawing.map((p) => p.join(',')).join(' ')} style={{ stroke: MARK_HEX[colourRef.current ?? 'accent'] }} />}
        </svg>
        {c && handles({ kind: 'crop' }, c)}
        {item.keep && handles({ kind: 'keep' }, item.keep)}
        {textPhoto && handles({ kind: 'text' }, textPhoto)}
        {(item.marks ?? []).map((m, i) => ((m.shape === 'rect' || m.shape === 'circle') && m.box ? <span key={i}>{handles({ kind: 'mark', i }, m.box)}</span> : null))}
        {(item.marks ?? []).map((m, i) => (m.shape === 'arrow' && tool === 'select' && sel?.kind === 'mark' && sel.i === i ? (
          <span key={'e' + i}>{(['from', 'to'] as const).map((k) => <div key={k} className="io-handle round" style={{ left: `${m[k]![0] * 100}%`, top: `${m[k]![1] * 100}%` }} onMouseDown={(e) => startEnd(e, i, k)} title={k === 'from' ? 'Tail' : 'Head'} />)}</span>
        ) : null))}
        {/* Numbers and points are HTML so they keep their size whatever the photo's shape. */}
        {(item.marks ?? []).map((m, i) => {
          const at = markAnchor(m)
          return (
            <div key={i} className={'io-num' + (m.shape === 'point' || m.shape === 'arrow' || m.shape === 'line' ? ' pt' : '') + (sel?.kind === 'mark' && sel.i === i ? ' on' : '')} style={{ left: `${at[0] * 100}%`, top: `${at[1] * 100}%`, ...numStyle(m.colour) }} onMouseDown={(e) => startMove(e, { kind: 'mark', i })} title={m.label || `Mark ${i + 1}`}>
              {i + 1}{m.labelOnPhoto && m.label && <span className="io-marktag">{m.label}</span>}
            </div>
          )
        })}
        {item.keep && <div className="io-tag keep" style={{ left: `${item.keep[0] * 100}%`, top: `${item.keep[1] * 100}%` }}>keep visible</div>}
        {textPhoto && <div className="io-tag text" style={{ left: `${textPhoto[0] * 100}%`, top: `${textPhoto[1] * 100}%` }}>words</div>}
        {c && <div className="io-tag" style={{ left: `${c[0] * 100}%`, top: `${(c[1] + c[3]) * 100}%` }}>crop</div>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 0.13: options, mark drawing

/** An Image Object's first photo as the reader sees it: cut to its crop, marks drawn (Editorial review). */
export function IOCut({ io }: { io: ImageObject }) {
  const byId = useStore((s) => s.byId)
  const first = io.items[0]
  if (!first) return <div className="io-pv-img ph" style={{ aspectRatio: '3 / 2' }} />
  const p = byId.get(first.photo)
  const ratio = p && p.width && p.height ? p.width / p.height : 1.5
  return (
    <div style={{ position: 'relative' }}>
      <Cropped id={first.photo} crop={first.crop} />
      <PvMarks item={first} ratio={ratio} />
      {io.items.length > 1 && <span className="io-cut-more">+{io.items.length - 1}</span>}
    </div>
  )
}

const optHas = (o: IOData['options'], def: IOOption): boolean => {
  const [a, b] = def.key.split('.')
  const v = o[a]
  return b ? !!v && typeof v === 'object' && (v as Record<string, unknown>)[b] !== undefined : v !== undefined
}

function OptionControl({ def, options, onChange }: { def: IOOption; options: IOData['options']; onChange: (o: IOData['options']) => void }) {
  const v = optVal(options, def)
  if (def.control === 'slider') {
    const pct = Math.round(Number(v) * 100)
    return (
      <label className="col" style={{ gap: 3 }}>
        <span className="label">{def.label} <span className="muted mono">{pct}%</span></span>
        <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => onChange(optSet(options, def.key, Number(e.target.value) / 100))} />
      </label>
    )
  }
  return (
    <label className="col" style={{ gap: 3 }}>
      <span className="label">{def.label}</span>
      <select className="select" value={String(v)} onChange={(e) => onChange(optSet(options, def.key, e.target.value))}>
        {def.values.map((x) => <option key={x} value={x}>{def.names?.[x] ?? x[0].toUpperCase() + x.slice(1).replace('-', ' ')}</option>)}
      </select>
    </label>
  )
}

/** The number's colours for a mark colour. */
export function numStyle(c: MarkColour | undefined): React.CSSProperties {
  const k = c ?? 'accent'
  return { background: MARK_HEX[k], color: k === 'black' || k === 'red' ? '#fff' : '#1a1408' }
}

/** An arrow head at `to`, in the svg's own units; sx, sy = pixels per unit (any common scale). */
function arrowHead(from: Pt, to: Pt, sx: number, sy: number, len = 0.045): string {
  const dx = (to[0] - from[0]) * sx, dy = (to[1] - from[1]) * sy
  const d = Math.hypot(dx, dy) || 1
  const ux = dx / d, uy = dy / d
  const L = Math.min(len, d * 0.6)
  const bx = to[0] * sx - ux * L, by = to[1] * sy - uy * L
  const w = L * 0.55
  const pts: Pt[] = [[to[0] * sx, to[1] * sy], [bx - uy * w, by + ux * w], [bx + uy * w, by - ux * w]]
  return pts.map(([x, y]) => `${x / sx},${y / sy}`).join(' ')
}

/** One mark drawn in an svg whose units are photo fractions (points are drawn as HTML numbers instead). */
function MarkShapeSvg({ m, sx, sy, on, onDown }: { m: IOMark; sx: number; sy: number; on?: boolean; onDown?: (e: React.MouseEvent) => void }) {
  const col = MARK_HEX[m.colour ?? 'accent']
  const cls = 'io-mark' + (on ? ' on' : '')
  const st = { stroke: col }
  if ((m.shape === 'rect') && m.box) return <rect className={cls} style={{ ...st, fill: col + '1a' }} x={m.box[0]} y={m.box[1]} width={m.box[2]} height={m.box[3]} onMouseDown={onDown} />
  if (m.shape === 'circle' && m.box) return <ellipse className={cls} style={{ ...st, fill: col + '14' }} cx={m.box[0] + m.box[2] / 2} cy={m.box[1] + m.box[3] / 2} rx={m.box[2] / 2} ry={m.box[3] / 2} onMouseDown={onDown} />
  if (m.shape === 'arrow' && m.from && m.to) return (
    <g onMouseDown={onDown} className="io-mark-g">
      <line className="io-mark-hit" x1={m.from[0]} y1={m.from[1]} x2={m.to[0]} y2={m.to[1]} />
      <line className={cls + ' io-mark-line'} style={st} x1={m.from[0]} y1={m.from[1]} x2={m.to[0]} y2={m.to[1]} />
      <polygon className="io-mark-head" style={{ fill: col }} points={arrowHead(m.from, m.to, sx, sy)} />
    </g>
  )
  if (m.shape === 'line' && m.points) {
    const pts = m.points.map((p) => p.join(',')).join(' ')
    return <g onMouseDown={onDown} className="io-mark-g"><polyline className="io-mark-hit" points={pts} /><polyline className={cls + ' io-mark-line'} style={st} points={pts} /></g>
  }
  return null
}

/** The marks of an annotated detail over a cropped photo (rough preview). */
function PvMarks({ item, ratio }: { item: IOItem; ratio: number }) {
  const c = item.crop ?? ([0, 0, 1, 1] as Box)
  const marks = item.marks ?? []
  return (
    <>
      <svg className="io-pv-marks" viewBox={`${c[0]} ${c[1]} ${c[2]} ${c[3]}`} preserveAspectRatio="none">
        {marks.map((m, i) => <MarkShapeSvg key={i} m={m} sx={ratio} sy={1} />)}
      </svg>
      {marks.map((m, i) => {
        const at = markAnchor(m)
        const x = (at[0] - c[0]) / c[2], y = (at[1] - c[1]) / c[3]
        return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? <div key={i} className="io-num static pv" style={{ left: `${x * 100}%`, top: `${y * 100}%`, ...numStyle(m.colour) }}>{i + 1}{m.labelOnPhoto && m.label && <span className="io-marktag">{m.label}</span>}</div> : null
      })}
    </>
  )
}

function BoxFields({ item, sel, onItem, onClear, textBox }: { item: IOItem; sel: Sel; onItem: (p: Partial<IOItem>) => void; onClear: () => void; textBox?: IOTextBox | null }) {
  if (sel?.kind === 'text' && textBox) return (
    <div className="io-boxfields row">
      <b>Text box</b>
      <span className="muted">where the words go: {Math.round(textBox.box[2] * 100)}% × {Math.round(textBox.box[3] * 100)}% of the crop. It moves with the crop. Drag it to move, its corners to resize.</span>
      <span className="grow" />
      <button className="btn small ghost" onClick={onClear}>Remove the text box</button>
    </div>
  )
  const m = sel?.kind === 'mark' ? item.marks?.[sel.i] : undefined
  const b = sel?.kind === 'crop' ? item.crop : sel?.kind === 'keep' ? item.keep : m?.box
  const at = m?.shape === 'point' ? m.at : undefined
  if (m && (m.shape === 'arrow' || m.shape === 'line')) return (
    <div className="io-boxfields row">
      <b>Mark {(sel as { i: number }).i + 1} · {SHAPE_NAMES[m.shape]}</b>
      <span className="muted">{m.shape === 'arrow' ? 'Drag the arrow to move it, or its round ends to change it.' : `Drag the line to move it (${m.points?.length ?? 0} points).`}</span>
      <span className="grow" />
      <button className="btn small ghost" onClick={onClear}>Delete mark</button>
    </div>
  )
  if (!sel || (!b && !at)) return <div className="io-boxfields muted">{item.crop || item.keep || item.marks?.length ? 'Click a box or mark (Select) to move it, drag its corners to resize, or type exact values.' : 'Choose a tool above and draw on the photo.'}</div>
  const name = sel.kind === 'crop' ? 'Crop' : sel.kind === 'keep' ? 'Keep visible' : `Mark ${(sel as { i: number }).i + 1}`
  const num = (v: number, on: (n: number) => void, label: string) => (
    <label className="row" style={{ gap: 4 }}><span className="muted">{label}</span><input className="field mono" style={{ width: 66 }} type="number" step={0.01} min={0} max={1} value={Math.round(v * 1000) / 1000} onChange={(e) => on(Number(e.target.value))} /></label>
  )
  const setB = (i: number, v: number): void => {
    const nb = clampBox(b!.map((x, j) => (j === i ? v : x)) as Box, 0.005)
    if (sel.kind === 'crop') onItem({ crop: nb })
    else if (sel.kind === 'keep') onItem({ keep: nb })
    else { const i0 = (sel as { i: number }).i; const marks = (item.marks ?? []).slice(); marks[i0] = { ...marks[i0], box: nb }; onItem({ marks }) }
  }
  const setP = (i: number, v: number): void => { const marks = (item.marks ?? []).slice(); const p = [...marks[(sel as { i: number }).i].at!] as [number, number]; p[i] = Math.max(0, Math.min(1, v)); marks[(sel as { i: number }).i] = { ...marks[(sel as { i: number }).i], at: p }; onItem({ marks }) }
  return (
    <div className="io-boxfields row">
      <b>{name}</b>
      {b && <>{num(b[0], (v) => setB(0, v), 'x')}{num(b[1], (v) => setB(1, v), 'y')}{num(b[2], (v) => setB(2, v), 'width')}{num(b[3], (v) => setB(3, v), 'height')}</>}
      {at && <>{num(at[0], (v) => setP(0, v), 'x')}{num(at[1], (v) => setP(1, v), 'y')}</>}
      <span className="grow" />
      <button className="btn small ghost" onClick={onClear}>{sel.kind === 'mark' ? 'Delete mark' : 'Reset (remove)'}</button>
    </div>
  )
}

function MarksList({ item, sel, setSel, onItem }: { item: IOItem; sel: Sel; setSel: (s: Sel) => void; onItem: (p: Partial<IOItem>) => void }) {
  const marks = item.marks ?? []
  const upd = (i: number, p: Partial<IOMark>): void => { const m = marks.slice(); m[i] = { ...m[i], ...p }; onItem({ marks: m }) }
  const move = (i: number, d: -1 | 1): void => { const j = i + d; if (j < 0 || j >= marks.length) return; const m = marks.slice(); [m[i], m[j]] = [m[j], m[i]]; onItem({ marks: m }); setSel({ kind: 'mark', i: j }) }
  return (
    <div className="hsec">
      <div className="hname">Marks <span className="meta">numbered in this order on the site</span></div>
      {marks.map((m, i) => (
        <div key={i} className={'io-markrow' + (sel?.kind === 'mark' && sel.i === i ? ' on' : '')} onClick={() => setSel({ kind: 'mark', i })}>
          <div className="io-num static" style={numStyle(m.colour)}>{i + 1}</div>
          <div className="col grow" style={{ gap: 4 }}>
            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: 11 }}>{SHAPE_NAMES[m.shape]}</span>
              <span className="grow" />
              <span className="io-swatches" title="Colour">
                {MARK_COLOURS.map((c) => <button key={c} className={'io-sw' + ((m.colour ?? 'accent') === c ? ' on' : '')} style={{ background: MARK_HEX[c] }} title={c === 'accent' ? "Accent (the site's own colour)" : c[0].toUpperCase() + c.slice(1)} onClick={(e) => { e.stopPropagation(); upd(i, { colour: c }) }} />)}
              </span>
            </div>
            <input className="field" placeholder="Label" value={m.label} onChange={(e) => upd(i, { label: e.target.value })} />
            <textarea className="field" rows={2} placeholder="Note" value={m.note} onChange={(e) => upd(i, { note: e.target.value })} />
            <label className="row" style={{ gap: 5, fontSize: 11.5, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" checked={!!m.labelOnPhoto} onChange={(e) => upd(i, { labelOnPhoto: e.target.checked || undefined })} />Label on photo
            </label>
          </div>
          <div className="col" style={{ gap: 0 }}>
            <button className="iconbtn small" disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(i, -1) }}><Icon name="up" size={11} /></button>
            <button className="iconbtn small" disabled={i === marks.length - 1} onClick={(e) => { e.stopPropagation(); move(i, 1) }}><Icon name="down" size={11} /></button>
            <button className="iconbtn small" onClick={(e) => { e.stopPropagation(); onItem({ marks: marks.filter((_, j) => j !== i) }); setSel(null) }}><Icon name="x" size={11} /></button>
          </div>
        </div>
      ))}
    </div>
  )
}

function AnchorPicker({ part, anchor, onChange }: { part: SeriesPart | undefined; anchor: IOData['anchor']; onChange: (a: IOData['anchor']) => void }) {
  if (!part) return <div className="muted">Only Story pages have a write-up to go in.</div>
  const ps = paragraphs(part.writeup)
  if (!ps.length) return <div className="muted">This Story has no narrative yet (Text tab). The site puts it after the write-up until there is one.</div>
  const at = anchor ? ps.findIndex((p) => quoteOf(p) === anchor.quote) : -1
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        <span className="label grow">Next to the paragraph</span>
        <div className="seg">
          <button className={anchor?.side === 'before' ? 'on' : ''} onClick={() => anchor && onChange({ ...anchor, side: 'before' })}>Before</button>
          <button className={anchor?.side !== 'before' ? 'on' : ''} onClick={() => anchor && onChange({ ...anchor, side: 'after' })}>After</button>
        </div>
      </div>
      {anchor && at < 0 && <div className="ed-note warn"><Icon name="alert" size={11} /> Its paragraph (“{anchor.quote}…”) is no longer in the narrative. Choose one again.</div>}
      <div className="io-paras">
        {ps.map((p, i) => (
          <div key={i} className={'io-para' + (i === at ? ' on' : '')} onClick={() => onChange({ quote: quoteOf(p), para: i, side: anchor?.side ?? 'after' })}>
            <span className="muted mono">{i + 1}</span> {plainText(p).slice(0, 120)}{plainText(p).length > 120 ? '…' : ''}
          </div>
        ))}
      </div>
    </div>
  )
}

function RefPicker({ label, value, onChange, storyOnly, allowNone, noneLabel }: { label: string; value: IORef | null; onChange: (r: IORef | null) => void; storyOnly?: boolean; allowNone?: boolean; noneLabel?: string }) {
  const series = useStore((s) => s.series)
  const opts: { key: string; label: string; ref: IORef }[] = []
  for (const s of series) {
    if (!storyOnly) opts.push({ key: `c${s.id}`, label: `Collection: ${s.title}`, ref: { kind: 'collection', seriesId: s.id } })
    for (const p of s.parts) opts.push({ key: `s${p.id}`, label: ` ${'· '.repeat(Math.max(0, p.depth - 1))}Story: ${p.name}${storyOnly ? ` · ${s.title}` : ''}`, ref: { kind: 'story', seriesId: s.id, partId: p.id } })
  }
  const key = value ? (value.kind === 'collection' ? `c${value.seriesId}` : `s${value.partId}`) : ''
  return (
    <label className="col" style={{ gap: 3 }}>
      <span className="label">{label}</span>
      <select className="select" value={key} onChange={(e) => onChange(opts.find((o) => o.key === e.target.value)?.ref ?? null)}>
        <option value="">{allowNone ? noneLabel : 'Choose…'}</option>
        {opts.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </label>
  )
}

// ---------------------------------------------------------------- rough preview

/** A photo shown through its crop (or whole), at a given width / height shape when no crop. */
function Cropped({ id, crop, shape, round }: { id: number | undefined; crop?: Box; shape?: number; round?: boolean }) {
  const p = useStore((s) => (id !== undefined ? s.byId.get(id) : undefined))
  const u = p ? thumbUrl(p.id, p.thumbVer, 'p') ?? thumbUrl(p.id, p.thumbVer) : null
  const ratio = p && p.width && p.height ? p.width / p.height : 1.5
  const c = crop ?? null
  const r = c ? (c[2] * ratio) / c[3] : shape ?? ratio
  if (!u) return <div className="io-pv-img ph" style={{ aspectRatio: String(r), borderRadius: round ? '50%' : undefined }} />
  if (!c) return <div className="io-pv-img" style={{ aspectRatio: String(r), borderRadius: round ? '50%' : undefined }}><img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
  return (
    <div className="io-pv-img" style={{ aspectRatio: String(r), borderRadius: round ? '50%' : undefined }}>
      <img src={u} alt="" style={{ position: 'absolute', width: `${100 / c[2]}%`, height: `${100 / c[3]}%`, left: `${(-c[0] / c[2]) * 100}%`, top: `${(-c[1] / c[3]) * 100}%`, maxWidth: 'none' }} />
    </div>
  )
}

function Preview({ io, data, narrow, series, part, slot }: { io: ImageObject; data: IOData; narrow: boolean; series: Series[]; part: SeriesPart | undefined; slot: IOSlot }) {
  const byId = useStore((s) => s.byId)
  const t = data.text
  const it = data.items
  const first = it[0]
  const photoText = (i: IOItem, f: 'caption' | 'title'): string => i[f] || byId.get(i.photo)?.[f] || ''
  const body = useMemo(() => {
    const s = series.find((x) => x.id === data.source?.seriesId)
    switch (io.type) {
      case 'full-width':
        if (wordsOn(io.type, data.options)) return <div className="io-pv-fw" style={{ position: 'relative' }}><Cropped id={first?.photo} crop={first?.crop} /><WordsLayer type={io.type} options={data.options} text={t} crop={first?.crop} keep={first?.keep} inCrop textBox={data.textBox} /></div>
        return <div className={'io-pv-fw fade-' + String(data.options.fade ?? 'none')}><Cropped id={first?.photo} crop={first?.crop} />{t.caption && <div className="io-pv-cap">{t.caption}</div>}</div>
      case 'inset-image': {
        const ps = part ? paragraphs(part.writeup) : []
        const at = data.anchor ? ps.findIndex((p) => quoteOf(p) === data.anchor!.quote) : -1
        const side = data.options.side === 'start' ? 'left' : 'right'
        const fig = <div key="fig" className="io-pv-inset" style={narrow ? {} : { float: side, [side === 'left' ? 'marginRight' : 'marginLeft']: 10 }}><Cropped id={first?.photo} crop={first?.crop} /><div className="io-pv-cap">{t.caption || 'Caption'}</div></div>
        const show = ps.length ? ps.slice(Math.max(0, at - 1), Math.max(0, at - 1) + 3) : ['Narrative text…']
        const start = ps.length ? Math.max(0, at - 1) : 0
        return <div className="io-pv-text">{show.map((p, i) => <div key={i}>{data.anchor?.side === 'before' && start + i === at && fig}<p>{plainText(p).slice(0, 220)}</p>{data.anchor?.side !== 'before' && start + i === at && fig}</div>)}{at < 0 && fig}</div>
      }
      case 'gallery-grid': {
        const ids = it.length ? it.map((x) => x.photo) : s ? (data.source?.kind === 'story' ? branchOf(s, data.source.partId) : s.members) : []
        return <div>{t.headline && <div className="io-pv-h">{t.headline}</div>}<div className="io-pv-grid" style={{ gridTemplateColumns: `repeat(${narrow ? 2 : 4}, 1fr)` }}>{ids.slice(0, narrow ? 6 : 12).map((x) => <Cropped key={x} id={x} shape={1} />)}</div>{ids.length > (narrow ? 6 : 12) && <div className="muted" style={{ fontSize: 11 }}>+{ids.length - (narrow ? 6 : 12)} more</div>}{t.caption && <div className="io-pv-cap">{t.caption}</div>}</div>
      }
      case 'story-card':
        return <div className="io-pv-card" style={{ width: narrow ? '70%' : '45%' }}><Cropped id={first?.photo} crop={first?.crop} shape={1} /><div className="io-pv-h small">{t.headline || 'Headline'}</div>{t.summary && <div className="io-pv-cap">{t.summary}</div>}</div>
      case 'gallery-poster': {
        const layout = narrow && data.options.layout === 'overlay' ? 'below' : String(data.options.layout ?? 'overlay')
        const words = <div className="io-pv-words"><div className="io-pv-h big">{t.headline || 'Headline'}</div>{t.deck && <div>{t.deck}</div>}{t.actionLabel && <span className="io-pv-btn">{t.actionLabel}</span>}</div>
        const k = first?.keep
        const c = first?.crop
        // Words away from the keep-visible area: the side of the crop it leaves most room on.
        let left = true
        if (k) { const cx = c ? (k[0] + k[2] / 2 - c[0]) / c[2] : k[0] + k[2] / 2; left = cx > 0.5 }
        void left
        if (layout === 'overlay') return <div className="io-pv-poster"><Cropped id={first?.photo} crop={c} /><WordsLayer type={io.type} options={data.options} text={t} crop={c} keep={k} inCrop textBox={data.textBox} /></div>
        if (layout === 'split') return <div className="io-pv-split" style={{ flexDirection: narrow ? 'column' : 'row' }}><div style={{ flex: 1 }}><Cropped id={first?.photo} crop={c} /></div><div style={{ flex: 1 }}>{words}</div></div>
        return <div><Cropped id={first?.photo} crop={c} />{words}</div>
      }
      case 'photo-sequence':
        return <div>{t.headline && <div className="io-pv-h">{t.headline}</div>}{t.deck && <div className="io-pv-cap">{t.deck}</div>}<div className="io-pv-seq" style={{ gridTemplateColumns: `repeat(${narrow ? 1 : Math.min(3, Math.max(1, it.length))}, 1fr)` }}>{it.map((x, i) => <div key={x.photo}><Cropped id={x.photo} crop={x.crop} /><div className="io-pv-cap"><b>{i + 1}.</b> {photoText(x, 'caption')}</div></div>)}</div></div>
      case 'annotated-detail':
        return <div><div style={{ position: 'relative' }}><Cropped id={first?.photo} crop={first?.crop} />{first && <PvMarks item={first} ratio={(() => { const p = byId.get(first.photo); return p && p.width && p.height ? p.width / p.height : 1.5 })()} />}</div>
          <ol className="io-pv-notes">{(first?.marks ?? []).map((m, i) => <li key={i}><b>{m.label || `Mark ${i + 1}`}</b>{m.note ? ` — ${m.note}` : ''}</li>)}</ol>{t.caption && <div className="io-pv-cap">{t.caption}</div>}</div>
      case 'map-inset': {
        const ids = it.length ? it.map((x) => x.photo) : pagePhotos(series, io)
        const pts = ids.map((x) => byId.get(x)).filter((p): p is PhotoRow => !!p && p.lat !== null && p.lon !== null)
        const lats = pts.map((p) => p.lat!), lons = pts.map((p) => p.lon!)
        const [a, b, c2, d2] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)]
        return <div>{t.headline && <div className="io-pv-h">{t.headline}</div>}<div className="io-pv-map" style={{ width: narrow ? '100%' : '55%' }}>{pts.map((p) => <span key={p.id} className="io-pv-dot" style={{ left: `${8 + ((p.lon! - c2) / Math.max(1e-6, d2 - c2)) * 84}%`, top: `${8 + (1 - (p.lat! - a) / Math.max(1e-6, b - a)) * 84}%` }} />)}<span className="io-pv-mapnote">{pts.length} of {ids.length} photos have a position · opens {data.links?.mapGroup ? 'into its Map Group' : 'larger'}</span></div></div>
      }
      // 0.15
      case 'map-group': return <MapGroupPreview data={data} narrow={narrow} />
      case 'story-icon': return <StoryIconPreview data={data} count={pagePhotos(series, io).length} />
      case 'story-bar': return <StoryBarPreview io={io} data={data} narrow={narrow} />
      case 'comparison-pair': return <ComparisonPreview data={data} narrow={narrow} />
    }
    return null
  }, [io, data, narrow, series, part, byId, t, it, first])
  return <div className={'io-preview' + (narrow ? ' narrow' : '')}><div className="io-pv-slot">{SLOT_NAMES[slot]}</div>{body}</div>
}
