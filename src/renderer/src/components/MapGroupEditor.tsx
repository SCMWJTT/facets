// 0.15 (docs/Facets_0.15_Spec.md §A to §D): the Map Group editor (outline + map), the Story Bar's thumbnails, the
// Map Inset's Map Group and the rough previews of the map types. Used inside IOEditor (ImageObjects.tsx).
import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import type { PhotoRow, Series } from '@shared/types'
import { IO_LIMITS, MAP_GUIDES, mapGroupPhotos, type ImageObject, type IOData, type IOGroup, type IOItem, type IORef } from '@shared/io-types'
import { useStore } from '../store'
import { call, thumbUrl } from '../api'
import { Icon } from './Icon'
import { confirm, openMenu, openMenuAt, type MenuItem } from './ui'

export type MGSel = { kind: 'cover' } | { kind: 'rep'; g: number } | { kind: 'member'; g: number; m: number } | null

/** A photo that would have no marker (no position, or its place is private). */
export const noPosition = (p: PhotoRow | undefined): boolean => !p || p.lat === null || p.lon === null || p.privatePlace || p.precision === 'hidden'

const DRAG = 'application/x-facets-photo'

// ---------------------------------------------------------------- pure changes to the outline

const groupsOf = (d: IOData): IOGroup[] => (d.groups ?? []).map((g) => ({ representative: g.representative, members: g.members.slice() }))

/** Take a photo out wherever it is (a Representative taken out: its first Member takes its place; an empty group goes). */
export function takeOut(d: IOData, photo: number): IOData {
  let items = d.items
  if (items[0]?.photo === photo) items = []
  const groups: IOGroup[] = []
  for (const g of groupsOf(d)) {
    if (g.representative.photo === photo) {
      if (!g.members.length) continue
      groups.push({ representative: g.members[0], members: g.members.slice(1) })
      continue
    }
    groups.push({ ...g, members: g.members.filter((m) => m.photo !== photo) })
  }
  return { ...d, items, groups }
}

/** The item a photo has in the outline (its words and crop travel with it). */
function itemOf(d: IOData, photo: number): IOItem {
  if (d.items[0]?.photo === photo) return d.items[0]
  for (const g of d.groups ?? []) {
    if (g.representative.photo === photo) return g.representative
    const m = g.members.find((x) => x.photo === photo)
    if (m) return m
  }
  return { photo }
}

export function addToGroup(d: IOData, photo: number, g: number, at?: number): IOData {
  const it = itemOf(d, photo)
  const x = takeOut(d, photo)
  const groups = groupsOf(x)
  if (!groups[g]) return newGroup(d, photo)
  const ms = groups[g].members
  ms.splice(at === undefined ? ms.length : Math.max(0, Math.min(at, ms.length)), 0, { photo, ...(it.caption ? { caption: it.caption } : {}), ...(it.alt ? { alt: it.alt } : {}), ...(it.crop ? { crop: it.crop } : {}) })
  return { ...x, groups }
}

export function newGroup(d: IOData, photo: number): IOData {
  const it = itemOf(d, photo)
  const x = takeOut(d, photo)
  return { ...x, groups: [...groupsOf(x), { representative: { ...it, photo }, members: [] }] }
}

export function makeRep(d: IOData, g: number, m: number): IOData {
  const groups = groupsOf(d)
  const G = groups[g]
  if (!G || !G.members[m]) return d
  const old = G.representative
  const rep = G.members[m]
  // The words stay with the group: the new Representative takes the title and description.
  groups[g] = { representative: { ...rep, title: old.title, description: old.description }, members: G.members.map((x, i) => (i === m ? { photo: old.photo, ...(old.crop ? { crop: old.crop } : {}), ...(old.alt ? { alt: old.alt } : {}) } : x)) }
  return { ...d, groups }
}

export function makeCover(d: IOData, photo: number): IOData {
  const old = d.items[0]
  const it = itemOf(d, photo)
  let x = takeOut(d, photo)
  // The old Cover takes the new one's place in its group (or leaves the Map Group when it came from outside).
  const from = (d.groups ?? []).findIndex((g) => g.representative.photo === photo || g.members.some((m) => m.photo === photo))
  if (old && from >= 0) x = addToGroup({ ...x, items: [] }, old.photo, Math.min(from, (x.groups ?? []).length - 1))
  return { ...x, items: [{ ...it, photo, title: old?.title, description: old?.description }] }
}

