// One thumbnail tile for every place (0.9, Overhaul 2 §2, Interface principle 5): the Library grid, the Collections
// module, the single-view strip and the Map strip all draw this, each with its own display profile.
import { memo, useMemo, useState } from 'react'
import type { PhotoRow } from '@shared/types'
import { act, thumbUrl } from '../api'
import { useStore, colorOf } from '../store'
import type { Ctx } from '../logic'
import { tileModel, hoverLines, willPublishIds, rolesIn, type Bit, type TileExtras } from '../tilemodel'
export { rolesIn }
import type { Place, Profile } from '../tiles'
import { Icon, facetColor } from './Icon'
import { openMenu, Stars } from './ui'

/** Pixel widths for the seven sizes. */
export const TILE_SIZES = [118, 142, 170, 205, 250, 310, 390]

/** How many footer rows a profile needs (0–4). */
export function metaRows(pr: Profile): number {
  const right = pr.items.some((k) => k === 'rating' || k === 'keywords' || k === 'sets' || k === 'statusDot')
  return Math.min(4, Math.max(pr.footer.length, right ? 1 : 0))
}

/** Tile height for a width: the image area plus the footer rows. */
export function tileHeight(w: number, pr: Profile): number {
  const rows = metaRows(pr)
  return Math.round(w * 0.78) + (rows ? 8 + rows * 16 : 0)
}

/** What all tiles share: groups, Sets, "will publish" and the buffer, worked out once per render of a view. */
export function useTileShared(): { extras: (p: PhotoRow) => TileExtras } {
  const groups = useStore((s) => s.groups)
  const sets = useStore((s) => s.sets)
  const series = useStore((s) => s.series)
  const byId = useStore((s) => s.byId)
  const buffer = useStore((s) => s.buffer)
  const source = useStore((s) => s.source)
  return useMemo(() => {
    const gById = new Map(groups.map((g) => [g.id, g]))
    const sById = new Map(sets.map((x) => [x.id, x]))
    const will = willPublishIds(series, byId)
    const buf = new Set(buffer.flatMap((e) => e.ids))
    return {
      extras: (p: PhotoRow): TileExtras => ({
        groups: p.groups.map((id) => gById.get(id)).filter((g): g is NonNullable<typeof g> => !!g).map((g) => ({ code: g.code, name: g.name, color: colorOf(g) })),
        sets: p.sets.map((id) => sById.get(id)).filter((x): x is NonNullable<typeof x> => !!x).map((x) => ({ id: x.id, name: x.name })),
        activeSet: source.kind === 'set' && p.sets.includes(source.id),
        willPublish: will.has(p.id),
        inBuffer: buf.has(p.id)
      })
    }
  }, [groups, sets, series, byId, buffer, source])
}

function BitView({ b }: { b: Bit }) {
  if (b.cls === 'fdots') return <span className="badge fdots" title={b.title}>{(b.colors ?? []).map((k) => <i key={k} style={{ background: facetColor(k) ?? 'var(--text3)' }} />)}</span>
  if (b.cls === 'gtris') return <span className="gtris" title={b.title}>{(b.colors ?? []).slice(0, 4).map((c, i) => <i key={i} style={{ borderTopColor: c }} />)}{(b.n ?? 0) > 4 && <b>+{(b.n ?? 0) - 4}</b>}</span>
  const icon = b.icon ? <Icon name={b.icon} size={11} fill={b.fill} stroke={b.fill && b.icon !== 'globe' ? 0 : 1.6} dash={b.cls === 'dash'} /> : null
  const glyph = b.icon === 'globe' ? <span className="globe-wrap">{icon}{b.dot && <span className="globe-dot" />}</span> : icon
  const zoneCls = b.cls.endsWith('-mark') ? b.cls : 'badge ' + b.cls
  return <span className={zoneCls} title={b.title}>{glyph}{b.text && (b.icon ? <span>{b.text}</span> : b.cls === 'code' ? <span className="mono">{b.text}</span> : b.text)}</span>
}

export interface TileProps {
  p: PhotoRow
  w: number
  h: number
  place: Place
  ctx: Ctx
  extras: TileExtras
  className?: string
  onMouseDown?: (e: React.MouseEvent) => void
  onDoubleClick?: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  dnd?: Pick<React.HTMLAttributes<HTMLDivElement>, 'draggable' | 'onDragStart' | 'onDragOver' | 'onDragLeave' | 'onDrop' | 'onDragEnd'>
  /** 0.10: the writer's pin for the Story this tile is shown in (Collections module, Story sections only). */
  pin?: { on: boolean; note: string; toggle: () => void }
}

