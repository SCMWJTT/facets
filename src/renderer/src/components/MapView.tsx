// The Map module: the Library's thumbnails are replaced by a map. The navigator and inspector stay, so Series,
// Sets, groups and keywords work exactly as in the Library.
import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import type { PhotoRow } from '@shared/types'
import { act, thumbUrl } from '../api'
import { useStore, groupColor } from '../store'
import { seriesNumber } from '@shared/shortname'
import type { Ctx, Group } from '../logic'
import { notInPart, partPath, partPhotos } from '../logic'
import { Icon } from './Icon'
import { DRAG_TYPE } from './Navigator'
import { round } from './MapPanel'
import * as cmd from '../commands'
import { MapSearch } from './MapSearch'
import { PhotoTile, TILE_SIZES, tileHeight, useTileShared } from './Tile'
import { useCtx } from '../logic'

type Visible = { list: PhotoRow[]; groups: Group[]; ctx: Ctx }

interface SeriesMark {
  seriesId: number
  part: number
  parts: number
  label: string
  title: string
  partLabel: string
  ids: number[]
  rep: PhotoRow
  lat: number
  lon: number
  color?: string
}

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function seriesIcon(m: SeriesMark, size: number, selected: boolean): L.DivIcon {
  const url = thumbUrl(m.rep.id, m.rep.thumbVer)
  const s = Math.max(48, size + 8)
  return L.divIcon({
    className: '',
    html: `<div class="mthumb ser${selected ? ' sel' : ''}" style="width:${s}px;height:${s}px;--fc:var(--f-${m.color ?? 'none'}, #7aa7e0)">${url ? `<img src="${url}" draggable="false">` : ''}<span class="mser">${m.label.split(':')[0].replace('COL-', '')}</span><span class="mcount">${m.ids.length}</span></div>`,
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2]
  })
}

function pinIcon(n: number, selected: boolean): L.DivIcon {
  const s = n > 1 ? (n > 99 ? 30 : 24) : 14
  return L.divIcon({
    className: '',
    html: `<div class="mpin${n > 1 ? ' many' : ''}${selected ? ' sel' : ''}" style="width:${s}px;height:${s}px">${n > 1 ? n : ''}</div>`,
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2]
  })
}

/** Where the map was left, so coming back to the Map module does not jump. */
let lastView: { center: L.LatLng; zoom: number } | null = null
let lastPrimaryKey = ''

const placed = (p: PhotoRow): boolean => p.lat !== null && p.lon !== null

function thumbSize(zoom: number): number {
  if (zoom <= 7) return 30
  if (zoom <= 11) return 40
  if (zoom <= 14) return 54
  if (zoom <= 16) return 68
  return 84
}

