import { create } from 'zustand'
import { act, call } from './api'
import { sel, useStore, THUMB_PRESETS } from './store'
import { confirm, prompt, type MenuItem } from './components/ui'
import { assemblePhotoMenu, ALWAYS_LABELS } from './menus'
import { parsePosition, isShortMapLink } from './position'
import type { PhotoRow, SidecarReport } from '@shared/types'
import { seriesLabel } from '@shared/shortname'

const st = () => useStore.getState()

export function need(min = 1): number[] | null {
  const ids = sel()
  if (ids.length < min) {
    st().toast(min === 1 ? 'Select one or more photos first' : `Select at least ${min} photos`, 'warn')
    return null
  }
  return ids
}

export const undo = () => act('undo')
export const redo = () => act('redo')

export function setRating(n: number): void {
  const ids = need()
  if (ids) void act('editFields', ids, [{ field: 'rating', value: n }], `Rating ${n}`)
}

export function copyFields(): void {
  const f = st().focusId
  if (!f) return st().toast('Select a photo to copy from', 'warn')
  st().set({ clipboard: f })
  const p = st().byId.get(f)
  st().toast(`Fields copied from ${p?.publicId ?? p?.rawKey}`)
}

export function pasteFields(again = false): void {
  const src = st().clipboard
  if (!src) return st().toast('Copy fields from a photo first (Ctrl+Shift+C)', 'warn')
  const ids = need()
  if (!ids) return
  const spec = st().ui.pasteSpec
  if (again && spec) void act('paste', src, ids, spec)
  else st().openDialog('paste')
}

/** The photos currently shown in the Library, in order (kept up to date by the Library view). */
export let visibleIds: number[] = []
export function setVisibleIds(ids: number[]): void {
  visibleIds = ids
  shownChanged()
}

/** 0.9: what is on screen, for the status bar ("24 selected · 3 hidden"). Updated after render, only when it changes. */
export const useOnScreen = create<{ ids: Set<number>; key: string }>(() => ({ ids: new Set(), key: '' }))
function shownChanged(): void {
  queueMicrotask(() => {
    const ids = displayedIds()
    const key = `${st().workspace}:${ids.length}:${ids[0] ?? ''}:${ids[ids.length - 1] ?? ''}`
    if (key !== useOnScreen.getState().key) useOnScreen.setState({ ids: new Set(ids), key })
  })
}

/** What another module shows instead of the Library view (the Map's main layer, the Series module's photos). */
let displayed: { ws: string; ids: number[] } | null = null
export function setDisplayed(ws: string, ids: number[]): void {
  displayed = { ws, ids }
  shownChanged()
}
/** The photos currently on screen, whichever module is open. Select All and Invert work on these. */
export function displayedIds(): number[] {
  const ws = st().workspace
  return displayed && displayed.ws === ws ? displayed.ids : visibleIds
}

export function selectAll(): void {
  const ids = displayedIds()
  const f = st().focusId
  st().select(ids, f !== null && ids.includes(f) ? f : ids[0] ?? null)
  st().toast(`${ids.length.toLocaleString()} photo${ids.length === 1 ? '' : 's'} selected`)
}

export function invertSelection(): void {
  const cur = st().selected
  const ids = displayedIds()
  const next = ids.filter((id) => !cur.has(id))
  st().select(next)
  st().toast(`Selection inverted: ${next.length.toLocaleString()} of ${ids.length.toLocaleString()} shown now selected`)
}

export function focusSearch(): void {
  st().set({ workspace: 'library' })
  setTimeout(() => (document.querySelector('.search input') as HTMLInputElement | null)?.focus(), 0)
}

export function applyThumbPreset(key: string): void {
  const p = THUMB_PRESETS[key]
  if (!p) return
  const place = st().workspace === 'series' ? 'collections' : st().workspace === 'map' ? 'map' : st().view === 'single' ? 'strip' : 'library'
  st().setTile(place, key)
  st().toast(`Thumbnails (${place === 'collections' ? 'Collections' : place === 'map' ? 'Map strip' : place === 'strip' ? 'strip' : 'Library'}): ${p.label}`)
}

