// The Series editor (requirements 11.4): separate from the photo Describe tab.
// Used in the inspector's Series tab and in the Series module (with the Part editor, 0.7.0).
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { ObjectSites, SeriesWebsites } from './Websites'
import type { OverlapWarning, PhotoRow, Series, SeriesPart } from '@shared/types'
import { PART_MAX_DEPTH } from '@shared/types'
import { act, call, thumbUrl } from '../api'
import { useStore } from '../store'
import { fmtCaptured, notInPart, partPath, partPhotos, partsOfPhoto, pathLabel, useCtx, visibleTrees, type Ctx } from '../logic'
import { Icon, facetColor, treeIcon } from './Icon'
import { openPicker } from './NodePicker'
import { Commit } from './Inspector'
import { CollectionGrowth } from './StoryTabs'
import { confirm, openMenuAt, type MenuItem } from './ui'
import * as cmd from '../commands'
import { SHORT_MAX, seriesLabel, seriesNumber } from '@shared/shortname'

export function SeriesEditor({ id, compact = false, noMembers = false }: { id: number; compact?: boolean; noMembers?: boolean }) {
  const s = useStore((st) => st.series.find((x) => x.id === id))
  const byId = useStore((st) => st.byId)
  const ctx = useCtx()
  if (!s) return <div className="muted" style={{ padding: 16 }}>This Collection no longer exists (it may have been retired or undone).</div>
  const members = s.members.map((m) => byId.get(m)).filter((p): p is PhotoRow => !!p)
  return (
    <div className="series-editor col">
      <Header s={s} />
      <Primary s={s} ctx={ctx} />
      {noMembers && <CollectionGrowth s={s} />}
      <div className="label" style={{ marginTop: 4 }}><b>Scope</b> <span className="hint">what the Collection covers now; rewrite it as the Collection grows</span></div>
      <Commit label={`Scope summary ${s.summary.length > 240 ? `(${s.summary.length} of 240 — consider trimming)` : `(${s.summary.length} of 240)`}`} value={s.summary} multiline rows={3}
        onCommit={(v) => void act('updateSeries', s.id, { summary: v })} />
      <Commit label="Scope narrative (paragraphs; *italic*, **bold**, ## headings, links)" value={s.narrative} multiline rows={compact ? 6 : 10}
        onCommit={(v) => void act('updateSeries', s.id, { narrative: v })} />
      {!noMembers && <Members s={s} members={members} ctx={ctx} />}
      {noMembers && <MemberOrder s={s} />}
      <Supporting s={s} ctx={ctx} />
      <Places s={s} ctx={ctx} />
      <Derived s={s} members={members} ctx={ctx} />
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow"><Commit label="Write-up reference (link or article ID on the website)" value={s.writeup} onCommit={(v) => void act('updateSeries', s.id, { writeup: v })} /></div>
      </div>
      <Commit label="Sources (for fact checking)" value={s.sources} multiline rows={2} onCommit={(v) => void act('updateSeries', s.id, { sources: v })} />
      <Overlap s={s} />
      {!compact && (
        <div className="hsec for-writers">
          <div className="hname">For writers <span className="meta">private: sent in editorial requests</span><span className="grow" />
            <button className="btn small" onClick={() => useStore.getState().openDialog('editorialRequest', { type: 'series', seriesId: s.id })}><Icon name="quill" size={13} />Editorial request…</button>
          </div>
          <Commit label="Points for the writer about the whole Collection" value={s.brief} multiline rows={3} onCommit={(v) => void act('updateSeries', s.id, { brief: v })} />
        </div>
      )}
      <Readiness s={s} ctx={ctx} />
      <PublishHistory s={s} />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => useStore.getState().openDialog('applySeries', { id: s.id })}><Icon name="tag" size={13} />Apply Collection keywords to members…</button>
        <span className="grow" />
        <button className="btn small ghost" title="Keep it, but stop using it" onClick={() => void retireSeries(s)}>Retire…</button>
        <button className="btn small ghost danger" title="Delete this Collection permanently (the photos are not affected)" onClick={() => void deleteSeries(s)}><Icon name="trash" size={13} />Delete…</button>
      </div>
      <SeriesHistory id={s.id} />
    </div>
  )
}

