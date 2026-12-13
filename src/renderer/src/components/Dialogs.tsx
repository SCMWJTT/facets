import { EditorialRequestDialog, ExportDialog, MarksDialog } from './Editorial'
import { useEffect, useMemo, useState } from 'react'
import type { DuplicateChoice, DuplicateGroup, EditableField, ImportReport, PasteSpec, Settings } from '@shared/types'
import { publishedName, TEMPLATE_SEGMENTS } from '@shared/naming'
import { act, bridge, call } from '../api'
import { useStore, EMPTY_FILTERS } from '../store'
import { loadLibrary } from '../App'
import { Dialog, confirm } from './ui'
import { FacetsMark, Icon } from './Icon'
import { useStore as useAppStore } from '../store'
import { TILE_ITEMS, PLACES, PRESETS, FOOTER_MAX, type Place } from '../tiles'
import { PhotoTile, TILE_SIZES, tileHeight, useTileShared } from './Tile'
import { useCtx } from '../logic'
import type { AppInfo } from '@shared/types'
import { visibleTrees } from '../logic'
import * as cmd from '../commands'
import * as D2 from './Dialogs2'
import { PastePreviewDialog } from './EditTable'
import { SitesPage, SiteGuideDialog } from './Websites'
import { DeliveryCheckDialog, ErrorCodesDialog } from './Publish'
import { IdentifyStoryDialog, NewStoryDialog } from './StoryTabs'

export function Dialogs() {
  const d = useStore((s) => s.dialog)
  const close = useStore((s) => s.closeDialog)
  if (!d) return null
  switch (d.kind) {
    case 'import': return <ImportDialog close={close} />
    case 'shoot': return <ShootDialog close={close} ids={(d.props?.ids as number[]) ?? []} />
    case 'settings': return <SettingsDialog close={close} initialTab={(d.props?.tab as string) ?? 'appearance'} />
    case 'about': return <AboutDialog close={close} licences={!!d.props?.licences} />
    case 'newSeries': return <D2.NewSeriesDialog close={close} ids={d.props!.ids as number[]} />
    case 'applySeries': return <D2.ApplySeriesDialog close={close} id={d.props!.id as number} />
    case 'proposeShoots': return <D2.ProposeShootsDialog close={close} ids={d.props!.ids as number[]} />
    case 'taxonomyImport': return <D2.TaxonomyImportDialog close={close} file={d.props!.file as string} preview={d.props!.preview as never} />
    case 'tidy': return <D2.TidyDialog close={close} treeId={d.props!.treeId as number} />
    case 'newFacet': return <D2.NewFacetDialog close={close} />
    case 'pastePreview': return <PastePreviewDialog close={close} plan={d.props!.plan as never} />
    case 'reread': return <D2.RereadDialog close={close} ids={d.props!.ids as number[]} />
    case 'legend': return <IconLegendDialog close={close} />
    case 'thumbs': return <SettingsDialog close={close} initialTab="thumbs" />
    case 'siteGuide': return <SiteGuideDialog close={close} />
    case 'deliveryCheck': return <DeliveryCheckDialog close={close} report={d.props!.report as never} />
    case 'errorCodes': return <ErrorCodesDialog close={close} />
    case 'glossary': return <GlossaryDialog close={close} />
    case 'upgrade09': return <Upgrade09Dialog close={close} />
    case 'upgrade14': return <Upgrade14Dialog close={close} />
    case 'workflow': return <WorkflowDialog close={close} />
    case 'paste': return <PasteDialog close={close} />
    case 'identifyStory': return <IdentifyStoryDialog close={close} props={d.props ?? {}} />
    case 'newStory': return <NewStoryDialog close={close} props={d.props ?? {}} />
    case 'shortcuts': return <ShortcutsDialog close={close} />
    case 'editorialRequest': return <EditorialRequestDialog close={close} props={d.props ?? {}} />
    case 'marks': return <MarksDialog close={close} id={d.props!.id as number} index={(d.props!.index as number) ?? 0} />
    case 'export': return <ExportDialog close={close} ids={(d.props?.ids as number[]) ?? []} />
    case 'tree': return <TreeDialog close={close} />
    case 'sidecarReport': return <D2.SidecarReportDialog close={close} report={d.props!.report as never} />
  }
  return null
}

// ---------------------------------------------------------------- import

type ImportResult = { needsChoice: DuplicateGroup[] } | { report: ImportReport; setId: number | null; delta: never }