export function newShoot(): void {
  st().openDialog('shoot', { ids: sel() })
}

export function assignNames(): void {
  const ids = need()
  if (ids) void act('assignNames', ids)
}

export async function newSet(): Promise<void> {
  const ids = sel()
  const name = await prompt('New set', '', ids.length ? `The ${ids.length} selected photos will be added.` : undefined, 'Create')
  if (name) void act('createSet', name, ids)
}

export function revealFile(p?: PhotoRow): void {
  const photo = p ?? (st().focusId ? st().byId.get(st().focusId!) : undefined)
  if (photo) void call('revealFile', photo.filePath)
}

/**
 * Context menu for photos (grid, table, single). 0.7.0: short and specific to where you are (spec 5);
 * rarer actions (new Shoot, Photo IDs, copy and paste fields, camera position) live in the menu bar.
 */
export function photoMenu(): MenuItem[] {
  const s = st()
  const ids = sel()
  const n = ids.length
  const head = n === 1 ? '1 photo' : `${n.toLocaleString()} photos`
  const place: MenuItem[] = []
  let placeName = 'Here'
  if (s.source.kind === 'group') {
    const code = s.source.code
    placeName = `In group ${code}`
    place.push({ label: `Remove from this group (${code})`, icon: 'x', onClick: () => void removeFromGroup(code, ids) })
  } else if (s.source.kind === 'set') {
    const id = s.source.id
    placeName = 'In this Set'
    place.push({ label: 'Remove from this Set', icon: 'x', onClick: () => void act('removeFromSet', id, ids) })
  }
  return assemblePhotoMenu(head, placeName, place, photoAlways(ids))
}

/**
 * The "always" block of the photo menu (0.9, Overhaul 2 §3.3): the same six items, in the same order, in every place.
 * Labels come from ALWAYS_LABELS (tests check the order).
 */
export function photoAlways(ids: number[]): MenuItem[] {
  const [addTo, describe, websites, editorial, remember, file] = ALWAYS_LABELS
  const n = ids.length
  return [
    { label: addTo, icon: 'plus', sub: () => [
      { head: 'Add to' },
      { label: 'Working group', icon: 'group', sub: () => groupMenu(ids) },
      { label: 'Collection', icon: 'series', sub: () => addToSeriesMenu(ids) },
      { label: 'Story', icon: 'series', sub: () => addToPartMenu(ids) },
      { label: 'Set', icon: 'set', sub: () => addToSetMenu(ids) },
      { sep: true },
      { label: 'New Collection from these…', icon: 'plus', key: 'Ctrl+Shift+N', onClick: () => { st().select(ids); newSeries() } },
      { label: 'New Set from these…', icon: 'plus', onClick: () => { st().select(ids); void newSet() } }
    ] },
    { label: describe, icon: 'pencil', sub: () => [
      { head: 'Describe and classify' },
      { label: 'Describe…', icon: 'pencil', onClick: () => st().openInspector('describe') },
      { label: 'Keywords…', icon: 'tag', onClick: () => st().openInspector('keywords', 'keywords') },
      { label: 'Locate…', icon: 'pin', onClick: () => st().openInspector('locate') },
      { sep: true },
      { label: 'Copy fields', icon: 'copy', key: 'Ctrl+Shift+C', disabled: n !== 1, onClick: () => copyFields() },
      { label: 'Paste fields', icon: 'paste', key: 'Ctrl+Shift+V', onClick: () => pasteFields(false) }
    ] },
    { label: websites, icon: 'globe', sub: () => photoSitesMenu(ids) },
    { label: editorial, icon: 'quill', onClick: () => st().openDialog('editorialRequest', { type: 'photos', photoIds: ids }) },
    { label: remember, icon: 'history', disabled: n < 2, onClick: () => { st().remember(true); st().toast('Selection kept in the buffer (bottom left), pinned') } },
    { label: file, icon: 'folder', sub: () => [
      { head: 'File' },
      { label: 'Export…', icon: 'export', onClick: () => st().openDialog('export', { ids }) },
      { label: 'Show in Explorer', icon: 'folder', disabled: n !== 1 && !st().focusId, onClick: () => revealFile() }
    ] }
  ]
}

