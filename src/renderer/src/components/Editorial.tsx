// The Editorial module (0.8.0, Editorial Exchange Standard 1.1): make a request (a folder with small images and a
// brief for a writer such as Claude), import the writer's response, and review it item by item. Nothing reaches a
// photo, Part, Series or Album until it is accepted here.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Identity, PhotoRow } from '@shared/types'
import { act, call, thumbUrl } from '../api'
import { useStore } from '../store'
import { pathLabel, useCtx } from '../logic'
import { Inspector } from './Inspector'
import { Icon } from './Icon'
import { confirm, Dialog, openMenuAt } from './ui'
import * as cmd from '../commands'
import { IOCut } from './ImageObjects'
import { ioType, SLOT_NAMES } from '@shared/io-types'

type RequestType = 'identify' | 'photos' | 'story' | 'scope' | 'collection' | 'album' | 'part' | 'series' | 'feature'

interface EdRequest {
  id: number
  requestId: string
  type: RequestType
  status: 'open' | 'answered' | 'closed'
  folder: string
  title: string
  createdAt: string
  answeredAt: string | null
  report: { writer: string; importedAt: string; items: number; ignored: string[]; tooLong: string[]; flags: { ref?: string; text: string }[]; sources: { id: string; text: string; url?: string }[]; feature: string | null; features?: string[]; notes: string | null } | null
  pending: number
  accepted: number
  rejected: number
}
interface EdItem {
  id: number
  objKind: 'photo' | 'part' | 'series' | 'node' | 'io'
  objId: number
  field: string
  proposed: string
  previous: string | null
  extra: Record<string, unknown>
  status: 'pending' | 'accepted' | 'rejected' | 'undone'
  final: string | null
}

/** For a Claude session that has the editorial folder added (Claude desktop app › + › Add folder), spec §6.4. */
const INSTRUCTION = (id: string, folder: string): string => {
  const f = folder.split(/[\\/]/).pop() ?? id
  return `Complete Facets editorial request ${id} in the folder ${f} of this folder. Start by reading ${f}\\REQUEST.md and follow the working protocol in ${f}\\standards\\Editorial_Exchange_Standard.md section 8.`
}
/** For anyone who prefers attaching the zip to a chat. */
const ZIP_INSTRUCTION = (id: string): string =>
  `Please complete Facets editorial request ${id} in the attached zip, following REQUEST.md and the working protocol in section 8 of standards/Editorial_Exchange_Standard.md (1.4). Write response/response.json (and any Feature package in response/feature/<slug>/) and give it back to me as a file or zip.`

const TYPE_WORD: Record<string, string> = { identify: 'identify', photos: 'photos', story: 'Story', scope: 'Scope', part: 'Story', feature: 'Story', collection: 'Collection', series: 'Collection', album: 'Album intros' }

const FIELD_LABEL: Record<string, string> = {
  title: "Photo's own title", caption: "Photo's own caption", alt: 'Alt text', note: 'Note', summary: 'Summary', writeup: 'Narrative', narrative: 'Narrative',
  headline: 'Headline', photoTitle: 'Title in this Story', photoCaption: 'Caption in this Story', need: 'Suggested need',
  description: 'Album intro', sources: 'Sources', keyword: 'Keyword', newKeyword: 'New keyword', identity: 'Identity suggestion', flag: 'Note from the writer'
}

/** 1.4: the label of an Image Object word ("Headline", "Alt text · BIRD-00012", "Mark 2 · note"). */
function ioFieldLabel(it: EdItem, ref: (photo: number) => string, type?: string): string {
  const [, g, k] = it.field.split('.')
  const d = type ? ioType(type) : undefined
  if (g === 'text') return d?.text.find((f) => f.key === k)?.label ?? k
  const who = ref(it.extra.photo as number)
  if (g === 'items') return `${k === 'alt' ? 'Alt text' : k === 'caption' ? 'Caption' : type === 'comparison-pair' ? 'Label' : 'Title'} · ${who}`
  // 1.5: Map Group words: the Cover's, a group's, or a photo's caption in a group.
  if (g === 'map') {
    const w = it.extra.where === 'cover' ? 'Cover' : it.extra.where === 'group' ? `Group ${Number(it.extra.group) + 1}` : `Group ${Number(it.extra.group) + 1} · ${who}`
    return `${w} · ${k === 'title' ? 'Title' : k === 'description' ? 'Description' : 'Caption'}`
  }
  return `Mark ${String(it.extra.n)} · ${k === 'label' ? 'Label' : 'Note'}${(d?.maxPhotos ?? 1) !== 1 ? ` · ${who}` : ''}`
}

