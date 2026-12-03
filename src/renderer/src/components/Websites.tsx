// 0.6.0: the "Publish on" ticks for Series and photos.
import { useEffect, useState } from 'react'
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
    <div className="webrow" title={pub ? 'Ticking a Series chooses it and all its photos for that website' : 'Set the Series to Public first'}>
      <span className="label" style={{ margin: 0 }}>Publish on</span>
      {sites.map((w) => {
        const on = s.sites.includes(w.id)
        const live = s.sitesLive.includes(w.id)
        return (
          <label key={w.id} className={'check' + (pub ? '' : ' disabled')}>
            <input type="checkbox" checked={on} disabled={!pub && !on} onChange={(e) => void act('tickSeries', w.id, [s.id], e.target.checked)} />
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
export function PhotoWebsites({ photos, ctx }: { photos: PhotoRow[]; ctx: Ctx }) {
  const sites = ctx.sites
  if (!photos.length) return null
  if (!sites.length) return <NoSites />
  const ids = photos.map((p) => p.id)
  return (
    <div className="webrow">
      <span className="label" style={{ margin: 0 }}>Publish on</span>
      {sites.map((w) => {
        const states = photos.map((p) => siteState(p, w.id, ctx))
        const direct = states.filter((x) => x.direct).length
        const via = states.filter((x) => !x.direct && x.via.length).length
        const blocked = states.filter((x) => x.chosen && x.blocked)
        const live = states.filter((x) => x.live).length
        const viaNames = [...new Set(states.flatMap((x) => (x.direct ? [] : x.via.map((v) => `SER-${seriesNumber(v.publicId)}`))))]
        const all = direct === photos.length
        const partial = direct > 0 && !all
        const title = [
          `${direct} of ${photos.length} ticked directly`,
          via ? `${via} chosen through ${viaNames.join(', ')}` : '',
          live ? `${live} live on ${w.name}` : '',
          blocked.length ? `${blocked.length} blocked: ${[...new Set(blocked.map((x) => x.blocked))].join('; ')}` : ''
        ].filter(Boolean).join('\n')
        return (
          <label key={w.id} className="check" title={title}>
            <input type="checkbox" checked={all || (direct === 0 && via > 0)} className={direct === 0 && via > 0 ? 'via' : ''}
              ref={(el) => { if (el) el.indeterminate = partial }}
              onChange={() => void act('tickPhotos', w.id, ids, !all)} />
            {w.name}
            {direct === 0 && via > 0 && <span className="webtag via">via {viaNames.slice(0, 2).join(', ')}{viaNames.length > 2 ? '…' : ''}</span>}
            {live > 0 && <span className="webtag live">{photos.length === 1 ? 'live' : `${live} live`}</span>}
            {blocked.length > 0 && <span className="webtag blocked">{photos.length === 1 ? blocked[0].blocked : `${blocked.length} blocked`}</span>}
          </label>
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
    const name = await prompt('Add a website', '', 'Its name as you want to see it in Facets, for example Fotografia. The details come next.', 'Add site')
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

function SiteForm({ site }: { site: Site }) {
  const trees = useStore((s) => s.trees).filter((t) => t.kind === 'facet' && !t.archived)
  const [name, setName] = useState(site.name)
  const [key, setKey] = useState(site.key)
  const [decimals, setDecimals] = useState(site.decimals)
  const [treeKeys, setTreeKeys] = useState<string[]>(site.trees)
  const [c, setC] = useState<SiteConfig>(site.config)
  const [busy, setBusy] = useState<'' | 'test' | 'look'>('')
  const [test, setTest] = useState<{ github: CheckLine[]; images: CheckLine[] } | null>(null)
  const [look, setLook] = useState<SiteContents | null>(null)
  useEffect(() => { setC(site.config); setName(site.name); setKey(site.key); setDecimals(site.decimals); setTreeKeys(site.trees) }, [site])
  const up = (p: Partial<SiteConfig>): void => setC({ ...c, ...p })
  const dirty = name !== site.name || key !== site.key || decimals !== site.decimals || JSON.stringify(treeKeys) !== JSON.stringify(site.trees) || JSON.stringify(c) !== JSON.stringify(site.config)
  const save = async (): Promise<boolean> => {
    if (!dirty) return true
    const patch: SitePatch = { name, decimals, trees: treeKeys, config: c }
    if (key !== site.key) patch.key = key
    return !!(await act('updateSite', site.id, patch))?.ok
  }
  const runTest = async (): Promise<void> => {
    if (!(await save())) return
    setBusy('test'); setTest(null)
    try { setTest(await call('testSite', site.id)) } catch (e) { setTest({ github: [{ ok: false, text: (e as Error).message }], images: [] }) }
    setBusy('')
  }
  const runLook = async (): Promise<void> => {
    if (!(await save())) return
    setBusy('look'); setLook(null)
    try { setLook(await call('siteContents', site.id)) } catch (e) { setLook({ read: false, message: (e as Error).message, latest: null, publishedAt: null, photos: 0, images: 0, series: [], albums: [], history: [] }) }
    setBusy('')
  }
  const field = (label: string, v: string, set: (s: string) => void, ph = '', hint = '', mono = false) => (
    <div className="grow"><div className="label">{label}{hint && <span className="hint"> {hint}</span>}</div>
      <input className={'field' + (mono ? ' mono' : '')} value={v} placeholder={ph} onChange={(e) => set(e.target.value)} /></div>
  )
  return (
    <>
      <div className="hsec">
        <div className="hname">Website</div>
        <div className="row">{field('Name', name, setName, 'Fotografia')}<div style={{ width: 170 }}>{field('Site key', key, setKey, 'fotografia', '', true)}</div></div>
        <div className="row">{field('Site address', c.url, (v) => up({ url: v }), 'https://fotografia.cynmark.app', '', true)}</div>
      </div>
      <div className="hsec">
        <div className="hname">GitHub repository <span className="meta">where the site's data and sidecars go</span></div>
        <div className="row">{field('Repository', c.repo, (v) => up({ repo: v }), 'SCMWJTT/photo', '', true)}<div style={{ width: 130 }}>{field('Branch', c.branch, (v) => up({ branch: v }), 'main', '', true)}</div></div>
        <div className="row">{field('Local copy (optional)', c.localRepo, (v) => up({ localRepo: v }), 'H:\\DEV\\_CODEII\\Photo\\photo', 'default folder for Save to folder', true)}</div>
        <KeyRow site={site} k="github" label="GitHub access key" help="A fine-grained token for this repository only, with Contents and Actions: read and write." />
      </div>
      <div className="hsec">
        <div className="hname">Image store <span className="meta">where the image sizes go</span></div>
        <div className="seg" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
          <button className={c.imageStore === 'r2' ? 'on' : ''} onClick={() => up({ imageStore: 'r2' })}>Cloudflare R2 (recommended)</button>
          <button className={c.imageStore === 'repository' ? 'on' : ''} onClick={() => up({ imageStore: 'repository' })}>In the repository</button>
        </div>
        {c.imageStore === 'r2' ? (
          <>
            <div className="row">{field('Bucket', c.bucket, (v) => up({ bucket: v }), 'cynmark-images', '', true)}<div style={{ width: 170 }}>{field('Site folder', c.folder, (v) => up({ folder: v }), 'fotografia', '', true)}</div></div>
            <div className="row">{field('Public address', c.publicBase, (v) => up({ publicBase: v }), 'https://img.cynmark.app/fotografia', 'including the site folder', true)}</div>
            <div className="row">{field('S3 address', c.endpoint, (v) => up({ endpoint: v }), 'https://<account>.r2.cloudflarestorage.com', '', true)}</div>
            <KeyRow site={site} k="r2Id" label="R2 Access Key ID" help="From R2 › Manage API tokens (Object Read & Write, this bucket only)." />
            <KeyRow site={site} k="r2Secret" label="R2 Secret Access Key" help="Shown once by Cloudflare when the token is made." />
          </>
        ) : <div className="muted" style={{ fontSize: 12 }}>Images go into the delivery and are kept in the site repository. Fine for small sites; R2 is better past a few hundred photos.</div>}
      </div>
      <div className="hsec">
        <div className="hname">What is published</div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow"><div className="label">Position accuracy</div>
            <select className="select" value={decimals} onChange={(e) => setDecimals(Number(e.target.value))}>
              {ACCURACY.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
            </select></div>
          <label className="check" style={{ paddingBottom: 6 }}><input type="checkbox" checked={c.elevation} onChange={(e) => up({ elevation: e.target.checked })} />Publish elevation</label>
        </div>
        <div className="muted" style={{ fontSize: 11.5, margin: '-4px 0 8px' }}>Positions and elevation go into the site data and the sidecars, never into the image files. A photo set to Approximate or Hidden (Locate tab), or marked as a private place, publishes less.</div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow"><div className="label">Image sizes (long edge)</div>
            <select className="select" value={c.sizesPreset} onChange={(e) => up({ sizesPreset: e.target.value as SiteConfig['sizesPreset'] })}>
              {Object.entries(SIZE_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              <option value="custom">Custom…</option>
            </select></div>
          {c.sizesPreset === 'custom' && <div style={{ width: 170 }}><div className="label">Sizes, px</div>
            <input className="field mono" defaultValue={c.sizes.join(', ')} onBlur={(e) => up({ sizes: e.target.value.split(/[^0-9]+/).filter(Boolean).map(Number) })} /></div>}
          <div style={{ width: 110 }}><div className="label">JPEG quality</div>
            <input className="field mono" type="number" min={50} max={100} value={c.quality} onChange={(e) => up({ quality: Number(e.target.value) })} /></div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
          <label className="check"><input type="checkbox" checked={treeKeys.length === 0} onChange={(e) => setTreeKeys(e.target.checked ? [] : trees.map((t) => t.key))} />All Facet trees</label>
          {treeKeys.length > 0 && trees.map((t) => (
            <label key={t.key} className="check"><input type="checkbox" checked={treeKeys.includes(t.key)} onChange={(e) => setTreeKeys(e.target.checked ? [...treeKeys, t.key] : treeKeys.filter((k) => k !== t.key))} />{t.name}</label>
          ))}
        </div>
        <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={c.askBeforeRemoving} onChange={(e) => up({ askBeforeRemoving: e.target.checked })} />Ask before removing anything from the site</label>
      </div>
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <button className="btn primary" disabled={!dirty} onClick={() => void save()}>Save site</button>
        <button className="btn" disabled={!!busy} onClick={() => void runTest()}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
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
  const save = async (): Promise<void> => {
    if (!v.trim()) return
    const r = await act('setSiteKey', site.id, k, v)
    if (r?.ok) { setV(''); setEditing(false) }
  }
  return (
    <div className="keyrow">
      <div className="label">{label}</div>
      {editing ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <input className="field mono grow" type="password" autoComplete="off" spellCheck={false} value={v} placeholder="Paste the key here" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
          <button className="btn" disabled={!v.trim()} onClick={() => void save()}>Save key</button>
          {tail && <button className="btn ghost" onClick={() => { setV(''); setEditing(false) }}>Cancel</button>}
        </div>
      ) : (
        <div className="row" style={{ alignItems: 'center' }}>
          <span className="keysaved"><Icon name="lock" size={12} />Key saved (ends …{tail})</span>
          <button className="btn ghost" onClick={() => setEditing(true)}>Replace key</button>
          <button className="btn ghost" onClick={async () => { if (await confirm(`Remove the ${label.toLowerCase()}?`, 'It is deleted from this computer. Publishing to this site stops until a key is saved again.', 'Remove', true)) void act('removeSiteKey', site.id, k) }}>Remove key</button>
        </div>
      )}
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
            <b>{c.latest ?? 'No publish record'}</b>{c.publishedAt && <> · {new Date(c.publishedAt).toLocaleString()}</>} · {c.photos.toLocaleString()} photos · {c.series.length} Series · {c.albums.reduce((n, a) => n + a.nodes.length, 0)} Albums
          </div>
          {c.series.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 8 }}>Series</div>
              <div className="site-tree">
                {c.series.map((s) => (
                  <div key={s.id}>
                    <div><span className="mono">{s.label}</span> {s.title} <span className="muted">· {s.count}</span></div>
                    {s.parts.length > 1 && s.parts.map((p) => <div key={p.no} className="muted" style={{ paddingLeft: 18 }}>Part {p.no}{p.label ? `: ${p.label}` : ''} · {p.count}</div>)}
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
          <li>Tick Series and photos for the site (Series editor, Details, or right-click › Websites). The left panel's <i>Websites</i> section shows what is ticked, new, changed, to remove, live and blocked.</li>
        </ol>
        <p className="muted">Never paste a key into a chat or an email. If a key leaks, delete it on GitHub or Cloudflare and save a new one here.</p>
      </div>
    </Dialog>
  )
}