/** Add to Set submenu. */
export function addToSetMenu(ids: number[]): MenuItem[] {
  const sets = st().sets
  if (!sets.length) return [{ head: 'Add to Set' }, { label: 'No Sets yet', disabled: true }]
  return [{ head: 'Add to Set' }, ...sets.map((x) => ({ label: x.name, onClick: () => void act('addToSet', x.id, ids) }))]
}

/** Working groups submenu: a new group, then the existing ones (with their colour). */
export function groupMenu(ids: number[], except: string | null = null): MenuItem[] {
  const gs = st().groups.filter((g) => g.code !== except)
  return [
    { head: 'Working groups' },
    { label: 'New group from these photos', icon: 'plus', key: 'Ctrl+T', onClick: () => void newGroup(ids) },
    ...(gs.length ? [{ sep: true } as MenuItem] : []),
    ...gs.map((g) => ({ label: `${g.code}${g.name && g.name !== g.code ? ` · ${g.name}` : ''} (${g.ids.length})`, onClick: () => addToGroup(g.code, ids) }))
  ]
}

/** Add to Series submenu: a new Series, then the Series (a Series with Parts asks where: the Series itself or a Part). */
export function addToSeriesMenu(ids: number[]): MenuItem[] {
  const list = [...st().series].sort((a, b) => a.publicId.localeCompare(b.publicId))
  return [
    { head: 'Add to Collection' },
    { label: 'New Collection from these photos…', icon: 'plus', key: 'Ctrl+Shift+N', onClick: () => { st().select(ids); newSeries() } },
    ...(list.length ? [{ sep: true } as MenuItem] : []),
    ...list.map((x) => ({ label: `${seriesLabel(x)} · ${x.title}`, onClick: () => void addToSeries(x.id, ids) }))
  ]
}

/** Add to Part submenu: Series that have Parts, then their Part tree. */
export function addToPartMenu(ids: number[]): MenuItem[] {
  const list = [...st().series].filter((x) => x.parts.length).sort((a, b) => a.publicId.localeCompare(b.publicId))
  if (!list.length) return [{ head: 'Add to Story' }, { label: 'No Collection has Stories yet', disabled: true }]
  return [
    { head: 'Add to Story: choose the Collection' },
    ...list.map((x) => ({
      label: `${seriesLabel(x)} · ${x.title}`,
      sub: (): MenuItem[] => [{ head: x.title }, ...x.parts.map((p) => ({ label: `${'\u2003'.repeat(p.depth - 1)}${p.name} (${p.count})`, onClick: () => void addToSeries(x.id, ids, p.id) }))]
    }))
  ]
}

// ---------------------------------------------------------------- Series

/** New Series from the selected photos (Ctrl+Shift+N). */
export function newSeries(): void {
  const ids = need()
  if (!ids) return
  st().openDialog('newSeries', { ids })
}

/** Open a Series in the inspector's Series tab; optionally show its photos in the Library. */
export function editSeries(id: number, showPhotos: boolean): void {
  const s = st()
  if (showPhotos) s.setSource({ kind: 'series', id })
  s.set({ seriesTarget: id })
  s.openInspector('collection')
}

/** Open a Series in the Series module (used right after a new Series is made). */
export function openSeriesModule(id: number): void {
  const s = st()
  s.set({ workspace: 'series', seriesTarget: id })
}

/** Show a Series' photos in the Library module. */
export function showSeriesInLibrary(id: number): void {
  const s = st()
  s.set({ workspace: 'library', seriesTarget: id })
  s.setSource({ kind: 'series', id })
}

/** Open a keyword in the Hierarchies module (0.7.0). */
export function showInHierarchies(nodeId: number): void {
  const n = st().nodeById.get(nodeId)
  st().set({ workspace: 'hierarchies', explorerNode: nodeId, explorerTree: n?.treeId ?? null })
}