function ImportDialog({ close }: { close: () => void }) {
  const [folder, setFolder] = useState(() => localStorage.getItem('facets.lastImport') ?? '')
  const [recursive, setRecursive] = useState(false)
  const [retain, setRetain] = useState(true)
  const [step, setStep] = useState<'choose' | 'running' | 'choice' | 'done'>('choose')
  const [dups, setDups] = useState<DuplicateGroup[]>([])
  const [choices, setChoices] = useState<Record<string, DuplicateChoice>>({})
  const [report, setReport] = useState<ImportReport | null>(null)
  const [setId, setSetId] = useState<number | null>(null)
  const [openList, setOpenList] = useState<string | null>(null)
  const progress = useStore((s) => s.progress)

  const run = async (ch?: Record<string, DuplicateChoice>): Promise<void> => {
    if (!folder) return
    localStorage.setItem('facets.lastImport', folder)
    setStep('running')
    try {
      const r = await call<ImportResult>('runImport', folder, recursive, ch, retain)
      if ('needsChoice' in r) {
        setDups(r.needsChoice)
        setChoices(Object.fromEntries(r.needsChoice.map((g) => [g.rawKey.toLowerCase(), 'variant'])))
        setStep('choice')
        return
      }
      useStore.getState().applyDelta((r as unknown as { delta: Parameters<ReturnType<typeof useStore.getState>['applyDelta']>[0] }).delta)
      setReport(r.report)
      setSetId(r.setId)
      setStep('done')
    } catch (e) {
      useStore.getState().toast((e as Error).message, 'error')
      setStep('choose')
    }
  }

  if (step === 'running') {
    const pct = progress.importTotal ? (100 * progress.importDone) / progress.importTotal : 0
    return (
      <Dialog title="Importing…" onClose={() => {}}>
        <div className="progress"><i style={{ width: `${pct}%` }} /></div>
        <div className="muted">{progress.importTotal ? `${progress.importDone} of ${progress.importTotal} files · ${progress.importLabel}` : 'Scanning the folder…'}</div>
      </Dialog>
    )
  }

  if (step === 'choice') {
    return (
      <Dialog title="Same raw key, several files" wide onClose={() => setStep('choose')}
        sub="These files share a raw key. Choose for each whether they are separate variants (each becomes its own photo) or whether the newest file replaces the others."
        foot={<>
          <div className="left row">
            <button className="btn small ghost" onClick={() => setChoices(Object.fromEntries(dups.map((g) => [g.rawKey.toLowerCase(), 'variant'])))}>All variants</button>
            <button className="btn small ghost" onClick={() => setChoices(Object.fromEntries(dups.map((g) => [g.rawKey.toLowerCase(), 'replace'])))}>All replacements</button>
          </div>
          <button className="btn ghost" onClick={close}>Cancel</button>
          <button className="btn primary" onClick={() => void run(choices)}>Continue import</button>
        </>}>
        {dups.map((g) => {
          const k = g.rawKey.toLowerCase()
          return (
            <div key={k} className="hsec">
              <div className="hname"><span className="mono">{g.rawKey}</span><span className="grow" />
                <div className="seg">
                  <button className={choices[k] === 'variant' ? 'on' : ''} onClick={() => setChoices({ ...choices, [k]: 'variant' })}>Variants</button>
                  <button className={choices[k] === 'replace' ? 'on' : ''} onClick={() => setChoices({ ...choices, [k]: 'replace' })}>Replacement</button>
                </div>
              </div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>{g.files.map((f) => <div key={f}>{f.split(/[\\/]/).pop()}</div>)}</div>
            </div>
          )
        })}
      </Dialog>
    )
  }

  if (step === 'done' && report) {
    const stats: [string, string, string[]][] = [
      ['added', 'New photos', report.added],
      ['known', 'Already catalogued', report.known],
      ['changed', 'Re-exported', report.changed],
      ['variants', 'Variants', report.variants],
      ['skipped', 'Skipped', report.skipped.map((s) => `${s.file} — ${s.reason}`).concat(report.replaced.map((r) => `${r} — replaced by a newer file`))],
      ['flags', 'Flagged', report.flags.map((f) => `${f.file} — ${f.message}`)]
    ]
    return (
      <Dialog title="Import complete" wide onClose={close}
        sub={!report.setCreated ? 'Nothing new or changed: the library is exactly as it was, so no import Set was made.' : report.changed.length ? 'Re-exported photos kept all their catalogue fields; their thumbnails are being refreshed.' : 'Thumbnails are being made in the background; you can start working now. Lightroom keywords arrived as Internal tags, waiting for review.'}
        foot={<>
          <button className="btn ghost" onClick={close}>Close</button>
          {setId !== null && <button className="btn primary" onClick={() => { const s = useStore.getState(); s.setSource({ kind: 'set', id: setId }); s.set({ filters: EMPTY_FILTERS }); close() }}>Show imported photos</button>}
        </>}>
        <div className="report">
          {stats.map(([k, l, list]) => (
            <div key={k} className="stat" style={{ cursor: list.length ? 'pointer' : 'default', boxShadow: openList === k ? 'inset 0 0 0 1.5px var(--accent-ring)' : '' }} onClick={() => list.length && setOpenList(openList === k ? null : k)}>
              <b>{list.length}</b><span>{l}</span>
            </div>
          ))}
        </div>
        {openList && <div className="filelist">{stats.find((s) => s[0] === openList)![2].map((f, i) => <div key={i}>{f}</div>)}</div>}
      </Dialog>
    )
  }

  return (
    <Dialog title="Import a folder" onClose={close}
      sub="Choose the folder Lightroom exported JPEGs into. Files are only read; Facets never changes them."
      foot={<>
        <button className="btn ghost" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={!folder} onClick={() => void run()}><Icon name="import" size={14} />Import</button>
      </>}>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFolder(bridge.pathForFile(f)) }}>
        <div className="label">Folder</div>
        <div className="row">
          <input className="field mono" value={folder} placeholder="Drop a folder here or browse" onChange={(e) => setFolder(e.target.value)} />
          <button className="btn" onClick={async () => { const f = await call<string | null>('chooseFolder'); if (f) setFolder(f) }}><Icon name="folder" size={14} />Browse…</button>
        </div>
      </div>
      <label className="check"><input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} />Include subfolders</label>
      <div>
        <div className="label">Location</div>
        <div className="seg">
          <button className={retain ? 'on' : ''} onClick={() => setRetain(true)}>Keep positions and places</button>
          <button className={!retain ? 'on' : ''} onClick={() => setRetain(false)}>Do not retain location</button>
        </div>
        {!retain && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>For private places: no GPS position or place name from these files is stored. The files themselves are not changed.</div>}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>
        New photos start as Draft with their Lightroom title, caption, rating, keywords and GPS. Keywords arrive as Internal tags until you review them. Photos already in the library are recognised by their raw key and keep everything you have recorded.
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- new shoot

