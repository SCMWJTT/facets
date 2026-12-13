import { useEffect, useMemo, useRef, useState } from 'react'
import { ImageObjectsTab } from './ImageObjects'
import { PhotoWebsites, WhereIsIt } from './Websites'
import type { EditableField, HistoryEntry, Identity, PhotoRow, TextMode } from '@shared/types'
import { findPaths } from '@shared/kwpath'
import { LOCATION_STATES } from '@shared/types'
import { act, call, thumbUrl } from '../api'
import { editedStory, useStore } from '../store'
import { fmtCaptured, pathLabel, useCtx, visibleTrees, type Ctx } from '../logic'
import { Icon, facetColor, treeIcon } from './Icon'
import { Stars, confirm, openMenu } from './ui'
import { INSPECTORS, tabsFor, toggleTab, moveTab, type InspectorKey, type ModuleKey } from '../inspectors'
import { openPicker } from './NodePicker'
import { MapPanel, distanceM } from './MapPanel'
import { PhotoSeriesTab, SeriesEditor } from './SeriesEditor'
import { EditorialTab, MilestonesTab, StoryTab, TextTab } from './StoryTabs'
import * as cmd from '../commands'

function shared<T>(photos: PhotoRow[], get: (p: PhotoRow) => T): { value: T | null; mixed: boolean } {
  if (!photos.length) return { value: null, mixed: false }
  const first = get(photos[0])
  for (const p of photos) if (get(p) !== first) return { value: null, mixed: true }
  return { value: first, mixed: false }
}

/**
 * The right-hand panel (0.9, Overhaul 2 §5): small separate tabs, each doing one job; each module remembers its own
 * tabs and order (+ menu, View › Inspectors). In the Collections module (`seriesModule` = the Collection shown) the
 * Collection tab edits the Collection or the Story in focus; the other tabs act on the photos selected. Modules with
 * their own objects (Hierarchies, Publish, Registry) pass the bodies of their own tabs in `custom`.
 */
export function Inspector({ seriesModule, custom }: { seriesModule?: number | null; custom?: Partial<Record<InspectorKey, React.ReactNode>> } = {}) {
  const inModule = seriesModule !== undefined
  const selected = useStore((s) => s.selected)
  const byId = useStore((s) => s.byId)
  const workspace = useStore((s) => s.workspace) as ModuleKey
  const chosen = useStore((s) => s.ui.inspTabs)
  const curByModule = useStore((s) => s.ui.inspCur)
  const wide = useStore((s) => s.ui.inspWidth > 620)
  const setUi = useStore((s) => s.setUi)
  const ctx = useCtx()
  const photos = useMemo(() => [...selected].map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p), [selected, byId])
  const active = useActiveSeries(photos)
  const seriesId = inModule ? seriesModule : active

  const tabs = tabsFor(workspace, chosen)
  const cur = tabs.includes(curByModule[workspace] as InspectorKey) ? (curByModule[workspace] as InspectorKey) : tabs[0]
  const choose = (k: InspectorKey): void => setUi({ inspCur: { ...curByModule, [workspace]: k } })
  const tabMenu = (e: React.MouseEvent): void => {
    openMenu(e, [
      { head: 'Inspectors in this module' },
      ...INSPECTORS.map((i) => ({
        label: `${tabs.includes(i.key) ? '✓ ' : '\u2003'}${i.label}`,
        onClick: () => setUi({ inspTabs: toggleTab(workspace, chosen, i.key) })
      })),
      { sep: true },
      { label: 'Move this tab left', icon: 'left', onClick: () => setUi({ inspTabs: moveTab(workspace, chosen, cur, -1) }) },
      { label: 'Move this tab right', icon: 'right', onClick: () => setUi({ inspTabs: moveTab(workspace, chosen, cur, 1) }) },
      { label: 'Back to this module’s usual tabs', icon: 'reset', onClick: () => { const c = { ...chosen }; delete c[workspace]; setUi({ inspTabs: c }) } }
    ])
  }
  const photoTab = INSPECTORS.find((i) => i.key === cur)?.works.startsWith('photos') && !(cur === 'collection')
  const empty = (
    <div className="insp-body" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <div className="muted" style={{ maxWidth: 230 }}>
        <div style={{ marginBottom: 10, color: 'var(--text4)' }}><Icon name="image" size={30} stroke={1.2} /></div>
        Select photos to describe, classify and place them. Select several to edit them together.
      </div>
    </div>
  )
  const body = (): React.ReactNode => {
    if (custom && cur in custom) return custom[cur]
    // 0.10: in the Collections module the Collection tab edits the Collection; the Story, Text, Editorial and
    // Milestones tabs work on the Story in focus (or the Collection).
    if (cur === 'collection') return inModule ? (seriesId !== null ? <SeriesEditor key={seriesId} id={seriesId} noMembers /> : <div className="muted">Choose a Collection on the left.</div>) : photos.length || seriesId !== null ? <PhotoSeriesTab photos={photos} seriesId={seriesId} /> : null
    if (cur === 'story') return <StoryTab seriesId={seriesId} />
    if (cur === 'text') return <TextTab seriesId={seriesId} />
    if (cur === 'editorial') return <EditorialTab seriesId={seriesId} />
    if (cur === 'milestones') return <MilestonesTab seriesId={seriesId} />
    if (cur === 'imageObjects') return <ImageObjectsTab seriesId={seriesId} photos={photos} />
    if (cur === 'sites') return <SitesTab seriesId={seriesId} />
    if (cur === 'keyword' || cur === 'publishItem' || cur === 'idRecord') return <div className="muted">This Inspector works in its own module ({cur === 'keyword' ? 'Hierarchies' : cur === 'publishItem' ? 'Publish' : 'Registry'}).</div>
    if (!photos.length) return null
    switch (cur) {
      case 'describe': return <Describe photos={photos} />
      case 'keywords': return <KeywordsTab photos={photos} ctx={ctx} />
      case 'locate': return <Locate photos={photos} ctx={ctx} />
      case 'shoot': return <ShootTab photos={photos} ctx={ctx} />
      case 'websites': return <PhotoWebsites photos={photos} ctx={ctx} />
      case 'writers': return <ForWriters photos={photos} ctx={ctx} />
      case 'camera': return <Camera photos={photos} />
      case 'history': return <History photos={photos} />
      case 'preview': return <BigPreview photos={photos} />
    }
    return null
  }
  const content = body()
  return (
    <>
      <div className="insp-tabs small">
        {tabs.map((k) => (
          <button key={k} className={cur === k ? 'on' : ''} onClick={() => choose(k)} onContextMenu={(e) => { choose(k); tabMenu(e) }}>{INSPECTORS.find((i) => i.key === k)?.label}</button>
        ))}
        <button className="iconbtn small" title="Show or hide Inspectors in this module" onClick={tabMenu}><Icon name="plus" size={12} /></button>
        <span className="grow" />
        <button className="iconbtn small" title={wide ? 'Make the panel narrower' : 'Widen the panel'} onClick={() => setUi({ inspWidth: wide ? 340 : Math.round(window.innerWidth * 0.5) })}><Icon name={wide ? 'right' : 'left'} size={13} /></button>
      </div>
      {photoTab && photos.length > 0 && cur !== 'preview' && <Head photos={photos} />}
      {content === null ? empty : (
        <div className={'insp-body' + (wide && cur === 'describe' ? ' two-col' : '')} key={cur}>
          {content}
        </div>
      )}
    </>
  )
}