function Header({ s }: { s: Series }) {
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <span className="ser-head"><span className="mono">COL-{seriesNumber(s.publicId)}</span>{s.shortName}</span>
        <span className="grow" />
        <select className="select" style={{ width: 120 }} value={s.status} onChange={(e) => void act('updateSeries', s.id, { status: e.target.value as Series['status'] })} title="Lifecycle status">
          {['draft', 'ready', 'published', 'withdrawn'].map((v) => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
        </select>
      </div>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 200 }}><Commit label={`Short name (max ${SHORT_MAX})`} value={s.shortName} onCommit={(v) => void act('updateSeries', s.id, { shortName: v })} /></div>
        <div className="grow"><Commit label="Title (unique)" value={s.title} onCommit={(v) => void act('updateSeries', s.id, { title: v })} /></div>
      </div>
      <div className="muted mono" style={{ fontSize: 11, marginTop: -6 }}>Collection ID {s.publicId} (never changes)</div>
      <div className="muted mono" style={{ fontSize: 11, marginTop: -6 }}>slug: {s.slug}{s.slugFrozen ? ' (frozen at publication)' : ' (follows the title until first published)'}</div>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="label">Privacy</div>
          <div className="seg">
            {(['private', 'public', 'internal'] as const).map((v) => (
              <button key={v} className={s.privacy === v ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { privacy: v })}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
        </div>
        <label className="check" style={{ marginLeft: 'auto' }}><input type="checkbox" checked={s.verified} onChange={(e) => void act('updateSeries', s.id, { verified: e.target.checked })} />Verified</label>
      </div>
      <SeriesWebsites s={s} />
    </>
  )
}

function Primary({ s, ctx }: { s: Series; ctx: Ctx }) {
  const facets = visibleTrees(ctx).filter((t) => t.kind === 'facet')
  const node = s.primaryNodeId !== null ? ctx.nodeById.get(s.primaryNodeId) : undefined
  const tree = node ? ctx.trees.find((t) => t.id === node.treeId) : undefined
  const choose = (el: HTMLElement, t: (typeof facets)[number]): void =>
    openPicker(el, t, (nid) => void act('updateSeries', s.id, { primaryNodeId: nid }), async (labels) => {
      const r = await act('createPath', t.id, labels, [])
      const nid = (r?.data as number | undefined) ?? null
      if (nid) void act('updateSeries', s.id, { primaryNodeId: nid })
    })
  return (
    <div className="hsec">
      <div className="hname">Primary Facet <span className="meta">exactly one</span></div>
      <div className="facet-pick">
        {facets.map((t) => (
          <button key={t.id} className={tree?.id === t.id ? 'on' : ''} style={{ color: tree?.id === t.id ? facetColor(t.key) : undefined }} title={t.definition}
            onClick={(e) => choose(e.currentTarget, t)}>
            <Icon name={treeIcon(t.key)} size={14} />{t.name}
          </button>
        ))}
      </div>
      {node ? (
        <div className="chips" style={{ marginTop: 8 }}>
          <span className="chip" title="Primary keyword"><span className="path">{pathLabel(node.id, ctx.nodeById).split(' › ').slice(0, -1).join(' › ')}{node.parentId ? ' ›' : ''}</span>{node.label}</span>
          <button className="linkbtn" title="Open this keyword in the Hierarchies module" onClick={() => cmd.showInHierarchies(node.id)}>Show in Hierarchies</button>
        </div>
      ) : (
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>“This Collection exists mainly to document ___.” A thing → Subject; an action → Activity; a named occasion → Event; a person or group → People; an idea → Theme. Choose the deepest accurate entry.</div>
      )}
      {tree?.key === 'theme' && (
        <div style={{ marginTop: 8 }}>
          <Commit label="Theme rationale (why this idea is the Collection's home)" value={s.themeRationale} multiline rows={2} onCommit={(v) => void act('updateSeries', s.id, { themeRationale: v })} />
          {!s.themeRationale.trim() && <div className="warnline"><Icon name="alert" size={12} /> A Theme Collection should say why in a sentence or two. It can still be saved and published; Publish lists it under Warnings.</div>}
        </div>
      )}
    </div>
  )
}

function Supporting({ s, ctx }: { s: Series; ctx: Ctx }) {
  const trees = visibleTrees(ctx).filter((t) => t.kind !== 'location')
  const add = (el: HTMLElement): void =>
    openMenuAt(el, [
      { head: 'Add a supporting keyword from…' },
      ...trees.map((t) => ({
        label: t.name,
        icon: treeIcon(t.key, t.icon),
        onClick: () =>
          openPicker(el, t, (nid) => void act('setSeriesSupporting', s.id, nid, true), async (labels) => {
            const r = await act('createPath', t.id, labels, [])
            const nid = r?.data as number | undefined
            if (nid) void act('setSeriesSupporting', s.id, nid, true)
          })
      }))
    ])
  return (
    <div className="hsec">
      <div className="hname">Secondary Facets and supporting keywords <span className="meta">any Facet; mark up to two as Secondary</span><span className="grow" />
        <button className="btn small ghost" onClick={(e) => add(e.currentTarget)}><Icon name="plus" size={13} /> Add</button>
      </div>
      {s.supporting.length === 0 ? <div className="muted" style={{ fontSize: 12 }}>None. These describe the Collection; they reach member photos only through “Apply Collection keywords”.</div> : (
        <div className="chips">
          {[...s.supporting].sort((a, b) => Number(s.secondary.includes(b)) - Number(s.secondary.includes(a))).map((nid) => {
            const n = ctx.nodeById.get(nid)
            const t = n ? ctx.trees.find((x) => x.id === n.treeId) : undefined
            const sec = s.secondary.includes(nid)
            return (
              <span key={nid} className={'chip' + (sec ? ' secondary' : '')} title={pathLabel(nid, ctx.nodeById) + (sec ? ' — Secondary Facet' : ' — supporting keyword')}>
                {t && <span style={{ color: facetColor(t.key), display: 'grid' }}><Icon name={treeIcon(t.key, t.icon)} size={11} /></span>}
                {sec && <span className="sec-tag">2nd</span>}
                {n?.label ?? '?'}
                <button className="x" title={sec ? 'Make it an ordinary supporting keyword' : 'Make it a Secondary Facet (up to two)'}
                  onClick={async () => { if (sec) { await act('setSeriesSecondary', s.id, nid, false); void act('setSeriesSupporting', s.id, nid, true) } else void act('setSeriesSecondary', s.id, nid, true) }}>
                  <Icon name="star" size={10} fill={sec} stroke={sec ? 0 : 2} />
                </button>
                <button className="x" title="Remove" onClick={() => void act('setSeriesSupporting', s.id, nid, false)}><Icon name="x" size={10} stroke={2.2} /></button>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Places({ s, ctx }: { s: Series; ctx: Ctx }) {
  const loc = ctx.trees.find((t) => t.kind === 'location')
  return (
    <div className="hsec">
      <div className="hname">Places <span className="meta">optional; may be absent or hidden</span><span className="grow" />
        {loc && <button className="btn small ghost" onClick={(e) => openPicker(e.currentTarget, loc, (nid) => void act('setSeriesPlace', s.id, nid, true), async (labels) => {
          const r = await act('createPath', loc.id, labels, [])
          const nid = r?.data as number | undefined
          if (nid) void act('setSeriesPlace', s.id, nid, true)
        })}><Icon name="plus" size={13} /> Add</button>}
      </div>
      {s.places.length > 0 && (
        <div className="chips" style={{ marginBottom: 8 }}>
          {s.places.map((nid) => (
            <span key={nid} className="chip" title={pathLabel(nid, ctx.nodeById)}>
              <Icon name="pin" size={11} />{ctx.nodeById.get(nid)?.label}
              <button className="x" title="Remove" onClick={() => void act('setSeriesPlace', s.id, nid, false)}><Icon name="x" size={10} stroke={2.2} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
        <div style={{ width: 92 }}><Commit label="Anchor lat" mono value={s.anchorLat?.toFixed(5) ?? ''} onCommit={(v) => void act('updateSeries', s.id, { anchorLat: v.trim() ? Number(v) : null })} /></div>
        <div style={{ width: 92 }}><Commit label="Anchor lon" mono value={s.anchorLon?.toFixed(5) ?? ''} onCommit={(v) => void act('updateSeries', s.id, { anchorLon: v.trim() ? Number(v) : null })} /></div>
        <div className="seg" title="How the anchor may be shown">
          {(['exact', 'approximate', 'hidden'] as const).map((v) => (
            <button key={v} className={s.anchorMode === v ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { anchorMode: v })}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="muted" style={{ fontSize: 11.5, marginTop: 5 }}>The anchor is where the Collection sits on the Atlas (dragging it on the Map arrives with the Map workspace).</div>
    </div>
  )
}

/** Member order (shown in the Series module, where the photos themselves are in the middle pane). */
function MemberOrder({ s }: { s: Series }) {
  return (
    <div className="hsec">
      <div className="hname">Order of the photos <span className="meta">{s.members.length} photo{s.members.length === 1 ? '' : 's'} · {s.featured.length} featured</span><span className="grow" />
        <div className="seg" title="Member order">
          <button className={s.memberOrder === 'capture' ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { memberOrder: 'capture' })}>By time</button>
          <button className={s.memberOrder === 'manual' ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { memberOrder: 'manual' })} title="Drag photos in the middle pane to set an editorial order">Manual</button>
        </div>
      </div>
    </div>
  )
}

/** The Series' photos as a strip (Library › Series tab): cover, featured and remove buttons; the Parts each photo is in. */
function Members({ s, members, ctx }: { s: Series; members: PhotoRow[]; ctx: Ctx }) {
  const [drag, setDrag] = useState<number | null>(null)
  const selected = useStore((st) => st.selected)
  const move = (from: number, to: number): void => {
    if (from === to) return
    const order = members.map((p) => p.id)
    const [x] = order.splice(order.indexOf(from), 1)
    order.splice(order.indexOf(to), 0, x)
    void act('reorderSeries', s.id, order)
  }
  const rest = notInPart(s).length
  return (
    <div className="hsec">
      <div className="hname">Photos <span className="meta">{members.length}{s.parts.length ? ` · ${s.parts.length} ${s.parts.length === 1 ? 'Story' : 'Stories'}, ${rest} not in a Story` : ''} · {s.featured.length} featured</span><span className="grow" />
        <div className="seg" title="Member order">
          <button className={s.memberOrder === 'capture' ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { memberOrder: 'capture' })}>By time</button>
          <button className={s.memberOrder === 'manual' ? 'on' : ''} onClick={() => void act('updateSeries', s.id, { memberOrder: 'manual' })} title="Drag thumbnails to set an editorial order">Manual</button>
        </div>
      </div>
      <div className="member-strip">
        {members.map((p) => {
          const u = thumbUrl(p.id, p.thumbVer)
          const featured = s.featured.includes(p.id)
          const parts = partsOfPhoto(s, p.id)
          return (
            <div key={p.id} className={'mem' + (drag === p.id ? ' dragging' : '') + (selected.has(p.id) ? ' sel' : '')} draggable
              onDragStart={(e) => { setDrag(p.id); e.dataTransfer.setData('text/plain', String(p.id)) }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, p.id); setDrag(null) }}
              onDragEnd={() => setDrag(null)}
              title={`${p.title || p.rawKey}${p.shootId ? ` · ${ctx.shoots.get(p.shootId)?.code}` : ''}${parts.length ? `\nIn: ${parts.map((x) => partPath(s, x.id)).join('; ')}` : s.parts.length ? '\nNot in a Story' : ''}`}
              onClick={(e) => { const st = useStore.getState(); if (e.ctrlKey || e.metaKey) { const n = new Set(st.selected); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); st.select(n, p.id) } else st.select([p.id], p.id) }}>
              {u ? <img src={u} alt="" draggable={false} /> : <div className="ph" />}
              {s.coverPhotoId === p.id && <span className="cover-mark" title="Collection cover">Cover</span>}
              {featured && <span className="feat-mark" title="Featured"><Icon name="star" size={9} fill stroke={0} /></span>}
              <div className="mem-tools">
                <button title="Make this the Collection cover" onClick={() => void act('updateSeries', s.id, { coverPhotoId: p.id })}><Icon name="image" size={11} /></button>
                <button className={featured ? 'on' : ''} title={featured ? 'Remove from featured' : 'Add to featured (up to 12)'} onClick={() => void act('setSeriesFeatured', s.id, p.id, !featured)}><Icon name="star" size={11} fill={featured} stroke={featured ? 0 : 1.6} /></button>
                <button title="Remove from this Collection" onClick={() => void act('removeFromSeries', s.id, [p.id])}><Icon name="x" size={11} /></button>
              </div>
            </div>
          )
        })}
        <button className="mem add" title="Add the selected photos to this Collection" onClick={() => { const ids = cmd.need(); if (ids) void cmd.addToSeries(s.id, ids) }}><Icon name="plus" size={18} /><span>Add selected</span></button>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>Stories are made and filled in the Collections module.</div>
    </div>
  )
}

// ---------------------------------------------------------------- Parts (0.7.0)

/** The Part editor (Series module › Series tab, when a Part is in focus in the Structure). */
/** Feature note (0.9): a note on one photo for this Feature Story only; sent to writers, never on the photo itself. */
function FeatureNote({ s, part, ids }: { s: Series; part: SeriesPart; ids: number[] }) {
  if (ids.length !== 1) return <div className="muted" style={{ fontSize: 12 }}>Select one photo of this Feature Story to write its Feature note (for writers only).</div>
  return <Commit key={ids[0]} label="Feature note on the selected photo (this Feature only, sent to writers)" value={part.featureNotes[ids[0]] ?? ''} multiline rows={2} onCommit={(v) => void act('setFeatureNote', s.id, part.id, ids[0], v)} />
}

export function PartEditor({ s, part }: { s: Series; part: SeriesPart }) {
  const byId = useStore((st) => st.byId)
  const selected = useStore((st) => st.selected)
  const ctx = useCtx()
  const cover = part.cover !== null ? byId.get(part.cover) : undefined
  const u = cover ? thumbUrl(cover.id, cover.thumbVer) : null
  const prim = part.primaryNodeId !== null ? ctx.nodeById.get(part.primaryNodeId) : undefined
  const sub = s.parts.filter((p) => p.parentId === part.id)
  const facets = visibleTrees(ctx).filter((t) => t.kind === 'facet')
  const pickPrimary = (el: HTMLElement): void =>
    openMenuAt(el, [
      { head: "This Story's Primary Facet (optional)" },
      ...facets.map((t) => ({
        label: t.name,
        icon: treeIcon(t.key, t.icon),
        onClick: () => openPicker(el, t, (nid) => void act('updateSeriesPart', s.id, part.id, { primaryNodeId: nid }), async (labels) => {
          const r = await act('createPath', t.id, labels, [])
          const nid = r?.data as number | undefined
          if (nid) void act('updateSeriesPart', s.id, part.id, { primaryNodeId: nid })
        })
      }))
    ])
  const selInSeries = [...selected].filter((id) => s.members.includes(id))
  return (
    <div className="series-editor col">
      <div className="row" style={{ gap: 8 }}>
        <span className="ser-head" title="The Story being edited. Click the Collection's name to edit the Collection.">
          <button className="linkbtn mono" onClick={() => useStore.getState().set({ storyEdit: 'collection' })}>COL-{seriesNumber(s.publicId)}: {s.shortName || s.title}</button>
          <span className="muted"> › </span>{partPath(s, part.id)}
        </span>
        <span className="grow" />
        <span className="muted" style={{ fontSize: 12 }}>{part.count} photo{part.count === 1 ? '' : 's'}{sub.length ? ` · ${sub.length} sub-${sub.length === 1 ? 'Story' : 'Stories'}` : ''}</span>
      </div>
      <Commit label="Name" value={part.name} onCommit={(v) => { if (v.trim()) void act('updateSeriesPart', s.id, part.id, { name: v }) }} />
      <StoryPublish s={s} part={part} />
      {part.kind === 'feature' && <FeatureNote s={s} part={part} ids={selInSeries.filter((id) => partPhotos(s, part.id, true).includes(id))} />}
      <div className="hsec">
        <div className="hname">Cover <span className="meta">required to publish; shown for this Story on the website and the Atlas</span></div>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <div className="part-cover">{u ? <img src={u} alt="" /> : <div className="ph" />}</div>
          <div className="col" style={{ gap: 4 }}>
            <div className="muted" style={{ fontSize: 12 }}>{part.coverPhotoId !== null ? 'Chosen by you' : part.cover !== null ? 'Its first photo (none chosen)' : 'No photos yet'}</div>
            <button className="btn small ghost" disabled={selInSeries.length !== 1} title="Select one photo of this Story, then click"
              onClick={() => void act('updateSeriesPart', s.id, part.id, { coverPhotoId: selInSeries[0] })}>Use the selected photo</button>
            {part.coverPhotoId !== null && <button className="linkbtn" onClick={() => void act('updateSeriesPart', s.id, part.id, { coverPhotoId: null })}>Back to the first photo</button>}
          </div>
        </div>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Headline, summary, narrative and the Story's photo texts: <button className="linkbtn" onClick={() => useStore.getState().openInspector('text')}>Text tab</button> · Points and pins for writers: <button className="linkbtn" onClick={() => useStore.getState().openInspector('editorial')}>Editorial tab</button></div>
      <Commit label="Date label (optional, e.g. March 2016)" value={part.dateLabel} onCommit={(v) => void act('updateSeriesPart', s.id, part.id, { dateLabel: v })} />
      <StoryFacets s={s} part={part} pickPrimary={pickPrimary} prim={prim} />
      <Commit label="Notes (private, never published)" value={part.notes} multiline rows={2} onCommit={(v) => void act('updateSeriesPart', s.id, part.id, { notes: v })} />
      <div className="muted" style={{ fontSize: 12 }}>{part.keyPhotos.length ? `${part.keyPhotos.length} key photo${part.keyPhotos.length === 1 ? '' : 's'} (published; featured by the website)` : 'No key photos'}: right-click photos › Role in this Story, or let a closing request make the pinned photos Key.</div>
      <div className="hsec">
        <div className="hname">Feature Story <span className="meta">a long article with its own page; its photos can come from other Collections (they are added to this one)</span></div>
        <label className="check"><input type="checkbox" checked={part.kind === 'feature'} onChange={(e) => void act('updateSeriesPart', s.id, part.id, { kind: e.target.checked ? 'feature' : 'part' })} />This Story is a Feature Story</label>
        {part.kind === 'feature' && <FeatureArticle s={s} part={part} />}
      </div>
      <PublishHistory s={s} asPart />
      <div className="row" style={{ gap: 6 }}>
        {part.depth < PART_MAX_DEPTH && <button className="btn small ghost" onClick={() => void newPart(s, part.id)}><Icon name="plus" size={13} />New sub-Story</button>}
        <span className="grow" />
        <button className="btn small ghost danger" onClick={() => void deletePart(s, part)}><Icon name="trash" size={13} />Delete Story…</button>
      </div>
    </div>
  )
}

/** A new Part (at the top of its level), named straight away in the Structure. */
export async function newPart(s: Series, parentId: number | null): Promise<void> {
  // 0.10: a small window asks what it is about, why it exists and who it is for (spec §8.2).
  useStore.getState().openDialog('newStory', { seriesId: s.id, parentId })
}

export async function deletePart(s: Series, part: SeriesPart): Promise<void> {
  const sub = s.parts.filter((p) => p.parentId === part.id).length
  const parent = part.parentId !== null ? s.parts.find((p) => p.id === part.parentId) : undefined
  const ok = await confirm(
    `Delete the Story "${part.name}"?`,
    `Its ${part.members.length} photo${part.members.length === 1 ? '' : 's'} go back to ${parent ? `"${parent.name}"` : 'the Collection (Not in a Story)'}${sub ? `; its ${sub} sub-${sub === 1 ? 'Story' : 'Stories'} move${sub === 1 ? 's' : ''} up one level` : ''}. The photos stay in the Collection. You can undo this.`,
    'Delete Story', true
  )
  if (ok) {
    await act('deleteSeriesPart', s.id, part.id)
    const st = useStore.getState()
    if (st.partFocus === part.id) st.set({ partFocus: part.parentId })
  }
}

/** The Part tree as a flat menu (indented), for Move to part › and Copy to part ›. */
export function partTreeMenu(s: Series, onPick: (partId: number) => void, exclude: number | null = null): MenuItem[] {
  if (!s.parts.length) return [{ label: 'No Stories yet: make one in the Structure', disabled: true }]
  return s.parts.map((p) => ({ label: `${'\u2003'.repeat(p.depth - 1)}${p.name} (${p.count})`, disabled: p.id === exclude, onClick: () => onPick(p.id) }))
}

export async function retireSeries(s: Series): Promise<void> {
  if (await confirm(`Retire "${s.title}"?`, `It is kept but no longer used. Its ID ${s.publicId} is never reused. The photos are not affected. You can undo this.`, 'Retire', true)) await act('retireSeries', s.id)
}

/** Delete a Series permanently (0.7.0). The confirmation names how many photos are members, and the websites it is live on. */
export async function deleteSeries(s: Series): Promise<void> {
  const sites = useStore.getState().sites.filter((x) => s.sitesLive.includes(x.id)).map((x) => x.name)
  const ok = await confirm(
    `Delete "${s.title}" permanently?`,
    `${s.members.length} photo${s.members.length === 1 ? ' is a member' : 's are members'}${s.parts.length ? `, in ${s.parts.length} ${s.parts.length === 1 ? 'Story' : 'Stories'}` : ''}. The photos themselves are not affected.${sites.length ? ` It is removed from ${sites.join(' and ')} at the next publish (visitors are redirected).` : ''} Its ID ${s.publicId} is never reused. Undo works until the library is closed.`,
    'Delete Collection', true
  )
  if (!ok) return
  await act('deleteSeries', s.id)
  const st = useStore.getState()
  if (st.source.kind === 'series' && st.source.id === s.id) st.setSource({ kind: 'all' })
}

/** Website history (0.7.0): "Live on Fotografia since P-0003 · last changed in P-0005". */
function PublishHistory({ s, asPart = false }: { s: Series; asPart?: boolean }) {
  const sites = useStore((st) => st.sites).filter((x) => !x.retired)
  const [h, setH] = useState<{ siteId: number; since: string | null; lastChanged: string | null; removed: string | null }[]>([])
  const key = `${s.id}|${s.sites.join(',')}|${s.sitesLive.join(',')}`
  useEffect(() => { void call<typeof h>('seriesPublishHistory', s.id).then(setH).catch(() => setH([])) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = sites.filter((x) => s.sites.includes(x.id) || s.sitesLive.includes(x.id) || h.some((y) => y.siteId === x.id))
  if (!rows.length) return null
  const link = (siteId: number, id: string): ReactElement => <button className="linkbtn mono" title="Open this publish in the Publish module" onClick={() => cmd.openPublishAt(siteId, id)}>{id}</button>
  return (
    <div className="hsec">
      <div className="hname">On websites{asPart ? <span className="meta">(as a member of the Collection)</span> : null}</div>
      {rows.map((x) => {
        const r = h.find((y) => y.siteId === x.id)
        const live = s.sitesLive.includes(x.id)
        return (
          <div key={x.id} className="pub-line"><Icon name="globe" size={12} />
            <b>{x.name}</b>
            {live && r?.since ? <span>Live since {link(x.id, r.since)}{r.lastChanged ? <> · last changed in {link(x.id, r.lastChanged)}</> : null}</span>
              : live ? <span>Live</span>
                : s.sites.includes(x.id) ? <span className="muted">Ticked, not published yet</span>
                  : r?.removed ? <span className="muted">Removed in {link(x.id, r.removed)}</span> : <span className="muted">Not ticked</span>}
          </div>
        )
      })}
    </div>
  )
}

function Derived({ s, members, ctx }: { s: Series; members: PhotoRow[]; ctx: Ctx }) {
  const shoots = useMemo(() => {
    const m = new Map<number, number>()
    for (const p of members) if (p.shootId) m.set(p.shootId, (m.get(p.shootId) ?? 0) + 1)
    return [...m.entries()]
  }, [members])
  const times = members.map((p) => p.captured).filter((x): x is string => !!x).sort()
  return (
    <div className="hsec">
      <div className="hname">Shoots and dates <span className="meta">derived from the members; never stored on the Collection</span></div>
      <div className="kv" style={{ gridTemplateColumns: '90px 1fr' }}>
        <div>Shoots</div>
        <div>{shoots.length ? shoots.map(([id, n]) => <span key={id} className="code" style={{ marginRight: 8 }} title={ctx.shoots.get(id)?.name}>{ctx.shoots.get(id)?.code} ({n})</span>) : '—'}</div>
        <div>Date span</div>
        <div>{times.length ? `${fmtCaptured(times[0])}${times.length > 1 ? ` – ${fmtCaptured(times[times.length - 1])}` : ''}` : '—'}</div>
      </div>
      <div style={{ marginTop: 8 }}><Commit label="Display label for dates (optional; never changes capture data)" value={s.dateLabel} onCommit={(v) => void act('updateSeries', s.id, { dateLabel: v })} /></div>
    </div>
  )
}

function Overlap({ s }: { s: Series }) {
  const [w, setW] = useState<OverlapWarning[]>([])
  const key = s.members.join(',') + '|' + s.primaryNodeId + '|' + s.title
  useEffect(() => {
    void call<OverlapWarning[]>('seriesOverlap', { photoIds: s.members, primaryNodeId: s.primaryNodeId, title: s.title, excludeId: s.id }).then(setW)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!w.length) return null
  return (
    <div className="warnbox">
      <Icon name="alert" size={14} />
      <div>
        This Collection largely repeats {w.map((x, i) => <span key={x.seriesId}>{i ? ', ' : ''}<b>{x.title}</b> ({x.publicId}: {x.pct}% shared, {x.reason})</span>)}.
        A photo may be in several Collections when the editorial purpose differs; otherwise consider merging them.
      </div>
    </div>
  )
}

function Readiness({ s, ctx }: { s: Series; ctx: Ctx }) {
  const node = s.primaryNodeId !== null ? ctx.nodeById.get(s.primaryNodeId) : undefined
  const theme = node ? ctx.trees.find((t) => t.id === node.treeId)?.key === 'theme' : false
  const checks: [string, boolean][] = [
    ['Title', !!s.title.trim()],
    ['Primary keyword', s.primaryNodeId !== null],
    ...(theme ? [['Theme rationale', !!s.themeRationale.trim()] as [string, boolean]] : []),
    ['Summary', !!s.summary.trim()],
    ['Cover', s.coverPhotoId !== null],
    ['Privacy decided', true]
  ]
  return (
    <div className="hsec">
      <div className="hname">Ready to publish? <span className="meta">Collection checks</span></div>
      <div className="checks">
        {checks.map(([l, ok]) => <span key={l} className={'check-item' + (ok ? ' ok' : '')}><Icon name={ok ? 'check' : 'x'} size={11} stroke={2.2} />{l}</span>)}
      </div>
    </div>
  )
}

function SeriesHistory({ id }: { id: number }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<{ at: string; label: string; field: string; oldValue: unknown; newValue: unknown; undone: boolean }[]>([])
  const series = useStore((st) => st.series)
  useEffect(() => {
    if (open) void call<typeof rows>('seriesHistory', id).then(setRows)
  }, [open, id, series])
  const show = (v: unknown): string => (v === null || v === undefined || v === '' ? '—' : typeof v === 'string' ? (v.length > 60 ? v.slice(0, 60) + '…' : v) : JSON.stringify(v))
  return (
    <div className="hsec">
      <div className="hname" style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}><Icon name={open ? 'down' : 'right'} size={12} /> History</div>
      {open && (rows.length === 0 ? <div className="muted">No changes recorded yet.</div> : (
        <div className="hist">
          {rows.map((r, i) => (
            <div key={i} className={'h' + (r.undone ? ' undone' : '')}>
              <div className="muted" style={{ fontSize: 11 }}>{new Date(r.at).toLocaleString()} · {r.label}{r.undone ? ' (undone)' : ''}</div>
              <div><b>{r.field}</b>{r.oldValue !== null || r.newValue !== null ? <>: {show(r.oldValue)} → {show(r.newValue)}</> : null}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The inspector's Series tab (0.5.0): edits the whole Series the selection belongs to and stays on it while you click
 *  photos inside it. When the selection is in several Series, chips at the top choose which one. */
export function PhotoSeriesTab({ photos, seriesId }: { photos: PhotoRow[]; seriesId: number | null }) {
  const series = useStore((st) => st.series)
  const ctx = useCtx()
  const ids = photos.map((p) => p.id)
  const counts = new Map<number, number>()
  for (const p of photos) for (const sid of p.series) counts.set(sid, (counts.get(sid) ?? 0) + 1)
  const addMenu = (el: HTMLElement): void =>
    openMenuAt(el, [
      { label: 'New Collection from these photos…', icon: 'plus', key: 'Ctrl+Shift+N', onClick: cmd.newSeries, disabled: !ids.length },
      ...(series.length ? [{ sep: true } as const, { head: 'Add to an existing Collection' }] : []),
      ...series.map((x) => ({
        label: `${seriesLabel(x)} · ${x.title}`,
        disabled: !ids.length,
        ...(x.parts.length
          ? { sub: (): MenuItem[] => [{ label: 'The Collection itself (Not in a Story)', onClick: (): void => void cmd.addToSeries(x.id, ids) }, { sep: true }, ...partTreeMenu(x, (pid) => void cmd.addToSeries(x.id, ids, pid))] }
          : { onClick: (): void => void cmd.addToSeries(x.id, ids) })
      }))
    ])
  const x = seriesId !== null ? ctx.series.get(seriesId) : undefined
  const inIt = x ? ids.filter((id) => x.members.includes(id)) : []
  const myParts = x ? [...new Set(inIt.flatMap((id) => partsOfPhoto(x, id).map((p) => p.id)))] : []
  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {[...counts.keys()].length > 1 && [...counts.entries()].map(([sid, n]) => {
          const y = ctx.series.get(sid)
          if (!y) return null
          return (
            <button key={sid} className={'ser-chip' + (sid === seriesId ? ' on' : '')} title={`${y.title} · ${n} of the selected photos`} onClick={() => useStore.getState().set({ seriesTarget: sid })}>
              <span className="mono">COL-{seriesNumber(y.publicId)}</span> {y.shortName}<span className="n">{n}</span>
            </button>
          )
        })}
        <span className="grow" />
        <button className="btn small" onClick={(e) => addMenu(e.currentTarget)}><Icon name="plus" size={13} />Add to Collection</button>
      </div>
      {!x ? (
        <div className="muted">{photos.length ? (photos.length === 1 ? 'This photo is' : 'These photos are') + ' not in any Collection. Use Add to Collection, or press Ctrl+Shift+N to start a new one.' : 'Select photos, or choose a Collection in the navigator.'}</div>
      ) : (
        <>
          {photos.length > 0 && (
            <div className="sel-in-series">
              <span>
                {inIt.length === photos.length
                  ? `${photos.length === 1 ? 'The selected photo is' : `All ${photos.length} selected photos are`} in this Collection`
                  : `${inIt.length} of the ${photos.length} selected photos are in this Collection`}
                {x && myParts.length ? ` · in ${myParts.map((id) => partPath(x, id)).join('; ')}` : ''}
              </span>
              <span className="grow" />
              {x.parts.length > 0 && inIt.length > 0 && (
                <button className="btn small ghost" onClick={(e) => openMenuAt(e.currentTarget, [{ head: 'Copy to Story (they stay in any other Story)' }, ...partTreeMenu(x, (pid) => void act('copyPhotosToPart', x.id, inIt, pid))])}>Add to Story…</button>
              )}
              {inIt.length < photos.length && <button className="btn small ghost" onClick={() => void cmd.addToSeries(x.id, ids.filter((id) => !inIt.includes(id)))}>Add the others</button>}
              {inIt.length > 0 && <button className="iconbtn" title="Remove the selected photos from this Collection" onClick={() => void act('removeFromSeries', x.id, inIt)}><Icon name="x" size={13} /></button>}
            </div>
          )}
          <div className="row" style={{ gap: 6 }}>
            <button className="btn small ghost" onClick={() => cmd.showSeriesInLibrary(x.id)}><Icon name="image" size={13} />Show its photos in the Library</button>
            <button className="btn small ghost" onClick={() => cmd.openSeriesModule(x.id)}><Icon name="series" size={13} />Open in the Collections module</button>
          </div>
          <SeriesEditor id={x.id} compact />
        </>
      )}
    </>
  )
}

/** A Story's web name, publish switch and editorial state (0.9). */
function StoryPublish({ s, part }: { s: Series; part: SeriesPart }) {
  const [state, setState] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    call<{ stories: Record<number, string> }>('editorialState', s.id).then((r) => { if (live) setState(r.stories[part.id] ?? null) }).catch(() => {})
    return () => { live = false }
  }, [s, part])
  const parent = part.parentId !== null ? s.parts.find((p) => p.id === part.parentId) : undefined
  const allowed = s.sites
  const onAll = allowed.length > 0 && allowed.every((id) => part.siteChoice[id] === 'publish')
  const parentUnpublished = !!parent && Object.entries(part.siteChoice).some(([id, c]) => c === 'publish' && parent.siteChoice[Number(id)] !== 'publish')
  const words: Record<string, string> = { needs: 'needs text', requested: 'text requested', review: 'text to review', done: 'text done' }
  return (
    <div className="hsec">
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <label className="check" title={allowed.length ? 'Publish on every site the Collection is allowed on; untick to Hold where it was set to Publish' : 'Allow the Collection on a website first (Collection tab › Allowed on)'}>
          <input type="checkbox" checked={onAll} disabled={!allowed.length && !part.published} onChange={(e) => void cmd.publishStory(s.id, [part.id], e.target.checked)} />Publish on all allowed sites
        </label>
        {state && <span className={'ed-state ' + state}>{words[state]}</span>}
        <span className="grow" />
      </div>
      {!allowed.length && <div className="muted" style={{ fontSize: 12 }}>The Collection is not allowed on a website yet, so its Stories cannot go to one.</div>}
      {parentUnpublished && <div className="warnline"><Icon name="alert" size={12} /> The Story above this one is not set to Publish on every site this one is, so it will not go there either.</div>}
      <ObjectSites kind="story" ids={[part.id]} seriesId={s.id} />
      {part.slugFrozen || part.kind === 'feature'
        ? <div className="muted mono" style={{ fontSize: 11, marginTop: 4 }}>web name: {part.slug}{part.slugFrozen ? ' (frozen: it has been on the site)' : ' (set in the Feature article below)'}</div>
        : <Commit label="Web name (follows the name until you change it or it is first published)" value={part.slug} mono onCommit={(v) => { if (v.trim() && v.trim() !== part.slug) void act('updateSeriesPart', s.id, part.id, { slug: v }) }} />}
    </div>
  )
}

/** A Story's own Facets (0.9): Primary (any Facet), up to two Secondary, supporting keywords; the parent's are offered. */
function StoryFacets({ s, part, pickPrimary, prim }: { s: Series; part: SeriesPart; pickPrimary: (el: HTMLElement) => void; prim: { id: number; label: string } | undefined }) {
  const ctx = useCtx()
  const trees = visibleTrees(ctx).filter((t) => t.kind === 'facet')
  const add = (el: HTMLElement): void =>
    openMenuAt(el, [
      { head: 'Add a keyword from…' },
      ...trees.map((t) => ({
        label: t.name,
        icon: treeIcon(t.key, t.icon),
        onClick: () =>
          openPicker(el, t, (nid) => void act('setStorySupporting', s.id, part.id, nid, true), async (labels) => {
            const r = await act('createPath', t.id, labels, [])
            const nid = r?.data as number | undefined
            if (nid) void act('setStorySupporting', s.id, part.id, nid, true)
          })
      }))
    ])
  const parent = part.parentId !== null ? s.parts.find((p) => p.id === part.parentId) : undefined
  const parentHas = parent ? parent.primaryNodeId !== null || parent.supporting.length > 0 : s.primaryNodeId !== null || s.supporting.length > 0
  const empty = part.primaryNodeId === null && part.supporting.length === 0
  const pt = prim ? ctx.trees.find((t) => t.id === ctx.nodeById.get(prim.id)?.treeId) : undefined
  return (
    <div className="hsec">
      <div className="hname">Facets of this Story <span className="meta">its own, from any Facet; nothing is taken from {parent ? 'the Story above' : 'the Collection'}</span><span className="grow" />
        <button className="btn small ghost" onClick={(e) => pickPrimary(e.currentTarget)}><Icon name="plus" size={13} />{prim ? 'Change Primary' : 'Choose Primary'}</button>
        <button className="btn small ghost" onClick={(e) => add(e.currentTarget)}><Icon name="plus" size={13} />Add</button>
      </div>
      {prim ? (
        <div className="chips">
          <span className="chip" title={pathLabel(prim.id, ctx.nodeById) + ' — Primary Facet'}>
            {pt && <span style={{ color: facetColor(pt.key), display: 'grid' }}><Icon name={treeIcon(pt.key, pt.icon)} size={11} /></span>}
            <span className="sec-tag">1st</span>{prim.label}
            <button className="x" title="Remove" onClick={() => void act('updateSeriesPart', s.id, part.id, { primaryNodeId: null })}><Icon name="x" size={10} stroke={2.2} /></button>
          </span>
          {[...part.supporting].sort((a, b) => Number(part.secondary.includes(b)) - Number(part.secondary.includes(a))).map((nid) => {
            const n = ctx.nodeById.get(nid)
            const t = n ? ctx.trees.find((x) => x.id === n.treeId) : undefined
            const sec = part.secondary.includes(nid)
            return (
              <span key={nid} className={'chip' + (sec ? ' secondary' : '')} title={pathLabel(nid, ctx.nodeById) + (sec ? ' — Secondary Facet' : ' — supporting keyword')}>
                {t && <span style={{ color: facetColor(t.key), display: 'grid' }}><Icon name={treeIcon(t.key, t.icon)} size={11} /></span>}
                {sec && <span className="sec-tag">2nd</span>}
                {n?.label ?? '?'}
                <button className="x" title={sec ? 'Make it an ordinary supporting keyword' : 'Make it a Secondary Facet (up to two)'}
                  onClick={async () => { if (sec) { await act('setStorySecondary', s.id, part.id, nid, false); void act('setStorySupporting', s.id, part.id, nid, true) } else void act('setStorySecondary', s.id, part.id, nid, true) }}>
                  <Icon name="star" size={10} fill={sec} stroke={sec ? 0 : 2} />
                </button>
                <button className="x" title="Remove" onClick={() => void act('setStorySupporting', s.id, part.id, nid, false)}><Icon name="x" size={10} stroke={2.2} /></button>
              </span>
            )
          })}
          <button className="linkbtn" onClick={() => cmd.showInHierarchies(prim.id)}>Show in Hierarchies</button>
        </div>
      ) : <div className="warnline"><Icon name="alert" size={12} /> No Primary Facet: the Story can publish, but it appears in no Album.</div>}
      {!prim && part.supporting.length > 0 && <div className="muted" style={{ fontSize: 12 }}>{part.supporting.length} other keyword{part.supporting.length === 1 ? '' : 's'}; choose a Primary first.</div>}
      {empty && parentHas && <button className="linkbtn" title="Copy them once; later changes above do not reach this Story" onClick={() => void act('takeParentFacets', s.id, part.id)}>Offer {parent ? "the parent Story's" : "the Collection's"} Facets</button>}
    </div>
  )
}

/** The Feature article stored in the library for a Feature Story (0.9, spec §5.4). */
function FeatureArticle({ s, part }: { s: Series; part: SeriesPart }) {
  const [a, setA] = useState<{ words: number; importedAt: string; requestId: string | null; problems: string[]; files: number } | null | undefined>(undefined)
  const load = (): void => { call<typeof a>('featureArticle', part.id).then(setA).catch(() => setA(null)) }
  useEffect(load, [part.id, part.slug])
  return (
    <div className="col" style={{ gap: 6 }}>
      <Commit label="Web name (slug: lower-case words with hyphens; frozen once published)" value={part.slug} mono onCommit={(v) => { if (v.trim()) void act('updateSeriesPart', s.id, part.id, { slug: v }) }} />
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 12.5 }}>{a === undefined ? '…' : a ? <>Article present: <b>{a.words.toLocaleString()} words</b>, {new Date(a.importedAt).toLocaleDateString()}{a.requestId ? ` (from ${a.requestId})` : ''}</> : <span className="muted">No article yet: ask for one with an editorial request.</span>}</span>
        <span className="grow" />
        {a && <button className="btn small ghost" onClick={() => void call('openFeatureArticle', part.id)}><Icon name="folder" size={13} />Open folder</button>}
        <button className="btn small ghost" title="Choose a Feature package folder (it holds index.md); the previous version is kept" onClick={async () => { try { const r = await call<{ words: number; problems: string[] } | null>('replaceFeatureArticle', part.id); if (r) useStore.getState().toast(`Article stored: ${r.words} words${r.problems.length ? `; ${r.problems.length} problem(s)` : ''}`, r.problems.length ? 'warn' : 'ok'); load() } catch (e) { useStore.getState().toast((e as Error).message, 'error') } }}>Replace from a folder…</button>
      </div>
      {a && a.problems.length > 0 && <div className="warnline"><Icon name="alert" size={12} /> Blocked at publish until fixed: {a.problems.join('; ')}</div>}
      <div className="muted" style={{ fontSize: 12 }}>{part.keyPhotos.length} key photo{part.keyPhotos.length === 1 ? '' : 's'}; the Cover is the Story cover. Roles and Feature notes belong to this Story only (right-click photos in the grid).</div>
    </div>
  )
}