/** Open the Publish module at one history entry (0.7.0). */
export function openPublishAt(siteId: number, publishId: string): void {
  st().set({ workspace: 'publish', publishFocus: { siteId, publishId } })
}

/** A new, empty Series ("New Series", Private), opened in the Series module (0.7.0). */
export async function newEmptySeries(): Promise<void> {
  const r = await act('createEmptySeries')
  const id = r?.data as number | undefined
  if (id) {
    openSeriesModule(id)
    st().set({ partFocus: null })
  }
}

/** New Set from everything shown in the current view (scope plus filters). */
export async function newSetFromView(): Promise<void> {
  if (!visibleIds.length) return st().toast('Nothing is shown in the current view', 'warn')
  const name = await prompt('New Set from the current view', '', `It will hold the ${visibleIds.length} photos shown now.`, 'Create')
  if (name) void act('createSet', name, visibleIds)
}

// ---------------------------------------------------------------- Working groups (0.7.0: stored in the library)

const groupBy = (code: string) => st().groups.find((x) => x.code === code)

/** New working group from the selection (Ctrl+T). Returns its code. */
export async function newGroup(ids = sel(), name = ''): Promise<string | null> {
  if (!ids.length) {
    st().toast('Select one or more photos first', 'warn')
    return null
  }
  const r = await act('createGroup', name, ids)
  const id = r?.data as number | undefined
  return st().groups.find((g) => g.id === id)?.code ?? null
}

export function addToGroup(code: string, ids = sel()): void {
  if (!ids.length) return void st().toast('Select one or more photos first', 'warn')
  const g = groupBy(code)
  if (g) void act('addToGroup', g.id, ids)
}

export async function removeFromGroup(code: string, ids = sel()): Promise<void> {
  const g = groupBy(code)
  if (!g) return
  await act('removeFromGroup', g.id, ids)
  offerDeleteIfEmpty(code)
}

/** When a group becomes empty: "G3 is empty. Delete it?" */
export function offerDeleteIfEmpty(code: string): void {
  setTimeout(async () => {
    const g = groupBy(code)
    if (g && g.ids.length === 0 && (await confirm(`${g.code} is empty. Delete it?`, `${g.name && g.name !== g.code ? `"${g.name}" has` : 'It has'} no photos left. The photos themselves are not affected.`, 'Delete group'))) deleteGroup(code)
  }, 50)
}

export function deleteGroup(code: string): void {
  const s = st()
  const g = groupBy(code)
  if (!g) return
  void act('deleteGroup', g.id)
  if (s.source.kind === 'group' && s.source.code === code) s.setSource({ kind: 'all' })
  const m = s.ui.map
  s.setUi({ map: { ...m, primary: m.primary === code ? 'view' : m.primary, secondary: m.secondary.filter((x) => x !== code) } })
}

export async function clearGroups(): Promise<void> {
  const s = st()
  for (const g of s.groups) await act('deleteGroup', g.id)
  if (s.source.kind === 'group') s.setSource({ kind: 'all' })
  s.setUi({ map: { ...s.ui.map, primary: 'view', secondary: [] } })
  s.toast('All working groups deleted (the photos are not affected)')
}

export async function renameGroup(code: string): Promise<void> {
  const g = groupBy(code)
  if (!g) return
  const name = await prompt(`Rename ${code}`, g.name, 'The code stays the same.', 'Save')
  if (name === null || name === undefined || !name.trim()) return
  void act('updateGroup', g.id, { name })
}

export function selectGroup(code: string): void {
  const g = groupBy(code)
  if (g) st().select(g.ids)
}

/** Make a working group permanent as a Set. */
export async function groupToSet(code: string): Promise<void> {
  const g = groupBy(code)
  if (!g) return
  const name = await prompt('Save as a Set', g.name || code, `The ${g.ids.length} photos in ${code} will be kept as a Set.`, 'Create')
  if (name) void act('createSet', name, g.ids)
}

