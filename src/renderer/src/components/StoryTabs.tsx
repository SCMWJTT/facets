// The Living Story Tree in the Inspector (0.10, Facets_0.10_Spec.md §8.1): the Story tab (its base layer), the Text tab
// (the General Perspective: headline, summary, narrative and the Story's own titles and captions for its photos), the
// Editorial tab (points, pins, requests) and the Milestones tab. Each works on the Story in focus (or the Collection).
import { useEffect, useMemo, useState } from 'react'
import type { NeedKind, Series, SeriesPart, Stage } from '@shared/types'
import { STAGES, STAGE_LABEL } from '@shared/types'
import { act, call, thumbUrl } from '../api'
import { editedStory, useStore } from '../store'
import { partPath, partPhotos } from '../logic'
import { parsePosition } from '../position'
import { parseTsv } from '../paste'
import { Icon } from './Icon'
import { Commit } from './Inspector'
import { PartEditor } from './SeriesEditor'
import { confirm, Dialog, prompt } from './ui'
import { seriesNumber } from '@shared/shortname'

const STAGE_HELP: Record<Stage, string> = {
  seed: 'An idea: few or no photos yet. A Seed Story never publishes.',
  growing: 'Being built: photos and text are still coming.',
  mature: 'Settled and told well; it can still grow.',
  resting: 'Settled or archived; it stays in the tree and can grow again.'
}
const NEED_KINDS: NeedKind[] = ['imagery', 'context', 'detail', 'narrative']

/** The Collection shown and the Story in focus (null = the Collection itself). */
function useFocus(seriesId: number | null): { s: Series | undefined; part: SeriesPart | undefined } {
  const s = useStore((st) => st.series.find((x) => x.id === seriesId))
  // Select the Story itself (a stable object), never a new wrapper, or the tab would redraw for ever.
  const part = useStore((st) => { const ed = editedStory(st); return ed && ed.s.id === seriesId ? ed.part : undefined })
  return { s, part }
}

function Head({ s, part }: { s: Series; part?: SeriesPart }) {
  return (
    <div className="ser-head" style={{ marginBottom: 6 }}>
      <button className="linkbtn mono" title="Edit the Collection" onClick={() => useStore.getState().set({ storyEdit: 'collection' })}>COL-{seriesNumber(s.publicId)}: {s.shortName || s.title}</button>
      {part && <><span className="muted"> › </span>{partPath(s, part.id)}</>}
    </div>
  )
}

const NoStory = ({ what }: { what: string }) => (
  <div className="muted" style={{ lineHeight: 1.5 }}>Click a Story (its heading in the middle, or its row on the left) to {what}.</div>
)

export function StageChoice({ value, onChange }: { value: Stage; onChange: (s: Stage) => void }) {
  return (
    <div>
      <div className="label">Stage <span className="hint">{STAGE_HELP[value]}</span></div>
      <div className="seg">{STAGES.map((k) => <button key={k} className={value === k ? 'on' : ''} title={STAGE_HELP[k]} onClick={() => onChange(k)}>{STAGE_LABEL[k]}</button>)}</div>
    </div>
  )
}

// ---------------------------------------------------------------- Story tab

/** The Story tab: the Story's base layer (what it is and what it is for), then everything 0.9 had on the Story. */
export function StoryTab({ seriesId }: { seriesId: number | null }) {
  const { s, part } = useFocus(seriesId)
  if (!s) return <div className="muted">Choose a Collection on the left.</div>
  if (!part) return <NoStory what="edit what it is about and what it is for" />
  return (
    <div className="series-editor col" key={part.id}>
      <Head s={s} part={part} />
      <NoPhotoIds s={s} part={part} />
      {part.reviewChanges > 0 && (
        <div className="ed-note warn"><Icon name="alert" size={12} /> {part.reviewChanges} change{part.reviewChanges === 1 ? '' : 's'} below since its narrative was written (child Stories added, renamed, moved or rewritten).
          <button className="linkbtn" onClick={() => useStore.getState().openDialog('editorialRequest', { type: 'scope', seriesId: s.id, partId: part.id })}>Ask a writer…</button></div>
      )}
      <BaseLayer s={s} part={part} />
      <PartEditor s={s} part={part} />
    </div>
  )
}

