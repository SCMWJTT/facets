// 0.6.0: the "Publish on" ticks for Series and photos.
import { SiteIOList } from './ImageObjects'
import { useEffect, useState } from 'react'
import { cleanKey, keyWarning } from '@shared/keycheck'
import { act, call } from '../api'
import { Dialog, confirm, prompt } from './ui'
import { Icon } from './Icon'
import { ACCURACY, SIZE_PRESETS, type CheckLine, type Site, type SiteConfig, type SiteContents, type SitePatch } from '@shared/types'
import { useStore } from '../store'
import { siteState, type Ctx } from '../logic'
import type { PhotoRow, Series } from '@shared/types'
import { seriesNumber } from '@shared/shortname'
import * as cmd from '../commands'

function NoSites() {
  return (
    <div className="webrow">
      <span className="label" style={{ margin: 0 }}>Publish on</span>
      <button className="linkbtn" onClick={() => cmd.openSites()}>Add a website in Settings › Sites…</button>
    </div>
  )
}

/** Series editor: one tick per site. Only a Public Series can be ticked. */
export function SeriesWebsites({ s }: { s: Series }) {
  const sites = useStore((x) => x.sites).filter((x) => !x.retired)
  if (!sites.length) return <NoSites />
  const pub = s.privacy === 'public'
  return (
    <div className="webrow" title={pub ? 'Ticking a Collection chooses it and all its photos for that website' : 'Set the Collection to Public first'}>
      <span className="label" style={{ margin: 0 }}>Publish on</span>
      {sites.map((w) => {
        const on = s.sites.includes(w.id)
        const live = s.sitesLive.includes(w.id)
        return (
          <label key={w.id} className={'check' + (pub ? '' : ' disabled')}>
            <input type="checkbox" checked={on} disabled={!pub && !on} onChange={(e) => void cmd.tickCollection(w.id, s.id, e.target.checked)} />
            {w.name}
            {live && <span className={'webtag ' + (on ? 'live' : 'remove')}>{on ? 'live' : 'live, will be removed'}</span>}
          </label>
        )
      })}
      {!pub && <span className="muted" style={{ fontSize: 11.5 }}>Set to Public first</span>}
    </div>
  )
}

/** Details: the same row for the selected photos. A partial tick means some are ticked; "via SER-14" when a ticked Series brings them in. */
/**
 * Websites Inspector (0.9): where the selected photos stand on each website. Photos publish only through a published
 * Story of a Public Collection ticked for the site, so there is nothing to tick here; old photo ticks can be cleared.
 */
