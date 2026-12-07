import { useEffect, useState } from 'react'
import { call } from '../api'
import { PublishStrip } from './Publish'
import { useStore } from '../store'
import * as cmd from '../commands'
import { create } from 'zustand'

export const useShown = create<{ n: number }>(() => ({ n: 0 }))

export function StatusBar() {
  const total = useStore((s) => s.photos.length)
  const selected = useStore((s) => s.selected.size)
  const p = useStore((s) => s.progress)
  const workspace = useStore((s) => s.workspace)
  const open = useStore((s) => s.openDialog)
  const library = useStore((s) => s.library)
  return (
    <div className="statusbar">
      {workspace === 'library' ? <Shown /> : <span>{total.toLocaleString()} photos</span>}
      {selected > 0 && <span className="sel-count">{selected.toLocaleString()} selected<button className="sel-x" title="Select none (Ctrl+D)" onClick={() => useStore.getState().select([])}>×</button></span>}
      <TakeOutBar />
      <span className="grow" />
      <AnswerReady />
      <PublishStrip />
      {p.importTotal > 0 && (
        <span className="task">Importing {p.importDone}/{p.importTotal}<span className="bar"><i style={{ width: `${(100 * p.importDone) / p.importTotal}%` }} /></span></span>
      )}
      {p.thumbTotal > 0 && (
        <span className="task">
          {p.thumbPaused ? 'Thumbnails paused' : 'Making thumbnails'} {p.thumbDone}/{p.thumbTotal}
          <span className="bar"><i style={{ width: `${(100 * p.thumbDone) / Math.max(1, p.thumbTotal)}%` }} /></span>
          <button className="linkbtn" onClick={() => void call('pauseThumbs', !p.thumbPaused)}>{p.thumbPaused ? 'Resume' : 'Pause'}</button>
        </span>
      )}
      <span title={library?.path} style={{ color: 'var(--text4)' }}>Library: {library?.name}</span>
      <button className="linkbtn" onClick={() => open('shortcuts')}>Shortcuts ?</button>
    </div>
  )
}

/** After photos went from a Working group into a Series: "Take these n photos out of the group" (offered once). */
function TakeOutBar() {
  const offer = useStore((s) => s.takeOutOffer)
  const groups = useStore((s) => s.groups)
  if (!offer) return null
  const g = groups.find((x) => x.code === offer.code)
  const n = g ? offer.ids.filter((id) => g.ids.includes(id)).length : 0
  if (!g || !n) return null
  const close = (): void => useStore.getState().set({ takeOutOffer: null })
  return (
    <span className="takeout">
      Added to the Collection.
      <button className="linkbtn" onClick={async () => { close(); await cmd.removeFromGroup(g.code, offer.ids) }}>Take these {n} photo{n === 1 ? '' : 's'} out of {g.code}</button>
      <button className="sel-x" title="No thanks" onClick={close}>×</button>
    </span>
  )
}

function Shown() {
  const n = useShown((s) => s.n)
  const total = useStore((s) => s.photos.length)
  const source = useStore((s) => s.source)
  const sets = useStore((s) => s.sets)
  const shoots = useStore((s) => s.shoots)
  const series = useStore((s) => s.series)
  let scope = 'All library'
  if (source.kind === 'set') scope = `Set: ${sets.find((x) => x.id === source.id)?.name ?? ''}`
  else if (source.kind === 'shoot') { const sh = shoots.find((x) => x.id === source.id); scope = `Shoot: ${sh ? `${sh.code} · ${sh.name}` : ''}` }
  else if (source.kind === 'node') scope = 'Keyword'
  else if (source.kind === 'noShoot') scope = 'Not in a Shoot'
  else if (source.kind === 'locUnknown') scope = 'Location unknown'
  else if (source.kind === 'pending') scope = 'Pending review'
  else if (source.kind === 'series') scope = `Collection: ${series.find((x) => x.id === source.id)?.title ?? ''}`
  else if (source.kind === 'selection') scope = 'Selection'
  else if (source.kind === 'group') { const g = useStore.getState().groups.find((x) => x.code === source.code); scope = `Working group: ${g ? `${g.code}${g.name && g.name !== g.code ? ` · ${g.name}` : ''}` : source.code}` }
  return (
    <span>
      <b style={{ color: 'var(--text2)', fontWeight: 500 }}>{scope}</b> · {n === total ? `${total.toLocaleString()} photos` : `${n.toLocaleString()} of ${total.toLocaleString()} photos shown`}
    </span>
  )
}

/** 0.9: an editorial answer has arrived in a request's response folder (checked every few seconds). */
function AnswerReady() {
  const library = useStore((s) => s.library)
  const [ready, setReady] = useState<string[]>([])
  useEffect(() => {
    if (!library) return
    const look = (): void => { void call<{ requestId: string }[]>('editorialAnswers').then((a) => setReady(a.map((x) => x.requestId))).catch(() => {}) }
    look()
    const t = setInterval(look, 6000)
    return () => clearInterval(t)
  }, [library])
  if (!ready.length) return null
  return (
    <button className="linkbtn answer-ready" title="Open the Editorial module to import it" onClick={() => useStore.getState().set({ workspace: 'editorial' })}>
      Answer ready: {ready.slice(0, 3).join(', ')}{ready.length > 3 ? '…' : ''}
    </button>
  )
}