/** Keywords (0.9): quick keywords and the Facet trees; the tile's keyword count opens it. */
function KeywordsTab({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const focus = useStore((s) => s.inspFocus)
  useEffect(() => { if (focus === 'keywords') useStore.getState().set({ inspFocus: null }) }, [focus])
  return (
    <>
      <QuickKeywords photos={photos} />
      <Classify photos={photos} ctx={ctx} />
    </>
  )
}

/** Camera (0.9): what the camera and the file say, read only. */
function Camera({ photos }: { photos: PhotoRow[] }) {
  const p = photos[0]
  const rows: [string, string][] = [
    ['Camera', p.cameraBody || '—'], ['Lens', p.lens || '—'],
    ['Exposure', [p.focal ? `${p.focal} mm` : '', p.aperture ? `f/${p.aperture}` : '', p.shutter ? `${p.shutter} s` : '', p.iso ? `ISO ${p.iso}` : ''].filter(Boolean).join(' · ') || '—'],
    ['Size', p.width ? `${p.width} × ${p.height} pixels` : '—'], ['Taken', fmtCaptured(p.captured) || '—'], ['Imported', new Date(p.importedAt).toLocaleString()],
    ['Raw key', p.rawKey + (p.variantNo ? ` (variant ${p.variantNo + 1})` : '')], ['File', p.filePath + (p.fileOffline ? ' (offline)' : '')]
  ]
  return (
    <>
      {photos.length > 1 && <div className="muted">Showing the first of {photos.length} selected photos.</div>}
      <div className="kv">{rows.flatMap(([k, v]) => [<div key={k} className="k">{k}</div>, <div key={k + 'v'} className="v mono">{v}</div>])}</div>
      <button className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => void call('revealFile', p.filePath)}><Icon name="folder" size={13} />Show in Explorer</button>
    </>
  )
}

/** Series module: what the Series tab edits. */
function ModuleTarget() {
  const story = useStore((s) => !!editedStory(s)?.part)
  return <>{story ? 'Editing the Story in focus' : 'Editing the whole Collection'}</>
}


/** Which Series the Series tab edits: the one chosen last if the selection is in it, otherwise the selection's first Series,
 *  otherwise the Series being shown. It does not change when you click photos inside the same Series. */
export function useActiveSeries(photos: PhotoRow[]): number | null {
  const target = useStore((s) => s.seriesTarget)
  const source = useStore((s) => s.source)
  const series = useStore((s) => s.series)
  const live = (id: number | null): boolean => id !== null && series.some((x) => x.id === id)
  const counts = new Map<number, number>()
  for (const p of photos) for (const sid of p.series) counts.set(sid, (counts.get(sid) ?? 0) + 1)
  if (live(target) && (counts.has(target!) || !photos.length)) return target
  if (counts.size) return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
  if (source.kind === 'series' && live(source.id)) return source.id
  if (!photos.length && live(target)) return target
  return null
}

/** A large view of the selected photo at the top of Details. Arrows (or the left and right keys) step through the selection;
 *  with one photo selected they move to the next photo shown. Drag the bottom edge to change its height. */
function BigPreview({ photos }: { photos: PhotoRow[] }) {
  const focusId = useStore((s) => s.focusId)
  const h = useStore((s) => s.ui.previewH)
  const ordered = useMemo(() => {
    const order = new Map(cmd.displayedIds().map((id, i) => [id, i]))
    return [...photos].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9))
  }, [photos])
  const idx = Math.max(0, ordered.findIndex((p) => p.id === focusId))
  const p = ordered[idx]
  const many = ordered.length > 1
  const step = (d: number): void => {
    const s = useStore.getState()
    if (many) {
      const n = ordered[(idx + d + ordered.length) % ordered.length]
      s.set({ focusId: n.id })
    } else {
      const ids = cmd.displayedIds()
      const i = ids.indexOf(p.id)
      const n = ids[i + d]
      if (n !== undefined) s.select([n], n)
    }
  }
  const startResize = (e: React.MouseEvent): void => {
    e.preventDefault()
    const y0 = e.clientY
    const h0 = useStore.getState().ui.previewH
    const move = (ev: MouseEvent): void => useStore.getState().setUi({ previewH: Math.round(Math.max(90, Math.min(window.innerHeight - 220, h0 + ev.clientY - y0))) })
    const up = (): void => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  if (!p) return null
  const u = thumbUrl(p.id, p.thumbVer, 'p') ?? thumbUrl(p.id, p.thumbVer)
  return (
    <div className="big-preview" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(-1) } else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(1) } }}>
      <div className="bp-img" style={{ height: h }} onDoubleClick={() => useStore.getState().set({ view: 'single', workspace: 'library' })} title="Double-click to open in the single view. Left and right arrow keys step through the selection.">
        {u ? <img key={p.id} src={u} alt="" /> : <div className="ph" />}
        <button className="navb l" onClick={() => step(-1)} title={many ? 'Previous selected photo' : 'Previous photo'}><Icon name="left" size={18} /></button>
        <button className="navb r" onClick={() => step(1)} title={many ? 'Next selected photo' : 'Next photo'}><Icon name="right" size={18} /></button>
      </div>
      <div className="bp-cap">
        <b>{p.title || 'Untitled'}</b>
        <span className="muted mono">{p.publicId ?? p.rawKey}</span>
        <span className="grow" />
        <span className="muted">{many ? `${idx + 1} of ${ordered.length} selected` : 'Changes apply to this photo'}</span>
      </div>
      <div className="bp-handle" onMouseDown={startResize} title="Drag to change the preview height" />
    </div>
  )
}