function BaseLayer({ s, part }: { s: Series; part: SeriesPart }) {
  const [newNeed, setNewNeed] = useState('')
  const [kind, setKind] = useState<NeedKind>('imagery')
  const upd = (patch: Record<string, unknown>): void => void act('updateStory', part.id, patch)
  const open = part.needs.filter((n) => !n.met).length
  return (
    <>
      <Commit label='Intention: "This Story shows / explores / documents ___"' value={part.intention} multiline rows={2} onCommit={(v) => upd({ intention: v })} />
      <StageChoice value={part.stage} onChange={(v) => upd({ stage: v })} />
      <div className="hsec">
        <div className="hname">Needs <span className="meta">what the Story still wants; {open} open · never published</span></div>
        {part.needs.map((n) => (
          <div key={n.id} className="need-row">
            <input type="checkbox" checked={n.met} title={n.met ? 'Met' : 'Still needed'} onChange={(e) => void act('updateStoryNeed', n.id, { met: e.target.checked })} />
            <span className={'need-text' + (n.met ? ' met' : '')}>{n.text}</span>
            <span className="need-kind">{n.kind}</span>
            <button className="iconbtn small" title="Remove" onClick={() => void act('deleteStoryNeed', n.id)}><Icon name="x" size={11} /></button>
          </div>
        ))}
        <div className="row" style={{ gap: 6 }}>
          <input className="field grow" placeholder="e.g. A frame of the bird in flight" value={newNeed} onChange={(e) => setNewNeed(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && newNeed.trim()) { void act('addStoryNeed', part.id, newNeed, kind); setNewNeed('') } }} />
          <select className="field" style={{ width: 110 }} value={kind} onChange={(e) => setKind(e.target.value as NeedKind)}>{NEED_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
          <button className="btn small" disabled={!newNeed.trim()} onClick={() => { void act('addStoryNeed', part.id, newNeed, kind); setNewNeed('') }}>Add</button>
        </div>
      </div>
      <Sources part={part} />
      <MapPosition part={part} />
    </>
  )
}

function Sources({ part }: { part: SeriesPart }) {
  const text = part.sources.map((x) => (x.url ? `${x.text} — ${x.url}` : x.text)).join('\n')
  return (
    <Commit label="Sources (one per line: text — https://link); published with the Story" value={text} multiline rows={Math.max(2, part.sources.length + 1)}
      onCommit={(v) => void act('updateStory', part.id, {
        sources: v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(.*?)\s*[—-]\s*(https?:\/\/\S+)$/.exec(l); return m ? { text: m[1].trim(), url: m[2] } : /^https?:\/\//.test(l) ? { text: l, url: l } : { text: l, url: '' } })
      })} />
  )
}