/** Make a Series from a group and open it in the Series module. */
export async function seriesFromGroup(code: string): Promise<void> {
  const g = groupBy(code)
  if (!g) return
  const r = await act('seriesFromGroup', g.id)
  const id = r?.data as number | undefined
  if (id) {
    openSeriesModule(id)
    offerTakeOut(code, g.ids)
  }
}

/** After photos went from a group into a Series: offer, once, to take them out of the group. */
export function offerTakeOut(code: string, ids: number[]): void {
  const g = groupBy(code)
  if (!g || !ids.length) return
  st().set({ takeOutOffer: { code, ids } })
}

/** Add photos to a Series (they land in "Not in a part"), or to a Part. From a group view, offer to take them out of it. */
export async function addToSeries(seriesId: number, ids: number[], partId: number | null = null): Promise<void> {
  if (!ids.length) return void st().toast('Select one or more photos first', 'warn')
  await act('addToSeries', seriesId, ids, partId)
  const src = st().source
  if (src.kind === 'group') offerTakeOut(src.code, ids)
}

// ---------------------------------------------------------------- backups, spreadsheets and sidecars (0.4.0)

export async function backupJson(): Promise<void> {
  if (!(await confirm('Back up everything to a JSON file?', 'The backup holds the whole catalogue, including Private names, places and positions, so a library can be rebuilt from it. Keep it somewhere safe and never publish it.', 'Choose where to save'))) return
  try {
    const m = await call<string | null>('exportBackup', false)
    if (m) st().toast(m)
  } catch (e) {
    st().toast((e as Error).message, 'error')
  }
}

export async function exportCsv(selectionOnly: boolean): Promise<void> {
  const ids = selectionOnly ? sel() : null
  if (selectionOnly && !ids!.length) return void st().toast('Select one or more photos first', 'warn')
  try {
    const m = await call<string | null>('exportCsv', ids)
    if (m) st().toast(m)
  } catch (e) {
    st().toast((e as Error).message, 'error')
  }
}

export async function restoreBackup(): Promise<void> {
  if (!(await confirm('Rebuild a library from a backup?', 'Choose a Facets backup (JSON), then a new folder for the rebuilt library. The library open now is closed but not changed.', 'Choose backup'))) return
  try {
    const r = await call<{ message: string } | null>('restoreBackup')
    if (!r) return
    const { loadLibrary } = await import('./App')
    await loadLibrary()
    st().toast(r.message)
  } catch (e) {
    st().toast((e as Error).message, 'error')
  }
}

export async function writeSidecars(): Promise<void> {
  const ids = sel()
  if (!ids.length) return void st().toast('Select the photos whose data should be written', 'warn')
  const ok = await confirm(
    `Write sidecar files for ${ids.length.toLocaleString()} photo${ids.length === 1 ? '' : 's'}?`,
    'Facets writes a small .xmp file in the same folder as each JPEG (same name, .xmp ending) with its title, caption, rating, keywords and position. The JPEGs themselves are not changed. Existing .xmp files with the same name are replaced. Private keywords and private positions are left out; Internal tags are never written.',
    'Write sidecars'
  )
  if (!ok) return
  st().toast('Writing sidecar files…')
  try {
    const report = await call<SidecarReport>('writeSidecars', ids, false)
    st().openDialog('sidecarReport', { report })
  } catch (e) {
    st().toast((e as Error).message, 'error')
  }
}

// ---------------------------------------------------------------- websites (0.6.0)

const activeSites = () => st().sites.filter((x) => !x.retired)

/**
 * Websites for photos (0.9): photos publish through published Stories of a Collection ticked for a website; a photo's
 * own tick (0.6–0.8) no longer sends it. The menu says where the photos stand and offers to clear old ticks.
 */