export function PhotoWebsites({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const sites = ctx.sites
  if (!photos.length) return null
  if (!sites.length) return <NoSites />
  const ids = photos.map((p) => p.id)
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="muted" style={{ fontSize: 12 }}>Photos go to a website when they are in a <b>published Story</b> of a Collection ticked for it (Collection tab). Photos in “Not in a Story” never publish.</div>
      {sites.map((w) => {
        const states = photos.map((p) => siteState(p, w.id, ctx))
        const will = states.filter((x) => x.chosen && !x.blocked).length
        const blocked = states.filter((x) => x.chosen && x.blocked)
        const live = states.filter((x) => x.live).length
        const remove = states.filter((x) => x.remove).length
        const old = states.filter((x) => x.direct).length
        const viaNames = [...new Set(states.flatMap((x) => x.via.map((v) => `COL-${seriesNumber(v.publicId)}`)))]
        return (
          <div key={w.id} className="hsec">
            <div className="hname"><Icon name="globe" size={13} /> {w.name}</div>
            <div className="webrow">
              <span className={'webtag' + (will ? ' via' : '')}>{photos.length === 1 ? (will ? 'will publish' : 'will not publish') : `${will} of ${photos.length} will publish`}</span>
              {viaNames.length > 0 && <span className="muted" style={{ fontSize: 11.5 }}>through {viaNames.slice(0, 3).join(', ')}{viaNames.length > 3 ? '…' : ''}</span>}
              {live > 0 && <span className="webtag live">{photos.length === 1 ? 'live now' : `${live} live now`}</span>}
              {remove > 0 && <span className="webtag blocked">{photos.length === 1 ? 'removed at the next publish' : `${remove} removed at the next publish`}</span>}
              {blocked.length > 0 && <span className="webtag blocked">{photos.length === 1 ? blocked[0].blocked : `${blocked.length} blocked: ${[...new Set(blocked.map((x) => x.blocked))].join('; ')}`}</span>}
            </div>
            {old > 0 && <button className="linkbtn" style={{ alignSelf: 'flex-start' }} title="Ticks made on photos before 0.9 no longer send them" onClick={() => void act('tickPhotos', w.id, ids, false)}>Clear {old} old photo tick{old === 1 ? '' : 's'}</button>}
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Settings › Sites


type KeyName = 'github' | 'r2Id' | 'r2Secret'

export function SitesPage() {
  const sites = useStore((s) => s.sites)
  const [cur, setCur] = useState<number | null>(sites.find((x) => !x.retired)?.id ?? sites[0]?.id ?? null)
  const site = sites.find((x) => x.id === cur) ?? null
  const add = async (): Promise<void> => {
    const name = await prompt('Add a website', '', 'Its short name, for example Fotografia (not the web address). The address and the rest come next; for Fotografia, press "Use Fotografia\'s values" on the next page.', 'Add site')
    if (!name?.trim()) return
    const r = await act('createSite', name.trim(), {})
    if (r?.ok && typeof r.data === 'number') setCur(r.data)
  }
  return (
    <div className="sites-page">
      <div className="sites-list">
        {sites.map((x) => (
          <button key={x.id} className={(x.id === cur ? 'on ' : '') + (x.retired ? 'retired' : '')} onClick={() => setCur(x.id)}>
            <Icon name="globe" size={14} />
            <span className="grow">{x.name}</span>
            {x.retired && <span className="muted" style={{ fontSize: 11 }}>retired</span>}
          </button>
        ))}
        <button className="add" onClick={() => void add()}><Icon name="plus" size={14} />Add site</button>
        <button className="linkbtn" style={{ marginTop: 8, textAlign: 'left' }} onClick={() => useStore.getState().openDialog('siteGuide')}>How to set up a website…</button>
      </div>
      <div className="sites-form">
        {site ? <SiteForm key={site.id} site={site} /> : <div className="muted" style={{ fontSize: 12.5 }}>No website yet. Press <b>Add site</b>, then fill in the GitHub repository and the image store. Facets keeps these settings in the library, and the access keys encrypted on this computer only.</div>}
      </div>
    </div>
  )
}

/** The standard values for Fotografia (Web Content Standard 1.2 and photo docs/07). The S3 address and keys are the owner's own. */
const FOTOGRAFIA: SitePatch = {
  name: 'Fotografia',
  key: 'fotografia',
  decimals: 6,
  config: {
    url: 'https://fotografia.cynmark.app',
    repo: 'SCMWJTT/photo',
    branch: 'main',
    imageStore: 'r2',
    bucket: 'cynmark-images',
    folder: 'fotografia',
    publicBase: 'https://img.cynmark.app/fotografia',
    elevation: true
  }
}

/** A text field that saves itself when you leave it (or press Enter). Shows the saved value again if saving was refused. */
function SavedField({ label, value, onSave, hint = '', example = '', mono = false, wide = true }: { label: string; value: string; onSave: (v: string) => Promise<boolean>; hint?: string; example?: string; mono?: boolean; wide?: boolean }) {
  const [draft, setDraft] = useState(value)
  const [focus, setFocus] = useState(false)
  const [flash, setFlash] = useState(false)
  useEffect(() => { if (!focus) setDraft(value) }, [value, focus])
  const commit = async (): Promise<void> => {
    setFocus(false)
    if (draft.trim() === value) { setDraft(value); return }
    const ok = await onSave(draft.trim())
    if (!ok) setDraft(value)
    else { setFlash(true); setTimeout(() => setFlash(false), 1200) }
  }
  return (
    <div className={wide ? 'grow' : ''} style={{ minWidth: 0 }}>
      <div className="label">{label}{example && <span className="hint"> e.g. {example}</span>}{hint && <span className="hint"> · {hint}</span>}{flash && <span className="saved-tick"> saved</span>}</div>
      <input className={'field' + (mono ? ' mono' : '')} value={draft} spellCheck={false}
        onFocus={() => setFocus(true)} onChange={(e) => setDraft(e.target.value)} onBlur={() => void commit()}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(value); (e.target as HTMLInputElement).blur() } }} />
    </div>
  )
}

function SiteForm({ site }: { site: Site }) {
  const trees = useStore((s) => s.trees).filter((t) => t.kind === 'facet' && !t.archived)
  const [busy, setBusy] = useState<'' | 'test' | 'look'>('')
  const [test, setTest] = useState<{ github: CheckLine[]; images: CheckLine[] } | null>(null)
  const [look, setLook] = useState<SiteContents | null>(null)
  const c = site.config
  const save = async (patch: SitePatch): Promise<boolean> => !!(await act('updateSite', site.id, patch))?.ok
  const cfg = (k: keyof SiteConfig) => (v: string) => save({ config: { [k]: v } as Partial<SiteConfig> })
  const treeKeys = site.trees
  const runTest = async (): Promise<void> => {
    setBusy('test'); setTest(null)
    try { setTest(await call('testSite', site.id)) } catch (e) { setTest({ github: [{ ok: false, text: (e as Error).message }], images: [] }) }
    setBusy('')
  }
  const runLook = async (): Promise<void> => {
    setBusy('look'); setLook(null)
    try { setLook(await call('siteContents', site.id)) } catch (e) { setLook({ read: false, message: (e as Error).message, latest: null, publishedAt: null, photos: 0, images: 0, series: [], albums: [], history: [] }) }
    setBusy('')
  }
  const isFoto = site.key === 'fotografia' && site.name === 'Fotografia' && c.repo === 'SCMWJTT/photo' && c.bucket === 'cynmark-images' && c.publicBase === 'https://img.cynmark.app/fotografia' && c.url === 'https://fotografia.cynmark.app'
  return (
    <>
      <div className="site-hint">
        <Icon name="info" size={13} />
        <span className="grow">Each field saves when you leave it. Keys save with their own button.</span>
        {!isFoto && <button className="btn small" onClick={async () => {
          if (await confirm("Fill in Fotografia's standard values?", 'Name Fotografia, key fotografia, https://fotografia.cynmark.app, repository SCMWJTT/photo (branch main), R2 bucket cynmark-images, folder fotografia, public address https://img.cynmark.app/fotografia, full accuracy with elevation. The S3 address and the keys stay as they are.', 'Fill in')) void save(FOTOGRAFIA)
        }}>Use Fotografia's values</button>}
      </div>
      <div className="hsec">
        <div className="hname">Website</div>
        <div className="row"><SavedField label="Name" value={site.name} onSave={(v) => save({ name: v })} example="Fotografia" />
          <div style={{ width: 230 }}><SavedField label="Site key" value={site.key} onSave={(v) => save({ key: v })} example="fotografia" mono /></div></div>
        <SavedField label="Site address" value={c.url} onSave={cfg('url')} example="https://fotografia.cynmark.app" mono />
      </div>
      <div className="hsec">
        <div className="hname">GitHub repository <span className="meta">where the site's data and sidecars go</span></div>
        <div className="row"><SavedField label="Repository" value={c.repo} onSave={cfg('repo')} example="SCMWJTT/photo" mono />
          <div style={{ width: 150 }}><SavedField label="Branch" value={c.branch} onSave={cfg('branch')} example="main" mono /></div></div>
        <SavedField label="Local copy (optional)" value={c.localRepo} onSave={cfg('localRepo')} hint="default folder for Save to folder" mono />
        <KeyRow site={site} k="github" label="GitHub access key" help="A fine-grained token for this repository only, with Contents and Actions: read and write." />
      </div>
      <div className="hsec">
        <div className="hname">Image store <span className="meta">where the image sizes go</span></div>
        <div className="seg" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
          <button className={c.imageStore === 'r2' ? 'on' : ''} onClick={() => void save({ config: { imageStore: 'r2' } })}>Cloudflare R2 (recommended)</button>
          <button className={c.imageStore === 'repository' ? 'on' : ''} onClick={() => void save({ config: { imageStore: 'repository' } })}>In the repository</button>
        </div>
        {c.imageStore === 'r2' ? (
          <>
            <div className="row"><SavedField label="Bucket" value={c.bucket} onSave={cfg('bucket')} example="cynmark-images" mono />
              <div style={{ width: 230 }}><SavedField label="Site folder" value={c.folder} onSave={cfg('folder')} example="fotografia" mono /></div></div>
            <SavedField label="Public address" value={c.publicBase} onSave={cfg('publicBase')} example="https://img.cynmark.app/fotografia" hint="including the site folder" mono />
            <SavedField label="S3 address" value={c.endpoint} onSave={cfg('endpoint')} hint="from R2 › Manage API tokens: https://…r2.cloudflarestorage.com" mono />
            <KeyRow site={site} k="r2Id" label="R2 Access Key ID" help="From R2 › Manage API tokens (Object Read & Write, this bucket only)." />
            <KeyRow site={site} k="r2Secret" label="R2 Secret Access Key" help="Shown once by Cloudflare when the token is made." />
          </>
        ) : <div className="muted" style={{ fontSize: 12 }}>Images go into the delivery and are kept in the site repository. Fine for small sites; R2 is better past a few hundred photos.</div>}
      </div>
      <div className="hsec">
        <div className="hname">What is published</div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow"><div className="label">Position accuracy</div>
            <select className="select" value={site.decimals} onChange={(e) => void save({ decimals: Number(e.target.value) })}>
              {ACCURACY.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
            </select></div>
          <label className="check" style={{ paddingBottom: 6 }}><input type="checkbox" checked={c.elevation} onChange={(e) => void save({ config: { elevation: e.target.checked } })} />Publish elevation</label>
        </div>
        <div className="muted" style={{ fontSize: 11.5, margin: '-4px 0 8px' }}>Positions and elevation go into the site data and the sidecars, never into the image files. A photo set to Approximate or Hidden (Locate tab), or marked as a private place, publishes less.</div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow"><div className="label">Image sizes (long edge)</div>
            <select className="select" value={c.sizesPreset} onChange={(e) => void save({ config: { sizesPreset: e.target.value as SiteConfig['sizesPreset'] } })}>
              {Object.entries(SIZE_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              <option value="custom">Custom…</option>
            </select></div>
          {c.sizesPreset === 'custom' && <div style={{ width: 190 }}><SavedField label="Sizes, px" value={c.sizes.join(', ')} onSave={(v) => save({ config: { sizes: v.split(/[^0-9]+/).filter(Boolean).map(Number) } })} mono /></div>}
          <div style={{ width: 120 }}><SavedField label="JPEG quality" value={String(c.quality)} onSave={(v) => save({ config: { quality: Number(v) } })} mono /></div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
          <label className="check"><input type="checkbox" checked={treeKeys.length === 0} onChange={(e) => void save({ trees: e.target.checked ? [] : trees.map((t) => t.key) })} />All Facet trees</label>
          {treeKeys.length > 0 && trees.map((t) => (
            <label key={t.key} className="check"><input type="checkbox" checked={treeKeys.includes(t.key)} onChange={(e) => void save({ trees: e.target.checked ? [...treeKeys, t.key] : treeKeys.filter((k) => k !== t.key) })} />{t.name}</label>
          ))}
        </div>
        <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={c.askBeforeRemoving} onChange={(e) => void save({ config: { askBeforeRemoving: e.target.checked } })} />Ask before removing anything from the site</label>
        <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={!!c.imageObjects} onChange={(e) => void save({ config: { imageObjects: e.target.checked } })} />Send Image Objects (IO Standard 0.1: lead images, insets, cards, posters, grids, sequences, annotated details, small maps)</label>
        {c.imageObjects && <div className="muted" style={{ fontSize: 11.5, margin: '2px 0 0 24px' }}>Only for a site whose pages read <span className="mono">manifest.json › imageObjects</span>. Other sites never get them.</div>}
      </div>
      {c.imageObjects && <SiteIOList siteId={site.id} />}
      <SiteRules siteId={site.id} />
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <button className="btn primary" disabled={!!busy} onClick={() => void runTest()}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
        <button className="btn" disabled={!!busy} onClick={() => void runLook()}>{busy === 'look' ? 'Reading…' : "What's on the site"}</button>
        <span className="grow" />
        <button className="btn ghost" onClick={async () => {
          if (site.retired) void act('retireSite', site.id, false)
          else if (await confirm(`Retire ${site.name}?`, 'Its ticks and history are kept and it disappears from the menus. You can bring it back here.', 'Retire')) void act('retireSite', site.id, true)
        }}>{site.retired ? 'Bring back' : 'Retire site'}</button>
      </div>
      {test && <TestResult r={test} />}
      {look && <SiteContentsView c={look} name={site.name} />}
    </>
  )
}

function KeyRow({ site, k, label, help }: { site: Site; k: KeyName; label: string; help: string }) {
  const tail = site.keys[k]
  const [editing, setEditing] = useState(!tail)
  const [v, setV] = useState('')
  useEffect(() => setEditing(!tail), [tail])
  const typed = keyWarning(k, v)
  const saved = site.keys.warnings?.[k]
  const save = async (): Promise<void> => {
    if (!cleanKey(v)) return
    const r = await act('setSiteKey', site.id, k, cleanKey(v))
    if (r?.ok) { setV(''); setEditing(false) }
  }
  return (
    <div className="keyrow">
      <div className="label">{label}</div>
      {editing ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <input className="field mono grow" type="password" autoComplete="off" spellCheck={false} value={v} placeholder="Paste the key here" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
          <button className="btn" disabled={!cleanKey(v)} onClick={() => void save()}>Save key</button>
          {tail && <button className="btn ghost" onClick={() => { setV(''); setEditing(false) }}>Cancel</button>}
        </div>
      ) : (
        <div className="row" style={{ alignItems: 'center' }}>
          <span className="keysaved"><Icon name="lock" size={12} />Key saved (ends …{tail})</span>
          <button className="btn ghost" onClick={() => setEditing(true)}>Replace key</button>
          <button className="btn ghost" onClick={async () => { if (await confirm(`Remove the ${label.toLowerCase()}?`, 'It is deleted from this computer. Publishing to this site stops until a key is saved again.', 'Remove', true)) void act('removeSiteKey', site.id, k) }}>Remove key</button>
        </div>
      )}
      {editing && typed && <div className="keywarn"><Icon name="alert" size={12} />{typed} You can still save it.</div>}
      {!editing && saved && <div className="keywarn"><Icon name="alert" size={12} />{saved} Check it, or replace it.</div>}
      <div className="muted" style={{ fontSize: 11 }}>{help} Stored encrypted by Windows on this computer only.</div>
    </div>
  )
}

function Lines({ lines }: { lines: CheckLine[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <div key={i} className={'checkline ' + (l.ok === true ? 'ok' : l.ok === false ? 'bad' : 'note')}>
          <Icon name={l.ok === true ? 'check' : l.ok === false ? 'x' : 'info'} size={13} stroke={2} />
          <span>{l.text}</span>
        </div>
      ))}
    </>
  )
}

function TestResult({ r }: { r: { github: CheckLine[]; images: CheckLine[] } }) {
  const bad = [...r.github, ...r.images].filter((l) => l.ok === false).length
  return (
    <div className="hsec">
      <div className="hname">Test connection <span className="meta">{bad ? `${bad} problem${bad > 1 ? 's' : ''} to fix` : 'everything needed works'}</span></div>
      <div className="label">GitHub</div>
      <Lines lines={r.github} />
      <div className="label" style={{ marginTop: 6 }}>Image store</div>
      <Lines lines={r.images} />
    </div>
  )
}

function SiteContentsView({ c, name }: { c: SiteContents; name: string }) {
  const [openAlb, setOpenAlb] = useState(false)
  return (
    <div className="hsec">
      <div className="hname">What's on {name} <span className="meta">read from the repository just now</span></div>
      {!c.read ? <Lines lines={[{ ok: false, text: c.message }]} /> : !c.latest && !c.photos && !c.series.length ? (
        <div className="muted" style={{ fontSize: 12.5 }}>{c.message || 'Nothing has been published to this site yet.'}</div>
      ) : (
        <>
          <div style={{ fontSize: 12.5 }}>
            <b>{c.latest ?? 'No publish record'}</b>{c.publishedAt && <> · {new Date(c.publishedAt).toLocaleString()}</>} · {c.photos.toLocaleString()} photos · {c.series.length} Collection · {c.albums.reduce((n, a) => n + a.nodes.length, 0)} Albums
          </div>
          {c.series.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 8 }}>Collection</div>
              <div className="site-tree">
                {c.series.map((s) => (
                  <div key={s.id}>
                    <div><span className="mono">{s.label}</span> {s.title} <span className="muted">· {s.count}</span></div>
                    {s.parts.length > 1 && s.parts.map((p) => <div key={p.no} className="muted" style={{ paddingLeft: 18 }}>{p.label || 'Not in a Story'} · {p.count}</div>)}
                  </div>
                ))}
              </div>
            </>
          )}
          {c.albums.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 8 }}>Albums <button className="linkbtn" onClick={() => setOpenAlb(!openAlb)}>{openAlb ? 'collapse' : 'show all'}</button></div>
              <div className="site-tree">
                {c.albums.map((a) => (
                  <div key={a.tree}>
                    <div><b>{a.name}</b> <span className="muted">· {a.nodes.length} albums</span></div>
                    {a.nodes.filter((n) => openAlb || n.depth === 0).map((n) => (
                      <div key={n.id} style={{ paddingLeft: 14 + n.depth * 14 }}>{n.label} <span className="muted">· {n.photoCount}</span></div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
          {c.history.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 8 }}>Publishes</div>
              <div className="site-tree">
                {[...c.history].reverse().slice(0, 10).map((h) => (
                  <div key={h.id}><span className="mono">{h.id}</span> <span className="muted">{h.at ? new Date(h.at).toLocaleDateString() : ''} · {h.added} new, {h.changed} changed, {h.removed} removed{h.rollbackOf ? ' · rollback' : ''}</span></div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Help › Setting up a website: the clicks, once, in plain words. */
export function SiteGuideDialog({ close }: { close: () => void }) {
  return (
    <Dialog title="Setting up a website" wide onClose={close} foot={<><button className="btn" onClick={() => { close(); cmd.openSites() }}>Open Settings › Sites</button><button className="btn primary" onClick={close}>Done</button></>}>
      <div className="guide">
        <p>Facets publishes to a website built to the <b>Facets Web Content Standard</b> (Fotografia is the reference site). You need, once per site:</p>
        <ol>
          <li><b>The site's GitHub repository</b>, for example <span className="mono">SCMWJTT/photo</span>.</li>
          <li><b>A GitHub access key for that repository only.</b> On github.com: your picture › <i>Settings</i> › <i>Developer settings</i> › <i>Personal access tokens</i> › <i>Fine-grained tokens</i> › <i>Generate new token</i>. Name it <i>Facets</i>. Repository access: <i>Only select repositories</i> › the site's repository. Permissions: <i>Contents</i> read and write, <i>Actions</i> read and write. Generate, copy the key.</li>
          <li><b>An image store</b> (recommended): in Cloudflare › <i>R2</i>, a bucket (for example <span className="mono">cynmark-images</span>) with a custom domain (for example <span className="mono">img.cynmark.app</span>), and an R2 API token with <i>Object Read &amp; Write</i> on that bucket only. Copy the Access Key ID, the Secret Access Key and the S3 address.</li>
          <li>In Facets: <i>Settings</i> › <i>Sites</i> › <i>Add site</i>. Fill in the address, the repository, the image store, and paste the keys. Each key is encrypted by Windows and kept on this computer only: never in the library, a backup or a delivery.</li>
          <li>Press <b>Test connection</b>. Every line should show a tick. "Receiving job: not yet" is fine until the site itself is built: deliveries wait in its <span className="mono">incoming</span> folder.</li>
          <li>Tick Collections and photos for the site (Collection editor, Details, or right-click › Websites). The left panel's <i>Websites</i> section shows what is ticked, new, changed, to remove, live and blocked.</li>
        </ol>
        <p className="muted">Never paste a key into a chat or an email. If a key leaks, delete it on GitHub or Cloudflare and save a new one here.</p>
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Settings › Sites › Rules (0.11)

interface RuleRow { code: string; text: string; scope: string; default: 'block' | 'warn' | 'off'; locked: boolean; setting: 'block' | 'warn' | 'off' }

/** The site's publishing rules: each check with its code, Block / Warn / Off; locked rules cannot be changed. */
function SiteRules({ siteId }: { siteId: number }) {
  const [rows, setRows] = useState<RuleRow[] | null>(null)
  useEffect(() => { void call<RuleRow[]>('publishRules', siteId).then(setRows).catch(() => setRows([])) }, [siteId])
  const set = async (code: string, v: RuleRow['setting']): Promise<void> => {
    try { setRows(await call<RuleRow[]>('setPublishRule', siteId, code, v)) } catch (e) { useStore.getState().toast((e as Error).message, 'error') }
  }
  const word = { block: 'Block', warn: 'Warn', off: 'Off' }
  const what = (r: RuleRow): string => (r.scope === 'job' ? 'holds the whole job' : r.scope === 'photo' ? 'holds that photo; the rest goes' : 'holds the order')
  return (
    <div className="hsec">
      <div className="hname">Rules <span className="meta">what holds an order back, what only warns · "if we break our own rules it will be our fault": a relaxed rule is noted in every job that relied on it</span></div>
      {!rows && <div className="muted">Reading…</div>}
      {rows && (
        <table className="rules-table">
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className={r.setting !== r.default ? 'changed' : ''}>
                <td className="mono">{r.code}</td>
                <td>{r.text}<div className="muted" style={{ fontSize: 11 }}>Block {what(r)}{r.setting !== r.default ? ` · default ${word[r.default]}` : ''}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {r.locked
                    ? <span className="muted" title="There is no way to publish around this check"><Icon name="lock" size={12} /> {word[r.setting]} (locked)</span>
                    : <div className="seg">{(['block', 'warn', 'off'] as const).map((v) => <button key={v} className={r.setting === v ? 'on' : ''} onClick={() => void set(r.code, v)}>{word[v]}</button>)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