export function EditorialWorkspace() {
  const [list, setList] = useState<EdRequest[]>([])
  const [cur, setCur] = useState<number | null>(null)
  const [root, setRoot] = useState('')
  const rev = useStore((s) => s.rev)
  const canUndo = useStore((s) => s.canUndo)
  const reload = (): void => {
    void call<EdRequest[]>('editorialRequests').then((l) => { setList(l); if (cur === null && l[0]) setCur(l[0].id) })
    void call<{ root: string }>('editorialDefaults').then((d) => setRoot(d.root))
  }
  useEffect(reload, [rev, canUndo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const h = (): void => reload(); window.addEventListener('facets-editorial', h); return () => window.removeEventListener('facets-editorial', h) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Answers arriving in the response folders (spec §6.4): checked every few seconds while this module is open.
  const [ready, setReady] = useState<Set<number>>(new Set())
  useEffect(() => {
    const look = (): void => { void call<{ row: number }[]>('editorialAnswers').then((a) => setReady(new Set(a.map((x) => x.row)))).catch(() => {}) }
    look()
    const t = setInterval(look, 4000)
    return () => clearInterval(t)
  }, [])
  const req = list.find((r) => r.id === cur) ?? null
  const inspW = useStore((s) => s.ui.inspWidth)
  const seriesTarget = useStore((s) => s.seriesTarget)
  return (
    <div className="main ed">
      <div className="panel ed-list">
        <div className="sm-bar">
          <b>Editorial requests</b>
          <span className="grow" />
          <button className="btn small primary" onClick={(e) => openMenuAt(e.currentTarget, newRequestMenu())}><Icon name="plus" size={13} />New request</button>
        </div>
        <div className="ed-root muted" title={root}>Saved in {root} <button className="linkbtn" onClick={async () => { const r = await call<string | null>('chooseEditorialRoot'); if (r) setRoot(r) }}>Change</button></div>
        <div className="sm-scroll">
          {!list.length && <div className="muted" style={{ padding: 16, lineHeight: 1.5 }}>No requests yet. Select a Story in the Collections module (or some photos) and choose <b>Editorial request…</b>, or press New request.</div>}
          {list.map((r) => (
            <div key={r.id} className={'ed-row' + (cur === r.id ? ' on' : '')} onClick={() => setCur(r.id)}>
              <div className="row" style={{ gap: 6 }}><span className="mono">{r.requestId}</span><span className={'ed-status ' + (ready.has(r.id) ? 'ready' : r.status)}>{r.status === 'open' ? (ready.has(r.id) ? 'Answer ready' : 'waiting for the writer') : r.status === 'answered' ? `${r.pending} to review` : 'closed'}</span></div>
              <div className="ed-title">{r.title}</div>
              <div className="muted" style={{ fontSize: 11.5 }}>{TYPE_WORD[r.type] ?? r.type} · {new Date(r.createdAt).toLocaleDateString()}{r.accepted ? ` · ${r.accepted} accepted` : ''}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="panel ed-main">{req ? <RequestView key={req.id} r={req} reload={reload} ready={ready.has(req.id)} /> : <div className="muted" style={{ padding: 30 }}>Choose a request on the left.</div>}</div>
      <div className="panel insp" style={{ width: Math.min(inspW, 520) }}><Inspector seriesModule={seriesTarget} /></div>
    </div>
  )
}

/** "New request" choices from what is selected now. */
export function newRequestMenu() {
  const s = useStore.getState()
  const sel = [...s.selected]
  const ser = s.seriesTarget !== null ? s.series.find((x) => x.id === s.seriesTarget) : undefined
  const part = ser && typeof s.partFocus === 'number' ? ser.parts.find((p) => p.id === s.partFocus) : undefined
  const open = (props: Record<string, unknown>): void => s.openDialog('editorialRequest', props)
  return [
    { head: 'New editorial request for…' },
    { label: ser ? `The whole Collection "${ser.title}" (everything in one go)` : 'A Collection (open one in the Collections module)', icon: 'series', disabled: !ser, onClick: () => open({ type: 'collection', seriesId: ser!.id }) },
    { label: part ? `The Story "${part.name}"${part.kind === 'feature' ? ' (with its article)' : ''}` : 'A Story (choose one in the Collections module)', icon: 'series', disabled: !part, onClick: () => open({ type: 'story', seriesId: ser!.id, partId: part!.id }) },
    { label: `The ${sel.length} selected photo${sel.length === 1 ? '' : 's'}`, icon: 'image', disabled: !sel.length, onClick: () => open({ type: 'photos', photoIds: sel }) },
    { label: 'Identify the selected photos', icon: 'eye', disabled: !sel.length, onClick: () => open({ type: 'identify', photoIds: sel }) },
    { label: 'Album intros (choose keywords in Hierarchies)', icon: 'tree', disabled: s.explorerNode === null, onClick: () => open({ type: 'album', nodeIds: [s.explorerNode] }) }
  ]
}

function RequestView({ r, reload, ready }: { r: EdRequest; reload: () => void; ready: boolean }) {
  const [items, setItems] = useState<EdItem[]>([])
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState<'pending' | 'all'>('pending')
  const rev = useStore((s) => s.rev)
  const canUndo = useStore((s) => s.canUndo)
  const load = (): void => void call<EdItem[]>('editorialItems', r.id).then(setItems)
  useEffect(load, [r.id, r.status, r.pending, rev, canUndo]) // eslint-disable-line react-hooks/exhaustive-deps
  const imp = async (choose: boolean): Promise<void> => {
    setBusy(true)
    try {
      const rep = await call<EdRequest['report']>('importEditorialResponse', r.id, choose)
      if (rep) useStore.getState().toast(`${rep.items} proposal${rep.items === 1 ? '' : 's'} to review${rep.ignored.length ? `; ${rep.ignored.length} ignored (see below)` : ''}`)
      reload()
      load()
    } catch (e) {
      useStore.getState().toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const groups = useMemo(() => {
    const m = new Map<string, EdItem[]>()
    for (const it of items) {
      if (show === 'pending' && it.status !== 'pending' && it.field !== 'flag') continue
      const k = `${it.objKind}:${it.objId}`
      m.set(k, [...(m.get(k) ?? []), it])
    }
    return [...m.entries()].filter(([, v]) => show === 'all' || v.some((x) => x.status === 'pending'))
  }, [items, show])
  const after = (): void => { load(); reload() }
  const rep = r.report
  return (
    <div className="ed-view">
      <div className="ed-head">
        <div className="col" style={{ gap: 2, minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}><span className="mono" style={{ fontSize: 15 }}>{r.requestId}</span><b className="ed-htitle">{r.title}</b></div>
          <div className="muted" style={{ fontSize: 12 }}>{TYPE_WORD[r.type] ?? r.type} · made {new Date(r.createdAt).toLocaleString()}{r.answeredAt ? ` · answered ${new Date(r.answeredAt).toLocaleString()}` : ''}{rep ? ` · by ${rep.writer}` : ''}</div>
        </div>
        <span className="grow" />
        <button className="btn small ghost" title="Open the request folder" onClick={() => void call('openEditorialFolder', r.id)}><Icon name="folder" size={13} />Folder</button>
        <button className="btn small ghost" title="Show the zip to attach to a chat" onClick={() => void call('showEditorialZip', r.id)}><Icon name="send" size={13} />Zip</button>
        <button className="btn small ghost" title="Copy the instruction for a Claude session that has your editorial folder added" onClick={() => { void navigator.clipboard.writeText(INSTRUCTION(r.requestId, r.folder)); useStore.getState().toast('Instruction copied: paste it in Claude (with your editorial folder added)') }}><Icon name="copy" size={13} />Copy instruction</button>
      </div>
      {r.status === 'open' && (
        ready ? (
          <div className="ed-steps ready">
            <div><b>The answer is ready</b> in the request's <span className="mono">response</span> folder.
              <button className="btn small primary" disabled={busy} onClick={() => void imp(false)}><Icon name="import" size={13} />Import</button>
            </div>
          </div>
        ) : (
          <div className="ed-steps">
            <div><b>1.</b> In the Claude desktop app, add your editorial folder once (<b>+</b> › <b>Add folder</b>), then paste the instruction (<b>Copy instruction</b>; it was copied when the request was made).</div>
            <div><b>2.</b> Claude writes its answer into the request's <span className="mono">response</span> folder. Facets notices it and shows <b>Answer ready</b>; import is one click.</div>
            <div className="muted">Prefer attaching? Press <b>Zip</b>, attach it to a chat with <button className="linkbtn" onClick={() => { void navigator.clipboard.writeText(ZIP_INSTRUCTION(r.requestId)); useStore.getState().toast('Instruction for the zip copied') }}>this instruction</button>, then <button className="linkbtn" disabled={busy} onClick={() => void imp(true)}>choose the file it gives back</button>.</div>
          </div>
        )
      )}
      {rep && (
        <div className="ed-report">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span><b>{r.pending}</b> to review · {r.accepted} accepted · {r.rejected} rejected</span>
            <span className="grow" />
            <div className="seg"><button className={show === 'pending' ? 'on' : ''} onClick={() => setShow('pending')}>To review</button><button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>All</button></div>
            <button className="btn small" disabled={!r.pending} title="Accept every remaining proposal, except those replacing your own text, new keywords and identities"
              onClick={async () => { await act('acceptAllEditorial', r.id, {}); after() }}><Icon name="check" size={13} />Accept all remaining</button>
            {/* 0.11: the accepted text goes into the Story's publishing order (ticked to publish if it was not). */}
            <button className="btn small" disabled={!r.accepted || !items.some((x) => (x.objKind === 'part' || x.objKind === 'io') && x.status === 'accepted')} title="Put the Stories and Image Objects whose words you accepted into the publishing queue (Publish › Queue)"
              onClick={async () => {
                const parts = [...new Set(items.filter((x) => x.objKind === 'part' && x.status === 'accepted').map((x) => x.objId))]
                // 0.13: Image Objects go when all their proposals are dealt with; they are marked Ready.
                const ioIds = [...new Set(items.filter((x) => x.objKind === 'io' && x.status === 'accepted').map((x) => x.objId))]
                const ioDone = ioIds.filter((id) => !items.some((x) => x.objKind === 'io' && x.objId === id && x.status === 'pending'))
                const ioWait = ioIds.length - ioDone.length
                const st = useStore.getState()
                const storyNames = parts.map((pid) => st.series.flatMap((s) => s.parts).find((p) => p.id === pid)?.name ?? 'Story')
                const ioNames = ioDone.map((id) => { const o = st.imageObjects.find((x) => x.id === id); return o ? `${ioType(o.type)?.name ?? o.type} (${o.ownerKind === 'story' ? st.series.flatMap((s) => s.parts).find((p) => p.id === o.partId)?.name ?? 'Story' : st.series.find((s) => s.id === o.seriesId)?.title ?? 'Collection'})` : 'Image Object' })
                const what = [parts.length ? `${parts.length} Stor${parts.length === 1 ? 'y' : 'ies'}` : '', ioDone.length ? `${ioDone.length} Image Object${ioDone.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')
                if (!what) { st.toast(`Decide the remaining proposals of ${ioWait} Image Object${ioWait === 1 ? '' : 's'} first`); return }
                if (!(await confirm(`${what} go${parts.length + ioDone.length === 1 ? 'es' : ''} to the queue`, [...storyNames.map((n) => `Story: ${n}`), ...ioNames.map((n) => `Image Object: ${n} (marked Ready)`)].join(' · ') + (ioWait ? ` · ${ioWait} Image Object${ioWait === 1 ? ' still has' : 's still have'} proposals to decide and wait${ioWait === 1 ? 's' : ''}.` : ''), 'Approve and queue'))) return
                let n = 0
                for (const pid of parts) { const res = await act('approveAndQueue', pid); n += (res as unknown as { queued?: number } | null)?.queued ?? 0 }
                if (ioDone.length) { const res = await act('approveImageObjects', r.id); n += (res as unknown as { queued?: number } | null)?.queued ?? 0 }
                st.toast(n ? `${what} queued for publishing: see Publish › Queue` : 'Nothing new to send (or nothing is ticked for a site that takes them)')
                after()
              }}><Icon name="send" size={13} />Approve and queue</button>
            <button className="btn small ghost" onClick={(e) => openMenuAt(e.currentTarget, [
              { label: 'Import the response again…', icon: 'import', onClick: () => void imp(true) },
              { label: 'Undo this import…', icon: 'undo', disabled: !r.accepted, onClick: async () => { if (await confirm(`Undo ${r.requestId}?`, 'Every accepted change that you have not edited since goes back to what it was, and accepted keywords are taken off. You can then review again.', 'Undo import', true)) { await act('undoEditorialImport', r.id); after() } } },
              { label: 'Close the request now', disabled: r.status === 'closed', onClick: async () => { await act('closeEditorialRequest', r.id); after() } },
              ...(rep.feature ? [{ label: 'Open the Feature package', icon: 'book', onClick: () => void call('openEditorialFolder', r.id, `response/feature/${rep.feature!.split(/[\\/]/).pop()}`) }] : [])
            ])}><Icon name="more" size={13} /></button>
          </div>
          {r.status !== 'closed' && (r.type === 'story' || r.type === 'collection' || r.type === 'part' || r.type === 'series') && <CloseOptions row={r.id} />}
          {(rep.features ?? []).length > 0 && <div className="ed-note"><Icon name="book" size={12} /> Feature article{rep.features!.length > 1 ? 's' : ''} stored in Facets and published with the Story: {rep.features!.join(' · ')}</div>}
          {rep.flags.length > 0 && <div className="ed-flags"><b>Notes from the writer</b>{rep.flags.map((f, i) => <div key={i}>• {f.text}</div>)}</div>}
          {rep.notes && <details className="ed-flags"><summary>NOTES.md from the writer</summary><pre>{rep.notes}</pre></details>}
          {(rep.ignored.length > 0 || rep.tooLong.length > 0) && (
            <details className="ed-flags"><summary>{rep.ignored.length} ignored · {rep.tooLong.length} longer than the house style</summary>
              {rep.ignored.map((x, i) => <div key={'i' + i}>• Ignored: {x}</div>)}
              {rep.tooLong.map((x, i) => <div key={'t' + i}>• Long: {x}</div>)}
            </details>
          )}
        </div>
      )}
      <div className="ed-items">
        {rep && !groups.length && <div className="muted" style={{ padding: 20 }}>{show === 'pending' ? 'Nothing left to review.' : 'No proposals.'}</div>}
        {groups.map(([k, list]) => <ObjectCard key={k} reqId={r.id} items={list} after={after} />)}
      </div>
    </div>
  )
}

/** What happens when the last proposal is decided (spec D10, D11): set before, so closing needs no extra step. */
function CloseOptions({ row }: { row: number }) {
  const [o, setO] = useState<{ makeKey: boolean; clear: boolean } | null>(null)
  useEffect(() => { void call<{ makeKey: boolean; clear: boolean }>('setEditorialCloseOptions', row, {}).then(setO) }, [row])
  if (!o) return null
  const save = (p: Partial<typeof o>): void => { void call<typeof o>('setEditorialCloseOptions', row, p).then(setO) }
  return (
    <div className="ed-close">
      <b>When the last proposal is decided:</b>
      <label className="check"><input type="checkbox" checked={o.makeKey} onChange={(e) => save({ makeKey: e.target.checked })} />Make the pinned photos Key</label>
      <label className="check"><input type="checkbox" checked={o.clear} onChange={(e) => save({ clear: e.target.checked })} />Clear the points and pins (the request folder keeps a copy)</label>
      <span className="muted">A milestone is made of every Story it changed.</span>
    </div>
  )
}

function ObjectCard({ reqId, items, after }: { reqId: number; items: EdItem[]; after: () => void }) {
  const kind = items[0].objKind
  const id = items[0].objId
  const byId = useStore((s) => s.byId)
  const series = useStore((s) => s.series)
  const ctx = useCtx()
  const ioObj = useStore((s) => (kind === 'io' ? s.imageObjects.find((o) => o.id === id) : undefined))
  let title: ReactNode = ''
  let img: PhotoRow | undefined
  if (kind === 'io') {
    const s = series.find((x) => x.id === ioObj?.seriesId)
    const page = ioObj?.ownerKind === 'story' ? `Story: ${s?.parts.find((p) => p.id === ioObj.partId)?.name ?? '?'}` : ioObj?.ownerKind === 'collection' ? `Collection: ${s?.title ?? '?'}` : 'Home page'
    title = <>Image Object: {ioObj ? ioType(ioObj.type)?.name : 'deleted'} <span className="muted">· {page} · {ioObj ? SLOT_NAMES[ioObj.slot].toLowerCase() : ''}</span></>
  } else if (kind === 'photo') {
    img = byId.get(id)
    title = <><span className="mono">{img?.rawKey}</span> {img?.publicId ? <span className="muted">· {img.publicId}</span> : null}</>
  } else if (kind === 'series') {
    const s = series.find((x) => x.id === id)
    title = <>Collection: {s?.title}</>
    img = s?.coverPhotoId ? byId.get(s.coverPhotoId) : undefined
  } else if (kind === 'part') {
    const s = series.find((x) => x.parts.some((p) => p.id === id))
    const p = s?.parts.find((x) => x.id === id)
    title = <>Story: {p?.name} <span className="muted">· {s?.title}</span></>
    img = p?.cover ? byId.get(p.cover) : undefined
  } else {
    const n = ctx.nodeById.get(id)
    title = <>Album: {n ? pathLabel(n.id, ctx.nodeById) : id}</>
  }
  const flags = items.filter((i) => i.field === 'flag')
  const rest = items.filter((i) => i.field !== 'flag')
  const u = img ? thumbUrl(img.id, img.thumbVer, 'p') : null
  const pend = rest.filter((i) => i.status === 'pending').length
  // 0.9: the Inspector shows the object of the proposal in focus (spec §6.8).
  const focusIt = (): void => {
    const st = useStore.getState()
    if (kind === 'photo') { if (!st.selected.has(id) || st.selected.size !== 1) st.select([id], id) }
    else if (kind === 'series') { st.set({ seriesTarget: id, partFocus: null }); st.openInspector('collection') }
    else if (kind === 'part') { const sx = series.find((x) => x.parts.some((p) => p.id === id)); if (sx) { st.set({ seriesTarget: sx.id, partFocus: id, storyEdit: id }); st.openInspector('text') } }
    else if (kind === 'io') return
    else st.set({ explorerNode: id })
  }
  return (
    <div className="ed-card" onMouseDown={focusIt}>
      <div className="ed-img" onDoubleClick={() => { if (kind === 'photo' && img) { const s = useStore.getState(); s.set({ workspace: 'library', view: 'single' }); s.select([img.id], img.id) } }} title={kind === 'photo' ? 'Double-click to open it in the Library' : ''}>
        {kind === 'io' ? (ioObj ? <IOCut io={ioObj} /> : <div className="ph"><Icon name="image" size={22} /></div>) : u ? <img src={u} alt="" /> : <div className="ph"><Icon name={kind === 'node' ? 'tree' : 'series'} size={22} /></div>}
        {kind === 'photo' && img && img.identity.length > 0 && (
          <div className="ed-ident">{img.identity.map((x, i) => <div key={i}><b>{i + 1}</b> {x.name || '?'} <span className={'st ' + x.status}>{x.status}</span></div>)}</div>
        )}
      </div>
      <div className="ed-fields">
        <div className="row" style={{ gap: 8 }}>
          <div className="ed-otitle">{title}</div>
          <span className="grow" />
          {pend > 1 && <button className="btn small ghost" onClick={async () => { await act('acceptAllEditorial', reqId, { kind, id }); after() }}>Accept all here</button>}
        </div>
        {flags.map((f) => <div key={f.id} className="ed-note warn"><Icon name="alert" size={12} /> {f.proposed}</div>)}
        {kind === 'io' && ioObj && <div className="muted" style={{ fontSize: 11.5 }}>Words only: the type, photos, crop and marks stay as you made them. <button className="linkbtn" onClick={() => useStore.getState().set({ ioEdit: ioObj.id })}>Open it</button></div>}
        {rest.map((it) => <ItemRow key={it.id} it={it} after={after} ioType={ioObj?.type} />)}
      </div>
    </div>
  )
}

/** Word-level difference: removed words struck through, added words highlighted. */
function Diff({ a, b }: { a: string; b: string }) {
  const A = a.split(/(\s+)/)
  const B = b.split(/(\s+)/)
  if (A.length * B.length > 400000) return <>{b}</>
  const words = new Set(A.filter((w) => w.trim()))
  const shared = B.filter((w) => w.trim() && words.has(w)).length
  if (shared < 0.4 * Math.max(1, B.filter((w) => w.trim()).length)) return <>{b}</> // mostly new: a word-by-word diff only adds noise
  const dp: number[][] = Array.from({ length: A.length + 1 }, () => new Array<number>(B.length + 1).fill(0))
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: ReactNode[] = []
  let i = 0, j = 0, k = 0
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { out.push(<span key={k++}>{B[j]}</span>); i++; j++ }
    else if (j < B.length && (i >= A.length || dp[i][j + 1] >= dp[i + 1][j])) { out.push(<ins key={k++}>{B[j]}</ins>); j++ }
    else { out.push(<del key={k++}>{A[i]}</del>); i++ }
  }
  return <>{out}</>
}

function ItemRow({ it, after, ioType: ioT }: { it: EdItem; after: () => void; ioType?: string }) {
  const [edit, setEdit] = useState<string | null>(null)
  const ctx = useCtx()
  const byId = useStore((s) => s.byId)
  const photoText = it.field === 'photoTitle' || it.field === 'photoCaption'
  const [asOwn, setAsOwn] = useState<boolean>(!!it.extra.useAsOwn)
  const ph = useStore((s) => (photoText ? s.byId.get(it.extra.photo as number) : undefined))
  const label = it.objKind === 'io' ? ioFieldLabel(it, (pid) => byId.get(pid)?.publicId ?? String(it.extra.ref ?? ''), ioT) : FIELD_LABEL[it.field] ?? it.field
  const ioLimit = it.objKind === 'io' ? (it.field.startsWith('io.text.') ? ioType(ioT ?? '')?.text.find((f) => f.key === it.extra.key)?.maxLength : (it.field.startsWith('io.map.') ? ({ title: 60, description: 300, caption: 220 } as Record<string, number>)[String(it.extra.key)] : ioT === 'comparison-pair' && it.extra.key === 'title' ? 32 : ({ title: 80, caption: 220, alt: 160, label: 32, note: 180 } as Record<string, number>)[String(it.extra.key)])) : undefined
  const done = it.status !== 'pending'
  const accept = async (value?: string): Promise<void> => { await act('acceptEditorialItem', it.id, value, photoText ? { useAsOwn: asOwn } : {}); setEdit(null); after() }
  const reject = async (): Promise<void> => { await act('rejectEditorialItem', it.id); after() }
  const replaces = !!it.previous && it.previous.trim() !== '' && it.field !== 'sources'
  const verify = it.proposed.includes('[VERIFY')
  const long = it.proposed.length > 300 || it.proposed.includes('\n')
  let body: ReactNode
  if (it.field === 'keyword') {
    const n = ctx.nodeById.get(it.extra.node as number)
    body = <span className="chip">{n ? pathLabel(n.id, ctx.nodeById) : it.proposed}</span>
  } else if (it.field === 'newKeyword') {
    const parent = it.extra.parent !== null && it.extra.parent !== undefined ? ctx.nodeById.get(it.extra.parent as number) : undefined
    body = <span><span className="chip new">{it.proposed}</span> <span className="muted">new, in {String(it.extra.treeName || 'Subject')}{parent ? ` › ${pathLabel(parent.id, ctx.nodeById)}` : ' › Unsorted'} (made Internal){it.extra.reason ? ` · ${String(it.extra.reason)}` : ''}</span></span>
  } else if (it.field === 'identity') {
    body = <span><b>{it.proposed}</b> <span className="muted">{it.extra.for ? `for "${String(it.extra.for)}"` : ''}{it.extra.confidence ? ` · ${String(it.extra.confidence)} confidence` : ''}{it.extra.reason ? ` · ${String(it.extra.reason)}` : ''}</span></span>
  } else if (edit !== null) {
    body = <textarea className="field" rows={long ? 10 : 2} value={edit} onChange={(e) => setEdit(e.target.value)} autoFocus />
  } else {
    const shown = done && it.final !== null ? it.final : it.proposed
    body = <div className={'ed-text' + (long ? ' long' : '')}>{replaces && !done ? <Diff a={it.previous!} b={shown} /> : shown || <span className="muted">(clear this field)</span>}</div>
  }
  return (
    <div className={'ed-item ' + it.status}>
      <div className="ed-lab">
        {photoText && ph && <img className="ed-mini" src={thumbUrl(ph.id, ph.thumbVer) ?? undefined} alt="" title={`${ph.rawKey}${ph.title ? ` · its own title: ${ph.title}` : ''}`} />}
        {label}{photoText && ph && <span className="muted" style={{ fontWeight: 400 }}> · {ph.publicId ?? ph.rawKey}</span>}{replaces && !done && <span className="tag warn" title="This would replace text you wrote; it needs its own accept">replaces yours</span>}{verify && <span className="tag bad" title="Has a [VERIFY] marker: check the fact. The marker is removed when it is published.">VERIFY</span>}{ioLimit && it.proposed.length > ioLimit && <span className="tag warn" title={`The guide length is ${ioLimit} characters`}>{it.proposed.length}/{ioLimit}</span>}</div>
      <div className="ed-body">
        {body}
        {replaces && !done && edit === null && it.field !== 'keyword' && <div className="ed-prev muted">Yours now: {it.previous}</div>}
        {photoText && !done && ph && (
          <label className="check ed-own" title="The Story's text shows in this Story; the photo's own text shows everywhere else (photo page, Albums, search)">
            <input type="checkbox" checked={asOwn} disabled={!!(it.field === 'photoTitle' ? ph.title : ph.caption).trim()} onChange={(e) => setAsOwn(e.target.checked)} />
            {(it.field === 'photoTitle' ? ph.title : ph.caption).trim() ? `The photo keeps its own ${it.field === 'photoTitle' ? 'title' : 'caption'}` : `Also use as the photo's own ${it.field === 'photoTitle' ? 'title' : 'caption'}`}
          </label>
        )}
      </div>
      <div className="ed-acts">
        {done ? <span className={'ed-done ' + it.status}>{it.status}</span> : edit !== null ? (
          <><button className="btn small primary" onClick={() => void accept(edit)}>Save</button><button className="btn small ghost" onClick={() => setEdit(null)}>Cancel</button></>
        ) : (
          <>
            <button className="btn small primary" title={it.field === 'identity' ? 'Confirm this identity' : 'Accept'} onClick={() => void accept()}><Icon name="check" size={12} />{it.field === 'identity' ? 'Confirm' : 'Accept'}</button>
            {!['keyword', 'identity'].includes(it.field) && <button className="btn small ghost" title="Edit, then accept" onClick={() => setEdit(it.proposed)}><Icon name="pencil" size={12} /></button>}
            <button className="btn small ghost" title="Reject" onClick={() => void reject()}><Icon name="x" size={12} /></button>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- new request dialog

const SIZES = [1024, 1568, 2048]
const FIELD_NAMES: Record<string, string> = {
  'photo.title': 'Photo titles', 'photo.caption': 'Photo captions', 'photo.alt': 'Alt text', 'photo.note': 'Photo notes', 'photo.keywords': 'Keywords', 'photo.identity': 'Identify subjects',
  'story.headline': 'Story headlines', 'story.summary': 'Story summaries', 'story.writeup': 'Story narratives', 'story.photos': "The Story's photo titles and captions", 'story.needs': 'Suggested needs', 'story.sources': 'Story sources', 'collection.title': 'Collection title', 'collection.summary': 'Collection summary', 'collection.narrative': 'Collection narrative',
  'node.description': 'Album intros', feature: 'Feature articles',
  'io.text': 'Image Object words', 'io.items': 'Image Object photo captions and alt', 'io.marks': 'Image Object mark labels and notes', 'io.map': 'Map group titles and descriptions'
}
const QUALITIES = [60, 70, 80]

export function EditorialRequestDialog({ close, props }: { close: () => void; props: Record<string, unknown> }) {
  const [defs, setDefs] = useState<{ types: Record<string, string>; fields: Record<string, string[]>; all: string[]; images: { longEdge: number; quality: number }; root: string } | null>(null)
  const legacy: Record<string, RequestType> = { part: 'story', feature: 'story', series: 'collection' }
  const [type, setType] = useState<RequestType>(legacy[props.type as string] ?? (props.type as RequestType) ?? 'photos')
  const [fields, setFields] = useState<string[]>([])
  const [brief, setBrief] = useState('')
  const [longEdge, setLongEdge] = useState(1568)
  const [quality, setQuality] = useState(70)
  const [marked, setMarked] = useState(true)
  const [sheets, setSheets] = useState(false)
  const [vocab, setVocab] = useState<'related' | 'all'>('related')
  const [length, setLength] = useState('1200-3000')
  const [textsFor, setTextsFor] = useState<'pinned' | 'pinnedAndKey' | 'all' | 'none' | undefined>(undefined)
  const [ioWords, setIoWords] = useState<'all' | 'missing' | 'none'>('missing')
  const [plan, setPlan] = useState<{ title: string; photos: number[]; excluded: { label: string; reason: string }[]; unconfirmed: number; marked: number; targets: number[]; features: number[]; nodes: number[]; textsFor: 'pinned' | 'pinnedAndKey' | 'all' | 'none'; pinned: number; ios: { io: { id: number }; wants: string[] }[] } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const progress = useStore((s) => s.progress)
  useEffect(() => { void call<typeof defs>('editorialDefaults').then((d) => { setDefs(d); setLongEdge(d!.images.longEdge); setQuality(d!.images.quality) }) }, [])
  useEffect(() => { if (defs) setFields(defs.fields[type] ?? []) }, [type, defs])
  const spec = { type, photoIds: props.photoIds as number[] | undefined, seriesId: props.seriesId as number | undefined, partId: props.partId as number | undefined, nodeIds: props.nodeIds as number[] | undefined, fields, brief, longEdge, quality, marked, sheets, vocab, length, textsFor, ioWords }
  useEffect(() => { setErr(''); void call<typeof plan>('planEditorialRequest', spec).then((p) => { setPlan(p); if (p && textsFor === undefined) setTextsFor(p.textsFor) }).catch((e) => { setPlan(null); setErr((e as Error).message) }) }, [type, fields.join(), ioWords]) // eslint-disable-line react-hooks/exhaustive-deps
  const kinds: RequestType[] = props.photoIds ? ['photos', 'identify'] : props.nodeIds ? ['album'] : props.type === 'scope' ? ['scope'] : props.partId ? ['story'] : ['collection', 'scope']
  const writes = type === 'story' || type === 'collection' || type === 'scope'
  const create = async (): Promise<void> => {
    setBusy(true)
    try {
      const w = await call<{ requestId: string; photos: number; bytes: number; excluded: unknown[] }>('createEditorialRequest', spec)
      useStore.getState().toast(`${w.requestId} made: ${w.photos} photo${w.photos === 1 ? '' : 's'}, ${(w.bytes / 1048576).toFixed(1)} MB. The instruction is copied: paste it in Claude (with your editorial folder added).`)
      window.dispatchEvent(new Event('facets-editorial'))
      useStore.getState().set({ workspace: 'editorial' })
      close()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const estimate = plan ? (plan.photos.length * (longEdge * longEdge * 0.66) * (quality / 100) * 0.25) / 1048576 : 0
  const tokens = Math.round(Math.min(longEdge, 1568) * Math.min(longEdge, 1568) * 0.66 / 750)
  return (
    <Dialog title="New editorial request" sub={plan?.title} onClose={close} wide
      foot={<><span className="muted grow" style={{ fontSize: 12 }}>{busy && progress.importTotal ? `Making images: ${progress.importDone} of ${progress.importTotal}` : defs ? `Saved in ${defs.root}` : ''}</span><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !plan || (!plan.photos.length && type !== 'album') || !fields.length} onClick={() => void create()}>{busy ? 'Making…' : 'Make the request'}</button></>}>
      <div className="ed-form">
        <div>
          <div className="label">What to ask for</div>
          <div className="col" style={{ gap: 4 }}>
            {kinds.map((k) => <label key={k} className="check"><input type="radio" checked={type === k} onChange={() => setType(k)} />{defs?.types[k] ?? k}</label>)}
          </div>
        </div>
        <div>
          <div className="label">Fields to fill</div>
          <div className="ed-fieldgrid">
            {[...(defs?.all ?? [])].sort((a, b) => (writes ? Number(a.startsWith('photo.')) - Number(b.startsWith('photo.')) : 0)).filter((f) => (!f.startsWith('io.') || type === 'story' || type === 'collection') && (writes || (f !== 'feature' && !f.startsWith('story.') && !f.startsWith('collection.'))) && (type === 'collection' || (type === 'scope' && !props.partId) || !f.startsWith('collection.')) && (type !== 'scope' || ['collection.summary', 'collection.narrative', 'story.summary', 'story.writeup'].includes(f))).map((f) => (
              <label key={f} className="check"><input type="checkbox" checked={fields.includes(f)} onChange={(e) => setFields(e.target.checked ? [...fields, f] : fields.filter((x) => x !== f))} />{FIELD_NAMES[f] ?? f}</label>
            ))}
          </div>
        </div>
        {fields.includes('story.photos') && plan && (
          <div>
            <div className="label">Which photos get the Story's titles and captions <span className="hint">every photo of the Story is sent, so the writer sees the whole Story</span></div>
            <div className="seg">
              {([['pinned', `Pinned (${plan.pinned})`], ['pinnedAndKey', 'Pinned and key'], ['all', 'All photos'], ['none', 'None']] as const).map(([k, l]) => (
                <button key={k} className={textsFor === k ? 'on' : ''} disabled={k === 'pinned' && !plan.pinned} onClick={() => setTextsFor(k)}>{l}</button>
              ))}
            </div>
          </div>
        )}
        {(type === 'story' || type === 'collection') && (
          <div>
            <div className="label">Image Objects: words for <span className="hint">their words, photo captions and alt, mark labels and notes; Draft and Ready ones</span></div>
            <div className="seg">
              {([['all', 'All of them'], ['missing', 'Only those missing words'], ['none', 'None']] as const).map(([k, l]) => <button key={k} className={ioWords === k ? 'on' : ''} onClick={() => setIoWords(k)}>{l}</button>)}
            </div>
            {plan && ioWords !== 'none' && <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>{plan.ios?.length ? `${plan.ios.length} Image Object${plan.ios.length === 1 ? '' : 's'} go with it, each cut to its crop with its marks drawn.` : 'No Image Object on these pages wants words.'}</div>}
          </div>
        )}
        <div>
          <div className="label">Notes for this request <span className="hint">optional: the Story's Intention, Points and pinned photos go with it already (Story and Editorial tabs)</span></div>
          <textarea className="field" rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. Write it straight away. Or: keep it short, this is a first pass." />
        </div>
        <details className="ed-more">
          <summary>▸ Images and keywords ({longEdge} px, quality {quality}{marked ? ', marked areas' : ''}{sheets ? ', contact sheets' : ''})</summary>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <div>
            <div className="label">Image size (long side)</div>
            <div className="seg">{SIZES.map((s) => <button key={s} className={longEdge === s ? 'on' : ''} onClick={() => setLongEdge(s)}>{s} px</button>)}</div>
          </div>
          <div>
            <div className="label">JPEG quality</div>
            <div className="seg">{QUALITIES.map((q) => <button key={q} className={quality === q ? 'on' : ''} onClick={() => setQuality(q)}>{q}</button>)}</div>
          </div>
          <div>
            <div className="label">Keywords sent</div>
            <div className="seg"><button className={vocab === 'related' ? 'on' : ''} onClick={() => setVocab('related')}>Related branches</button><button className={vocab === 'all' ? 'on' : ''} onClick={() => setVocab('all')}>All Facets</button></div>
          </div>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          About {estimate < 1 ? estimate.toFixed(1) : Math.round(estimate)} MB of images. Claude looks at images up to 1568 px on the long side (about {tokens.toLocaleString()} tokens each){longEdge > 1568 ? '; larger images are shrunk to that, so 2048 only helps other writers' : ''}. For small subjects, marked areas give a full-resolution close-up, which helps more than a bigger whole image.
        </div>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <label className="check"><input type="checkbox" checked={marked} onChange={(e) => setMarked(e.target.checked)} />Marked copies and close-ups of marked areas{plan ? ` (${plan.marked} photo${plan.marked === 1 ? '' : 's'} have marks)` : ''}</label>
          <label className="check"><input type="checkbox" checked={sheets} onChange={(e) => setSheets(e.target.checked)} />Contact sheets</label>
          {writes && fields.includes('feature') && (plan?.features.length ?? 0) > 0 && <label className="check">Feature article length (words) <input className="field" style={{ width: 110 }} value={length} onChange={(e) => setLength(e.target.value)} /></label>}
        </div>
        </details>
        {plan && writes && (
          <div className="ed-note"><Icon name="info" size={12} /> Asks for {[
            `${plan.photos.length} photo${plan.photos.length === 1 ? '' : 's'}`,
            `${plan.targets.length} Stor${plan.targets.length === 1 ? 'y' : 'ies'}`,
            fields.includes('feature') ? `${plan.features.length} Feature article${plan.features.length === 1 ? '' : 's'}` : '',
            plan.ios?.length ? `words for ${plan.ios.length} Image Object${plan.ios.length === 1 ? '' : 's'}` : '',
            type === 'collection' && fields.includes('node.description') ? `${plan.nodes.length} Album intro${plan.nodes.length === 1 ? '' : 's'} (Facets of the Collection and its Stories with no intro yet)` : ''
          ].filter(Boolean).join(', ')}. Untick what you do not want. The house style (Settings › Editorial) and the standards go with it.</div>
        )}
        {plan && plan.unconfirmed > 0 && type !== 'identify' && type !== 'album' && (
          <div className="ed-note warn"><Icon name="alert" size={12} /> {plan.unconfirmed} of {plan.photos.length} photos have no confirmed identity. Writers will describe them neutrally.
            {props.partId ? <> <button className="linkbtn" onClick={() => useStore.getState().openDialog('identifyStory', { seriesId: props.seriesId, partId: props.partId, back: props })}>Identify every photo…</button></> : null} Or set "What's in it" in the Writers tab, or File › Import › Identities.</div>
        )}
        {plan && plan.excluded.length > 0 && <div className="ed-note"><Icon name="info" size={12} /> Left out: {plan.excluded.map((x) => `${x.label} (${x.reason})`).join(', ')}</div>}
        {err && <div className="ed-note warn"><Icon name="alert" size={12} /> {err}</div>}
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- marking an area on a photo

/** Draw a box on the photo for one "What's in it" entry. */
export function MarksDialog({ close, id, index }: { close: () => void; id: number; index: number }) {
  const p = useStore((s) => s.byId.get(id))
  const [boxes, setBoxes] = useState<Identity[]>(p?.identity ?? [])
  const [cur, setCur] = useState(index)
  const [drag, setDrag] = useState<{ x: number; y: number; x2: number; y2: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  if (!p) return null
  const u = thumbUrl(p.id, p.thumbVer, 'p')
  const at = (e: React.MouseEvent): { x: number; y: number } => {
    const r = ref.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }
  }
  const save = async (): Promise<void> => { await act('setPhotoEditorial', [p.id], { identity: boxes }); close() }
  return (
    <Dialog title="Mark where it is" sub={`${p.publicId ?? p.rawKey}: drag a box around the subject. Writers get this photo outlined and a close-up of the box.`} onClose={close} wide
      foot={<><button className="btn ghost" disabled={!boxes[cur]?.box} onClick={() => setBoxes(boxes.map((b, i) => (i === cur ? { ...b, box: null } : b)))}>Remove this mark</button><span className="grow" /><button className="btn" onClick={close}>Cancel</button><button className="btn primary" onClick={() => void save()}>Save</button></>}>
      <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        {boxes.map((b, i) => <button key={i} className={'chip' + (i === cur ? ' on' : '')} onClick={() => setCur(i)}><b>{i + 1}</b> {b.name || '(no name)'}{b.box ? ' ✓' : ''}</button>)}
        <button className="chip" onClick={() => { setBoxes([...boxes, { name: '', status: 'unknown', node: null, note: '', box: null }]); setCur(boxes.length) }}>+ another subject</button>
      </div>
      {boxes[cur] && <input className="field" style={{ marginBottom: 8 }} placeholder="What is it? e.g. Laughing Gull" value={boxes[cur].name} onChange={(e) => setBoxes(boxes.map((b, i) => (i === cur ? { ...b, name: e.target.value } : b)))} />}
      <div className="marks-stage">
        <div ref={ref} className="marks-img"
          onMouseDown={(e) => { const a = at(e); setDrag({ x: a.x, y: a.y, x2: a.x, y2: a.y }) }}
          onMouseMove={(e) => { if (drag) { const a = at(e); setDrag({ ...drag, x2: a.x, y2: a.y }) } }}
          onMouseUp={() => {
            if (drag && boxes[cur]) {
              const x = Math.min(drag.x, drag.x2), y = Math.min(drag.y, drag.y2), w = Math.abs(drag.x2 - drag.x), h = Math.abs(drag.y2 - drag.y)
              if (w > 0.01 && h > 0.01) setBoxes(boxes.map((b, i) => (i === cur ? { ...b, box: [x, y, w, h] } : b)))
            }
            setDrag(null)
          }}>
          {u && <img src={u} alt="" draggable={false} />}
          {boxes.map((b, i) => b.box && <div key={i} className={'mark' + (i === cur ? ' on' : '')} style={{ left: `${b.box[0] * 100}%`, top: `${b.box[1] * 100}%`, width: `${b.box[2] * 100}%`, height: `${b.box[3] * 100}%` }}><span>{i + 1}</span></div>)}
          {drag && <div className="mark drawing" style={{ left: `${Math.min(drag.x, drag.x2) * 100}%`, top: `${Math.min(drag.y, drag.y2) * 100}%`, width: `${Math.abs(drag.x2 - drag.x) * 100}%`, height: `${Math.abs(drag.y2 - drag.y) * 100}%` }} />}
        </div>
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- export selected photos

export function ExportDialog({ close, ids }: { close: () => void; ids: number[] }) {
  const [folder, setFolder] = useState('')
  const [longEdge, setLongEdge] = useState(1600)
  const [quality, setQuality] = useState(80)
  const [name, setName] = useState<'raw' | 'photoId' | 'title'>('raw')
  const [data, setData] = useState<'none' | 'csv' | 'json'>('csv')
  const [gps, setGps] = useState(true)
  const [keepMeta, setKeepMeta] = useState(true)
  const [busy, setBusy] = useState(false)
  const progress = useStore((s) => s.progress)
  const go = async (): Promise<void> => {
    setBusy(true)
    try {
      const r = await call<{ written: number; failed: { label: string; reason: string }[] }>('exportPhotos', { ids, folder, longEdge, quality, name, data, gps, keepMeta })
      useStore.getState().toast(`${r.written} photo${r.written === 1 ? '' : 's'} exported${r.failed.length ? `; ${r.failed.length} failed: ${r.failed.slice(0, 3).map((f) => `${f.label} (${f.reason})`).join(', ')}` : ''}`, r.failed.length ? 'warn' : 'ok')
      close()
    } catch (e) {
      useStore.getState().toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={`Export ${ids.length} photo${ids.length === 1 ? '' : 's'}`} sub="JPEG copies for sharing or another tool. Location is never written inside the images." onClose={close}
      foot={<><span className="muted grow" style={{ fontSize: 12 }}>{busy && progress.importTotal ? `${progress.importDone} of ${progress.importTotal}` : ''}</span><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !folder} onClick={() => void go()}>{busy ? 'Exporting…' : 'Export'}</button></>}>
      <div className="ed-form">
        <div>
          <div className="label">Folder</div>
          <div className="row" style={{ gap: 6 }}><input className="field grow" value={folder} readOnly placeholder="Choose a folder" /><button className="btn small" onClick={async () => { const f = await call<string | null>('chooseExportFolder'); if (f) setFolder(f) }}>Choose…</button></div>
        </div>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <div><div className="label">Size (long side)</div><div className="seg">{[600, 1024, 1600, 2400, 0].map((s) => <button key={s} className={longEdge === s ? 'on' : ''} onClick={() => setLongEdge(s)}>{s ? `${s} px` : 'Full'}</button>)}</div></div>
          <div><div className="label">JPEG quality</div><div className="seg">{[60, 70, 80, 90].map((q) => <button key={q} className={quality === q ? 'on' : ''} onClick={() => setQuality(q)}>{q}</button>)}</div></div>
        </div>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <div><div className="label">File names</div><div className="seg"><button className={name === 'raw' ? 'on' : ''} onClick={() => setName('raw')}>Raw name</button><button className={name === 'photoId' ? 'on' : ''} onClick={() => setName('photoId')}>Photo ID</button><button className={name === 'title' ? 'on' : ''} onClick={() => setName('title')}>Title</button></div></div>
          <div><div className="label">Data file</div><div className="seg"><button className={data === 'csv' ? 'on' : ''} onClick={() => setData('csv')}>CSV (Excel)</button><button className={data === 'json' ? 'on' : ''} onClick={() => setData('json')}>JSON</button><button className={data === 'none' ? 'on' : ''} onClick={() => setData('none')}>None</button></div></div>
        </div>
        <label className="check"><input type="checkbox" checked={gps} disabled={data === 'none'} onChange={(e) => setGps(e.target.checked)} />Positions in the data file (never for private places)</label>
        <label className="check"><input type="checkbox" checked={keepMeta} onChange={(e) => setKeepMeta(e.target.checked)} />Creator, copyright, title and camera inside the images</label>
      </div>
    </Dialog>
  )
}

export { cmd }