export function photoSitesMenu(ids: number[]): MenuItem[] {
  const sites = activeSites()
  if (!sites.length) return [{ head: 'Websites' }, { label: 'Add a website in Settings › Sites…', icon: 'settings', onClick: () => openSites() }]
  const photos = ids.map((id) => st().byId.get(id)).filter((p): p is PhotoRow => !!p)
  const ticked = sites.filter((x) => photos.some((p) => p.siteTicks.includes(x.id)))
  return [
    { head: 'Photos publish through published Stories' },
    { label: 'Websites Inspector…', icon: 'globe', onClick: () => st().openInspector('websites') },
    { label: 'Collection Inspector (publish a Story)…', icon: 'series', onClick: () => st().openInspector('collection') },
    ...ticked.map((x) => ({ label: `Clear old photo ticks for ${x.name}`, icon: 'x', onClick: () => void act('tickPhotos', x.id, ids, false) }))
  ]
}

export function seriesSitesMenu(seriesId: number): MenuItem[] {
  const sites = activeSites()
  const x = st().series.find((y) => y.id === seriesId)
  if (!sites.length || !x) return []
  if (x.privacy !== 'public') return [{ sep: true }, { label: 'Websites: set the Collection to Public first', icon: 'globe', disabled: true }]
  return [
    { sep: true },
    ...sites.map((w) =>
      x.sites.includes(w.id)
        ? { label: `Stop allowing on ${w.name}`, icon: 'globe', onClick: () => void tickCollection(w.id, seriesId, false) }
        : { label: `Allow on ${w.name}`, icon: 'globe', onClick: () => void act('tickSeries', w.id, [seriesId], true) }
    )
  ]
}

export function openSites(): void {
  st().openDialog('settings', { tab: 'sites' })
}


// ---------------------------------------------------------------- positions (0.9, Overhaul 2 §8.1)

/** Facets' own position clipboard (Locate › Copy position). */
export let positionClipboard: { lat: number; lon: number; elevation: number | null } | null = null
export function copyPosition(p: PhotoRow): void {
  if (p.lat === null || p.lon === null) return
  positionClipboard = { lat: p.lat, lon: p.lon, elevation: p.elevation }
  st().toast('Position copied')
}

/**
 * Place photos at a pasted position: the text given, else the Windows clipboard (Google Maps numbers, links, short
 * share links, degrees-minutes-seconds), else Facets' own copied position. Asks once before replacing positions.
 */
export async function pastePosition(ids: number[], text?: string): Promise<void> {
  if (!ids.length) return void st().toast('Select photos first', 'warn')
  let t = text ?? (await call<string>('readClipboard').catch(() => ''))
  if (isShortMapLink(t)) {
    try { t = await call<string>('followMapLink', t) } catch (e) { return void st().toast(`Could not follow that link: ${(e as Error).message}`, 'warn') }
  }
  let pos = parsePosition(t)
  if (!pos && text === undefined && positionClipboard) pos = { lat: positionClipboard.lat, lon: positionClipboard.lon }
  if (!pos) return void st().toast('No position found. Copy one from Google Maps (right-click a spot, click the numbers) or paste a Maps link.', 'warn')
  const had = ids.filter((id) => st().byId.get(id)?.lat != null).length
  if (had && !(await confirm(`Replace the position of ${had === 1 ? '1 photo' : `${had} photos`}?`, `${had === ids.length ? 'They already have' : `${had} of the ${ids.length} already have`} a position. The new one is ${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}. You can undo this.`, 'Replace'))) return
  await act('setPosition', ids, Math.round(pos.lat * 1e6) / 1e6, Math.round(pos.lon * 1e6) / 1e6)
}

// ---------------------------------------------------------------- publishing (0.11: orders)

/** Where a publishing check points ("Go to"): the exact Story field, photo, Album or site setting. */
export type PublishTarget =
  | { kind: 'story'; seriesId: number; partId: number; field?: string; photoId?: number }
  | { kind: 'collection'; seriesId: number; field?: string }
  | { kind: 'photo'; photoId: number; field?: string }
  | { kind: 'album'; nodeId: number }
  | { kind: 'feature'; seriesId: number; partId: number }
  | { kind: 'site'; siteId: number; tab?: string }
  | { kind: 'io'; ioId: string } // 0.12: an Image Object (IO-…)