export function moveGroup(d: IOData, g: number, dir: -1 | 1): IOData {
  const groups = groupsOf(d)
  const j = g + dir
  if (j < 0 || j >= groups.length) return d
  ;[groups[g], groups[j]] = [groups[j], groups[g]]
  return { ...d, groups }
}

// ---------------------------------------------------------------- left: the owner's photos

export function MapGroupPhotos({ photos, data, onPick }: { photos: number[]; data: IOData; onPick: (photo: number, e: React.MouseEvent) => void }) {
  const byId = useStore((s) => s.byId)
  const used = new Set(mapGroupPhotos(data))
  const free = photos.filter((p) => !used.has(p))
  return (
    <div className="mg-pool">
      <div className="muted" style={{ fontSize: 11.5, padding: '0 12px 6px' }}>Drag a photo onto a group, the Cover or "New group". {free.length} of {photos.length} not used yet.</div>
      <div className="mg-tiles">
        {photos.map((id) => {
          const p = byId.get(id)
          const u = p ? thumbUrl(p.id, p.thumbVer) : null
          return (
            <div key={id} className={'mg-tile' + (used.has(id) ? ' used' : '')} draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, String(id)); e.dataTransfer.effectAllowed = 'move' }}
              onClick={(e) => onPick(id, e)} onContextMenu={(e) => onPick(id, e)} title={`${p?.publicId ?? ''} ${p?.title ?? ''}${noPosition(p) ? ' · no published position (no marker)' : ''}${used.has(id) ? ' · in the Map Group' : ''}`}>
              {u ? <img src={u} alt="" /> : <Icon name="image" size={14} />}
              {noPosition(p) && <span className="mg-nopos" title="No published position: in the list, no marker"><Icon name="pin" size={9} /></span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- centre: outline + map

export function MapGroupCenter({ io, data, change, sel, setSel }: { io: ImageObject; data: IOData; change: (p: Partial<IOData>) => void; sel: MGSel; setSel: (s: MGSel) => void }) {
  const byId = useStore((s) => s.byId)
  const set = (x: IOData): void => change({ items: x.items, groups: x.groups })
  const dropPhoto = (e: React.DragEvent): number | null => { const v = Number(e.dataTransfer.getData(DRAG)); return Number.isFinite(v) && v > 0 ? v : null }
  const over = (e: React.DragEvent): void => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }
  const groups = data.groups ?? []
  const cover = data.items[0]
  const n = mapGroupPhotos(data).length
  const without = mapGroupPhotos(data).filter((p) => noPosition(byId.get(p))).length

  const photoMenu = (photo: number, where: MGSel): MenuItem[] => [
    { head: byId.get(photo)?.publicId ?? 'Photo' },
    ...(where?.kind === 'member' ? [{ label: 'Make Representative', icon: 'star', onClick: () => { set(makeRep(data, where.g, where.m)); setSel({ kind: 'rep', g: where.g }) } }] : []),
    ...(where?.kind !== 'cover' ? [{ label: 'Make Cover', icon: 'image', onClick: () => { set(makeCover(data, photo)); setSel({ kind: 'cover' }) } }] : []),
    ...(groups.length > 1 || where?.kind === 'cover' ? [{ label: 'Move to group', icon: 'right', sub: () => groups.map((g, i) => ({ label: `${i + 1}. ${g.representative.title || 'Untitled group'}`, onClick: () => set(addToGroup(data, photo, i)) })) }] : []),
    { label: 'Start a new group with it', icon: 'plus', onClick: () => { set(newGroup(data, photo)); setSel({ kind: 'rep', g: groups.length }) } },
    { sep: true },
    { label: 'Remove', icon: 'x', onClick: () => { set(takeOut(data, photo)); setSel(null) } }
  ]

  async function quickFill(how: 'children' | 'visit' | 'place'): Promise<void> {
    const owner: IORef | null = io.ownerKind === 'story' && io.seriesId && io.partId ? { kind: 'story', seriesId: io.seriesId, partId: io.partId } : io.seriesId ? { kind: 'collection', seriesId: io.seriesId } : null
    if (!owner) return
    const r = await call<{ cover: IOItem | null; groups: IOGroup[] }>('ioFillMapGroup', owner, how)
    if (!r.groups.length) { await confirm('Nothing to fill', how === 'children' ? 'This page has no child Stories with at least two photos.' : how === 'place' ? 'No group of two or more photos shares a Place.' : 'No visit has two or more photos.', 'OK'); return }
    const lines = r.groups.map((g, i) => `${i + 1}. ${g.representative.title || 'Untitled'}: ${g.members.length + 1} photo${g.members.length ? 's' : ''}`).join('\n')
    if (n && !(await confirm(`Replace the outline with ${r.groups.length} group${r.groups.length === 1 ? '' : 's'}?`, `${lines}\n\nCover: the Story's cover. The words already written for the Cover stay; the groups' words come from the fill.`, 'Replace'))) return
    if (!n && !(await confirm(`Fill with ${r.groups.length} group${r.groups.length === 1 ? '' : 's'}?`, lines, 'Fill'))) return
    const cov = r.cover ? { ...r.cover, ...(cover?.description ? { description: cover.description } : {}), ...(cover?.title ? { title: cover.title } : {}) } : cover
    change({ items: cov ? [cov] : [], groups: r.groups })
    setSel({ kind: 'cover' })
  }

  const Row = ({ photo, where, label, extra }: { photo: number; where: NonNullable<MGSel>; label: string; extra?: string }) => {
    const p = byId.get(photo)
    const on = JSON.stringify(sel) === JSON.stringify(where)
    const it = itemOf(data, photo)
    return (
      <div className={'mg-row ' + where.kind + (on ? ' on' : '')} onClick={() => setSel(where)} onContextMenu={(e) => openMenu(e, photoMenu(photo, where))}
        draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, String(photo)); e.dataTransfer.effectAllowed = 'move' }}
        onDragOver={where.kind === 'member' ? over : undefined} onDrop={where.kind === 'member' ? (e) => { const ph = dropPhoto(e); if (ph && ph !== photo) { e.preventDefault(); e.stopPropagation(); set(addToGroup(data, ph, where.g, where.m)) } } : undefined}>
        <span className="mg-dot"><img src={p ? thumbUrl(p.id, p.thumbVer) ?? '' : ''} alt="" /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="ellipsis"><span className="muted" style={{ fontSize: 10.5, marginRight: 6 }}>{label}</span>{it.title || (where.kind === 'member' ? (it.caption || p?.title || <span className="mono muted">{p?.publicId ?? ''}</span>) : <i className="muted">no title yet</i>)}</div>
          {where.kind !== 'member' && <div className="muted ellipsis" style={{ fontSize: 11 }}>{it.description || <i>no description yet</i>}{extra ? ` · ${extra}` : ''}</div>}
        </div>
        {noPosition(p) && <span className="io-warn" title="No published position: in the list, no marker"><Icon name="pin" size={10} /></span>}
        <button className="iconbtn small" title="More" onClick={(e) => { e.stopPropagation(); openMenu(e, photoMenu(photo, where)) }}><Icon name="more" size={12} /></button>
      </div>
    )
  }

  return (
    <div className="mg-center">
      <div className="io-toolbar">
        <b>Map group</b><span className="muted"> · {groups.length} group{groups.length === 1 ? '' : 's'} · {n} photo{n === 1 ? '' : 's'}{without ? ` · ${without} without a position` : ''}</span>
        <span className="grow" />
        <button className="btn small" onClick={(e) => openMenuAt(e.currentTarget, [
          { head: 'Quick fill (previewed first)' },
          { label: 'From the child Stories', onClick: () => void quickFill('children') },
          { label: 'By visit (3 hours apart or another day)', onClick: () => void quickFill('visit') },
          { label: 'By place', onClick: () => void quickFill('place') }
        ])}><Icon name="sparkle" size={12} />Quick fill</button>
      </div>
      <div className="mg-split">
        <div className="mg-outline">
          <div className="mg-drop cover" onDragOver={over} onDrop={(e) => { const ph = dropPhoto(e); if (ph) { e.preventDefault(); set(makeCover(data, ph)); setSel({ kind: 'cover' }) } }}>
            {cover ? <Row photo={cover.photo} where={{ kind: 'cover' }} label="COVER" /> : <div className="muted mg-empty">Drop the Cover photo here (it stands for the Story on the map)</div>}
          </div>
          {groups.map((g, gi) => (
            <div key={gi} className="mg-group" onDragOver={over} onDrop={(e) => { const ph = dropPhoto(e); if (ph) { e.preventDefault(); set(addToGroup(data, ph, gi)) } }}>
              <div className="row" style={{ gap: 4, alignItems: 'center' }}>
                <div className="grow"><Row photo={g.representative.photo} where={{ kind: 'rep', g: gi }} label={`GROUP ${gi + 1}`} extra={`${g.members.length} photo${g.members.length === 1 ? '' : 's'}`} /></div>
                <div className="col" style={{ gap: 0 }}>
                  <button className="iconbtn small" title="Earlier" disabled={gi === 0} onClick={() => change({ groups: moveGroup(data, gi, -1).groups })}><Icon name="up" size={11} /></button>
                  <button className="iconbtn small" title="Later" disabled={gi === groups.length - 1} onClick={() => change({ groups: moveGroup(data, gi, 1).groups })}><Icon name="down" size={11} /></button>
                </div>
              </div>
              <div className="mg-members">
                {g.members.map((m, mi) => <Row key={m.photo} photo={m.photo} where={{ kind: 'member', g: gi, m: mi }} label={String(mi + 1)} />)}
                {!g.members.length && <div className="muted mg-empty">Drop at least one photo here</div>}
                {g.members.length > MAP_GUIDES.maxMembers && <div className="io-warn">More than {MAP_GUIDES.maxMembers} photos: allowed, but a long list on a map</div>}
              </div>
            </div>
          ))}
          <div className="mg-drop new" onDragOver={over} onDrop={(e) => { const ph = dropPhoto(e); if (ph) { e.preventDefault(); set(newGroup(data, ph)); setSel({ kind: 'rep', g: groups.length }) } }}>
            <Icon name="plus" size={12} /> New group: drop its Representative photo here
          </div>
          {(groups.length < MAP_GUIDES.minGroups || groups.length > MAP_GUIDES.maxGroups) && groups.length > 0 && <div className="muted" style={{ fontSize: 11.5 }}>Guide: {MAP_GUIDES.minGroups} to {MAP_GUIDES.maxGroups} groups (outside it is allowed).</div>}
        </div>
        <MapGroupMap data={data} sel={sel} setSel={setSel} />
      </div>
    </div>
  )
}