function ShootDialog({ close, ids }: { close: () => void; ids: number[] }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [touched, setTouched] = useState(false)
  const [free, setFree] = useState<boolean | null>(null)
  useEffect(() => {
    if (touched) return
    if (!name.trim()) { setCode(''); return }
    const t = setTimeout(() => void call<string>('proposeCode', name).then(setCode).catch(() => {}), 150)
    return () => clearTimeout(t)
  }, [name, touched])
  useEffect(() => {
    if (!/^[A-Z0-9]{4}$/.test(code)) { setFree(null); return }
    void call<boolean>('codeFree', code).then(setFree)
  }, [code])
  const ok = name.trim() && /^[A-Z0-9]{4}$/.test(code) && free
  const submit = async (): Promise<void> => { if (!ok) return; const r = await act('createShoot', name.trim(), code, ids); if (r?.ok) close() }
  return (
    <Dialog title="New shoot" onClose={close}
      sub={ids.length ? `${ids.length} selected photo${ids.length > 1 ? 's' : ''} will be put in it.` : 'No photos are selected; you can add them later by dragging.'}
      foot={<><button className="btn ghost" onClick={close}>Cancel</button><button className="btn primary" disabled={!ok} onClick={() => void submit()}>Create shoot</button></>}>
      <div>
        <div className="label">Name</div>
        <input className="field" autoFocus value={name} placeholder="e.g. Maracas Lime" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submit()} />
      </div>
      <div>
        <div className="label">Code <span className={'hint' + (free === false ? ' over' : '')}>{code.length !== 4 ? 'four letters or digits' : free === null ? '' : free ? 'available' : 'already used — codes are never reused'}</span></div>
        <input className="field mono" style={{ width: 140, fontSize: 16, letterSpacing: '0.15em' }} value={code} maxLength={4}
          onChange={(e) => { setTouched(true); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')) }} onKeyDown={(e) => e.key === 'Enter' && void submit()} />
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- new hierarchy

function TreeDialog({ close }: { close: () => void }) {
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [touched, setTouched] = useState(false)
  const [multi, setMulti] = useState(true)
  const [levels, setLevels] = useState('')
  const [hasPosition, setHasPosition] = useState(false)
  useEffect(() => { if (!touched) setKey(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) }, [name, touched])
  const submit = async (): Promise<void> => {
    if (!name.trim() || !key) return
    const r = await act('createTree', { key, name: name.trim(), multi, levels: levels.split(',').map((x) => x.trim()).filter(Boolean), hasPosition })
    if (r?.ok) close()
  }
  return (
    <Dialog title="New custom tree" onClose={close} sub="For your own reference lists, for example Technique or Habitat. The five Facets (Subject, Activity, Event, People, Theme) are fixed."
      foot={<><button className="btn ghost" onClick={close}>Cancel</button><button className="btn primary" disabled={!name.trim() || !key} onClick={() => void submit()}>Create</button></>}>
      <div className="row">
        <div className="grow"><div className="label">Name</div><input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div style={{ width: 170 }}><div className="label">Key (permanent)</div><input className="field mono" value={key} onChange={(e) => { setTouched(true); setKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')) }} /></div>
      </div>
      <div>
        <div className="label">Entries per photo</div>
        <div className="seg"><button className={!multi ? 'on' : ''} onClick={() => setMulti(false)}>One</button><button className={multi ? 'on' : ''} onClick={() => setMulti(true)}>Many</button></div>
      </div>
      <div><div className="label">Level names (optional, comma separated)</div><input className="field" value={levels} placeholder="e.g. Story, Chapter" onChange={(e) => setLevels(e.target.value)} /></div>
      <label className="check"><input type="checkbox" checked={hasPosition} onChange={(e) => setHasPosition(e.target.checked)} />Entries carry a map position</label>
    </Dialog>
  )
}

// ---------------------------------------------------------------- paste fields

const PASTE_FIELDS: [EditableField, string][] = [
  ['title', 'Title'], ['caption', 'Caption'], ['note', 'Note'], ['alt', 'Alt text'], ['rating', 'Rating'],
  ['creator', 'Creator'], ['copyright', 'Copyright'], ['licence', 'Licence'], ['credit', 'Credit line'],
  ['lat', 'Position'], ['elevation', 'Elevation'], ['precision', 'Publishing precision'], ['showElevation', 'Publish elevation'],
  ['locationState', 'Location state'], ['people', 'Shows people'], ['privatePlace', 'Private place']
]

function PasteDialog({ close }: { close: () => void }) {
  const allH = useStore((s) => s.trees)
  const hs = useMemo(() => visibleTrees({ trees: allH }), [allH])
  const prev = useStore((s) => s.ui.pasteSpec)
  const src = useStore((s) => (s.clipboard ? s.byId.get(s.clipboard) : undefined))
  const n = useStore((s) => s.selected.size)
  const [fields, setFields] = useState<Set<EditableField>>(new Set(prev?.fields ?? ['title', 'caption', 'alt']))
  const [hier, setHier] = useState<Record<number, 'off' | 'add' | 'replace'>>(() => Object.fromEntries(hs.map((h) => [h.id, prev?.trees.find((x) => x.id === h.id)?.mode ?? 'off'])))
  const [shoot, setShoot] = useState(prev?.shoot ?? false)
  const toggle = (f: EditableField): void => { const s = new Set(fields); if (s.has(f)) s.delete(f); else s.add(f); setFields(s) }
  const go = async (): Promise<void> => {
    const fl = [...fields]
    if (fl.includes('lat')) fl.push('lon')
    const spec: PasteSpec = { fields: fl, trees: Object.entries(hier).filter(([, m]) => m !== 'off').map(([id, m]) => ({ id: Number(id), mode: m as 'add' | 'replace' })), shoot }
    useStore.getState().setUi({ pasteSpec: spec })
    await act('paste', src!.id, [...useStore.getState().selected], spec)
    close()
  }
  if (!src) return null
  return (
    <Dialog title="Paste fields" onClose={close} sub={<>From <span className="mono">{src.publicId ?? src.rawKey}</span> to {n} selected photo{n === 1 ? '' : 's'}. Your choice is remembered for “Paste again”.</>}
      foot={<>
        <div className="left row">
          <button className="btn small ghost" onClick={() => setFields(new Set(PASTE_FIELDS.map((f) => f[0])))}>All fields</button>
          <button className="btn small ghost" onClick={() => setFields(new Set())}>None</button>
        </div>
        <button className="btn ghost" onClick={close}>Cancel</button>
        <button className="btn primary" onClick={() => void go()}>Paste</button>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
        {PASTE_FIELDS.map(([f, l]) => <label key={f} className="check"><input type="checkbox" checked={fields.has(f)} onChange={() => toggle(f)} />{l}</label>)}
        <label className="check"><input type="checkbox" checked={shoot} onChange={(e) => setShoot(e.target.checked)} />Shoot</label>
      </div>
      <div>
        <div className="label">Facets, Location and other trees</div>
        {hs.map((h) => (
          <div key={h.id} className="row" style={{ justifyContent: 'space-between', padding: '3px 0' }}>
            <span>{h.name}</span>
            <div className="seg">
              {(['off', 'add', 'replace'] as const).map((m) => <button key={m} className={hier[h.id] === m ? 'on' : ''} onClick={() => setHier({ ...hier, [h.id]: m })}>{{ off: "Don't paste", add: 'Add', replace: 'Replace' }[m]}</button>)}
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- settings

function SettingsDialog({ close, initialTab }: { close: () => void; initialTab: string }) {
  const settings = useStore((s) => s.settings)!
  const trees = useStore((s) => s.trees)
  const library = useStore((s) => s.library)!
  const version = useStore((s) => s.version)
  const focus = useStore((s) => (s.focusId ? s.byId.get(s.focusId) : s.photos[0]))
  const shoots = useStore((s) => s.shoots)
  const [s, setS] = useState<Settings>(structuredClone(settings))
  const [tab, setTab] = useState(initialTab)
  const roots = Object.entries(s.keywordRoots)
  const up = (p: Partial<Settings>): void => setS({ ...s, ...p })

  const example = useMemo(() => {
    const p = focus ?? null
    if (!p) return ''
    const sh = shoots.find((x) => x.id === p.shootId) ?? { id: 0, code: 'MALM', name: 'Maracas Lime', description: '', coverPhotoId: null, timeZone: '', clockOffsetMin: 0, privacy: 'private' as const, archived: false, nextNumber: 1 }
    return publishedName(s.nameTemplate, { ...p, publicId: p.publicId ?? `${sh.code}-00001` }, sh, null)
  }, [s.nameTemplate, focus, shoots])

  const keyExample = useMemo(() => {
    const sample = '20121227-GZ3A6486-Edit'
    if (!s.rawKeyPattern) return sample
    try { const m = sample.match(new RegExp(s.rawKeyPattern)); return m ? (m[1] ?? m[0]) : `${sample} (no match: file name used)` } catch { return 'invalid pattern' }
  }, [s.rawKeyPattern])

  const save = async (): Promise<void> => {
    const { newObjectSites: _sitesChoice, ...rest } = s // 0.14: saved at once from Settings › Sites
    void _sitesChoice
    const r = await act('saveSettings', rest)
    if (r?.ok) close()
  }
  const tabs = [['appearance', 'Appearance'], ['thumbs', 'Thumbnails'], ['defaults', 'Defaults'], ['import', 'Import'], ['names', 'Names'], ['map', 'Map'], ['files', 'Files and exports'], ['editorial', 'Editorial'], ['sites', 'Sites'], ['library', 'Library'], ['keys', 'Shortcuts']]
  return (
    <Dialog title="Settings" wide className="settings" onClose={close}
      foot={<><span className="left muted" style={{ fontSize: 12 }}>Facets {version} · {tab === 'sites' ? 'Site fields save as you leave them (the site key is fixed after the first publish); keys save with their own button' : 'Appearance applies at once on this computer; the other tabs are stored in the library when you press Save'}</span><button className="btn ghost" onClick={close}>Cancel</button><button className="btn primary" onClick={() => void save()}>Save</button></>}>
      <div className="set-layout">
      <div className="set-tabs">
        {tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="set-page">
      {tab === 'appearance' && <AppearancePage />}
      {tab === 'thumbs' && <ThumbsPage />}
      {tab === 'sites' && <SitesPage />}
      {tab === 'keys' && <ShortcutRows />}
      {tab === 'files' && (
        <>
          <div className="hsec">
            <div className="hname">Sidecar files (.xmp)</div>
            <div style={{ fontSize: 12.5 }}>File › Write Sidecar Files writes one small <span className="mono">.xmp</span> file <b>in the same folder as each JPEG</b>, with the same name (<span className="mono">20130115-GZ3A7589.jpg</span> → <span className="mono">20130115-GZ3A7589.xmp</span>). An older .xmp of the same name is replaced. The JPEGs are never changed. When it finishes, Facets lists the folders it wrote to, with a button to open each one.</div>
          </div>
          <div className="hsec">
            <div className="hname">Backup and spreadsheet</div>
            <div style={{ fontSize: 12.5 }}>File › Back Up Everything (JSON) and Export Spreadsheet (CSV) ask where to save, and offer the library's <span className="mono">exports</span> folder first:</div>
            <div className="mono" style={{ fontSize: 11.5, marginTop: 4 }}>{library.path}{library.path.includes('\\') ? '\\' : '/'}exports</div>
          </div>
          <div className="hsec">
            <div className="hname">Websites</div>
            <div style={{ fontSize: 12.5 }}>Websites are set up in <b>Settings › Sites</b>. The <b>Publish</b> module makes the image sizes and public sidecars and sends them with the site data. The last 10 deliveries per site are kept in the library's <span className="mono">exports\sites</span> folder (Publish › Check a delivery).</div>
          </div>
        </>
      )}
      {tab === 'editorial' && (() => {
        const hs = s.houseStyle ?? { language: 'en-GB', tone: '', avoid: '', lengths: '', example: '' }
        const upHs = (p: Partial<typeof hs>): void => up({ houseStyle: { ...hs, ...p } })
        return (
          <>
            <div className="hsec">
              <div className="hname">Editorial folder</div>
              <div style={{ fontSize: 12.5 }}>Requests are written here, one folder each. Keep it <b>outside any website repository</b> (for example <span className="mono">H:\DEV\_CODEII\Photo\editorial</span>). In the Claude desktop app, add this folder once (<b>+</b> › <b>Add folder</b>); then the instruction Facets copies is all Claude needs, and its answer is noticed by Facets on its own.</div>
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <input className="field mono grow" value={s.editorialFolder} placeholder="(Documents\Facets Editorial)" onChange={(e) => up({ editorialFolder: e.target.value })} />
                <button className="btn small ghost" onClick={async () => { const r = await call<string | null>('chooseEditorialRoot'); if (r) up({ editorialFolder: r }) }}>Choose…</button>
              </div>
            </div>
            <div className="hsec">
              <div className="hname">House style <span className="meta">sent with every request</span></div>
              <div className="row"><div style={{ width: 160 }}><div className="label">Language and spelling</div><input className="field mono" value={hs.language} onChange={(e) => upHs({ language: e.target.value })} /></div>
                <div className="grow"><div className="label">Tone</div><input className="field" value={hs.tone} onChange={(e) => upHs({ tone: e.target.value })} /></div></div>
              <div><div className="label">Words to avoid (commas between)</div><input className="field" value={hs.avoid} onChange={(e) => upHs({ avoid: e.target.value })} /></div>
              <div><div className="label">Preferred lengths (empty = the standard's)</div><input className="field" value={hs.lengths} placeholder="e.g. captions under 160 characters; Story write-ups about 300 words" onChange={(e) => upHs({ lengths: e.target.value })} /></div>
              <div><div className="label">An example paragraph in your voice (optional)</div><textarea className="field" rows={4} value={hs.example} onChange={(e) => upHs({ example: e.target.value })} /></div>
            </div>
            <GeneralPerspective />
            <div className="hsec">
              <div className="hname">Approach notes per Facet <span className="meta">your own notes for Stories whose Primary Facet is in it; they go with the request and win over the built-in Editorial Approach Guide</span></div>
              {(['subject', 'activity', 'event', 'people', 'theme', 'place'] as const).map((k) => (
                <div key={k}><div className="label">{k[0].toUpperCase() + k.slice(1)}</div>
                  <textarea className="field" rows={2} value={hs.approach?.[k] ?? ''} placeholder={k === 'subject' ? 'e.g. Give the IOC English name the first time, with the local name in brackets.' : ''} onChange={(e) => upHs({ approach: { ...(hs.approach ?? {}), [k]: e.target.value } })} /></div>
              ))}
            </div>
          </>
        )
      })()}
      {tab === 'defaults' && (
        <>
          <div className="muted" style={{ fontSize: 12 }}>Filled in on new photos when the embedded metadata has none.</div>
          <div className="row"><div className="grow"><div className="label">Creator</div><input className="field" value={s.creator} onChange={(e) => up({ creator: e.target.value })} /></div>
            <div className="grow"><div className="label">Copyright</div><input className="field" value={s.copyright} placeholder="© Your Name" onChange={(e) => up({ copyright: e.target.value })} /></div></div>
          <div className="row"><div className="grow"><div className="label">Licence</div><input className="field" value={s.licence} onChange={(e) => up({ licence: e.target.value })} /></div>
            <div className="grow"><div className="label">Credit line</div><input className="field" value={s.credit} onChange={(e) => up({ credit: e.target.value })} /></div></div>
          <div style={{ width: 200 }}><div className="label">Default time zone for new shoots</div><input className="field mono" value={s.defaultTimeZone} onChange={(e) => up({ defaultTimeZone: e.target.value })} /></div>
        </>
      )}
      {tab === 'import' && (
        <>
          <div>
            <div className="label">Raw key pattern <span className="hint">optional regular expression; the first group is the raw key</span></div>
            <input className="field mono" value={s.rawKeyPattern} placeholder="e.g. ^(.*?)(?:-Edit)?$" onChange={(e) => up({ rawKeyPattern: e.target.value })} />
            <div className="muted mono" style={{ fontSize: 11.5, marginTop: 5 }}>20121227-GZ3A6486-Edit.jpg → {keyExample}</div>
          </div>
          <div>
            <div className="label">Lightroom keyword roots <span className="hint">top-level Lightroom keyword → Facet or tree</span></div>
            {roots.map(([k, v], i) => (
              <div key={i} className="row" style={{ marginBottom: 6 }}>
                <input className="field" value={k} onChange={(e) => { const r = [...roots]; r[i] = [e.target.value, v]; up({ keywordRoots: Object.fromEntries(r) }) }} />
                <Icon name="right" size={14} />
                <select className="select" value={trees.some((h) => h.key === v) ? v : '__new'} onChange={(e) => { const r = [...roots]; r[i] = [k, e.target.value === '__new' ? v : e.target.value]; up({ keywordRoots: Object.fromEntries(r) }) }}>
                  {trees.map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}
                  {!trees.some((h) => h.key === v) && <option value="__new">{v} (created on import)</option>}
                </select>
                <button className="iconbtn" onClick={() => up({ keywordRoots: Object.fromEntries(roots.filter((_, j) => j !== i)) })}><Icon name="x" size={14} /></button>
              </div>
            ))}
            <button className="btn small ghost" onClick={() => up({ keywordRoots: { ...s.keywordRoots, '': 'keywords' } })}><Icon name="plus" size={13} />Add mapping</button>
            <div className="row" style={{ marginTop: 8 }}>
              <span className="muted" style={{ fontSize: 12 }}>Keywords under any other root go to</span>
              <select className="select" style={{ width: 180 }} value={s.unmappedRootsTo} onChange={(e) => up({ unmappedRootsTo: e.target.value })}>
                {trees.filter((t) => t.kind !== 'location').map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}
              </select>
              <span className="muted" style={{ fontSize: 12 }}>with their full path.</span>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Flat keywords that sit on no path go to Subject › Unsorted. A mapping to a tree that does not exist yet creates a hidden legacy tree. Everything seeded from Lightroom arrives as Internal until reviewed.</div>
          </div>
          <label className="check"><input type="checkbox" checked={s.seedLocationFromIptc} onChange={(e) => up({ seedLocationFromIptc: e.target.checked })} />Fill the Location tree from Lightroom's Country, State, City and Location fields</label>
        </>
      )}
      {tab === 'names' && (
        <>
          <div>
            <div className="label">Published name template</div>
            <input className="field mono" value={s.nameTemplate} onChange={(e) => up({ nameTemplate: e.target.value })} />
            <div className="chips" style={{ marginTop: 8 }}>
              {TEMPLATE_SEGMENTS.map((t) => <button key={t.token} className="chip" style={{ border: 0, paddingRight: 9 }} onClick={() => up({ nameTemplate: s.nameTemplate + (s.nameTemplate && !s.nameTemplate.endsWith('-') ? '-' : '') + t.token })}>{t.label}</button>)}
            </div>
          </div>
          <div className="hsec"><div className="label">Example</div><div className="mono">{example || '—'}</div></div>
          <div className="muted" style={{ fontSize: 12 }}>A published name is frozen when a photo is first exported. Until then, changing the template updates the names of named photos.</div>
        </>
      )}
      {tab === 'map' && (
        <>
          {(['street', 'satellite'] as const).map((k) => (
            <div key={k} className="hsec col" style={{ gap: 8 }}>
              <div className="hname" style={{ marginBottom: 0 }}>{k === 'street' ? 'Street map' : 'Satellite'}</div>
              <input className="field mono" value={s.tiles[k].url} onChange={(e) => up({ tiles: { ...s.tiles, [k]: { ...s.tiles[k], url: e.target.value } } })} />
              <input className="field" value={s.tiles[k].attribution} placeholder="Attribution" onChange={(e) => up({ tiles: { ...s.tiles, [k]: { ...s.tiles[k], attribution: e.target.value } } })} />
            </div>
          ))}
          <div className="row">
            <div className="grow"><div className="label">Default centre (lat, lon)</div><input className="field mono" value={`${s.mapCenter.lat}, ${s.mapCenter.lon}`} onChange={(e) => { const m = e.target.value.split(',').map((x) => Number(x.trim())); if (m.length === 2 && m.every(Number.isFinite)) up({ mapCenter: { ...s.mapCenter, lat: m[0], lon: m[1] } }) }} /></div>
            <div style={{ width: 120 }}><div className="label">Zoom</div><input className="field" type="number" value={s.mapCenter.zoom} onChange={(e) => up({ mapCenter: { ...s.mapCenter, zoom: Number(e.target.value) } })} /></div>
            <div style={{ width: 170 }}><div className="label">Suggest within (m)</div><input className="field" type="number" value={s.suggestDistanceM} onChange={(e) => up({ suggestDistanceM: Number(e.target.value) })} /></div>
          </div>
        </>
      )}
      {tab === 'library' && (
        <>
          <div className="kv"><div>Library</div><div className="mono">{library.path}</div></div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { close(); void cmd.backupJson() }}><Icon name="save" size={14} />Back up everything (JSON)…</button>
            <button className="btn ghost" onClick={() => { close(); void cmd.restoreBackup() }}><Icon name="reset" size={14} />Restore from backup…</button>
            <button className="btn ghost" onClick={async () => { close(); try { if (await call('openLibrary')) await loadLibrary() } catch (e) { useStore.getState().toast((e as Error).message, 'error') } }}><Icon name="folder" size={14} />Open another library…</button>
            <button className="btn ghost" onClick={async () => { close(); try { if (await call('createLibrary')) await loadLibrary() } catch (e) { useStore.getState().toast((e as Error).message, 'error') } }}><Icon name="plus" size={14} />New library…</button>
            <button className="btn ghost" onClick={async () => { if (await confirm('Close this library?', 'Everything is already saved.', 'Close library')) { close(); await call('closeLibrary'); await loadLibrary() } }}>Close library</button>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>Every change is saved the moment you make it. The JSON backup holds everything and can rebuild the library on any computer. The library also keeps a daily backup, a backup before any upgrade, and one before any change to more than 500 photos (last 30 are kept in its backups folder).</div>
        </>
      )}
      </div>
      </div>
    </Dialog>
  )
}

/** Settings › Appearance (0.5.0). These are kept on this computer and apply immediately. */
function AppearancePage() {
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const open = useStore((s) => s.openDialog)
  const seg = <T extends string>(value: T, opts: [T, string][], on: (v: T) => void): React.ReactNode => (
    <div className="seg" style={{ alignSelf: 'flex-start' }}>{opts.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => on(k)}>{l}</button>)}</div>
  )
  return (
    <>
      <div><div className="label">Colour theme</div>{seg(ui.theme, [['dark', 'Dark'], ['light', 'Light grey']], (v) => setUi({ theme: v }))}
        <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>Light grey is easier on the eyes in the editing table and in daylight.</div></div>
      <div><div className="label">Thumbnails under the single view</div>{seg(ui.stripMode, [['rows', 'Rows (scroll up and down)'], ['film', 'Filmstrip (one long row)']], (v) => setUi({ stripMode: v }))}</div>
      <div><div className="label">Large preview at the top of Details</div>{seg(ui.showPreview ? 'on' : 'off', [['on', 'Show'], ['off', 'Hide']], (v) => setUi({ showPreview: v === 'on' }))}
        <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>Drag its bottom edge to change the height. Left and right arrows step through the selected photos.</div></div>
      <div><div className="label">Icon bar above the grid</div>{seg(ui.iconBar ? 'on' : 'off', [['on', 'Show'], ['off', 'Hide']], (v) => setUi({ iconBar: v === 'on' }))}</div>
      <div className="muted" style={{ fontSize: 12 }}>What thumbnails show, and their size, is chosen per place in <button className="linkbtn" onClick={() => open('settings', { tab: 'thumbs' })}>Settings › Thumbnails</button>.</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small ghost" onClick={() => setUi({ colWidths: {} })}>Reset table column widths</button>
        <button className="btn small ghost" onClick={() => setUi({ seriesListW: 380, seriesPhotosW: 520, inspWidth: 340, navWidth: 260, previewH: 240 })}>Reset panel sizes</button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- shortcuts

function ShortcutsDialog({ close }: { close: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={close} foot={<button className="btn primary" onClick={close}>Close</button>}>
      <ShortcutRows />
    </Dialog>
  )
}

function ShortcutRows() {
  const rows: [string, string][] = [
    ['G / T / E', 'Grid, table, single view (Space toggles single)'],
    ['Arrow keys', 'Move; Shift extends the selection'],
    ['Click, Shift-click, Ctrl-click', 'Select, select a range, add or remove'],
    ['Ctrl+A / Ctrl+D', 'Select all shown / select none'],
    ['Ctrl+Shift+I', 'Select inverse: everything shown that is not selected'],
    ['Ctrl+Alt+Z', 'Bring back the previous selection (recent selections: click “selected ▾” at the bottom left)'],
    ['Ctrl+V (Map)', 'Place the selected photos at a position copied from Google Maps'],
    ['Ctrl+X / Ctrl+C, Ctrl+V (Collections)', 'Cut or copy photos, click a section, paste: move or copy them into it'],
    ['0 – 5', 'Set the rating'],
    ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
    ['Ctrl+Shift+C / Ctrl+Shift+V', 'Copy fields / paste fields'],
    ['Ctrl+Alt+V', 'Paste again with the last choices'],
    ['Ctrl+N', 'New shoot from selection'],
    ['Ctrl+Shift+N', 'New Collection from selection (opens it in the Collections module)'],
    ['Ctrl+1 … Ctrl+6', 'Library, Map, Collections, Hierarchies, Registry, History'],
    ['Alt+F, E, V, O, T, P, H', 'Open the File, Edit, View, Organise, Tools, Options or Help menu'],
    ['Ctrl+wheel', 'Thumbnail size'],
    ['F11', 'Full screen'],
    ['?', 'This list'],
    ['Ctrl+I', 'Import a folder'],
    ['Ctrl+F', 'Search'],
    ['F', 'Show or hide filter columns'],
    ['Tab', 'Hide or show side panels'],
    ['Enter', 'Open the focused photo in single view'],
    ['Esc', 'Back to grid / clear selection'],
    ['Ctrl+Enter', 'Save a multi-line text field'],
    ['Drag photos', 'Onto a Shoot, a Set or a Facet or Location entry to assign']
  ]
  return (
    <div className="kv" style={{ gridTemplateColumns: '210px 1fr', fontSize: 12.5 }}>
      {rows.flatMap(([k, v]) => [<div key={k}><span className="kbd">{k}</span></div>, <div key={k + 'v'}>{v}</div>])}
    </div>
  )
}

// ---------------------------------------------------------------- about

function AboutDialog({ close, licences }: { close: () => void; licences: boolean }) {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => { void call<AppInfo>('appInfo').then(setInfo) }, [])
  return (
    <Dialog title="About Facets" onClose={close} foot={<button className="btn primary" onClick={close}>Close</button>}>
      <div className="row" style={{ gap: 14 }}>
        <FacetsMark size={46} />
        <div>
          <div style={{ fontSize: 20, fontWeight: 300, letterSpacing: '.03em' }}>Facets</div>
          <div className="muted">Version {info?.version ?? ''}{info?.buildDate ? ` · built ${info.buildDate}` : ''}</div>
        </div>
      </div>
      <div className="hsec" style={{ lineHeight: 1.55 }}>
        © Cynmark Systems Limited. Facets and its concept are owned by Cynmark Systems Limited. All rights reserved.
      </div>
      {info && (
        <div className="kv" style={{ gridTemplateColumns: '130px 1fr' }}>
          <div>Library</div><div className="mono">{info.libraryPath ?? 'none open'}</div>
          <div>Settings folder</div><div className="mono">{info.userData}</div>
          <div>Logs</div><div className="mono">{info.logFolder ?? '—'}</div>
        </div>
      )}
      {info && (
        <details open={licences}>
          <summary className="label" style={{ cursor: 'pointer' }}>Bundled components and licences</summary>
          <div className="kv" style={{ gridTemplateColumns: '170px 1fr', marginTop: 6 }}>
            {info.components.flatMap((c) => [<div key={c.name}>{c.name}{c.version ? ` ${c.version}` : ''}</div>, <div key={c.name + 'l'}>{c.licence}</div>])}
          </div>
        </details>
      )}
    </Dialog>
  )
}

// ---------------------------------------------------------------- icon legend

/** The icon legend (0.9): built from the same list as Settings › Thumbnails, grouped as there. */
function IconLegendDialog({ close }: { close: () => void }) {
  const zones: [string, string][] = [['icons', 'Top left of the image'], ['corner', 'Top right'], ['roles', 'Bottom right: roles in the Collection or Story in view'], ['footer', 'Footer lines (up to four)'], ['indicators', 'Right of the footer']]
  return (
    <Dialog title="Icon legend" wide onClose={close} sub="What a thumbnail can show. Each place (Library, Collections, strips) chooses its own in Settings › Thumbnails. Hover a thumbnail for everything it does not show."
      foot={<><button className="btn ghost left" onClick={() => { close(); useAppStore.getState().openDialog('settings', { tab: 'thumbs' }) }}>Settings › Thumbnails…</button><button className="btn primary" onClick={close}>Close</button></>}>
      {zones.map(([z, title]) => (
        <div key={z} className="hsec">
          <div className="hname">{title}</div>
          <div className="legend-grid">
            {TILE_ITEMS.filter((i) => i.zone === z && !i.key.startsWith('h:')).flatMap((i) => [
              <div key={i.key + 'n'} className="legend-name">{i.label}</div>,
              <div key={i.key + 'm'} className="muted">{i.help}</div>
            ])}
          </div>
        </div>
      ))}
    </Dialog>
  )
}

/** Settings › Thumbnails (0.9, Overhaul 2 §2.4): one profile per place, presets, a live example. */
function ThumbsPage() {
  const tiles = useAppStore((s) => s.ui.tiles)
  const setTile = useAppStore((s) => s.setTile)
  const trees = useAppStore((s) => s.trees)
  const focus = useAppStore((s) => (s.focusId !== null ? s.byId.get(s.focusId) : s.photos[0]))
  const ctx = useCtx()
  const shared = useTileShared()
  const [place, setPlace] = useState<Place>('library')
  const pr = tiles[place]
  const shownTrees = new Set(visibleTrees({ trees }).map((t) => t.key))
  const footerOpts = TILE_ITEMS.filter((i) => i.zone === 'footer' && (!i.key.startsWith('h:') || shownTrees.has(i.key.slice(2))))
  const line = (i: number): string => pr.footer[i] ?? ''
  const setLine = (i: number, v: string): void => {
    const f = [0, 1, 2, 3].map(line)
    f[i] = v
    setTile(place, { footer: f.filter(Boolean) })
  }
  const toggle = (k: string): void => setTile(place, { items: pr.items.includes(k) ? pr.items.filter((x) => x !== k) : [...pr.items, k] })
  const groups = [...new Set(TILE_ITEMS.map((i) => i.group))]
  const w = TILE_SIZES[pr.size] ?? 205
  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="seg">{PLACES.map(([k, l]) => <button key={k} className={place === k ? 'on' : ''} onClick={() => setPlace(k)}>{l}</button>)}</div>
      </div>
      <div className="row" style={{ alignItems: 'flex-start', gap: 22 }}>
        <div className="grow col" style={{ gap: 10 }}>
          <div>
            <div className="label">Start from a preset <span className="hint">then change anything</span></div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(PRESETS).map(([k, p]) => <button key={k} className={'btn small' + (pr.preset === k ? ' primary' : '')} onClick={() => setTile(place, k)}>{p.label}</button>)}
            </div>
          </div>
          <div className="row" style={{ gap: 16 }}>
            <div className="grow"><div className="label">Size</div><input className="slider" style={{ width: '100%' }} type="range" min={0} max={6} value={pr.size} onChange={(e) => setTile(place, { size: Number(e.target.value) })} /></div>
            <label className="check" title="Hover a thumbnail to see everything it does not show"><input type="checkbox" checked={pr.hover} onChange={() => setTile(place, { hover: !pr.hover })} />Hover card</label>
          </div>
          <div className="col" style={{ gap: 4 }}>
            <div className="label" style={{ marginBottom: 0 }}>Footer lines <span className="hint">up to {FOOTER_MAX}, in order</span></div>
            {[0, 1, 2, 3].map((i) => (
              <select key={i} className="select" value={line(i)} disabled={i > pr.footer.length} onChange={(e) => setLine(i, e.target.value)}>
                <option value="">{i === 0 ? 'No footer' : 'None'}</option>
                {footerOpts.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            ))}
          </div>
        </div>
        <div className="thumb-example" style={{ width: Math.min(w, 260) + 10 }}>
          <div className="label">Example</div>
          {focus ? <PhotoTile p={focus} w={Math.min(w, 260)} h={tileHeight(Math.min(w, 260), pr)} place={place} ctx={ctx} extras={shared.extras(focus)} /> : <div className="muted">No photos yet</div>}
        </div>
      </div>
      <div className="thumb-items">
        {groups.map((g) => {
          const items = TILE_ITEMS.filter((i) => i.group === g && i.zone !== 'footer')
          if (!items.length) return null
          return (
            <div key={g}>
              <div className="label">{g}</div>
              {items.map((i) => <label key={i.key} className="check" title={i.help}><input type="checkbox" checked={pr.items.includes(i.key)} onChange={() => toggle(i.key)} />{i.label}</label>)}
            </div>
          )
        })}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Changes apply at once on this computer. View › Thumbnails offers the presets for the place you are in.</div>
    </>
  )
}

// ---------------------------------------------------------------- glossary and workflow

const GLOSSARY: [string, string][] = [
  ['Library', 'One Facets database folder (Name.facetslib) with thumbnails, backups and logs.'],
  ['Photo', 'One imported JPEG. A second edit of the same RAW is its own Photo (a variant).'],
  ['Raw key', 'The file name without its extension, e.g. 20130115-GZ3A7589. The bridge to the RAW and to Filter. Never published.'],
  ['Photo ID', 'The permanent public identity, e.g. ASHW-00001. Issued once a Photo is in a Shoot. Never reused.'],
  ['Set', 'A named working selection of Photos. Imports make one. Not provenance, editorial meaning or publication.'],
  ['Shoot', 'A real-world capture outing, with a permanent four-character code. A Photo has at most one Shoot.'],
  ['Collection', 'An editorial collection with one primary purpose; may span Shoots. Has its own Collection ID (SER-000014, shown as COL-14).'],
  ['Facet', 'One of five classification dimensions: Subject, Activity, Event, People, Theme. Each has its own keyword tree.'],
  ['Location', 'A separate, optional geographic system: place tree, positions and a location state. Not a Facet.'],
  ['Domain', 'Public (may be published), Private (never leaves the library) or Internal (provisional until promoted).'],
  ['Palette', 'A saved group of keyword buttons for fast adding and removing on the selection (stage 5).'],
  ['Operation', 'One recorded action. Every change is one operation and one undo step.']
]

function GlossaryDialog({ close }: { close: () => void }) {
  return (
    <Dialog title="Glossary" wide onClose={close} foot={<button className="btn primary" onClick={close}>Close</button>}>
      <div className="kv" style={{ gridTemplateColumns: '110px 1fr', fontSize: 12.5 }}>
        {GLOSSARY.flatMap(([k, v]) => [<div key={k}><b style={{ color: 'var(--text)' }}>{k}</b></div>, <div key={k + 'v'} style={{ whiteSpace: 'normal' }}>{v}</div>])}
      </div>
    </Dialog>
  )
}

function WorkflowDialog({ close }: { close: () => void }) {
  const steps: [string, string][] = [
    ['Import', 'Import a folder of exported JPEGs (Ctrl+I). An import Set is made automatically.'],
    ['Work in a Set', 'Pick the Set you are working on in the navigator.'],
    ['Shoots', 'Group photos into Shoots (Ctrl+N) and assign Photo IDs.'],
    ['Locate', 'Correct positions in the Locate tab, assign places, or set a location state.'],
    ['Classify', 'Add Facet keywords in the Classify tab. Lightroom keywords arrive as Internal tags to review.'],
    ['Editorialise', 'Build Collections with a Primary Facet, narrative and cover (stage 3).'],
    ['Verify and publish', 'Resolve gaps and privacy, mark items Ready, and publish JSON to your sites (stage 7).']
  ]
  return (
    <Dialog title="Workflow guide" onClose={close} sub="Filter culls the RAWs, Lightroom develops and exports, Facets organises and publishes." foot={<button className="btn primary" onClick={close}>Close</button>}>
      <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {steps.map(([t, d]) => <li key={t}><b>{t}.</b> <span className="muted">{d}</span></li>)}
      </ol>
    </Dialog>
  )
}

/** Shown once after the upgrade to 0.9 (library format 7): what changed in the owner's words. */
function Upgrade09Dialog({ close }: { close: () => void }) {
  type Rep = { storiesMade: { collection: string; story: string; photos: number }[]; coversChanged: { collection: string; title: string }[]; storyCovers: number; features: { slug: string; title: string; collection: string | null; listed: string[]; note: string }[] }
  const [r, setR] = useState<Rep | null>(null)
  useEffect(() => { void call<Rep | null>('upgradeReport', true).then(setR) }, [])
  return (
    <Dialog title="Facets 0.9: Collections and Stories" onClose={close} wide foot={<button className="btn primary" onClick={close}>OK</button>}>
      <div className="col" style={{ gap: 10, fontSize: 13, lineHeight: 1.5 }}>
        <div>Your library has been upgraded (a backup was made first). <b>{'Series are now Collections and Parts are now Stories'}</b>, each with its own Facets and its own publish switch. Only photos in a <b>published Story</b> go to a website; "Not in a Story" is a holding area.</div>
        {r && (
          <>
            {r.storiesMade.length > 0 && <div><b>Stories made so the next publish shows the same photos:</b>{r.storiesMade.map((x, i) => <div key={i}>• {x.story} ({x.photos} photo{x.photos === 1 ? '' : 's'})</div>)}</div>}
            {r.coversChanged.length > 0 && <div><b>Collection covers changed</b> to a photo in one of their Stories: {r.coversChanged.map((x) => x.title).join(', ')}</div>}
            {r.storyCovers > 0 && <div>{r.storyCovers} Stor{r.storyCovers === 1 ? 'y' : 'ies'} got their first photo as cover.</div>}
            {r.features.length > 0 && <div><b>Feature tags became Feature Stories:</b>{r.features.map((f, i) => <div key={i}>• {f.title}: {f.note}{f.listed.length ? `; ${f.listed.length} photo${f.listed.length === 1 ? ' is' : 's are'} in other Collections (${f.listed.slice(0, 8).join(', ')}${f.listed.length > 8 ? '…' : ''}). Add ${f.listed.length === 1 ? 'it' : 'them'} to its Feature Story.` : ''}</div>)}</div>}
            {!r.storiesMade.length && !r.coversChanged.length && !r.features.length && <div className="muted">Nothing else needed changing.</div>}
          </>
        )}
        <div className="muted">This list also stays under Publish › Warnings.</div>
      </div>
    </Dialog>
  )
}

/** Shown once after the upgrade to 0.14 (library format 12): each Story and Image Object now chooses its own sites. */
function Upgrade14Dialog({ close }: { close: () => void }) {
  type Rep = { stories: { site: string; story: string; state: string }[]; ios: { site: string; io: string; state: string }[]; cancelled: { site: string; label: string }[] }
  const [r, setR] = useState<Rep | null>(null)
  useEffect(() => { void call<Rep | null>('upgradeReport14', true).then(setR) }, [])
  const word: Record<string, string> = { publish: 'Publish', hold: 'Hold', remove: 'Remove' }
  const held = r?.stories.filter((x) => x.state === 'hold') ?? []
  return (
    <Dialog title="Facets 0.14: each Story chooses its own sites" onClose={close} wide foot={<button className="btn primary" onClick={close}>OK</button>}>
      <div className="col" style={{ gap: 10, fontSize: 13, lineHeight: 1.5 }}>
        <div>Your library has been upgraded (a backup was made first). A Collection's site tick now means <b>Allowed on</b>: it gives permission and never sends or removes anything by itself. Each <b>Story</b> and each <b>Image Object</b> chooses its own sites: <b>Publish</b>, <b>Hold</b> or <b>Remove</b> (Story tab › Sites).</div>
        {r && (
          <>
            {held.length > 0 && <div><b>Held (kept on the site, nothing new sent):</b>{held.map((x, i) => <div key={i}>• {x.story} on {x.site}</div>)}</div>}
            {r.cancelled.length > 0 && <div><b>Not removed</b> (these waited to be removed only because a Collection was unticked): {r.cancelled.map((x) => `${x.label} on ${x.site}`).join('; ')}. Choose Remove on the Story if you want it off a site.</div>}
            <div className="muted">{r.stories.filter((x) => x.state === 'publish').length} Story choices set to Publish, {r.stories.filter((x) => x.state === 'remove').length} to Remove; {r.ios.filter((x) => x.state === 'publish').length} Image Object choices set to Publish, {r.ios.filter((x) => x.state === 'hold').length} to Hold.</div>
            <details><summary className="muted" style={{ cursor: 'pointer' }}>Every choice it set</summary>
              {[...r.stories.map((x) => `${x.story} · ${x.site}: ${word[x.state]}`), ...r.ios.map((x) => `${x.io} · ${x.site}: ${word[x.state]}`)].map((t, i) => <div key={i} className="muted" style={{ fontSize: 12 }}>{t}</div>)}
            </details>
          </>
        )}
        <div className="muted">This list also stays under Publish › Warnings.</div>
      </div>
    </Dialog>
  )
}

/** Settings › Editorial › the General Perspective (0.10): who the Stories are told for, unless a Story says otherwise. */
function GeneralPerspective() {
  const [p, setP] = useState<{ reader: string; purpose: string; voice: string; takeaway: string; whatNext: string } | null>(null)
  useEffect(() => { void call<typeof p>('perspective').then(setP) }, [])
  if (!p) return null
  const save = (k: keyof NonNullable<typeof p>, v: string): void => { setP({ ...p, [k]: v }); void call('savePerspective', { [k]: v }) }
  const field = (k: keyof NonNullable<typeof p>, label: string, ph: string) => (
    <div><div className="label">{label}</div><input className="field" defaultValue={p[k]} placeholder={ph} onBlur={(e) => { if (e.target.value !== p[k]) save(k, e.target.value) }} /></div>
  )
  return (
    <div className="hsec">
      <div className="hname">Who your Stories are for <span className="meta">the "General" Perspective, sent with every request; a Story can add its own reader in its Text tab</span></div>
      {field('reader', 'Reader', 'e.g. Visitors and nature lovers who know little about Trinidad and Tobago')}
      {field('purpose', 'Purpose', 'e.g. Show what is there and why it matters')}
      {field('takeaway', 'What the reader leaves with', 'knowledge, appreciation, understanding, an experience, a discovery, a connection')}
      {field('whatNext', 'What next for the reader', 'e.g. Visit; follow the Album; read the next Story')}
      {field('voice', 'Voice (beyond the house style)', 'optional')}
    </div>
  )
}