const TEXT_FIELDS = new Set(['headline', 'summary', 'writeup'])

/** Focus a field once its Inspector tab has drawn (best effort). */
function focusField(field: string | undefined): void {
  if (!field) return
  let tries = 0
  const t = setInterval(() => {
    const el = document.querySelector<HTMLElement>(`[data-field="${field}"]`)
    if (el || ++tries > 20) {
      clearInterval(t)
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); el.classList.add('goto-flash'); setTimeout(() => el.classList.remove('goto-flash'), 1600) }
    }
  }, 100)
}

export function goTo(t: PublishTarget): void {
  const s = st()
  if (t.kind === 'story' || t.kind === 'feature') {
    s.set({ workspace: 'series', seriesTarget: t.seriesId, partFocus: t.partId })
    const field = t.kind === 'story' ? t.field : undefined
    if (t.kind === 'story' && t.photoId) s.select([t.photoId], t.photoId)
    s.openInspector(field && (TEXT_FIELDS.has(field) || /^(caption|title):/.test(field)) ? 'text' : t.kind === 'feature' ? 'story' : field === 'cover' || field === 'primary' ? 'collection' : 'story')
    focusField(field && TEXT_FIELDS.has(field) ? field : undefined)
  } else if (t.kind === 'collection') {
    s.set({ workspace: 'series', seriesTarget: t.seriesId, partFocus: null })
    s.openInspector('collection')
  } else if (t.kind === 'photo') {
    s.set({ workspace: 'library' })
    s.select([t.photoId], t.photoId)
    s.openInspector('describe')
  } else if (t.kind === 'album') {
    showInHierarchies(t.nodeId)
  } else if (t.kind === 'site') {
    openSites()
  } else if (t.kind === 'io') {
    const o = s.imageObjects.find((x) => x.ioId === t.ioId)
    if (o) s.set({ ioEdit: o.id })
    else s.toast('That Image Object is no longer in the library.', 'warn')
  }
}

/** 0.14: "Publish on all allowed sites": on = Publish wherever the Collection is allowed; off = Hold (nothing is removed). */
export async function publishStory(seriesId: number, partIds: number[], on: boolean): Promise<void> {
  void act('setStoryPublished', seriesId, partIds, on)
}

/** 0.14: set one site's choice for several Stories or Image Objects (Sites… on a selection). */
export function chooseSitesMenu(kind: 'story' | 'io', ids: number[]): MenuItem[] {
  const sites = activeSites()
  if (!sites.length || !ids.length) return [{ label: 'Add a website in Settings › Sites…', icon: 'globe', onClick: () => openSites() }]
  const what = kind === 'story' ? (ids.length === 1 ? 'this Story' : `${ids.length} Stories`) : ids.length === 1 ? 'this Image Object' : `${ids.length} Image Objects`
  return [
    { head: `Sites for ${what}` },
    ...sites.map((w) => ({
      label: w.name, icon: 'globe',
      sub: () => [
        { label: 'Publish', icon: 'globe', onClick: () => void act('setObjectSites', kind, ids, w.id, 'publish') },
        { label: 'Hold', icon: 'lock', onClick: () => void act('setObjectSites', kind, ids, w.id, 'hold') },
        { label: 'Remove…', icon: 'x', onClick: async () => { if (await confirm(`Remove ${what} from ${w.name}?`, 'Remove orders go into the publishing queue; nothing leaves the site until you press Publish.', 'Remove', true)) void act('setObjectSites', kind, ids, w.id, 'remove') } },
        { label: 'Not sent (clear the choice)', icon: 'reset', onClick: () => void act('setObjectSites', kind, ids, w.id, null) }
      ]
    }))
  ]
}

/**
 * 0.14: allow or stop allowing a Collection on a site. Neither sends nor removes anything: what is on the site stays
 * there, held, and the Publish queue shows a notice with "Choose what to remove…".
 */
export async function tickCollection(siteId: number, seriesId: number, on: boolean): Promise<void> {
  void act('tickSeries', siteId, [seriesId], on)
}