function Head({ photos }: { photos: PhotoRow[] }) {
  const p = photos[0]
  const many = photos.length > 1
  return (
    <div className="insp-head">
      {many ? (
        <div className="stack">
          {photos.slice(0, 3).reverse().map((x, i) => {
            const u = thumbUrl(x.id, x.thumbVer)
            return u ? <img key={x.id} src={u} style={{ left: (2 - i) * 5 - 5, top: (2 - i) * -3 + 3, transform: `rotate(${(i - 1) * 4}deg)` }} alt="" /> : null
          })}
        </div>
      ) : thumbUrl(p.id, p.thumbVer) ? <img src={thumbUrl(p.id, p.thumbVer)!} alt="" /> : <div style={{ width: 64, height: 48, background: 'var(--bg2)', borderRadius: 5 }} />}
      <div>
        <div className="t">{many ? `${photos.length.toLocaleString()} photos` : p.title || 'Untitled'}</div>
        <div className="s">{many ? 'Changes apply to all selected' : p.publicId ?? p.rawKey}</div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Describe

function TextField({ photos, field, label, limit, multiline, rows = 3 }: { photos: PhotoRow[]; field: EditableField; label: string; limit?: number; multiline?: boolean; rows?: number }) {
  const sv = shared(photos, (p) => (p as unknown as Record<string, string>)[field])
  const many = photos.length > 1
  const [val, setVal] = useState(sv.value ?? '')
  const [mode, setMode] = useState<TextMode>('replace')
  const [find, setFind] = useState('')
  const [dirty, setDirty] = useState(false)
  const ids = photos.map((p) => p.id).join(',')
  useEffect(() => { setVal(sv.value ?? ''); setDirty(false) }, [ids, sv.value]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMode('replace'); setFind('') }, [ids])

  const commit = (): void => {
    if (!dirty) return
    setDirty(false)
    if (mode === 'replace' && !many && val === (sv.value ?? '')) return
    if (mode === 'findReplace' && !find) return
    void act('editFields', photos.map((p) => p.id), [{ field, value: mode === 'replace' ? val : val, mode, find }], `Edit ${label.toLowerCase()}`).then(() => {
      if (mode !== 'replace') { setVal(''); setFind('') }
    })
  }
  const revert = (): void => { setVal(sv.value ?? ''); setDirty(false) }
  const common = {
    className: 'field' + (sv.mixed && mode === 'replace' ? ' multi-ph' : ''),
    value: val,
    spellCheck: true,
    placeholder: sv.mixed && mode === 'replace' ? 'Multiple values' : mode === 'prepend' ? 'Text to add at the start' : mode === 'append' ? 'Text to add at the end' : mode === 'findReplace' ? 'Replace with' : '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setVal(e.target.value); setDirty(true) },
    onBlur: commit
  }
  const len = mode === 'replace' ? val.length : 0
  return (
    <div>
      <div className="label">
        {label}
        {limit && mode === 'replace' && <span className={'hint' + (len > limit ? ' over' : '')}>{len}/{limit}</span>}
      </div>
      {mode === 'findReplace' && <input className="field" style={{ marginBottom: 6 }} placeholder="Find" value={find} onChange={(e) => { setFind(e.target.value); setDirty(true) }} />}
      {multiline ? (
        <textarea {...common} rows={rows} onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); commit() } if (e.key === 'Escape') revert() }} />
      ) : (
        <input {...common} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); (e.target as HTMLInputElement).blur() } if (e.key === 'Escape') revert() }} />
      )}
      {many && (
        <div className="modebar">
          <div className="seg">
            {(['replace', 'prepend', 'append', 'findReplace'] as TextMode[]).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setVal(m === 'replace' ? sv.value ?? '' : ''); setDirty(false) }}>
                {{ replace: 'Replace', prepend: 'Add to start', append: 'Add to end', findReplace: 'Find & replace' }[m]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Describe({ photos }: { photos: PhotoRow[] }) {
  const ids = photos.map((p) => p.id)
  const rating = shared(photos, (p) => p.rating)
  const [rights, setRights] = useState(false)
  return (
    <>
      <TextField photos={photos} field="title" label="Title" />
      {photos.length > 1 && <TitleMaker photos={photos} />}
      <TextField photos={photos} field="caption" label="Caption" limit={240} multiline rows={2} />
      <TextField photos={photos} field="note" label="Description" multiline rows={5} />
      <TextField photos={photos} field="alt" label="Alt text" limit={150} multiline rows={2} />
      <div>
        <div className="label">Rating {rating.mixed && <span className="hint">multiple values</span>}</div>
        <Stars value={rating.value} size={18} onChange={(n) => void act('editFields', ids, [{ field: 'rating', value: n }], `Rating ${n}`)} />
      </div>
      <Flags photos={photos} />
      <div>
        <button className="btn ghost small" style={{ paddingLeft: 0 }} onClick={() => setRights(!rights)}>
          <Icon name={rights ? 'down' : 'right'} size={12} stroke={2} /> Rights and credit
        </button>
        {rights && (
          <div className="col" style={{ marginTop: 10 }}>
            <TextField photos={photos} field="creator" label="Creator" />
            <TextField photos={photos} field="copyright" label="Copyright" />
            <TextField photos={photos} field="licence" label="Licence" />
            <TextField photos={photos} field="credit" label="Credit line" />
          </div>
        )}
      </div>
    </>
  )
}

/**
 * Title maker (0.7.0): one title for several photos, numbered in the order shown in the grid ("Pelicans at Crown Point 1, 2…")
 * or all the same. One undo step. When the photos are all in one Part, the box starts with the Part's name.
 */
function TitleMaker({ photos }: { photos: PhotoRow[] }) {
  const series = useStore((s) => s.series)
  const focus = useStore((s) => s.partFocus)
  const target = useStore((s) => s.seriesTarget)
  const workspace = useStore((s) => s.workspace)
  const suggestion = useMemo(() => {
    const ids = photos.map((p) => p.id)
    const pool = workspace === 'series' ? series.filter((x) => x.id === target) : series.filter((x) => ids.every((id) => x.members.includes(id)))
    for (const x of pool) {
      if (workspace === 'series' && typeof focus === 'number') {
        const p = x.parts.find((y) => y.id === focus)
        if (p && ids.every((id) => p.members.includes(id))) return p.name
      }
      const common = x.parts.filter((p) => ids.every((id) => p.members.includes(id)))
      if (common.length === 1) return common[0].name
    }
    return ''
  }, [photos, series, focus, target, workspace])
  const [text, setText] = useState(suggestion)
  const [numbered, setNumbered] = useState(true)
  useEffect(() => setText(suggestion), [suggestion])
  const apply = async (): Promise<void> => {
    const t = text.trim()
    if (!t) return
    const order = new Map(cmd.displayedIds().map((id, i) => [id, i]))
    const ids = [...photos].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9)).map((p) => p.id)
    const had = photos.filter((p) => p.title.trim()).length
    if (had && !(await confirm(`Replace ${had} existing title${had === 1 ? '' : 's'}?`, `${had} of the ${photos.length} photos already have a title. They will become ${numbered ? `"${t} 1", "${t} 2"… in the order shown` : `"${t}"`}. You can undo this.`, 'Apply'))) return
    await act('applyTitles', ids, t, numbered)
  }
  return (
    <div className="title-maker">
      <div className="label">Title maker <span className="hint">{photos.length} photos</span></div>
      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
        <input className="field grow" placeholder="e.g. Pelicans at Crown Point" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void apply() }} />
        <label className="check" title="Add 1, 2, 3… in the order shown in the grid"><input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />Number them</label>
        <button className="btn small" disabled={!text.trim()} onClick={() => void apply()}>Apply</button>
      </div>
    </div>
  )
}

