// Search on the map (0.9, Overhaul 2 §8.2): your own Location entries and Place keywords first, then Collections and
// Stories that have positions, then places on the open map (Nominatim, only when Enter is pressed, cached).
// Picking a result centres the map and drops a temporary pin with: Place selection here · Make a Location entry here · Close.
import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { act, call } from '../api'
import { useStore } from '../store'
import { useCtx, pathLabel } from '../logic'
import { Icon } from './Icon'
import { prompt } from './ui'
import { round } from './MapPanel'
import { pastePosition } from '../commands'

interface Hit { name: string; sub: string; lat: number; lon: number; kind: 'own' | 'collection' | 'osm' }

export function MapSearch({ getMap }: { getMap: () => L.Map | null }) {
  const ctx = useCtx()
  const series = useStore((s) => s.series)
  const byId = useStore((s) => s.byId)
  const [q, setQ] = useState('')
  const [osm, setOsm] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState<Hit | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const own = useMemo((): Hit[] => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const out: Hit[] = []
    const places = new Set(ctx.trees.filter((x) => x.key === 'location' || x.key === 'place').map((x) => x.id))
    for (const n of ctx.nodeById.values()) {
      if (!places.has(n.treeId) || n.lat === null || n.lon === null || n.retired) continue
      if (n.label.toLowerCase().includes(t) || n.aliases.some((a) => a.toLowerCase().includes(t))) out.push({ name: n.label, sub: pathLabel(n.id, ctx.nodeById), lat: n.lat, lon: n.lon, kind: 'own' })
    }
    for (const s of series) {
      const centre = (ids: number[]): { lat: number; lon: number } | null => {
        const ps = ids.map((id) => byId.get(id)).filter((p) => p && p.lat !== null) as { lat: number; lon: number }[]
        return ps.length ? { lat: ps.reduce((a, p) => a + p.lat, 0) / ps.length, lon: ps.reduce((a, p) => a + p.lon, 0) / ps.length } : null
      }
      if (s.title.toLowerCase().includes(t) || s.shortName.toLowerCase().includes(t)) {
        const c = s.anchorLat !== null && s.anchorLon !== null ? { lat: s.anchorLat, lon: s.anchorLon } : centre(s.members)
        if (c) out.push({ name: s.title, sub: 'Collection', ...c, kind: 'collection' })
      }
      for (const p of s.parts) if (p.name.toLowerCase().includes(t)) { const c = centre(p.members); if (c) out.push({ name: p.name, sub: `Story in ${s.title}`, ...c, kind: 'collection' }) }
    }
    return out.slice(0, 12)
  }, [q, ctx, series, byId])
  useEffect(() => setOsm(null), [q])
  useEffect(() => () => { marker.current?.remove() }, [])
  const search = async (): Promise<void> => {
    const pos = q.trim()
    if (!pos) return
    setBusy(true)
    try { setOsm((await call<Omit<Hit, 'sub' | 'kind'>[]>('searchPlaces', pos)).map((x) => ({ ...x, sub: 'OpenStreetMap', kind: 'osm' }))) } catch (e) { useStore.getState().toast((e as Error).message, 'warn') }
    setBusy(false)
  }
  const pick = (h: Hit): void => {
    const m = getMap()
    if (!m) return
    m.setView([h.lat, h.lon], Math.max(m.getZoom(), 15))
    marker.current?.remove()
    marker.current = L.marker([h.lat, h.lon], { icon: L.divIcon({ className: '', html: '<div class="search-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 18] }) }).addTo(m)
    setPin(h)
    setOpen(false)
  }
  const close = (): void => { marker.current?.remove(); marker.current = null; setPin(null) }
  const placeHere = (): void => {
    if (!pin) return
    const ids = [...useStore.getState().selected]
    if (!ids.length) return void useStore.getState().toast('Select photos first', 'warn')
    void pastePosition(ids, `${round(pin.lat)}, ${round(pin.lon)}`)
  }
  const makeEntry = async (): Promise<void> => {
    if (!pin) return
    const loc = ctx.hByKey.get('location')
    if (!loc) return
    const name = await prompt('New Location entry here', pin.name.split(',')[0], `At ${round(pin.lat)}, ${round(pin.lon)}. It goes at the top of the Location tree; move it in Hierarchies.`, 'Make entry')
    if (!name?.trim()) return
    const r = await act('createNode', loc.id, null, name.trim())
    if (typeof r?.data === 'number') await act('updateNode', r.data, { lat: round(pin.lat), lon: round(pin.lon) })
  }
  const list = [...own, ...(osm ?? [])]
  return (
    <div className="map-search" onKeyDown={(e) => e.stopPropagation()}>
      <div className="search">
        <Icon name="search" size={14} />
        <input className="field" placeholder="Search places (Enter: also OpenStreetMap)" value={q}
          onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onKeyDown={(e) => { if (e.key === 'Enter') void search(); if (e.key === 'Escape') setOpen(false) }} />
      </div>
      {open && q.trim().length > 1 && (
        <div className="ms-list">
          {list.map((h, i) => (
            <button key={i} className="ms-row" onClick={() => pick(h)}>
              <Icon name={h.kind === 'own' ? 'pin' : h.kind === 'collection' ? 'series' : 'globe'} size={13} />
              <span className="ms-t"><b>{h.name}</b><span className="muted">{h.sub}</span></span>
            </button>
          ))}
          {!list.length && !busy && <div className="muted ms-none">Nothing of yours matches. Press Enter to search OpenStreetMap.</div>}
          {busy && <div className="muted ms-none">Searching OpenStreetMap…</div>}
          {osm && !osm.length && <div className="muted ms-none">OpenStreetMap found nothing.</div>}
        </div>
      )}
      {pin && (
        <div className="ms-pin">
          <div className="ms-pin-t"><b>{pin.name.split(',')[0]}</b><span className="muted mono">{round(pin.lat)}, {round(pin.lon)}</span></div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn small" onClick={placeHere}><Icon name="crosshair" size={12} />Place selection here</button>
            <button className="btn small ghost" onClick={() => void makeEntry()}><Icon name="pin" size={12} />Make a Location entry here</button>
            <button className="btn small ghost" onClick={close}>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}