/** The real map under the outline: round thumbnails at each photo's position; the level you are on is picked out. */
export function MapGroupMap({ data, sel, setSel, small }: { data: IOData; sel?: MGSel; setSel?: (s: MGSel) => void; small?: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const settings = useStore((s) => s.settings)!
  const mapLayer = useStore((s) => s.ui.mapLayer)
  const byId = useStore((s) => s.byId)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = (): void => setOnline(navigator.onLine)
    window.addEventListener('online', on); window.addEventListener('offline', on)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on) }
  }, [])
  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { zoomControl: !small, attributionControl: true }).setView([settings.mapCenter.lat, settings.mapCenter.lon], settings.mapCenter.zoom)
    const t = settings.tiles[mapLayer]
    L.tileLayer(t.url, { attribution: t.attribution, maxZoom: 19, crossOrigin: true }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove(); map.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Which markers show: the Cover, the Representatives (cover or a group picked) or one group's Members.
  const level = sel?.kind === 'rep' || sel?.kind === 'member' ? sel.g : -1
  const key = JSON.stringify([data.items[0]?.photo, data.groups?.map((g) => [g.representative.photo, g.members.map((m) => m.photo)]), level, sel])
  useEffect(() => {
    const m = map.current, g = layer.current
    if (!m || !g) return
    g.clearLayers()
    const pts: { photo: number; role: 'cover' | 'rep' | 'member'; on: boolean; where: MGSel }[] = []
    const cover = data.items[0]
    if (cover) pts.push({ photo: cover.photo, role: 'cover', on: sel?.kind === 'cover', where: { kind: 'cover' } })
    ;(data.groups ?? []).forEach((G, gi) => {
      pts.push({ photo: G.representative.photo, role: 'rep', on: level === gi, where: { kind: 'rep', g: gi } })
      if (level === gi) G.members.forEach((M, mi) => pts.push({ photo: M.photo, role: 'member', on: sel?.kind === 'member' && sel.m === mi, where: { kind: 'member', g: gi, m: mi } }))
    })
    const bounds: L.LatLngExpression[] = []
    for (const x of pts) {
      const p = byId.get(x.photo)
      if (noPosition(p)) continue
      const size = x.role === 'cover' ? 40 : x.role === 'rep' ? 32 : 24
      const u = thumbUrl(p!.id, p!.thumbVer) ?? ''
      const icon = L.divIcon({ className: '', html: `<div class="mg-marker ${x.role}${x.on ? ' on' : ''}" style="width:${size}px;height:${size}px"><img src="${u}" alt=""/></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
      const mk = L.marker([p!.lat!, p!.lon!], { icon, zIndexOffset: x.role === 'cover' ? 300 : x.role === 'rep' ? 200 : 100 }).addTo(g)
      if (setSel) mk.on('click', () => setSel(x.where))
      bounds.push([p!.lat!, p!.lon!])
    }
    if (bounds.length === 1) m.setView(bounds[0], Math.max(m.getZoom(), 13))
    else if (bounds.length > 1) m.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 15 })
  }, [key, byId]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={'mg-map' + (small ? ' small' : '')}>
      <div ref={el} className="mg-map-el" />
      {!online && <div className="mg-offline">Map not available offline</div>}
    </div>
  )
}

// ---------------------------------------------------------------- right: words and settings

const Len = ({ n, max }: { n: number; max: number }) => (n ? <span className={'io-len' + (n > max ? ' over' : '')}>{n} of {max}</span> : null)

export function MapGroupRight({ io, data, change, sel }: { io: ImageObject; data: IOData; change: (p: Partial<IOData>) => void; sel: MGSel }) {
  const all = useStore((s) => s.imageObjects)
  const byId = useStore((s) => s.byId)
  const bars = all.filter((o) => o.type === 'story-bar' && o.ownerKind === 'story' && o.partId === io.partId)
  const it: IOItem | undefined = sel?.kind === 'cover' ? data.items[0] : sel?.kind === 'rep' ? data.groups?.[sel.g]?.representative : sel?.kind === 'member' ? data.groups?.[sel.g]?.members[sel.m] : undefined
  const setIt = (p: Partial<IOItem>): void => {
    if (!sel || !it) return
    const next: IOItem = { ...it, ...p }
    for (const k of Object.keys(p) as (keyof IOItem)[]) if (next[k] === '' || next[k] === undefined) delete next[k]
    if (sel.kind === 'cover') { change({ items: [next] }); return }
    const groups = (data.groups ?? []).map((g, i) => (i !== sel.g ? g : sel.kind === 'rep' ? { ...g, representative: next } : { ...g, members: g.members.map((m, j) => (j === sel.m ? next : m)) }))
    change({ groups })
  }
  const p = it ? byId.get(it.photo) : undefined
  const anchorKey = data.mapAnchor?.kind === 'photo' ? String(data.mapAnchor.photo) : ''
  return (
    <>
      <div className="hsec">
        <div className="hname">{sel?.kind === 'cover' ? 'The Cover' : sel?.kind === 'rep' ? `Group ${sel.g + 1}` : sel?.kind === 'member' ? `Group ${sel.g + 1} · photo ${sel.m + 1}` : 'Words'} <span className="meta">plain text</span></div>
        {!it && <div className="muted" style={{ fontSize: 11.5 }}>Click the Cover, a group or a photo in the outline (or on the map) to write its words. The Cover and every group need a title and a description.</div>}
        {it && sel?.kind !== 'member' && (
          <>
            <label className="col" style={{ gap: 3 }}><span className="label">Title *<Len n={(it.title ?? '').length} max={IO_LIMITS.mapTitle} /></span>
              <input className="field" value={it.title ?? ''} onChange={(e) => setIt({ title: e.target.value })} /></label>
            <label className="col" style={{ gap: 3 }}><span className="label">Description * <span className="muted">about 50 words</span><Len n={(it.description ?? '').length} max={IO_LIMITS.description} /></span>
              <textarea className="field" rows={4} value={it.description ?? ''} onChange={(e) => setIt({ description: e.target.value })} /></label>
          </>
        )}
        {it && sel?.kind === 'member' && (
          <>
            <label className="col" style={{ gap: 3 }}><span className="label">Title <span className="muted">empty = the photo's own</span></span><input className="field" placeholder={p?.title ?? ''} value={it.title ?? ''} onChange={(e) => setIt({ title: e.target.value })} /></label>
            <label className="col" style={{ gap: 3 }}><span className="label">Caption</span><input className="field" placeholder={p?.caption ?? ''} value={it.caption ?? ''} onChange={(e) => setIt({ caption: e.target.value })} /></label>
          </>
        )}
        {it && <label className="col" style={{ gap: 3 }}><span className="label">Alt text</span><input className="field" placeholder={p?.alt ?? ''} value={it.alt ?? ''} onChange={(e) => setIt({ alt: e.target.value })} /></label>}
        {it && noPosition(p) && <div className="ed-note warn"><Icon name="pin" size={11} /> This photo has no published position: it is in the list, with no marker (PUB-076).</div>}
      </div>
      <div className="hsec">
        <div className="hname">On the map</div>
        <label className="col" style={{ gap: 3 }}><span className="label">The map centres on</span>
          <select className="select" value={anchorKey} onChange={(e) => change({ mapAnchor: e.target.value ? { kind: 'photo', photo: Number(e.target.value) } : { kind: 'story-position' } })}>
            <option value="">The Story's position</option>
            {mapGroupPhotos(data).map((ph) => <option key={ph} value={ph}>Photo {byId.get(ph)?.publicId ?? ph}</option>)}
          </select></label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={!!data.atlas} onChange={(e) => change({ atlas: e.target.checked })} />Use on the Atlas <span className="muted" style={{ fontSize: 11 }}>(the Story's map there)</span></label>
        <label className="col" style={{ gap: 3 }}><span className="label">Story Bar to show with it</span>
          <select className="select" value={data.links?.storyBar ?? ''} onChange={(e) => change({ links: { ...(data.links ?? {}), storyBar: e.target.value ? Number(e.target.value) : undefined } })}>
            <option value="">None</option>
            {bars.map((b) => <option key={b.id} value={b.id}>Story bar · {b.text.headline || b.ioId.slice(0, 11)}</option>)}
          </select></label>
      </div>
    </>
  )
}

/** Story Bar: thumbnails from one of the Story's Map Groups, or its own list. */
export function StoryBarRight({ io, data, change, pagePhotos }: { io: ImageObject; data: IOData; change: (p: Partial<IOData>) => void; pagePhotos: number[] }) {
  const all = useStore((s) => s.imageObjects)
  const byId = useStore((s) => s.byId)
  const selected = useStore((s) => s.selected)
  const groups = all.filter((o) => o.type === 'map-group' && o.ownerKind === 'story' && o.partId === io.partId)
  const fromMap = data.links?.mapGroup !== undefined
  const thumbs = data.thumbs ?? []
  const setThumbs = (t: number[]): void => change({ thumbs: [...new Set(t)] })
  const mg = groups.find((g) => g.id === data.links?.mapGroup)
  return (
    <div className="hsec">
      <div className="hname">Thumbnails</div>
      <div className="seg">
        <button className={fromMap ? 'on' : ''} disabled={!groups.length} onClick={() => groups[0] && change({ links: { ...(data.links ?? {}), mapGroup: groups[0].id } })}>From a Map Group</button>
        <button className={!fromMap ? 'on' : ''} onClick={() => change({ links: { ...(data.links ?? {}), mapGroup: undefined } })}>Its own list</button>
      </div>
      {fromMap && (
        <>
          <select className="select" value={data.links?.mapGroup ?? ''} onChange={(e) => change({ links: { ...(data.links ?? {}), mapGroup: Number(e.target.value) } })}>
            {groups.map((g) => <option key={g.id} value={g.id}>Map group · {g.items[0]?.title || g.ioId.slice(0, 11)} ({(g.groups ?? []).length} groups)</option>)}
          </select>
          <div className="muted" style={{ fontSize: 11.5 }}>The site takes the Cover, then each group's Representative followed by its photos{mg ? ` (${mapGroupPhotos(mg).length} photos)` : ''}.</div>
        </>
      )}
      {!fromMap && (
        <>
          <div className="mg-thumbs">
            {thumbs.map((t, i) => {
              const p = byId.get(t)
              return (
                <div key={t} className="mg-thumb" title={p?.publicId ?? ''} onContextMenu={(e) => openMenu(e, [
                  { label: 'Earlier', icon: 'left', disabled: i === 0, onClick: () => { const x = thumbs.slice(); [x[i - 1], x[i]] = [x[i], x[i - 1]]; setThumbs(x) } },
                  { label: 'Later', icon: 'right', disabled: i === thumbs.length - 1, onClick: () => { const x = thumbs.slice(); [x[i + 1], x[i]] = [x[i], x[i + 1]]; setThumbs(x) } },
                  { label: 'Take out', icon: 'x', onClick: () => setThumbs(thumbs.filter((y) => y !== t)) }
                ])}>{p && <img src={thumbUrl(p.id, p.thumbVer) ?? ''} alt="" />}<span className="mg-n">{i + 1}</span></div>
              )
            })}
            {!thumbs.length && <div className="muted" style={{ fontSize: 11.5 }}>No thumbnails yet.</div>}
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn small" disabled={!selected.size} onClick={() => setThumbs([...thumbs, ...selected])}><Icon name="plus" size={12} />Add selected ({selected.size})</button>
            <button className="btn small ghost" onClick={() => setThumbs([...thumbs, ...pagePhotos])}>Add all of this Story's</button>
            {thumbs.length > 0 && <span className="muted" style={{ fontSize: 11 }}>Right-click a thumbnail to move or take it out</span>}
          </div>
        </>
      )}
    </div>
  )
}

/** Map Inset: an optional Map Group to open into. */
export function MapInsetRight({ io, data, change }: { io: ImageObject; data: IOData; change: (p: Partial<IOData>) => void }) {
  const all = useStore((s) => s.imageObjects)
  const groups = all.filter((o) => o.type === 'map-group' && o.seriesId === io.seriesId && (io.ownerKind === 'collection' || o.partId === io.partId || o.ownerKind === 'collection'))
  return (
    <div className="hsec">
      <label className="col" style={{ gap: 3 }}><span className="label">Map group to use <span className="muted">(it opens into its levels)</span></span>
        <select className="select" value={data.links?.mapGroup ?? ''} onChange={(e) => change({ links: { ...(data.links ?? {}), mapGroup: e.target.value ? Number(e.target.value) : undefined } })}>
          <option value="">None: a dot per photo, as before</option>
          {groups.map((g) => <option key={g.id} value={g.id}>Map group · {g.items[0]?.title || g.ioId.slice(0, 11)}</option>)}
        </select></label>
    </div>
  )
}

// ---------------------------------------------------------------- rough previews

function Round({ id, size, label }: { id: number; size: number; label?: string }) {
  const p = useStore((s) => s.byId.get(id))
  const u = p ? thumbUrl(p.id, p.thumbVer) : null
  return <span className="mg-pv-dot" style={{ width: size, height: size }} title={label}>{u && <img src={u} alt="" />}</span>
}

/** Map Group: the map with round thumbnails, the click-through of the three levels, and the plain list. */
export function MapGroupPreview({ data, narrow }: { data: IOData; narrow: boolean }) {
  const [lvl, setLvl] = useState<number | null>(null) // null = Cover; -1 = Representatives; n = group n's Members
  const byId = useStore((s) => s.byId)
  const cover = data.items[0]
  const groups = data.groups ?? []
  const title = (it: IOItem): string => it.title || byId.get(it.photo)?.title || ''
  return (
    <div>
      {!narrow && <MapGroupMap data={data} sel={lvl === null ? { kind: 'cover' } : lvl >= 0 ? { kind: 'rep', g: lvl } : null} small />}
      <div className="mg-pv-levels">
        {lvl === null && cover && <div className="mg-pv-row" onClick={() => setLvl(-1)}><Round id={cover.photo} size={34} /><div><b>{cover.title || 'Title'}</b><div>{cover.description || 'Description'}</div><span className="muted">Open: {groups.length} groups ›</span></div></div>}
        {lvl === -1 && <><div className="linkbtn" onClick={() => setLvl(null)}>‹ {cover?.title || 'Cover'}</div>{groups.map((g, i) => <div key={i} className="mg-pv-row" onClick={() => setLvl(i)}><Round id={g.representative.photo} size={28} /><div><b>{g.representative.title || 'Title'}</b><div>{g.representative.description || 'Description'}</div><span className="muted">{g.members.length} photos ›</span></div></div>)}</>}
        {lvl !== null && lvl >= 0 && groups[lvl] && <><div className="linkbtn" onClick={() => setLvl(-1)}>‹ {groups[lvl].representative.title || 'Groups'}</div><div className="mg-pv-strip">{groups[lvl].members.map((m) => <span key={m.photo} title={m.caption || title(m)}><Round id={m.photo} size={34} /></span>)}</div></>}
      </div>
      <details style={{ marginTop: 6 }}><summary className="muted" style={{ cursor: 'pointer' }}>The list a reader without a map gets</summary>
        <ol className="io-pv-notes">
          {cover && <li><b>{cover.title || 'Cover'}</b> — {cover.description}</li>}
          {groups.map((g, i) => <li key={i}><b>{g.representative.title || `Group ${i + 1}`}</b> — {g.representative.description}<ul>{g.members.map((m) => <li key={m.photo}>{m.caption || title(m)}</li>)}</ul></li>)}
        </ol>
      </details>
    </div>
  )
}

export function StoryIconPreview({ data, count }: { data: IOData; count: number }) {
  const it = data.items[0]
  return <div className="row" style={{ gap: 8, alignItems: 'center' }}>{it && <SquareCrop it={it} size={46} />}<div><b>Story title</b>{data.showCount && <div className="muted">{count} photos</div>}<div className="muted" style={{ fontSize: 10.5 }}>On the Atlas: opens the Story's Map Group (Use on the Atlas), else the Story page</div></div></div>
}

function SquareCrop({ it, size }: { it: IOItem; size: number }) {
  const p = useStore((s) => s.byId.get(it.photo))
  const u = p ? thumbUrl(p.id, p.thumbVer, 'p') ?? thumbUrl(p.id, p.thumbVer) : null
  const c = it.crop ?? null
  return (
    <div className="mg-sq" style={{ width: size, height: size }}>
      {u && (c ? <img src={u} alt="" style={{ position: 'absolute', width: `${100 / c[2]}%`, height: `${100 / c[3]}%`, left: `${(-c[0] / c[2]) * 100}%`, top: `${(-c[1] / c[3]) * 100}%`, maxWidth: 'none' }} /> : <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />)}
    </div>
  )
}

export function StoryBarPreview({ io, data, narrow }: { io: ImageObject; data: IOData; narrow: boolean }) {
  const all = useStore((s) => s.imageObjects)
  const mg = data.links?.mapGroup !== undefined ? all.find((o) => o.id === data.links!.mapGroup) : undefined
  const thumbs = mg ? mapGroupPhotos(mg) : data.thumbs ?? []
  void io
  const lead = data.items[0]
  return (
    <div className="mg-pv-bar" style={{ width: narrow ? '100%' : '48%' }}>
      {lead && <SquareCrop it={lead} size={narrow ? 180 : 150} />}
      <b style={{ display: 'block', marginTop: 4 }}>{data.text.headline || 'Headline'}</b>
      {data.text.summary && <div>{data.text.summary}</div>}
      <div className="mg-pv-strip">{thumbs.slice(0, 10).map((t) => <Round key={t} id={t} size={24} />)}{thumbs.length > 10 && <span className="muted">+{thumbs.length - 10}</span>}</div>
      <span className="muted">Read the Story ›</span>
    </div>
  )
}

export function ComparisonPreview({ data, narrow }: { data: IOData; narrow: boolean }) {
  const [slider, setSlider] = useState(50)
  const [a, b] = data.items
  const view = String(data.options.view ?? 'side')
  const label = (it: IOItem | undefined, n: number): string => it?.title || `Label ${n}`
  if (view === 'slider' && a && b) {
    return (
      <div>
        {data.text.headline && <div className="io-pv-h">{data.text.headline}</div>}
        <div className="mg-pv-slider">
          <SquareLike it={b} />
          <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - slider}% 0 0)` }}><SquareLike it={a} /></div>
          <span className="mg-pv-lab l">{label(a, 1)}</span><span className="mg-pv-lab r">{label(b, 2)}</span>
          <div className="mg-pv-handle" style={{ left: `${slider}%` }} />
        </div>
        <input type="range" min={0} max={100} value={slider} onChange={(e) => setSlider(Number(e.target.value))} style={{ width: '100%' }} />
        <div className="io-pv-cap">{data.text.caption || 'What the pair shows'}</div>
      </div>
    )
  }
  return (
    <div>
      {data.text.headline && <div className="io-pv-h">{data.text.headline}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: 6 }}>
        {[a, b].map((it, i) => <div key={i}>{it ? <SquareLike it={it} /> : <div className="io-pv-img ph" />}<div className="io-pv-cap"><b>{label(it, i + 1)}</b>{it?.caption ? ` — ${it.caption}` : ''}</div></div>)}
      </div>
      <div className="io-pv-cap">{data.text.caption || 'What the pair shows'}</div>
    </div>
  )
}