function Flags({ photos }: { photos: PhotoRow[] }) {
  const ids = photos.map((p) => p.id)
  const flag = (field: EditableField, label: string, get: (p: PhotoRow) => boolean) => {
    const sv = shared(photos, get)
    return (
      <label className="check">
        <input type="checkbox" checked={!!sv.value} ref={(el) => { if (el) el.indeterminate = sv.mixed }}
          onChange={(e) => void act('editFields', ids, [{ field, value: e.target.checked }], label)} />
        {label}
      </label>
    )
  }
  return (
    <div>
      <div className="label">Flags</div>
      {flag('people', 'Shows identifiable people', (p) => p.people)}
      {flag('privatePlace', 'Private place (never publish the position or place name)', (p) => p.privatePlace)}
    </div>
  )
}

// ---------------------------------------------------------------- quick keywords (0.5.0)

/** Type loose keywords separated by commas. They go to Subject › Unsorted, to be moved or merged later in Hierarchies. */
function QuickKeywords({ photos }: { photos: PhotoRow[] }) {
  const [text, setText] = useState('')
  const add = async (): Promise<void> => {
    const words = text.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean)
    if (!words.length) return
    const r = await act('quickKeywords', photos.map((p) => p.id), words)
    if (r?.ok) setText('')
  }
  return (
    <div className="hsec quick-kw">
      <div className="hname">Quick keywords <span className="meta">separate with commas · a path like Birds &gt; Hummingbirds &gt; Copper-rumped keeps its structure</span></div>
      <div className="row" style={{ gap: 6 }}>
        <input className="field grow" value={text} placeholder="e.g. heron, mangrove, Birds > Herons > Green Heron" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void add() } }} />
        <button className="btn small" disabled={!text.trim()} onClick={() => void add()}>Add{photos.length > 1 ? ` to ${photos.length}` : ''}</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- for writers (0.8.0, Editorial Exchange)

/**
 * Private notes for writers and "What's in it": the owner's identification of each subject in the photo, with an
 * optional marked area. Sent in editorial requests; never published, never written into published images.
 */