function MapPosition({ part }: { part: SeriesPart }) {
  const [t, setT] = useState('')
  const [bad, setBad] = useState(false)
  const set = (): void => {
    const p = parsePosition(t)
    if (!p) { setBad(true); return }
    setBad(false)
    setT('')
    void act('updateStory', part.id, { lat: p.lat, lon: p.lon })
  }
  return (
    <div className="hsec">
      <div className="hname">Map position <span className="meta">optional; else the cover's position (or the centre of its photos) is used on the Atlas</span></div>
      {part.lat !== null && part.lon !== null ? (
        <div className="row" style={{ gap: 8 }}>
          <span className="mono">{part.lat.toFixed(5)}, {part.lon.toFixed(5)}</span>
          <button className="linkbtn" onClick={() => void act('updateStory', part.id, { lat: null, lon: null })}>Use the photos' position again</button>
        </div>
      ) : <div className="muted" style={{ fontSize: 12 }}>Worked out from the photos.</div>}
      <div className="row" style={{ gap: 6 }}>
        <input className={'field grow' + (bad ? ' bad' : '')} placeholder="Paste a position (Google Maps, 10.65, -61.51 …)" value={t} onChange={(e) => { setT(e.target.value); setBad(false) }} onKeyDown={(e) => e.key === 'Enter' && set()} />
        <button className="btn small" disabled={!t.trim()} onClick={set}>Set</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Text tab (the General Perspective)

/** The Text tab: what readers see for this Story. (It is the Story's "General" Perspective; a second Perspective comes later.) */
export function TextTab({ seriesId }: { seriesId: number | null }) {
  const { s, part } = useFocus(seriesId)
  const [tab, setTab] = useState<'words' | 'photos'>('words')
  if (!s) return <div className="muted">Choose a Collection on the left.</div>
  if (!part) return <NoStory what="write its headline, summary, narrative and its own photo titles and captions" />
  const upd = (patch: Record<string, unknown>): void => void act('updateStory', part.id, patch)
  return (
    <div className="series-editor col" key={part.id}>
      <Head s={s} part={part} />
      <div className="seg" style={{ alignSelf: 'flex-start' }}>
        <button className={tab === 'words' ? 'on' : ''} onClick={() => setTab('words')}>Headline and narrative</button>
        <button className={tab === 'photos' ? 'on' : ''} onClick={() => setTab('photos')}>Photo texts ({Object.keys(part.texts).length} of {part.count})</button>
      </div>
      {tab === 'words' ? (
        <>
          <Commit label={`Headline (optional, up to 70 characters${part.headline ? `; ${part.headline.length} now` : ''}; else the Story's name shows)`} value={part.headline} field="headline" onCommit={(v) => upd({ headline: v })} />
          <Commit label={`Summary (one or two sentences${part.summary.length ? `, ${part.summary.length} characters` : ''}; the Atlas and cards use it)`} value={part.summary} field="summary" multiline rows={2}
            onCommit={(v) => void act('updateSeriesPart', s.id, part.id, { summary: v })} />
          <Commit label="Narrative (paragraphs; *italic*, **bold**, ## headings, links)" value={part.writeup} field="writeup" multiline rows={12}
            onCommit={(v) => void act('updateSeriesPart', s.id, part.id, { writeup: v })} />
          <div className="hsec">
            <div className="hname">For this Story's reader <span className="meta">optional: only when it differs from Settings › Editorial › General</span></div>
            <Commit label="Reader (who it is for)" value={part.readerNote} onCommit={(v) => upd({ readerNote: v })} />
            <Commit label="Takeaway (knowledge, appreciation, understanding, an experience…)" value={part.takeaway} onCommit={(v) => upd({ takeaway: v })} />
            <Commit label="What next for the reader (a visit, another Story…)" value={part.whatNext} onCommit={(v) => upd({ whatNext: v })} />
          </div>
        </>
      ) : <PhotoTexts s={s} part={part} />}
    </div>
  )
}

/**
 * The Story's own titles and captions for its photos (spec §4.3): shown in this Story on the site; the photo's own
 * text (greyed) shows everywhere else and wherever the Story has none. Paste from Excel: raw name, title, caption.
 */
function PhotoTexts({ s, part }: { s: Series; part: SeriesPart }) {
  const byId = useStore((st) => st.byId)
  const ids = useMemo(() => partPhotos(s, part.id, true), [s, part.id])
  const pins = new Set(part.pins.map((x) => x.photoId))
  const [only, setOnly] = useState<'all' | 'pinned' | 'empty'>(part.pins.length ? 'pinned' : 'all')
  const shown = ids.filter((id) => (only === 'pinned' ? pins.has(id) : only === 'empty' ? !part.texts[id] : true))
  const paste = async (): Promise<void> => {
    const rows = parseTsv(await navigator.clipboard.readText())
    const byRaw = new Map(ids.map((id) => [byId.get(id)?.rawKey.toLowerCase(), id]))
    const out = rows.map((r) => ({ id: byRaw.get(String(r[0] ?? '').trim().replace(/\.jpe?g$/i, '').toLowerCase()), title: r[1], caption: r[2] })).filter((r) => r.id !== undefined)
    if (!out.length) { useStore.getState().toast('Nothing to paste: copy three columns from Excel (raw name, title, caption) for photos of this Story', 'warn'); return }
    await act('setStoryPhotoTexts', part.id, out.map((r) => ({ photoId: r.id!, title: r.title ?? '', caption: r.caption ?? '' })))
  }
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <div className="seg">
          <button className={only === 'pinned' ? 'on' : ''} disabled={!pins.size} onClick={() => setOnly('pinned')}>Pinned ({pins.size})</button>
          <button className={only === 'empty' ? 'on' : ''} onClick={() => setOnly('empty')}>Without text</button>
          <button className={only === 'all' ? 'on' : ''} onClick={() => setOnly('all')}>All ({ids.length})</button>
        </div>
        <span className="grow" />
        <button className="btn small ghost" title="Paste from Excel: raw name, title, caption" onClick={() => void paste()}><Icon name="paste" size={12} />Paste</button>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Shown in this Story on the website. Leave empty to use the photo's own title and caption (in grey).</div>
      <div className="ptexts">
        {shown.map((id) => {
          const p = byId.get(id)
          if (!p) return null
          const t = part.texts[id] ?? { title: '', caption: '' }
          const u = thumbUrl(p.id, p.thumbVer)
          return (
            <div key={id} className="ptext">
              <div className="ptext-img" title={p.rawKey}>{u ? <img src={u} alt="" /> : null}{pins.has(id) && <span className="ptext-pin"><Icon name="pushpin" size={11} fill /></span>}</div>
              <div className="col grow" style={{ gap: 3, minWidth: 0 }}>
                <InlineField value={t.title} placeholder={p.title || 'Title in this Story'} onCommit={(v) => void act('setStoryPhotoTexts', part.id, [{ photoId: id, title: v }])} />
                <InlineField value={t.caption} placeholder={p.caption || 'Caption in this Story'} multiline onCommit={(v) => void act('setStoryPhotoTexts', part.id, [{ photoId: id, caption: v }])} />
              </div>
            </div>
          )
        })}
        {!shown.length && <div className="muted">No photos here.</div>}
      </div>
    </>
  )
}

function InlineField({ value, placeholder, onCommit, multiline }: { value: string; placeholder: string; onCommit: (v: string) => void; multiline?: boolean }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = (): void => { if (v !== value) onCommit(v) }
  return multiline
    ? <textarea className="field" rows={2} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={done} />
    : <input className="field" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
}

// ---------------------------------------------------------------- Editorial tab

interface Req { id: number; requestId: string; type: string; status: string; title: string; createdAt: string; pending: number }

/** The Editorial tab: the working notes for writers (temporary, never published) and the requests that cover it. */
export function EditorialTab({ seriesId }: { seriesId: number | null }) {
  const { s, part } = useFocus(seriesId)
  const byId = useStore((st) => st.byId)
  const rev = useStore((st) => st.rev)
  const [reqs, setReqs] = useState<Req[]>([])
  const [state, setState] = useState<string | null>(null)
  useEffect(() => {
    if (!s) return
    void call<Req[]>('editorialRequests').then(setReqs).catch(() => setReqs([]))
    void call<{ collection: string; stories: Record<number, string> }>('editorialState', s.id).then((r) => setState(part ? r.stories[part.id] ?? null : r.collection)).catch(() => setState(null))
  }, [s, part, rev])
  if (!s) return <div className="muted">Choose a Collection on the left.</div>
  const words: Record<string, string> = { needs: 'Needs text', requested: 'Text requested (a request is open)', review: 'Text to review (Editorial module)', done: 'Text done' }
  const mine = reqs.filter((r) => r.title.startsWith(s.title) && (part ? r.title.includes(part.name) || r.type === 'collection' : true)).slice(0, 6)
  return (
    <div className="series-editor col" key={part?.id ?? 'c'}>
      <Head s={s} part={part} />
      {state && <div className={'ed-state ' + state}>{words[state] ?? state}</div>}
      <Commit label={part ? 'Points for the writer (what you want this write-up to say; private, never published)' : "Points for the writer about the whole Collection (private)"}
        value={part ? part.brief : s.brief} multiline rows={5}
        onCommit={(v) => (part ? void act('updateStory', part.id, { points: v }) : void act('updateSeries', s.id, { brief: v }))} />
      {part && (
        <div className="hsec">
          <div className="hname">Pinned photos <span className="meta">"this photo shows it best": pin them on the tiles (hover) or right-click › Editorial › Pin; never published</span></div>
          {!part.pins.length && <div className="muted" style={{ fontSize: 12 }}>None yet. Pin the photos the writer should build the Story around.</div>}
          {part.pins.map((pn) => {
            const p = byId.get(pn.photoId)
            const u = p ? thumbUrl(p.id, p.thumbVer) : null
            return (
              <div key={pn.photoId} className="pin-row">
                <div className="ptext-img" onClick={() => useStore.getState().select([pn.photoId], pn.photoId)} title={p?.rawKey}>{u ? <img src={u} alt="" /> : null}</div>
                <div className="grow"><InlineField value={pn.note} placeholder="Note for the writer (optional), e.g. the best view of the beak" onCommit={(v) => void act('setPinNote', part.id, pn.photoId, v)} /></div>
                <button className="iconbtn small" title="Unpin" onClick={() => void act('setPins', part.id, [pn.photoId], false)}><Icon name="x" size={11} /></button>
              </div>
            )
          })}
        </div>
      )}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn small primary" onClick={() => useStore.getState().openDialog('editorialRequest', part ? { type: 'story', seriesId: s.id, partId: part.id } : { type: 'collection', seriesId: s.id })}><Icon name="quill" size={13} />Editorial request…</button>
        {part && <button className="btn small ghost" onClick={() => useStore.getState().openDialog('identifyStory', { seriesId: s.id, partId: part.id })}><Icon name="eye" size={13} />Identify every photo…</button>}
        {part && (part.pins.length > 0 || part.brief.trim()) && <button className="btn small ghost" onClick={async () => { if (await confirm('Clear the points and pins?', 'They are working notes for writers. A closed request keeps its own copy in its folder. You can undo this.', 'Clear')) void act('clearPointsAndPins', [part.id], false) }}>Clear points and pins</button>}
      </div>
      {mine.length > 0 && (
        <div className="hsec">
          <div className="hname">Requests</div>
          {mine.map((r) => (
            <div key={r.id} className="pub-line"><span className="mono">{r.requestId}</span> {r.title} <span className="muted">· {r.status === 'answered' ? `${r.pending} to review` : r.status}</span>
              <button className="linkbtn" onClick={() => useStore.getState().set({ workspace: 'editorial' })}>Open</button></div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Milestones tab

interface Ms { id: number; name: string; note: string; publicNote: string; made: string; requestId: string | null; at: string }

export function MilestonesTab({ seriesId }: { seriesId: number | null }) {
  const { s, part } = useFocus(seriesId)
  const rev = useStore((st) => st.rev)
  const canUndo = useStore((st) => st.canUndo)
  const [list, setList] = useState<Ms[]>([])
  const [cmp, setCmp] = useState<Record<number, string[]>>({})
  const kind = part ? 'story' : 'collection'
  const id = part ? part.id : s?.id
  useEffect(() => { if (id !== undefined) void call<Ms[]>('milestones', kind, id).then(setList).catch(() => setList([])) }, [kind, id, rev, canUndo])
  if (!s || id === undefined) return <div className="muted">Choose a Collection on the left.</div>
  const MADE: Record<string, string> = { manual: 'marked by you', request: 'after an editorial request', publish: 'at a publish' }
  return (
    <div className="series-editor col" key={`${kind}${id}`}>
      <Head s={s} part={part} />
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>The growth rings of this {part ? 'Story' : 'Collection'}: made when a request closes, at each publish, and when you mark one. Go back to one in a single step (Undo brings you forward again); photos are never changed.</div>
      <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={async () => {
        const name = await prompt('Mark a milestone', '', 'A name for this state, e.g. "Before the return visit".', 'Mark')
        if (name !== null) void act('markMilestone', kind, id, { name })
      }}><Icon name="plus" size={13} />Mark milestone…</button>
      {!list.length && <div className="muted">No milestones yet.</div>}
      {list.map((m) => (
        <div key={m.id} className="ms-row">
          <div className="row" style={{ gap: 8 }}>
            <b>{m.name}</b><span className="muted" style={{ fontSize: 12 }}>{new Date(m.at).toLocaleString()} · {MADE[m.made] ?? m.made}{m.requestId ? ` (${m.requestId})` : ''}</span>
            <span className="grow" />
            <button className="linkbtn" onClick={async () => { const c = await call<string[]>('compareMilestone', m.id); setCmp({ ...cmp, [m.id]: c }) }}>Compare</button>
            <button className="linkbtn" onClick={async () => {
              const c = await call<string[]>('compareMilestone', m.id)
              if (await confirm(`Go back to "${m.name}"?`, `What changes: ${c.join(', ')}. Photos' own data never changes. Undo brings it forward again.`, 'Go back')) void act('goBackToMilestone', m.id)
            }}>Go back</button>
          </div>
          {cmp[m.id] && <div className="muted" style={{ fontSize: 12 }}>Since then: {cmp[m.id].join(' · ')}</div>}
          {part && <InlineField value={m.publicNote} placeholder='Public update note (optional, published with the Story), e.g. "Updated March 2027: the return visit"' onCommit={(v) => void act('updateMilestone', m.id, { publicNote: v })} />}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- the Collection's growth (Collection tab)

interface Coverage { stories: number; childStories: number; photos: number; inStories: number; pool: number; facets: string[]; places: string[]; from: string | null; to: string | null; lastGrown: string | null; openNeeds: { story: string; text: string }[] }

/** Origin, Coverage, Wanted and Stage (spec §4.4), shown at the top of the Collection editor. */
export function CollectionGrowth({ s }: { s: Series }) {
  const rev = useStore((st) => st.rev)
  const [c, setC] = useState<Coverage | null>(null)
  useEffect(() => { void call<Coverage>('coverage', s.id).then(setC).catch(() => setC(null)) }, [s, rev])
  return (
    <>
      {s.reviewChanges > 0 && (
        <div className="ed-note warn"><Icon name="alert" size={12} /> {s.reviewChanges} change{s.reviewChanges === 1 ? '' : 's'} to its Stories since the Scope was written.
          <button className="linkbtn" onClick={() => useStore.getState().openDialog('editorialRequest', { type: 'scope', seriesId: s.id })}>Ask a writer…</button></div>
      )}
      <Commit label="Origin (why it was started; written once, published)" value={s.origin} multiline rows={2} onCommit={(v) => void act('updateSeries', s.id, { origin: v })} />
      {c && (
        <div className="hsec">
          <div className="hname">Coverage <span className="meta">worked out by Facets</span></div>
          <div className="kv">
            <div className="k">Stories</div><div className="v">{c.stories}{c.childStories ? ` and ${c.childStories} child Stor${c.childStories === 1 ? 'y' : 'ies'}` : ''}</div>
            <div className="k">Photos</div><div className="v">{c.photos} ({c.inStories} in Stories, {c.pool} in the pool)</div>
            {c.facets.length > 0 && <><div className="k">Facets</div><div className="v">{c.facets.join(', ')}</div></>}
            {c.places.length > 0 && <><div className="k">Places</div><div className="v">{c.places.slice(0, 8).join(', ')}{c.places.length > 8 ? '…' : ''}</div></>}
            {c.from && <><div className="k">Dates</div><div className="v">{c.from}{c.to && c.to !== c.from ? ` to ${c.to}` : ''}</div></>}
            {c.lastGrown && <><div className="k">Last grown</div><div className="v">{new Date(c.lastGrown).toLocaleDateString()}</div></>}
          </div>
        </div>
      )}
      <Commit label="Wanted (Stories you plan; private)" value={s.wanted} multiline rows={2} onCommit={(v) => void act('updateSeries', s.id, { wanted: v })} />
      {c && c.openNeeds.length > 0 && <div className="muted" style={{ fontSize: 12 }}>Open needs of its Stories: {c.openNeeds.slice(0, 6).map((n) => `${n.story}: ${n.text}`).join(' · ')}{c.openNeeds.length > 6 ? ` · and ${c.openNeeds.length - 6} more` : ''}</div>}
      <StageChoice value={s.stage} onChange={(v) => void act('updateSeries', s.id, { stage: v })} />
    </>
  )
}

// ---------------------------------------------------------------- dialogs (0.10)

/** Story menu › Identify every photo… (spec §3.3): one name and status on every photo of the Story. */
export function IdentifyStoryDialog({ close, props }: { close: () => void; props: Record<string, unknown> }) {
  const s = useStore((st) => st.series.find((x) => x.id === props.seriesId))
  const part = s?.parts.find((p) => p.id === props.partId)
  const byId = useStore((st) => st.byId)
  const hasKids = !!s?.parts.some((p) => p.parentId === part?.id)
  const [kids, setKids] = useState(true)
  const ids = s && part ? partPhotos(s, part.id, kids) : []
  // Suggest the name most of its photos already have.
  const guess = useMemo(() => {
    const c = new Map<string, number>()
    for (const id of ids) for (const x of byId.get(id)?.identity ?? []) if (x.name.trim()) c.set(x.name.trim(), (c.get(x.name.trim()) ?? 0) + 1)
    return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  }, [ids.join(), byId]) // eslint-disable-line react-hooks/exhaustive-deps
  const [name, setName] = useState(guess)
  const [status, setStatus] = useState<'confirmed' | 'probable' | 'unknown'>('confirmed')
  const [kw, setKw] = useState('')
  if (!s || !part) return null
  const without = ids.filter((id) => !(byId.get(id)?.identity ?? []).some((x) => x.status === 'confirmed')).length
  const go = async (): Promise<void> => {
    await act('identifyStory', part.id, kids, { name: name.trim(), status, keyword: kw.trim() || undefined })
    close()
    if (props.back) useStore.getState().openDialog('editorialRequest', props.back as Record<string, unknown>)
  }
  return (
    <Dialog title="Identify every photo" sub={`${partPath(s, part.id)}: ${ids.length} photo${ids.length === 1 ? '' : 's'}, ${without} without a confirmed identity`} onClose={close}
      foot={<><span className="grow" /><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!name.trim()} onClick={() => void go()}>Add to every photo</button></>}>
      <div className="ed-form">
        <div><div className="label">What is in every photo</div><input className="field" autoFocus value={name} placeholder="e.g. Trinidad Motmot" onChange={(e) => setName(e.target.value)} /></div>
        <div className="row" style={{ gap: 12 }}>
          <div><div className="label">Status</div><div className="seg">{(['confirmed', 'probable', 'unknown'] as const).map((k) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div></div>
          {hasKids && <label className="check" style={{ alignSelf: 'flex-end' }}><input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} />Its child Stories too</label>}
        </div>
        <div><div className="label">Subject keyword too <span className="hint">optional, e.g. Birds &gt; Motmots &gt; Trinidad Motmot</span></div><input className="field" value={kw} onChange={(e) => setKw(e.target.value)} /></div>
        <div className="muted" style={{ fontSize: 12 }}>Photos that already have it keep their entry (a confirmed status wins). Nothing is removed. Writers name only what is confirmed.</div>
      </div>
    </Dialog>
  )
}

/** New Story (spec §8.2): three questions; everything else later. A Story can be made with no photos (a Seed). */
export function NewStoryDialog({ close, props }: { close: () => void; props: Record<string, unknown> }) {
  const s = useStore((st) => st.series.find((x) => x.id === props.seriesId))
  const selected = useStore((st) => st.selected)
  const [name, setName] = useState('')
  const [intention, setIntention] = useState('')
  const [reader, setReader] = useState('')
  const [withSel, setWithSel] = useState(true)
  if (!s) return null
  const parentId = (props.parentId as number | null) ?? null
  const parent = parentId !== null ? s.parts.find((p) => p.id === parentId) : undefined
  const sel = [...selected].filter((id) => s.members.includes(id))
  const go = async (): Promise<void> => {
    const r = withSel && sel.length ? await act('storyFromPhotos', s.id, sel, name.trim(), parentId) : await act('createSeriesPart', s.id, parentId, name.trim())
    const id = r?.data as number | undefined
    if (!id) return
    if (intention.trim() || reader.trim()) await act('updateStory', id, { intention, readerNote: reader })
    useStore.getState().set({ partFocus: id, storyEdit: id })
    useStore.getState().openInspector('story')
    close()
  }
  return (
    <Dialog title={parent ? `New Story in "${parent.name}"` : 'New Story'} sub={`${s.title}. Everything else (Facets, cover, text) can come later.`} onClose={close}
      foot={<><span className="grow" /><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!name.trim()} onClick={() => void go()}>Make the Story</button></>}>
      <div className="ed-form">
        <div><div className="label">What is it about? <span className="hint">its name</span></div><input className="field" autoFocus value={name} placeholder="e.g. Motmots of the Main Ridge" onChange={(e) => setName(e.target.value)} /></div>
        <div><div className="label">Why does it exist? <span className="hint">"This Story shows / explores / documents ___"</span></div><textarea className="field" rows={2} value={intention} onChange={(e) => setIntention(e.target.value)} /></div>
        <div><div className="label">Who is it for? <span className="hint">optional; else the General reader in Settings › Editorial</span></div><input className="field" value={reader} onChange={(e) => setReader(e.target.value)} /></div>
        {sel.length > 0 ? <label className="check"><input type="checkbox" checked={withSel} onChange={(e) => setWithSel(e.target.checked)} />With the {sel.length} selected photo{sel.length === 1 ? '' : 's'}</label>
          : <div className="muted" style={{ fontSize: 12 }}>No photos selected: it starts as a <b>Seed</b> (an idea). Add photos when you have them; its Needs can say what is wanted.</div>}
      </div>
    </Dialog>
  )
}

/** 0.10.1: photos without a Photo ID never publish; say so where the Story is edited, with the way to fix it. */
function NoPhotoIds({ s, part }: { s: Series; part: SeriesPart }) {
  const byId = useStore((st) => st.byId)
  const ids = partPhotos(s, part.id, true).filter((id) => { const p = byId.get(id); return p && !p.publicId })
  if (!ids.length) return null
  return (
    <div className="ed-note warn"><Icon name="alert" size={12} /> {ids.length} of its photos {ids.length === 1 ? 'has' : 'have'} no Photo ID, so {ids.length === 1 ? 'it' : 'they'} cannot publish.
      <button className="linkbtn" onClick={() => useStore.getState().select(ids, ids[0])}>Select them</button>, then Organise › New Shoot from Selection (if they have no Shoot) and Organise › Assign Photo IDs.</div>
  )
}