function SquareLike({ it }: { it: IOItem }) {
  const p = useStore((s) => s.byId.get(it.photo))
  const u = p ? thumbUrl(p.id, p.thumbVer, 'p') ?? thumbUrl(p.id, p.thumbVer) : null
  const ratio = p && p.width && p.height ? p.width / p.height : 1.5
  const c = it.crop
  const r = c ? (c[2] * ratio) / c[3] : ratio
  return (
    <div className="io-pv-img" style={{ aspectRatio: String(r) }}>
      {u && (c ? <img src={u} alt="" style={{ position: 'absolute', width: `${100 / c[2]}%`, height: `${100 / c[3]}%`, left: `${(-c[0] / c[2]) * 100}%`, top: `${(-c[1] / c[3]) * 100}%`, maxWidth: 'none' }} /> : <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />)}
    </div>
  )
}

/** For the Inspector list: "3 groups · 18 photos · 2 without a position". */
export function mapGroupLine(o: ImageObject, byId: Map<number, PhotoRow>): string {
  const ph = mapGroupPhotos(o)
  const without = ph.filter((p) => noPosition(byId.get(p))).length
  const g = (o.groups ?? []).length
  return `${g} group${g === 1 ? '' : 's'} · ${ph.length} photo${ph.length === 1 ? '' : 's'}${without ? ` · ${without} without a position` : ''}`
}

export type { Series }
