import { useEffect, useMemo, useState } from 'react'
import { call, thumbUrl } from '../api'
import { Inspector } from './Inspector'
import { useStore, EMPTY_FILTERS } from '../store'
import { Icon } from './Icon'

interface Reg {
  codes: { code: string; name: string; archived: boolean; issued: number }[]
  ids: { publicId: string; shootCode: string; number: number; rawKey: string; state: string; issuedAt: string; publishedName: string | null }[]
}

function csv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map((v) => {
    const s = v === null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }).join(',')).join('\r\n')
}

function download(name: string, text: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

type Kind = 'photos' | 'shoots' | 'collections'
type Rec = { kind: Kind; key: string }

/** The Registry (0.9, spec §8.1): kinds of ID on the left, the table in the middle, an ID record Inspector on the right. */
export function Registry() {
  const [reg, setReg] = useState<Reg | null>(null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('photos')
  const [rec, setRec] = useState<Rec | null>(null)
  const [sort, setSort] = useState<{ k: string; d: 1 | -1 }>({ k: 'publicId', d: 1 })
  const rev = useStore((s) => s.shoots)
  const photos = useStore((s) => s.photos)
  const seriesList = useStore((s) => s.series)
  const inspW = useStore((s) => s.ui.inspWidth)
  const [sreg, setSreg] = useState<{ publicId: string; title: string; state: string; issuedAt: string; titles: string[]; aliases: string[] }[]>([])
  useEffect(() => { void call<Reg>('registry').then(setReg) }, [rev, photos])
  useEffect(() => { void call<typeof sreg>('seriesRegistry').then(setSreg) }, [seriesList])
  const query = q.trim().toLowerCase()
  const ids = useMemo(() => {
    if (!reg) return []
    const list = reg.ids.filter((r) => !query || [r.publicId, r.rawKey, r.publishedName ?? ''].some((s) => s.toLowerCase().includes(query)))
    const key = sort.k as keyof Reg['ids'][number]
    return list.sort((a, b) => String(a[key] ?? '').localeCompare(String(b[key] ?? '')) * sort.d)
  }, [reg, query, sort])
  const codes = useMemo(() => (reg?.codes ?? []).filter((c) => !query || c.code.toLowerCase().includes(query) || c.name.toLowerCase().includes(query)), [reg, query])
  const cols = sreg.filter((r) => !query || [r.publicId, r.title, ...r.titles, ...r.aliases].some((x) => x.toLowerCase().includes(query)))
  if (!reg) return null
  const th = (k: string, l: string) => <th onClick={() => setSort({ k, d: sort.k === k ? (sort.d === 1 ? -1 : 1) : 1 })}>{l}{sort.k === k ? (sort.d === 1 ? ' ↑' : ' ↓') : ''}</th>
  const byPub = new Map(photos.map((p) => [p.publicId, p]))
  const kinds: [Kind, string, number][] = [['photos', 'Photo IDs', reg.ids.length], ['shoots', 'Shoot codes', reg.codes.length], ['collections', 'Collection IDs', sreg.length]]
  const exportCsv = (): void => {
    if (kind === 'photos') download('facets-photo-ids.csv', csv([['Photo ID', 'Shoot code', 'Number', 'Raw key', 'Published name', 'State', 'Issued'], ...reg.ids.map((r) => [r.publicId, r.shootCode, r.number, r.rawKey, r.publishedName, r.state, r.issuedAt])]))
    else if (kind === 'collections') download('facets-collection-ids.csv', csv([['Collection ID', 'Title', 'State', 'Issued', 'Earlier titles', 'Aliases'], ...sreg.map((r) => [r.publicId, r.title, r.state, r.issuedAt, r.titles.join(' | '), r.aliases.join(' | ')])]))
    else download('facets-shoot-codes.csv', csv([['Code', 'Shoot', 'Archived', 'IDs issued'], ...reg.codes.map((c) => [c.code, c.name, c.archived ? 'yes' : '', c.issued])]))
  }
  const row = (k: Kind, key: string): { className: string; onClick: () => void } => ({ className: rec?.kind === k && rec.key === key ? 'on' : '', onClick: () => setRec({ kind: k, key }) })
  const record = (): React.ReactNode => {
    if (!rec) return <div className="muted">Click a row to see its record.</div>
    if (rec.kind === 'photos') {
      const r = reg.ids.find((x) => x.publicId === rec.key)
      if (!r) return null
      const p = byPub.get(r.publicId)
      const u = p ? thumbUrl(p.id, p.thumbVer) : null
      return (
        <>
          {u && <img className="rec-img" src={u} alt="" />}
          <div className="kv">
            <div>Photo ID</div><div className="mono">{r.publicId}</div>
            <div>Shoot code</div><div className="mono">{r.shootCode} · number {r.number}</div>
            <div>Raw key</div><div className="mono">{r.rawKey}</div>
            <div>Published name</div><div className="mono">{r.publishedName ?? '—'}</div>
            <div>State</div><div>{r.state}</div>
            <div>Issued</div><div>{new Date(r.issuedAt).toLocaleString()}</div>
            <div>Title</div><div>{p?.title || '—'}</div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>A Photo ID is permanent: it never changes and is never reused, even when the photo is retired.</div>
          {p && <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => { const s = useStore.getState(); s.setSource({ kind: 'all' }); s.set({ filters: { ...EMPTY_FILTERS, text: r.publicId } }); s.select([p.id], p.id) }}><Icon name="image" size={13} />Show in the Library</button>}
        </>
      )
    }
    if (rec.kind === 'shoots') {
      const c = reg.codes.find((x) => x.code === rec.key)
      if (!c) return null
      const sh = rev.find((x) => x.code === c.code)
      return (
        <>
          <div className="kv"><div>Code</div><div className="mono">{c.code}</div><div>Shoot</div><div>{c.name}</div><div>State</div><div>{c.archived ? 'archived' : 'in use'}</div><div>Photo IDs issued</div><div>{c.issued}</div></div>
          <div className="muted" style={{ fontSize: 12 }}>Every Photo ID in a Shoot starts with its Shoot code, which never changes.</div>
          {sh && <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => useStore.getState().setSource({ kind: 'shoot', id: sh.id })}><Icon name="image" size={13} />Show its photos</button>}
        </>
      )
    }
    const r = sreg.find((x) => x.publicId === rec.key)
    if (!r) return null
    const x = seriesList.find((y) => y.publicId === r.publicId)
    return (
      <>
        <div className="kv"><div>Collection ID</div><div className="mono">{r.publicId}</div><div>Title</div><div>{r.title}</div><div>State</div><div>{r.state}</div><div>Issued</div><div>{new Date(r.issuedAt).toLocaleString()}</div>
          <div>Earlier titles</div><div>{r.titles.join('; ') || '—'}</div><div>Aliases</div><div>{r.aliases.join(', ') || '—'}</div></div>
        {x && <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => useStore.getState().set({ workspace: 'series', seriesTarget: x.id, partFocus: null })}><Icon name="series" size={13} />Open in Collections</button>}
      </>
    )
  }
  return (
    <div className="main">
      <div className="panel nav reg-kinds" style={{ width: 230 }}>
        <div className="sm-bar"><b>Registry</b></div>
        {kinds.map(([k, l, n]) => <button key={k} className={'reg-kind' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setRec(null) }}>{l}<span className="n">{n}</span></button>)}
        <div className="muted" style={{ fontSize: 11.5, padding: '10px 12px' }}>Permanent IDs. They never change and are never reused.</div>
      </div>
      <div className="center panel reg-main">
        <div className="sm-bar">
          <b>{kinds.find((x) => x[0] === kind)![1]}</b>
          {kind === 'photos' && <span className="muted">{reg.ids.length} issued · {reg.ids.filter((r) => r.state === 'retired').length} retired</span>}
          <span className="grow" />
          <div className="search" style={{ width: 280, maxWidth: 'none' }}><Icon name="search" size={15} /><input className="field" placeholder="Find" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <button className="btn small" onClick={exportCsv}><Icon name="save" size={13} />CSV</button>
        </div>
        <div className="reg">
          {kind === 'photos' && <table>
            <thead><tr>{th('publicId', 'Photo ID')}{th('rawKey', 'Raw key')}{th('publishedName', 'Published name')}{th('state', 'State')}{th('issuedAt', 'Issued')}</tr></thead>
            <tbody>{ids.slice(0, 3000).map((r) => (
              <tr key={r.publicId} {...row('photos', r.publicId)}>
                <td className={'mono' + (r.state === 'retired' ? ' retired' : '')}>{r.publicId}</td><td className="mono">{r.rawKey}</td><td className="mono">{r.publishedName ?? '—'}</td>
                <td><span className={'tag ' + (r.state === 'active' ? 'ok' : 'warn')}>{r.state}</span></td><td>{new Date(r.issuedAt).toLocaleDateString()}</td>
              </tr>))}</tbody>
          </table>}
          {kind === 'shoots' && <table>
            <thead><tr><th>Code</th><th>Shoot</th><th style={{ textAlign: 'right' }}>IDs</th></tr></thead>
            <tbody>{codes.map((c) => <tr key={c.code} {...row('shoots', c.code)}><td className="mono" style={{ color: 'var(--accent)' }}>{c.code}</td><td>{c.name}{c.archived && <span className="tag" style={{ marginLeft: 6 }}>archived</span>}</td><td style={{ textAlign: 'right' }}>{c.issued}</td></tr>)}</tbody>
          </table>}
          {kind === 'collections' && <table>
            <thead><tr><th>Collection ID</th><th>Title</th><th>State</th></tr></thead>
            <tbody>{cols.map((r) => <tr key={r.publicId} {...row('collections', r.publicId)}><td className={'mono' + (r.state === 'retired' ? ' retired' : '')} style={{ color: 'var(--blue)' }}>{r.publicId}</td><td>{r.title}{r.titles.length > 0 && <span className="muted"> · was {r.titles[r.titles.length - 1]}</span>}</td><td><span className={'tag ' + (r.state === 'active' ? 'ok' : 'warn')}>{r.state}</span></td></tr>)}</tbody>
          </table>}
          {kind === 'photos' && !ids.length && <div className="empty">{reg.ids.length ? 'Nothing matches.' : 'No IDs issued yet. Put photos in a Shoot and use Assign names.'}</div>}
          {kind === 'shoots' && !codes.length && <div className="empty">No Shoot codes yet.</div>}
          {kind === 'collections' && !cols.length && <div className="empty">No Collections yet.</div>}
        </div>
      </div>
      <div className="panel insp" style={{ width: Math.min(inspW, 480) }}>
        <Inspector custom={{ idRecord: <div className="col" style={{ gap: 10 }}>{record()}</div> }} />
      </div>
    </div>
  )
}