function ForWriters({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const one = photos.length === 1 ? photos[0] : null
  const briefs = [...new Set(photos.map((p) => p.brief))]
  const paths = useMemo(() => [...new Set(photos.flatMap((p) => findPaths(`${p.brief}\n${p.note}\n${p.caption}`)))].slice(0, 8), [photos])
  const setIdentity = (identity: Identity[]): void => { if (one) void act('setPhotoEditorial', [one.id], { identity }) }
  const upd = (i: number, patch: Partial<Identity>): void => { if (one) setIdentity(one.identity.map((x, j) => (j === i ? { ...x, ...patch } : x))) }
  return (
    <div className="hsec for-writers">
      <div className="hname">For writers <span className="meta">private: sent in editorial requests, never published</span></div>
      <Commit label={`Brief${briefs.length > 1 ? ' (different on the selected photos)' : ''}`} value={briefs.length === 1 ? briefs[0] : ''} multiline rows={2}
        onCommit={(v) => void act('setPhotoEditorial', photos.map((p) => p.id), { brief: v })} />
      {one && (
        <div>
          <div className="label">What's in it <span className="hint">your identification; mark where it is so a writer can see it</span></div>
          {one.identity.map((x, i) => {
            const node = x.node !== null ? ctx.nodeById.get(x.node) : undefined
            return (
              <div key={i} className="ident-row">
                <span className="ident-no">{i + 1}</span>
                <input className="field grow" defaultValue={x.name} placeholder="e.g. Brown Pelican" onBlur={(e) => { if (e.target.value !== x.name) upd(i, { name: e.target.value }) }} />
                <select className="field" value={x.status} onChange={(e) => upd(i, { status: e.target.value as Identity['status'] })} title="Confirmed: writers may name it. Probable or unknown: they describe it neutrally">
                  <option value="confirmed">Confirmed</option><option value="probable">Probable</option><option value="unknown">Unknown</option>
                </select>
                <button className={'iconbtn small' + (x.box ? ' on' : '')} title={x.box ? 'Area marked: click to change' : 'Mark where it is in the photo'} onClick={() => useStore.getState().openDialog('marks', { id: one.id, index: i })}><Icon name="crop" size={13} /></button>
                <button className="iconbtn small" title={node ? `Keyword: ${pathLabel(node.id, ctx.nodeById)} (click to change)` : 'Link a keyword'}
                  onClick={(e) => { const t = ctx.trees.find((h) => h.key === 'subject'); if (t) openPicker(e.currentTarget, t, (nid) => upd(i, { node: nid, name: x.name || ctx.nodeById.get(nid)?.label || '' }), async (labels) => { const r = await act('createPath', t.id, labels, []); if (r?.data) upd(i, { node: r.data as number }) }) }}>
                  <Icon name="tag" size={13} />
                </button>
                <button className="iconbtn small" title="Remove" onClick={() => setIdentity(one.identity.filter((_, j) => j !== i))}><Icon name="x" size={12} /></button>
              </div>
            )
          })}
          <button className="btn small ghost" onClick={() => setIdentity([...one.identity, { name: '', status: 'confirmed', node: null, note: '', box: null }])}><Icon name="plus" size={13} />Add a subject</button>
        </div>
      )}
      {!one && photos.length > 1 && <SharedIdentities photos={photos} />}
      {paths.length > 0 && (
        <div className="kw-paths">
          <div className="label">Keyword paths in the text <span className="hint">click to add as keywords</span></div>
          <div className="chips">
            {paths.map((pth) => <button key={pth} className="chip addable" title="Add this keyword to the selected photos (missing levels are made)" onClick={() => void act('quickKeywords', photos.map((p) => p.id), [pth])}>{pth.replace(/ > /g, ' › ')} <Icon name="plus" size={10} /></button>)}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * "What's in it" for several photos (0.10, spec §3.3): the entries they have, "on 4 of 10" for those only some have;
 * add one entry to all selected (name, status, optional Subject keyword path) or remove one from all.
 */
function SharedIdentities({ photos }: { photos: PhotoRow[] }) {
  const [name, setName] = useState('')
  const [status, setStatus] = useState<Identity['status']>('confirmed')
  const [kw, setKw] = useState('')
  const ids = photos.map((p) => p.id)
  const counts = new Map<string, { name: string; n: number; confirmed: number }>()
  for (const p of photos) for (const x of p.identity) {
    if (!x.name.trim()) continue
    const k = x.name.trim().toLowerCase()
    const c = counts.get(k) ?? { name: x.name.trim(), n: 0, confirmed: 0 }
    c.n++
    if (x.status === 'confirmed') c.confirmed++
    counts.set(k, c)
  }
  const none = photos.filter((p) => !p.identity.some((x) => x.status === 'confirmed')).length
  const add = (): void => { if (name.trim()) { void act('addIdentityToAll', ids, { name: name.trim(), status, keyword: kw.trim() || undefined }); setName(''); setKw('') } }
  return (
    <div>
      <div className="label">What's in them <span className="hint">{photos.length} photos selected{none ? ` · ${none} without a confirmed identity` : ''}</span></div>
      {[...counts.values()].sort((a, b) => b.n - a.n).map((c) => (
        <div key={c.name} className="ident-row">
          <span className="grow">{c.name}</span>
          <span className="muted" style={{ fontSize: 12 }}>{c.n === photos.length ? 'on all' : `on ${c.n} of ${photos.length}`}{c.confirmed < c.n ? ` (${c.confirmed} confirmed)` : ''}</span>
          {c.n < photos.length || c.confirmed < c.n ? <button className="linkbtn" title="Add it (confirmed) to every selected photo" onClick={() => void act('addIdentityToAll', ids, { name: c.name, status: 'confirmed' })}>Add to all</button> : null}
          <button className="iconbtn small" title="Remove it from every selected photo" onClick={() => void act('removeIdentityFromAll', ids, c.name)}><Icon name="x" size={12} /></button>
        </div>
      ))}
      <div className="row" style={{ gap: 6, marginTop: 4 }}>
        <input className="field grow" placeholder="e.g. Trinidad Motmot" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select className="field" style={{ width: 100 }} value={status} onChange={(e) => setStatus(e.target.value as Identity['status'])}><option value="confirmed">Confirmed</option><option value="probable">Probable</option><option value="unknown">Unknown</option></select>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 4 }}>
        <input className="field grow" placeholder="Subject keyword too (optional), e.g. Birds > Motmots > Trinidad Motmot" value={kw} onChange={(e) => setKw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn small" disabled={!name.trim()} onClick={add}>Add to all selected</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Classify

function Classify({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const ids = photos.map((p) => p.id)
  const trees = visibleTrees(ctx)
  const facets = trees.filter((t) => t.kind === 'facet')
  const rest = trees.filter((t) => t.kind !== 'facet')
  const block = (h: (typeof trees)[number]) => {
    const counts = new Map<number, number>()
    const internal = new Set<number>()
    const priv = new Set<number>()
    for (const p of photos) {
      for (const id of p.nodes) if (ctx.nodeById.get(id)?.treeId === h.id) counts.set(id, (counts.get(id) ?? 0) + 1)
      for (const id of p.internal) internal.add(id)
      for (const id of p.privateNodes) priv.add(id)
    }
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || pathLabel(a[0], ctx.nodeById).localeCompare(pathLabel(b[0], ctx.nodeById)))
    return (
      <div key={h.id} className="hsec">
        <div className="hname">
          <span style={{ color: facetColor(h.key) ?? 'var(--text3)', display: 'grid' }}><Icon name={treeIcon(h.key, h.icon)} size={14} /></span>
          {h.name}
          <span className="meta">{h.multi ? 'many' : 'one per photo'}</span>
          <span className="grow" />
          <button className="btn small ghost" onClick={(e) => openPicker(e.currentTarget, h, (nodeId) => void act('assignNode', ids, nodeId), (labels) => void act('createPath', h.id, labels, ids))}>
            <Icon name="plus" size={13} /> Add
          </button>
        </div>
        {entries.length === 0 ? (
          <div className="muted" style={{ fontSize: 12 }}>None</div>
        ) : (
          <div className="chips">
            {entries.map(([id, n]) => {
              const path = pathLabel(id, ctx.nodeById).split(' › ')
              const partial = n < photos.length
              const dom = priv.has(id) ? 'private' : internal.has(id) ? 'internal' : 'public'
              const domTitle = dom === 'private' ? ' — Private: never published' : dom === 'internal' ? ' — Internal: provisional until promoted' : ''
              return (
                <span key={id} className={'chip' + (partial ? ' partial' : '') + (dom !== 'public' ? ' d-' + dom : '')} title={pathLabel(id, ctx.nodeById) + (partial ? ` — on ${n} of ${photos.length}` : '') + domTitle}>
                  {dom === 'private' && <Icon name="lock" size={10} />}
                  {path.length > 1 && <span className="path">{path.slice(0, -1).join(' › ')} ›</span>}
                  {path[path.length - 1]}
                  {partial && <span className="count">{n} of {photos.length}</span>}
                  {partial && (
                    <button className="x" title="Add to all selected" onClick={() => void act('assignNode', ids, id)}><Icon name="plus" size={10} stroke={2.2} /></button>
                  )}
                  <button className="x" title="Remove" onClick={() => void act('removeNode', ids, id)}><Icon name="x" size={10} stroke={2.2} /></button>
                </span>
              )
            })}
          </div>
        )}
      </div>
    )
  }
  return (
    <>
      {facets.map(block)}
      {rest.map(block)}
      <div className="muted" style={{ fontSize: 12 }}>
        Dashed chips are <b>Internal</b> (seeded from Lightroom or provisional); red ones are <b>Private</b>. Drag photos onto an entry in the navigator, or type a path such as <span className="kbd">Living things &gt; Animals &gt; Birds</span> to create several levels at once.
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Locate


/** In the Map module the map is already on screen, so the Locate tab shows the photo instead. */
function Preview({ photos }: { photos: PhotoRow[] }) {
  const focusId = useStore((s) => s.focusId)
  const p = photos.find((x) => x.id === focusId) ?? photos[0]
  const u = thumbUrl(p.id, p.thumbVer, 'p') ?? thumbUrl(p.id, p.thumbVer)
  return (
    <div className="loc-preview">
      {u ? <img src={u} alt="" /> : <div className="ph" />}
      <div className="cap">
        <b>{p.title || 'Untitled'}</b> <span className="muted mono">{p.publicId ?? p.rawKey}</span>
        {photos.length > 1 && <span className="muted"> · 1 of {photos.length} selected</span>}
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>Place photos with the crosshair tool on the map.</div>
    </div>
  )
}

function Locate({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const ids = photos.map((p) => p.id)
  const inMap = useStore((s) => s.workspace === 'map')
  const settings = useStore((s) => s.settings)!
  const [placing, setPlacing] = useState(false)
  const lat = shared(photos, (p) => p.lat)
  const lon = shared(photos, (p) => p.lon)
  const [coords, setCoords] = useState('')
  const idKey = ids.join(',')
  useEffect(() => setCoords(lat.value !== null && lon.value !== null ? `${lat.value}, ${lon.value}` : ''), [idKey, lat.value, lon.value])
  useEffect(() => setPlacing(false), [idKey])
  const ele = shared(photos, (p) => p.elevation)
  const [eleText, setEleText] = useState('')
  useEffect(() => setEleText(ele.value === null ? '' : String(Math.round(ele.value * 10) / 10)), [idKey, ele.value])
  const precision = shared(photos, (p) => p.precision)
  const locState = shared(photos, (p) => p.locationState)
  const hasCamera = photos.some((p) => p.camLat !== null)
  const locH = ctx.trees.find((h) => h.hasPosition)

  const applyCoords = (): void => {
    if (!coords.trim()) return
    void cmd.pastePosition(ids, coords)
  }

  // Nearest Location entry that carries a position (a suggestion only).
  const suggestion = useMemo(() => {
    if (!locH || lat.value === null || lon.value === null) return null
    let best: { id: number; d: number } | null = null
    for (const n of ctx.nodeById.values()) {
      if (n.treeId !== locH.id || n.lat === null || n.lon === null || n.retired) continue
      const d = distanceM({ lat: lat.value, lon: lon.value }, { lat: n.lat, lon: n.lon })
      if (d <= settings.suggestDistanceM && (!best || d < best.d)) best = { id: n.id, d }
    }
    if (!best) return null
    if (photos.every((p) => p.nodes.includes(best!.id))) return null
    return best
  }, [locH, lat.value, lon.value, ctx, settings.suggestDistanceM, photos])

  return (
    <>
      {inMap ? <Preview photos={photos} /> : <MapPanel photos={photos} placing={placing} onPlaced={() => setPlacing(false)} />}
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <button className={'btn small' + (placing ? ' primary' : '')} style={inMap ? { display: 'none' } : undefined} onClick={() => setPlacing(!placing)}>
          <Icon name="crosshair" size={13} />{placing ? 'Click the map…' : photos.length > 1 ? 'Place selection here' : 'Place by clicking'}
        </button>
        <button className="btn small ghost" disabled={!hasCamera} onClick={() => void act('resetToCamera', ids)} title="Restore the position recorded by the camera"><Icon name="reset" size={13} />Camera position</button>
        <button className="btn small ghost" onClick={() => void act('useNodePosition', ids)} title="Place at the position of the photo's Location entry"><Icon name="pin" size={13} />Location's position</button>
      </div>
      {suggestion && (
        <div className="hsec row" style={{ padding: '8px 10px' }}>
          <Icon name="pin" size={14} />
          <span className="grow">Nearby: <b>{ctx.nodeById.get(suggestion.id)?.label}</b> <span className="muted">({Math.round(suggestion.d)} m)</span></span>
          <button className="btn small" onClick={() => void act('assignNode', ids, suggestion.id)}>Use</button>
        </div>
      )}
      <div>
        <div className="label">Latitude, longitude {lat.mixed && <span className="hint">multiple positions</span>}</div>
        <div className="row">
          <input className="field mono" value={coords} placeholder={lat.mixed ? 'Multiple values' : 'e.g. 10.652, -61.441'} onChange={(e) => setCoords(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyCoords()} />
          <button className="btn small" onClick={applyCoords}>Set</button>
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <button className="btn small ghost" disabled={photos.length !== 1 || photos[0].lat === null}
            onClick={() => cmd.copyPosition(photos[0])}>
            <Icon name="copy" size={13} />Copy position
          </button>
          <button className="btn small ghost" title="Paste a position copied from Google Maps (numbers, a link, or degrees-minutes-seconds), or one copied here. Ctrl+V on the Map does the same." onClick={() => void cmd.pastePosition(ids)}><Icon name="paste" size={13} />Paste position</button>
          <span className="grow" />
          <button className="btn small ghost" disabled={lat.value === null && !lat.mixed} onClick={() => void act('setPosition', ids, null, null)}>Clear</button>
        </div>
      </div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="label">Elevation (m)</div>
          <input className="field" value={eleText} placeholder={ele.mixed ? 'Multiple values' : '—'} onChange={(e) => setEleText(e.target.value)}
            onBlur={() => { const v = eleText.trim() === '' ? null : Number(eleText); if (v === null || Number.isFinite(v)) { if (v !== ele.value) void act('editFields', ids, [{ field: 'elevation', value: v }], 'Elevation') } }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </div>
        <div className="grow">
          <div className="label" title="How the position is published on websites. Site setting: at the accuracy chosen for each site in Settings › Sites (elevation too, when the site publishes it).">Position on websites</div>
          <div className="seg">
            {([['rounded', 'Site setting'], ['approximate', 'Approximate'], ['hidden', 'Hidden']] as const).map(([v, l]) => {
              const cur = precision.value === 'exact' ? 'rounded' : precision.value
              return (
                <button key={v} className={!precision.mixed && cur === v ? 'on' : ''}
                  title={v === 'rounded' ? "Published at the site's accuracy" : v === 'approximate' ? "Published at the photo's Location entry, not its own position" : 'No position published'}
                  onClick={() => void act('editFields', ids, [{ field: 'precision', value: v }], 'Position on websites')}>
                  {l}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div>
        <div className="label">Location state {locState.mixed && <span className="hint">multiple values</span>}</div>
        <select className="select" value={locState.mixed ? '' : locState.value ?? ''} onChange={(e) => e.target.value && void act('setLocationState', ids, e.target.value)}>
          {locState.mixed && <option value="">Multiple states</option>}
          {LOCATION_STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <div className="muted" style={{ fontSize: 11.5, marginTop: 5 }}>Location is never required. Unknown, Not retained or Not applicable all count as decided.</div>
      </div>
      {photos.length === 1 && (
        <div className="kv">
          <div>Source</div><div>{{ camera: 'Camera', hand: 'Set by hand', node: 'From location entry', none: 'None' }[photos[0].posSource]}</div>
          <div>Camera position</div><div className="mono">{photos[0].camLat !== null ? `${photos[0].camLat.toFixed(5)}, ${photos[0].camLon!.toFixed(5)}` : '—'}</div>
          <div>Camera elevation</div><div>{photos[0].camEle !== null ? `${Math.round(photos[0].camEle)} m` : '—'}</div>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Shoot

function ShootTab({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const ids = photos.map((p) => p.id)
  const shoots = useStore((s) => s.shoots)
  const sh = shared(photos, (p) => p.shootId)
  const shoot = sh.value ? ctx.shoots.get(sh.value) ?? null : null
  const named = photos.filter((p) => p.publicId).length
  const p = photos[0]
  return (
    <>
      <div>
        <div className="label">Shoot</div>
        <div className="row">
          <select className="select" value={sh.mixed ? '' : String(sh.value ?? 0)} onChange={(e) => {
            if (e.target.value === 'new') cmd.newShoot()
            else void act('setShoot', ids, Number(e.target.value) || null)
          }}>
            {sh.mixed && <option value="">Multiple shoots</option>}
            <option value="0">No shoot</option>
            {shoots.filter((s) => !s.archived || s.id === sh.value).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            <option value="new">New shoot…</option>
          </select>
        </div>
      </div>
      <div className="hsec">
        <div className="hname">Photo IDs<span className="grow" /><span className="meta">{named} of {photos.length} issued</span></div>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn small" disabled={!shoot || named === photos.length} onClick={cmd.assignNames}><Icon name="hash" size={13} />Assign Photo IDs</button>
          <button className="btn small ghost" disabled={!named} onClick={() => void act('withdrawNames', ids)} title="Only for photos never exported. The number is retired for ever.">Withdraw</button>
        </div>
        {!shoot && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Photos need a Shoot before a Photo ID can be issued.</div>}
      </div>
      {photos.length === 1 && (
        <div className="kv">
          <div>Photo ID</div><div className="mono">{p.publicId ?? '—'}</div>
          <div>Published name</div><div className="mono">{p.publishedName ?? '—'}</div>
          <div>Raw key</div><div className="mono">{p.rawKey}{p.variantNo ? ` (variant ${p.variantNo + 1})` : ''}</div>
          <div>Record ID</div><div className="mono">{p.id}</div>
          <div>File</div><div className="mono" title={p.filePath}><button className="linkbtn" style={{ padding: 0 }} onClick={() => cmd.revealFile(p)}>{p.filePath.split(/[\\/]/).pop()}</button>{p.fileOffline && <span style={{ color: 'var(--bad)' }}> · offline</span>}</div>
          <div>Pixels</div><div>{p.width} × {p.height}</div>
          <div>Captured</div><div>{fmtCaptured(p.captured)}{shoot?.clockOffsetMin ? ` (clock ${shoot.clockOffsetMin > 0 ? '+' : ''}${shoot.clockOffsetMin} min)` : ''}</div>
          <div>Camera</div><div>{p.cameraBody || '—'}</div>
          <div>Lens</div><div>{p.lens || '—'}</div>
          <div>Exposure</div><div>{[p.focal ? `${p.focal} mm` : '', p.aperture ? `f/${p.aperture}` : '', p.shutter ? `${p.shutter} s` : '', p.iso ? `ISO ${p.iso}` : ''].filter(Boolean).join('  ·  ') || '—'}</div>
          <div>From Filter</div><div>{p.filterBatch || '—'}</div>
          <div>Imported</div><div>{new Date(p.importedAt).toLocaleString()}</div>
          <div>Modified</div><div>{new Date(p.modifiedAt).toLocaleString()}</div>
          <div>Last exported</div><div>{p.exportedAt ? new Date(p.exportedAt).toLocaleString() : 'Never'}</div>
          <div>Status</div><div>{p.status}</div>
        </div>
      )}
      {shoot && <ShootDetails shootId={shoot.id} />}
    </>
  )
}


export function Commit({ label, value, onCommit, multiline, rows = 3, mono, field }: { label: string; value: string; onCommit: (v: string) => void; multiline?: boolean; rows?: number; mono?: boolean; field?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = (): void => { if (v !== value) onCommit(v) }
  return (
    <div>
      <div className="label">{label}</div>
      {multiline ? (
        <textarea className="field" data-field={field} rows={rows} value={v} onChange={(e) => setV(e.target.value)} onBlur={done} />
      ) : (
        <input className={'field' + (mono ? ' mono' : '')} data-field={field} value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      )}
    </div>
  )
}

function ShootDetails({ shootId }: { shootId: number }) {
  const s = useStore((st) => st.shoots.find((x) => x.id === shootId))
  const photos = useStore((st) => st.photos)
  const span = useMemo(() => {
    const t = photos.filter((p) => p.shootId === shootId && p.captured).map((p) => p.captured!).sort()
    return { n: photos.filter((p) => p.shootId === shootId).length, start: t[0], end: t[t.length - 1] }
  }, [photos, shootId])
  if (!s) return null
  return (
    <div className="hsec col">
      <div className="hname" style={{ marginBottom: 0 }}><span className="code mono" style={{ color: 'var(--accent)' }}>{s.code}</span> Shoot details</div>
      <Commit label="Name" value={s.name} onCommit={(v) => void act('updateShoot', s.id, { name: v })} />
      <div className="muted" style={{ fontSize: 12 }}>{span.n} photo{span.n === 1 ? '' : 's'}{span.start ? ` · ${fmtCaptured(span.start)}${span.end && span.end !== span.start ? ` – ${fmtCaptured(span.end)}` : ''}` : ''} (derived from its photos)</div>
      <Commit label="Description" value={s.description} multiline onCommit={(v) => void act('updateShoot', s.id, { description: v })} />
      <div>
        <div className="label">Privacy</div>
        <div className="seg">
          {(['private', 'public', 'internal'] as const).map((v) => (
            <button key={v} className={s.privacy === v ? 'on' : ''} onClick={() => void act('updateShoot', s.id, { privacy: v })}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="row">
        <div className="grow"><Commit label="Time zone" value={s.timeZone} mono onCommit={(v) => void act('updateShoot', s.id, { timeZone: v })} /></div>
        <div className="grow"><Commit label="Clock correction (min)" value={String(s.clockOffsetMin)} onCommit={(v) => void act('updateShoot', s.id, { clockOffsetMin: Number(v) || 0 })} /></div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- History

function History({ photos }: { photos: PhotoRow[] }) {
  const [items, setItems] = useState<HistoryEntry[] | null>(null)
  const p = photos[0]
  const rev = useStore((s) => s.byId.get(p.id)?.modifiedAt)
  const busy = useRef(0)
  useEffect(() => {
    if (photos.length !== 1) return
    const n = ++busy.current
    void call<HistoryEntry[]>('history', p.id).then((h) => n === busy.current && setItems(h))
  }, [p.id, rev, photos.length])
  if (photos.length !== 1) return <div className="muted">Select a single photo to see its history.</div>
  if (!items) return null
  if (!items.length) return <div className="muted">No changes since import.</div>
  const show = (v: unknown): string => (v === null || v === undefined || v === '' ? '∅' : typeof v === 'number' && Math.abs(v) <= 1 && false ? String(v) : String(v))
  return (
    <div className="hist">
      {items.map((h, i) => (
        <div key={i} className={'it' + (h.undone ? ' undone' : '')}>
          <div className="when">{new Date(h.at).toLocaleString()} · {h.label}</div>
          <div className="chg">
            <b>{h.field}</b>{' '}
            {h.field === 'entry' || h.field === 'set' ? (h.newValue ? `added ${show(h.newValue)}` : `removed ${show(h.oldValue)}`) : (
              <><span className="old">{show(h.oldValue)}</span> → {show(h.newValue)}</>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/** 0.14 "Where is it": the Collection in focus (with its Stories and Image Objects), or the Story in focus. */
function SitesTab({ seriesId }: { seriesId: number | null }) {
  const focus = useStore((s) => (s.seriesTarget === seriesId && typeof s.partFocus === 'number' ? s.partFocus : null))
  const [all, setAll] = useState(false)
  if (seriesId === null) return <div className="muted">Choose a Collection on the left.</div>
  return (
    <div className="col" style={{ gap: 8 }}>
      {focus !== null && (
        <div className="seg" style={{ alignSelf: 'flex-start' }}>
          <button className={!all ? 'on' : ''} onClick={() => setAll(false)}>This Story</button>
          <button className={all ? 'on' : ''} onClick={() => setAll(true)}>The whole Collection</button>
        </div>
      )}
      <WhereIsIt target={focus !== null && !all ? { kind: 'story', id: focus } : { kind: 'collection', id: seriesId }} />
    </div>
  )
}