function thumbIcon(p: PhotoRow, size: number, selected: boolean): L.DivIcon {
  const url = thumbUrl(p.id, p.thumbVer)
  return L.divIcon({
    className: '',
    html: `<div class="mthumb${selected ? ' sel' : ''}" style="width:${size}px;height:${size}px">${url ? `<img src="${url}" draggable="false">` : ''}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  })
}

export function MapView({ visible }: { visible: Visible }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const tiles = useRef<L.TileLayer | null>(null)
  const primaryLayer = useRef<L.LayerGroup | null>(null)
  const otherLayer = useRef<L.LayerGroup | null>(null)
  const markers = useRef(new Map<number, { m: L.Marker; sel: boolean }>())
  const dots = useRef(new Map<number, { m: L.CircleMarker; color: string; r: number }>())
  const renderer = useRef(L.canvas({ padding: 0.3 }))
  const settings = useStore((s) => s.settings)!
  const mapLayer = useStore((s) => s.ui.mapLayer)
  const mp = useStore((s) => s.ui.map)
  const setUi = useStore((s) => s.setUi)
  const groups = useStore((s) => s.groups)
  const photos = useStore((s) => s.photos)
  const byId = useStore((s) => s.byId)
  const selected = useStore((s) => s.selected)
  const [zoom, setZoom] = useState(lastView?.zoom ?? settings.mapCenter.zoom)
  const [mode, setMode] = useState<'pan' | 'box' | 'place'>('pan')
  const modeRef = useRef(mode)
  modeRef.current = mode
  const [online, setOnline] = useState(navigator.onLine)

  // The main group: the current Library view, or a working group.
  const seriesMode = mp.primary === 'series'
  const primaryGroup = mp.primary !== 'view' && !seriesMode ? groups.find((g) => g.code === mp.primary) : undefined
  const primary = useMemo(
    () => (seriesMode ? [] : primaryGroup ? primaryGroup.ids.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p) : visible.list),
    [seriesMode, primaryGroup, byId, visible.list]
  )
  const allSeries = useStore((s) => s.series)
  const seriesFacet = mp.seriesFacet ?? ''
  const showOthers = mp.showOthers ?? true
  // Series view: one marker per Series part, at its representative photo (or the first placed member, or the anchor).
  const seriesMarks = useMemo(() => {
    if (!seriesMode) return { marks: [] as SeriesMark[], unplaced: 0, inShown: new Set<number>() }
    const marks: SeriesMark[] = []
    let unplacedParts = 0
    const inShown = new Set<number>()
    for (const x of allSeries) {
      const node = x.primaryNodeId !== null ? visible.ctx.nodeById.get(x.primaryNodeId) : undefined
      const tree = node ? visible.ctx.trees.find((t) => t.id === node.treeId) : undefined
      if (seriesFacet && tree?.key !== seriesFacet) continue
      x.members.forEach((id) => inShown.add(id))
      // 0.7.0: one marker for the photos in no Part (if any), then one per Part (its photos include its sub-parts').
      const rest = notInPart(x)
      const entries = [
        ...(rest.length ? [{ no: 0, label: '', ids: rest, cover: null as number | null }] : []),
        ...x.parts.map((p) => ({ no: p.no, label: partPath(x, p.id), ids: partPhotos(x, p.id, true), cover: p.cover }))
      ].filter((e) => e.ids.length)
      for (const part of entries) {
        const ids = part.ids
        const rep = part.cover !== null ? byId.get(part.cover) : undefined
        const at = rep && placed(rep) ? rep : ids.map((id) => byId.get(id)).find((p): p is PhotoRow => !!p && placed(p))
        const lat = at?.lat ?? x.anchorLat
        const lon = at?.lon ?? x.anchorLon
        if (lat === null || lon === null || lat === undefined || lon === undefined) { unplacedParts++; continue }
        marks.push({ seriesId: x.id, part: part.no, parts: entries.length, label: `COL-${seriesNumber(x.publicId)}: ${x.shortName}`, title: x.title, partLabel: part.label, ids, rep: rep ?? at ?? byId.get(ids[0])!, lat, lon, color: tree?.key })
      }
    }
    return { marks, unplaced: unplacedParts, inShown }
  }, [seriesMode, allSeries, seriesFacet, byId, visible.ctx])
  const others = useMemo(() => (seriesMode && showOthers ? visible.list.filter((p) => placed(p) && !seriesMarks.inShown.has(p.id)) : []), [seriesMode, showOthers, visible.list, seriesMarks])
  const primaryPlaced = useMemo(() => primary.filter(placed), [primary])
  // Select All / Invert work on the map's main layer (0.5.0).
  cmd.setDisplayed('map', seriesMode ? [...seriesMarks.inShown] : primary.map((p) => p.id))
  const unplaced = primary.length - primaryPlaced.length
  const primaryKey = (primaryGroup ? primaryGroup.code : 'view') + ':' + primaryPlaced.map((p) => `${p.id}:${p.lat}:${p.lon}:${p.thumbVer}`).join('|')
  const secondary = mp.secondary.filter((c) => c !== mp.primary && groups.some((g) => g.code === c))

  useEffect(() => {
    const on = (): void => setOnline(navigator.onLine)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on) }
  }, [])

  // Create the map once.
  useEffect(() => {
    if (!el.current) return
    const start = lastView ?? { center: L.latLng(settings.mapCenter.lat, settings.mapCenter.lon), zoom: settings.mapCenter.zoom }
    const m = L.map(el.current, { zoomControl: true, worldCopyJump: true, boxZoom: false, preferCanvas: false }).setView(start.center, start.zoom)
    otherLayer.current = L.layerGroup().addTo(m)
    m.on('zoomend', () => setZoom(m.getZoom()))
    m.on('moveend', () => { lastView = { center: m.getCenter(), zoom: m.getZoom() } })
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (modeRef.current !== 'place') return
      const ids = [...useStore.getState().selected]
      if (!ids.length) return void useStore.getState().toast('Select photos first, then click the map to place them', 'warn')
      void act('setPosition', ids, round(e.latlng.lat), round(e.latlng.lng)).then(() => setMode('pan'))
    })
    // Box select: Shift+drag, or drag while the box tool is on. Ctrl adds to the selection.
    let box: L.Rectangle | null = null
    let from: L.LatLng | null = null
    const down = (e: L.LeafletMouseEvent): void => {
      const oe = e.originalEvent
      if (oe.button !== 0 || !(oe.shiftKey || modeRef.current === 'box')) return
      from = e.latlng
      m.dragging.disable()
      box = L.rectangle(L.latLngBounds(from, from), { color: '#e0a85e', weight: 1.5, fillOpacity: 0.08, interactive: false }).addTo(m)
    }
    const move = (e: L.LeafletMouseEvent): void => { if (box && from) box.setBounds(L.latLngBounds(from, e.latlng)) }
    const up = (e: L.LeafletMouseEvent): void => {
      if (!box || !from) return
      const b = box.getBounds()
      box.remove()
      box = null
      from = null
      m.dragging.enable()
      boxSelect(b, e.originalEvent.ctrlKey || e.originalEvent.metaKey)
    }
    m.on('mousedown', down)
    m.on('mousemove', move)
    m.on('mouseup', up)
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove(); map.current = null; primaryLayer.current = null; markers.current.clear(); dots.current.clear() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current
    if (!m) return
    tiles.current?.remove()
    const t = settings.tiles[mapLayer]
    tiles.current = L.tileLayer(t.url, { attribution: t.attribution, maxZoom: 19, crossOrigin: true }).addTo(m)
    tiles.current.bringToBack()
  }, [mapLayer, settings.tiles])

  useEffect(() => {
    const c = el.current?.querySelector('.leaflet-container') as HTMLElement | null
    const target = c ?? el.current
    if (target) target.style.cursor = mode === 'place' ? 'crosshair' : mode === 'box' ? 'cell' : ''
  }, [mode])

  /** Select the photos shown inside a box (main group thumbnails and group pins). */
  const boxSelect = (b: L.LatLngBounds, add: boolean): void => {
    const s = useStore.getState()
    const ids: number[] = []
    for (const [id, x] of markers.current) if (b.contains(x.m.getLatLng())) ids.push(id)
    for (const [id, x] of dots.current) if (!markers.current.has(id) && b.contains(x.m.getLatLng())) ids.push(id)
    const next = add ? [...new Set([...s.selected, ...ids])] : ids
    s.select(next)
    if (modeRef.current === 'box') setMode('pan')
    s.toast(`${ids.length} photo${ids.length === 1 ? '' : 's'} ${add ? 'added to the selection' : 'selected'}`)
  }

  const clickPhoto = (id: number, e: MouseEvent): void => {
    const s = useStore.getState()
    if (e.ctrlKey || e.metaKey) {
      const next = new Set(s.selected)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      s.select(next, id)
    } else if (e.shiftKey) s.select([...s.selected, id], id)
    else s.select([id], id)
  }

  // The main group as thumbnails (clustered when zoomed out).
  useEffect(() => {
    const m = map.current
    if (!m) return
    primaryLayer.current?.remove()
    markers.current.clear()
    const sel = useStore.getState().selected
    const size = thumbSize(m.getZoom())
    const cluster = (L as unknown as { markerClusterGroup: (o: object) => L.LayerGroup & { addLayers: (l: L.Layer[]) => void } }).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: (z: number) => (z >= 16 ? 30 : 60),
      disableClusteringAtZoom: 18,
      spiderfyOnMaxZoom: true,
      chunkedLoading: true,
      iconCreateFunction: (c: { getChildCount: () => number; getAllChildMarkers: () => (L.Marker & { photoId?: number })[] }) => {
        const kids = c.getAllChildMarkers()
        const p = byId.get(kids[0]?.photoId ?? -1)
        const url = p ? thumbUrl(p.id, p.thumbVer) : null
        const anySel = kids.some((k) => k.photoId !== undefined && useStore.getState().selected.has(k.photoId))
        const sz = Math.max(44, thumbSize(m.getZoom()))
        return L.divIcon({
          className: '',
          html: `<div class="mthumb cl${anySel ? ' sel' : ''}" style="width:${sz}px;height:${sz}px">${url ? `<img src="${url}" draggable="false">` : ''}<span class="mcount">${c.getChildCount()}</span></div>`,
          iconSize: [sz, sz],
          iconAnchor: [sz / 2, sz / 2]
        })
      }
    })
    const list: L.Marker[] = []
    for (const p of primaryPlaced) {
      const isSel = sel.has(p.id)
      const mk = L.marker([p.lat!, p.lon!], { icon: thumbIcon(p, size, isSel), title: `${p.title || 'Untitled'} · ${p.publicId ?? p.rawKey}`, riseOnHover: true }) as L.Marker & { photoId?: number }
      mk.photoId = p.id
      mk.on('click', (e: L.LeafletMouseEvent) => { if (modeRef.current !== 'place') clickPhoto(p.id, e.originalEvent) })
      markers.current.set(p.id, { m: mk, sel: isSel })
      list.push(mk)
    }
    cluster.addLayers(list)
    cluster.addTo(m)
    primaryLayer.current = cluster
    // Zoom to the main group when it changes (not when the selection changes).
    if (primaryKey.split(':')[0] + primaryPlaced.length !== lastPrimaryKey) {
      lastPrimaryKey = primaryKey.split(':')[0] + primaryPlaced.length
      if (primaryPlaced.length === 1) m.setView([primaryPlaced[0].lat!, primaryPlaced[0].lon!], Math.max(m.getZoom(), 14))
      else if (primaryPlaced.length > 1) m.fitBounds(L.latLngBounds(primaryPlaced.map((p) => [p.lat!, p.lon!] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 16 })
    }
  }, [primaryKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Resize thumbnails with the zoom.
  useEffect(() => {
    const size = thumbSize(zoom)
    for (const [id, x] of markers.current) {
      const p = byId.get(id)
      if (p) x.m.setIcon(thumbIcon(p, size, x.sel))
    }
    ;(primaryLayer.current as unknown as { refreshClusters?: () => void })?.refreshClusters?.()
  }, [zoom]) // eslint-disable-line react-hooks/exhaustive-deps

  // Other working groups as coloured pins, and optionally every placed photo as small dots.
  const otherKey = `${secondary.join(',')}|${mp.showAll}|${photos.length}|${groups.map((g) => `${g.code}:${g.ids.length}`).join(',')}|${primaryKey.length}`
  useEffect(() => {
    const g = otherLayer.current
    if (!g) return
    g.clearLayers()
    dots.current.clear()
    const sel = useStore.getState().selected
    const inPrimary = new Set(primaryPlaced.map((p) => p.id))
    const add = (p: PhotoRow, color: string, r: number): void => {
      if (inPrimary.has(p.id) || dots.current.has(p.id)) return
      const isSel = sel.has(p.id)
      const d = L.circleMarker([p.lat!, p.lon!], { renderer: renderer.current, radius: r, color: isSel ? '#ffffff' : 'rgba(0,0,0,.5)', weight: isSel ? 2 : 1, fillColor: color, fillOpacity: 0.95 })
      d.on('click', (e: L.LeafletMouseEvent) => { if (modeRef.current !== 'place') clickPhoto(p.id, e.originalEvent) })
      d.bindTooltip(`${p.title || 'Untitled'} · ${p.publicId ?? p.rawKey}`, { direction: 'top', offset: [0, -4] })
      dots.current.set(p.id, { m: d, color, r })
      g.addLayer(d)
    }
    for (const code of secondary) {
      const grp = groups.find((x) => x.code === code)
      if (!grp) continue
      for (const id of grp.ids) { const p = byId.get(id); if (p && placed(p)) add(p, groupColor(code), 6) }
    }
    if (mp.showAll) for (const p of photos) if (placed(p)) add(p, '#8a8f99', 3.5)
  }, [otherKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Series view: a thumbnail per Series part, and small markers for the other photos in the Library view.
  const seriesLayer = useRef<L.LayerGroup | null>(null)
  const othersLayer = useRef<L.LayerGroup | null>(null)
  const seriesMarkers = useRef<{ m: L.Marker; mark: SeriesMark; sel: boolean }[]>([])
  const pinMarkers = useRef(new Map<number, { m: L.Marker; sel: boolean }>())
  const seriesKey = seriesMarks.marks.map((x) => `${x.seriesId}.${x.part}:${x.rep.id}:${x.ids.length}:${x.lat}:${x.lon}`).join('|')
  useEffect(() => {
    const m = map.current
    if (!m) return
    seriesLayer.current?.remove()
    seriesMarkers.current = []
    if (!seriesMode) return
    const sel = useStore.getState().selected
    const size = thumbSize(m.getZoom())
    const cluster = (L as unknown as { markerClusterGroup: (o: object) => L.LayerGroup & { addLayers: (l: L.Layer[]) => void } }).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: (c: { getChildCount: () => number; getAllChildMarkers: () => (L.Marker & { mark?: SeriesMark })[] }) => {
        const kids = c.getAllChildMarkers()
        const first = kids[0]?.mark
        const url = first ? thumbUrl(first.rep.id, first.rep.thumbVer) : null
        const sz = Math.max(52, thumbSize(m.getZoom()) + 8)
        return L.divIcon({
          className: '',
          html: `<div class="mthumb ser cl" style="width:${sz}px;height:${sz}px">${url ? `<img src="${url}" draggable="false">` : ''}<span class="mser">${c.getChildCount()} Stories</span><span class="mcount">${kids.reduce((a, k) => a + (k.mark?.ids.length ?? 0), 0)}</span></div>`,
          iconSize: [sz, sz],
          iconAnchor: [sz / 2, sz / 2]
        })
      }
    })
    const list: L.Marker[] = []
    for (const mark of seriesMarks.marks) {
      const isSel = mark.ids.some((id) => sel.has(id))
      const mk = L.marker([mark.lat, mark.lon], { icon: seriesIcon(mark, size, isSel), riseOnHover: true }) as L.Marker & { mark?: SeriesMark }
      mk.mark = mark
      mk.bindTooltip(`<b>${mark.label}</b><br>${mark.title}${mark.parts > 1 ? `<br>${mark.partLabel ? esc(mark.partLabel) : 'Not in a Story'}` : ''}<br>${mark.ids.length} photo${mark.ids.length === 1 ? '' : 's'}`, { direction: 'top', offset: [0, -size / 2] })
      mk.on('click', (e: L.LeafletMouseEvent) => {
        if (modeRef.current === 'place') return
        const s = useStore.getState()
        if (e.originalEvent.ctrlKey || e.originalEvent.metaKey) s.select([...new Set([...s.selected, ...mark.ids])], mark.rep.id)
        else s.select(mark.ids, mark.rep.id)
        s.openInspector('collection')
        s.set({ seriesTarget: mark.seriesId })
      })
      list.push(mk)
      seriesMarkers.current.push({ m: mk, mark, sel: isSel })
    }
    cluster.addLayers(list)
    cluster.addTo(m)
    seriesLayer.current = cluster
    if (lastPrimaryKey !== 'series' + seriesFacet && seriesMarks.marks.length) {
      lastPrimaryKey = 'series' + seriesFacet
      m.fitBounds(L.latLngBounds(seriesMarks.marks.map((x) => [x.lat, x.lon] as L.LatLngTuple)), { padding: [50, 50], maxZoom: 14 })
    }
  }, [seriesMode, seriesKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const othersKey = others.map((p) => `${p.id}:${p.lat}:${p.lon}`).join('|')
  useEffect(() => {
    const m = map.current
    if (!m) return
    othersLayer.current?.remove()
    pinMarkers.current.clear()
    if (!others.length) return
    const sel = useStore.getState().selected
    const cluster = (L as unknown as { markerClusterGroup: (o: object) => L.LayerGroup & { addLayers: (l: L.Layer[]) => void } }).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 40,
      chunkedLoading: true,
      iconCreateFunction: (c: { getChildCount: () => number }) => pinIcon(c.getChildCount(), false)
    })
    const list: L.Marker[] = []
    for (const p of others) {
      const isSel = sel.has(p.id)
      const mk = L.marker([p.lat!, p.lon!], { icon: pinIcon(1, isSel), title: `${p.title || 'Untitled'} · ${p.publicId ?? p.rawKey}` })
      mk.on('click', (e: L.LeafletMouseEvent) => {
        if (modeRef.current === 'place') return
        clickPhoto(p.id, e.originalEvent)
        useStore.getState().openInspector('locate')
      })
      pinMarkers.current.set(p.id, { m: mk, sel: isSel })
      list.push(mk)
    }
    cluster.addLayers(list)
    cluster.addTo(m)
    othersLayer.current = cluster
  }, [othersKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the selection highlighted without rebuilding the map.
  useEffect(() => {
    const size = thumbSize(map.current?.getZoom() ?? zoom)
    let changed = false
    for (const [id, x] of markers.current) {
      const now = selected.has(id)
      if (now === x.sel) continue
      const p = byId.get(id)
      if (p) x.m.setIcon(thumbIcon(p, size, now))
      x.sel = now
      changed = true
    }
    if (changed) (primaryLayer.current as unknown as { refreshClusters?: () => void })?.refreshClusters?.()
    for (const x of seriesMarkers.current) {
      const now = x.mark.ids.some((id) => selected.has(id))
      if (now !== x.sel) { x.m.setIcon(seriesIcon(x.mark, size, now)); x.sel = now }
    }
    for (const [id, x] of pinMarkers.current) {
      const now = selected.has(id)
      if (now !== x.sel) { x.m.setIcon(pinIcon(1, now)); x.sel = now }
    }
    for (const [id, x] of dots.current) {
      const now = selected.has(id)
      x.m.setStyle({ color: now ? '#ffffff' : 'rgba(0,0,0,.5)', weight: now ? 2 : 1 })
      if (now) x.m.bringToFront()
    }
  }, [selected]) // eslint-disable-line react-hooks/exhaustive-deps

  const fitPrimary = (): void => {
    const m = map.current
    if (m && seriesMode && seriesMarks.marks.length) return void m.fitBounds(L.latLngBounds(seriesMarks.marks.map((x) => [x.lat, x.lon] as L.LatLngTuple)), { padding: [50, 50], maxZoom: 14 })
    if (!m || !primaryPlaced.length) return
    if (primaryPlaced.length === 1) m.setView([primaryPlaced[0].lat!, primaryPlaced[0].lon!], 15)
    else m.fitBounds(L.latLngBounds(primaryPlaced.map((p) => [p.lat!, p.lon!] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 16 })
  }
  const fitSelection = (): void => {
    const m = map.current
    const pts = [...selected].map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p && placed(p)).map((p) => [p.lat!, p.lon!] as L.LatLngTuple)
    if (!m || !pts.length) return
    if (pts.length === 1) m.setView(pts[0], Math.max(m.getZoom(), 15))
    else m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 17 })
  }
  const setMap = (p: Partial<typeof mp>): void => setUi({ map: { ...useStore.getState().ui.map, ...p } })
  const toggleSecondary = (code: string): void => setMap({ secondary: mp.secondary.includes(code) ? mp.secondary.filter((c) => c !== code) : [...mp.secondary, code] })
  const viewLabel = useMemo(() => {
    const s = useStore.getState()
    const src = s.source
    if (src.kind === 'all') return 'All photos'
    if (src.kind === 'group') return src.code
    if (src.kind === 'series') { const x = visible.ctx.series.get(src.id); return x ? `COL-${Number(x.publicId.replace(/\D/g, ''))}: ${x.shortName}` : 'Collection' }
    if (src.kind === 'set') return s.sets.find((x) => x.id === src.id)?.name ?? 'Set'
    if (src.kind === 'shoot') return visible.ctx.shoots.get(src.id)?.code ?? 'Shoot'
    return 'Library view'
  }, [visible.list, visible.ctx]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mapview">
      <div className="toolbar map-toolbar">
        <span className="lead">Main</span>
        <select className="select" value={mp.primary} onChange={(e) => setMap({ primary: e.target.value })} title="The main group is shown as thumbnails">
          <option value="view">Library view: {viewLabel} ({visible.list.length.toLocaleString()})</option>
          <option value="series">Collection (one thumbnail per Story)</option>
          {groups.map((g) => <option key={g.code} value={g.code}>{g.code}{g.name ? ` · ${g.name}` : ''} ({g.ids.length})</option>)}
        </select>
        {seriesMode && (
          <select className="select" value={seriesFacet} onChange={(e) => setMap({ seriesFacet: e.target.value })} title="Show only Collections whose Primary Facet is…">
            <option value="">All Facets</option>
            {visible.ctx.trees.filter((t) => t.kind === 'facet').map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select>
        )}
        <span className="lead" style={{ marginLeft: 6 }}>Also show</span>
        <div className="gchips">
          {seriesMode && (
            <button className={'gchip' + (showOthers ? ' on' : '')} title="Photos in the Library view that are not in the Collection shown, as small markers" onClick={() => setMap({ showOthers: !showOthers })}>
              <span className="gdot" style={{ background: 'var(--accent)' }} />Other photos in view ({others.length || (showOthers ? 0 : '…')})
            </button>
          )}
          {groups.filter((g) => g.code !== mp.primary).map((g) => (
            <button key={g.code} className={'gchip' + (mp.secondary.includes(g.code) ? ' on' : '')} title={`Show ${g.code} as coloured pins`} onClick={() => toggleSecondary(g.code)}>
              <span className="gtri" style={{ color: groupColor(g.code) }} />{g.code}
            </button>
          ))}
          <button className={'gchip' + (mp.showAll ? ' on' : '')} title="Show every placed photo in the library as small grey dots" onClick={() => setMap({ showAll: !mp.showAll })}>
            <span className="gdot" style={{ background: '#8a8f99' }} />All photos
          </button>
        </div>
        <span className="grow" />
        <div className="seg">
          <button className={mode === 'pan' ? 'on' : ''} title="Move the map; click thumbnails to select (Ctrl adds)" onClick={() => setMode('pan')}><Icon name="map" size={14} /></button>
          <button className={mode === 'box' ? 'on' : ''} title="Draw a box to select (or hold Shift and drag at any time; Ctrl adds)" onClick={() => setMode(mode === 'box' ? 'pan' : 'box')}><Icon name="lasso" size={14} /></button>
          <button className={mode === 'place' ? 'on' : ''} title="Place the selected photos: click the map where they were taken" onClick={() => setMode(mode === 'place' ? 'pan' : 'place')}><Icon name="crosshair" size={14} /></button>
        </div>
        <button className="iconbtn" title="Zoom to the main group" onClick={fitPrimary}><Icon name="fit" /></button>
        <button className="iconbtn" title="Zoom to the selection" disabled={!selected.size} onClick={fitSelection}><Icon name="check" /></button>
      </div>
      <div className="mapview-map">
        <div ref={el} style={{ position: 'absolute', inset: 0 }} />
        <MapSearch getMap={() => map.current} />
        <div className="map-layers seg">
          <button className={mapLayer === 'street' ? 'on' : ''} onClick={() => setUi({ mapLayer: 'street' })}>Map</button>
          <button className={mapLayer === 'satellite' ? 'on' : ''} onClick={() => setUi({ mapLayer: 'satellite' })}>Satellite</button>
        </div>
        {mode === 'place' && <div className="map-hint">Click the map to place {selected.size ? `the ${selected.size} selected photo${selected.size === 1 ? '' : 's'}` : 'the selection (select photos first)'} · Esc to cancel</div>}
        {mode === 'box' && <div className="map-hint">Drag a box around the photos to select them · Ctrl adds</div>}
        {seriesMode && seriesMarks.unplaced > 0 && (
          <div className="map-unplaced">{seriesMarks.unplaced} {seriesMarks.unplaced === 1 ? 'Story has' : 'Stories have'} no position (no placed photo and no anchor)</div>
        )}
        {unplaced > 0 && (
          <div className="map-unplaced">
            {unplaced.toLocaleString()} of the main group {unplaced === 1 ? 'has' : 'have'} no position
            <button className="linkbtn" onClick={() => useStore.getState().select(primary.filter((p) => !placed(p)).map((p) => p.id))}>Select them</button>
          </div>
        )}
        {!online && <div className="offline"><div><Icon name="offline" size={22} /><div style={{ marginTop: 6 }}>No internet connection, so map tiles can't load.</div></div></div>}
      </div>
      <SelectionStrip onEsc={() => setMode('pan')} />
    </div>
  )
}

/** The selected photos along the bottom of the map. Drag them onto a Series, Set or group in the navigator. */
function SelectionStrip({ onEsc }: { onEsc: () => void }) {
  const selected = useStore((s) => s.selected)
  const byId = useStore((s) => s.byId)
  const list = useMemo(() => [...selected].slice(0, 400).map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p), [selected, byId])
  const ctx = useCtx()
  const shared = useTileShared()
  const profile = useStore((s) => s.ui.tiles.map)
  const tileW = Math.max(80, Math.min(140, (TILE_SIZES[profile.size] ?? 142) * 0.7))
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onEsc()
      const t = e.target as HTMLElement
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable
      // 0.9: Ctrl+V places the selected photos at a position copied from Google Maps (Overhaul 2 §8.1).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v' && !typing && useStore.getState().selected.size) { e.preventDefault(); void cmd.pastePosition([...useStore.getState().selected]) }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onEsc])
  return (
    <div className="selstrip">
      <div className="selstrip-head">
        <b>{selected.size ? `${selected.size.toLocaleString()} selected` : 'Nothing selected'}</b>
        <span className="muted">{selected.size ? 'Drag these onto a Collection, Set or group in the navigator' : 'Click thumbnails on the map, or Shift+drag a box'}</span>
        <span className="grow" />
        <button className="btn small ghost" disabled={!selected.size} onClick={() => cmd.newGroup()} title="New working group (Ctrl+T)"><Icon name="group" size={13} />New group</button>
        <button className="btn small ghost" disabled={!selected.size} onClick={() => cmd.newSeries()} title="New Collection (Ctrl+Shift+N)"><Icon name="series" size={13} />New Collection</button>
        <button className="btn small ghost" disabled={!selected.size} onClick={() => useStore.getState().select([])}>Clear</button>
      </div>
      <div className="selstrip-row" draggable={selected.size > 0}
        onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, JSON.stringify([...useStore.getState().selected])); e.dataTransfer.effectAllowed = 'copy' }}>
        {list.map((p) => (
          <PhotoTile key={p.id} p={p} w={tileW} h={tileHeight(tileW, profile)} place="map" ctx={ctx} extras={shared.extras(p)} className={placed(p) ? undefined : 'nopos'}
            onMouseDown={(e) => { if (e.ctrlKey || e.metaKey) { const s = useStore.getState(); const n = new Set(s.selected); n.delete(p.id); s.select(n) } else useStore.getState().set({ focusId: p.id }) }} />
        ))}
        {selected.size > list.length && <div className="muted" style={{ alignSelf: 'center', padding: '0 10px' }}>+{(selected.size - list.length).toLocaleString()} more</div>}
      </div>
    </div>
  )
}