/** The tile. Selection and focus come from the store, so a change redraws only the tiles it touches. */
export const PhotoTile = memo(function PhotoTile({ p, w, h, place, ctx, extras, className, onMouseDown, onDoubleClick, onContextMenu, dnd, pin }: TileProps) {
  const selected = useStore((s) => s.selected.has(p.id))
  const focus = useStore((s) => s.focusId === p.id)
  const profile = useStore((s) => s.ui.tiles[place])
  const [loaded, setLoaded] = useState(false)
  const [tip, setTip] = useState<string | undefined>(undefined)
  const url = thumbUrl(p.id, p.thumbVer)
  const m = tileModel(p, profile, ctx, extras)
  const rows = metaRows(profile)
  const stars = m.indicators.find((b) => b.key === 'rating')
  const ind = m.indicators.filter((b) => b.key !== 'rating')
  const openKeywords = (e: React.MouseEvent): void => {
    e.stopPropagation()
    const s = useStore.getState()
    if (!s.selected.has(p.id)) s.select([p.id], p.id)
    s.openInspector('keywords', 'keywords')
  }
  const indicators = ind.length > 0 && (
    <div className="indic" onMouseDown={(e) => e.stopPropagation()}>
      {ind.map((b) =>
        b.key === 'keywords' ? <button key={b.key} className={b.cls} title={b.title} onClick={openKeywords}>{b.text}</button>
          : b.key === 'sets' ? (
            <button key={b.key} className={b.cls} title={b.title}
              onClick={(e) => { e.stopPropagation(); openMenu(e, [{ head: 'Show a Set' }, ...(extras.sets ?? []).map((x) => ({ label: x.name, onClick: () => useStore.getState().setSource({ kind: 'set', id: x.id }) }))]) }}>
              <Icon name="set" size={10} />{b.text}
            </button>
          ) : <span key={b.key} className={b.cls} title={b.title} />
      )}
    </div>
  )
  const starsEl = stars && (
    <div className={'stars' + (p.rating ? ' has' : '')} onMouseDown={(e) => e.stopPropagation()}>
      <Stars value={p.rating} size={11} onChange={(n) => {
        const s = useStore.getState()
        const ids = s.selected.has(p.id) ? [...s.selected] : [p.id]
        void act('editFields', ids, [{ field: 'rating', value: n }], `Rating ${n}`)
      }} />
    </div>
  )
  const f = m.footer
  return (
    <div className={'tile' + (selected ? ' sel' : '') + (focus ? ' focus' : '') + (className ? ' ' + className : '')} style={{ width: w, height: h }}
      {...dnd}
      title={tip}
      onMouseEnter={profile.hover ? () => setTip(hoverLines(p, profile, ctx, extras).map(([k, v]) => `${k}: ${v}`).join('\n') || undefined) : undefined}
      onMouseDown={onMouseDown} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu}>
      <div className="tile-in">
        <div className="img">
          {url ? <img src={url} className={loaded ? 'ok' : ''} onLoad={() => setLoaded(true)} draggable={false} alt="" /> : <div className="ph" />}
          {m.icons.length > 0 && <div className="badges">{m.icons.map((b) => <BitView key={b.key} b={b} />)}</div>}
          {m.ring && <span className="missing-ring" title={m.ring.title} />}
          {m.corner.length > 0 && <div className="tcorner">{m.corner.map((b) => <BitView key={b.key} b={b} />)}</div>}
          {m.roles.length > 0 && <div className="troles">{m.roles.map((b, i) => <BitView key={b.key + i} b={b} />)}</div>}
          {pin && (
            <button className={'tpin' + (pin.on ? ' on' : '')} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); pin.toggle() }}
              title={pin.on ? `Pinned for the writer${pin.note ? `: ${pin.note}` : ''} (click to unpin). Never published.` : 'Pin for the writer: "this photo shows the Story best" (never published)'}>
              <Icon name="pushpin" size={12} fill={pin.on} />
            </button>
          )}
        </div>
        {rows > 0 && (
          <div className="meta">
            <div className="row1">
              {f[0] ? <div className={f[0].cls}>{f[0].text}</div> : <div />}
              {starsEl}
              {(f.length <= 1 || !starsEl) && indicators}
            </div>
            {f.length > 1 && (
              <div className="row1">
                <div className={f[1].cls}>{f[1].text}</div>
                {starsEl && indicators}
              </div>
            )}
            {f.slice(2, 4).map((l) => <div key={l.key} className={l.cls}>{l.text}</div>)}
          </div>
        )}
      </div>
    </div>
  )
})
