// 0.12: Image Objects (docs/IO_Standard_0.1.md, docs/Facets_0.12_IO_Build_1.md). One register drives the Inspector,
// the editor, the defaults, the checks and the export. Adding a type later = one entry here and its rough preview.

export type IOType = 'full-width' | 'inset-image' | 'gallery-grid' | 'story-card' | 'gallery-poster' | 'photo-sequence' | 'annotated-detail' | 'map-inset'
  | 'map-group' | 'story-icon' | 'story-bar' | 'comparison-pair' // 0.15 (IO Standard 0.4)
export type IOOwnerKind = 'story' | 'collection' | 'site'
export type IOSlot = 'lead' | 'body' | 'end' | 'atlas' // 0.15: atlas = on the site's Atlas, not on the page
export type IOTool = 'crop' | 'keep' | 'marks'
export type Box = [number, number, number, number] // x, y, width, height as fractions of the upright photo

export type MarkShape = 'point' | 'rect' | 'arrow' | 'circle' | 'line'
export type MarkColour = 'accent' | 'white' | 'black' | 'red' | 'yellow'
export const MARK_COLOURS: MarkColour[] = ['accent', 'white', 'black', 'red', 'yellow']
/** How Facets draws each colour (the site maps the names to its own shades; accent is Facets' mark yellow-orange). */
export const MARK_HEX: Record<MarkColour, string> = { accent: '#f2b84b', white: '#ffffff', black: '#111111', red: '#e5484d', yellow: '#ffe14d' }
export type Pt = [number, number]

export interface IOMark {
  shape: MarkShape
  at?: Pt // point
  box?: Box // rect, circle
  from?: Pt // arrow: tail (the number sits here)
  to?: Pt // arrow: head
  points?: Pt[] // line (freehand): 2 to 200 points
  label: string
  note: string
  colour?: MarkColour // 0.2; missing = accent
  labelOnPhoto?: boolean // 0.2; true = the label shows as a tag on the photo
}

/** 0.2: the shade behind words on a photo. */
export interface IOOverlay {
  kind?: 'gradient' | 'solid' | 'none'
  from?: 'auto' | 'bottom' | 'top' | 'left' | 'right'
  strength?: number // 0 to 1
  colour?: 'dark' | 'light'
}

/** Option values; `overlay` is nested (0.2). */
export type IOOptions = { [key: string]: string | IOOverlay | undefined }

export interface IOItem {
  photo: number // library row id (Photo ID at export)
  crop?: Box
  keep?: Box
  marks?: IOMark[]
  title?: string
  caption?: string
  alt?: string
  description?: string // 0.15: Map Group Cover and Representatives (≤ 300)
}

/** 0.15: one group of a Map Group: its Representative opens its Members. */
export interface IOGroup {
  representative: IOItem
  members: IOItem[]
}

/** A link target, in library row ids. */
export type IORef = { kind: 'story'; seriesId: number; partId: number } | { kind: 'collection'; seriesId: number }

export interface IOAnchor {
  quote: string // the opening words of the paragraph (worked out again from the delivered text at export)
  para: number // the paragraph's position when chosen (a hint when the words changed)
  side: 'before' | 'after'
}

export interface IOData {
  items: IOItem[]
  text: Record<string, string>
  destination?: IORef | null
  source?: IORef | null
  anchor?: IOAnchor | null
  options: IOOptions
  textBox?: IOTextBox | null // 0.14 (IO Standard 0.3 §2): where the words go, drawn by the author
  // 0.15 (IO Standard 0.4): the map types. Map Group: Cover = items[0], then groups. Links are Image Object row ids.
  groups?: IOGroup[]
  mapAnchor?: { kind: 'story-position' } | { kind: 'photo'; photo: number } | null
  atlas?: boolean
  links?: { storyBar?: number; mapGroup?: number }
  showCount?: boolean
  thumbs?: number[] // Story Bar's own thumbnail list (when no Map Group)
}

/** 0.14 (IO Standard 0.3 §2): the text box. `box` is in fractions of the CROP (it moves with the crop). */
export interface IOTextBox {
  box: Box
  align: 'left' | 'center' | 'right'
  size: 's' | 'm' | 'l'
  deck: 'full' | 'shorten'
  panel: { colour: 'none' | 'dark' | 'light'; opacity: number; corners: 'square' | 'rounded' }
}

export const TEXTBOX_DEFAULTS: Omit<IOTextBox, 'box'> = { align: 'left', size: 'm', deck: 'full', panel: { colour: 'none', opacity: 0.6, corners: 'square' } }

/** A stored or incoming text box made safe (known values, box inside the crop), or null. */
export function cleanTextBox(x: unknown): IOTextBox | null {
  const t = x as Partial<IOTextBox> | null | undefined
  if (!t || !Array.isArray(t.box) || t.box.length !== 4 || !t.box.every((v) => typeof v === 'number')) return null
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  const p = (t.panel ?? {}) as Partial<IOTextBox['panel']>
  const op = typeof p.opacity === 'number' && isFinite(p.opacity) ? Math.max(0, Math.min(1, Math.round(p.opacity * 100) / 100)) : 0.6
  return {
    box: clampBox(t.box as Box, 0.01),
    align: pick(t.align, ['left', 'center', 'right'] as const, 'left'),
    size: pick(t.size, ['s', 'm', 'l'] as const, 'm'),
    deck: pick(t.deck, ['full', 'shorten'] as const, 'full'),
    panel: { colour: pick(p.colour, ['none', 'dark', 'light'] as const, 'none'), opacity: op, corners: pick(p.corners, ['square', 'rounded'] as const, 'square') }
  }
}

/** Are the words on the photo (a poster with words over it, or a full-width image with the caption on it)? */
export function wordsOnImage(type: string, o: IOOptions): boolean {
  const d = ioType(type)
  if (!d) return false
  const v = (k: string): string | number | undefined => { const def = d.options.find((x) => x.key === k); return def ? optVal(o, def) : undefined }
  if (type === 'gallery-poster') return v('layout') === 'overlay'
  if (type === 'full-width') return v('captionOn') === 'image'
  return false
}

/** A box (fractions of the crop) as fractions of the whole photo, and back. */
export function cropToPhoto(b: Box, crop?: Box): Box {
  const c = crop ?? [0, 0, 1, 1]
  return [c[0] + b[0] * c[2], c[1] + b[1] * c[3], b[2] * c[2], b[3] * c[3]]
}
export function photoToCrop(b: Box, crop?: Box): Box {
  const c = crop ?? [0, 0, 1, 1]
  return clampBox([(b[0] - c[0]) / c[2], (b[1] - c[1]) / c[3], b[2] / c[2], b[3] / c[3]], 0.01)
}

export interface ImageObject extends IOData {
  id: number // row id
  ioId: string // IO-<uuid>
  type: IOType
  ownerKind: IOOwnerKind
  seriesId: number | null
  partId: number | null
  siteId: number | null
  slot: IOSlot
  order: number
  status: 'draft' | 'ready' | 'kept' // 0.14: kept = stays with its Story, sent nowhere
  revision: number
  created: string
  updated: string
  siteChoice: Record<number, 'publish' | 'hold' | 'remove'> // 0.14: its own choice per site
  live: number[] // site ids that hold it (as last published)
  waiting: number[] // site ids with an order for it in the queue
}

export interface IOTextField {
  key: string
  label: string
  required?: boolean
  long?: boolean
  hint?: string
  maxLength?: number // 0.13: guide length for writers (Editorial Exchange 1.4 `limits`); longer is allowed but flagged
}

export interface IOOption {
  key: string // 'overlay.kind' etc. are kept nested: options.overlay.kind
  label: string
  values: string[]
  default: string | number
  /** 0.13: 'slider' = a number 0 to 1 shown as 0–100%. */
  control?: 'choice' | 'slider'
  /** 0.13: shown in the Style section; never stored as a default, so records stay short (IO Standard 0.2 §2). */
  style?: boolean
  /** 0.13: only shown (and sent) when another option has one of these values. */
  when?: { key: string; is: string[] }
  /** Plain names for the values. */
  names?: Record<string, string>
}

export interface IOTypeDef {
  type: IOType
  name: string
  blurb: string
  owners: IOOwnerKind[]
  slots: IOSlot[]
  minPhotos: number
  maxPhotos: number // 0 = no limit
  tools: IOTool[]
  /** A fixed crop shape for this type ("1:1" for cards), else free with presets. */
  aspect?: string
  text: IOTextField[]
  itemText: ('title' | 'caption' | 'alt')[]
  options: IOOption[]
  destination?: 'story' | 'any'
  source?: boolean // may show a whole Story or Collection instead of chosen photos
  /** 0.15: the type opens its own owner (Map Group, Story Icon, Story Bar): sent as `destination`, nothing to choose. */
  selfDestination?: boolean
  /** 0.15: guide lengths per photo word for this type (Comparison Pair labels 32). */
  itemLimits?: Partial<Record<'title' | 'caption', number>>
}

/** 0.13 (IO Standard 0.2 §2.1): the style options for words on a photo. */
function wordsOnPhoto(when: { key: string; is: string[] }, button: boolean): IOOption[] {
  const o: IOOption[] = [
    { key: 'overlay.kind', label: 'Shade behind the words', values: ['gradient', 'solid', 'none'], default: 'gradient', style: true, when, names: { gradient: 'Gradient', solid: 'Even tint', none: 'None' } },
    { key: 'overlay.from', label: 'Gradient from', values: ['auto', 'bottom', 'top', 'left', 'right'], default: 'auto', style: true, when: { key: 'overlay.kind', is: ['gradient'] }, names: { auto: 'The side the words are on' } },
    { key: 'overlay.strength', label: 'Strength', values: [], default: 0.55, control: 'slider', style: true, when: { key: 'overlay.kind', is: ['gradient', 'solid'] } },
    { key: 'overlay.colour', label: 'Shade', values: ['dark', 'light'], default: 'dark', style: true, when: { key: 'overlay.kind', is: ['gradient', 'solid'] }, names: { dark: 'Dark (for light words)', light: 'Light (for dark words)' } },
    { key: 'textPosition', label: 'Words go', values: ['auto', 'bottom-left', 'bottom-right', 'top-left', 'top-right', 'left', 'right', 'center'], default: 'auto', style: true, when, names: { auto: 'Away from the keep-visible area' } },
    { key: 'textTone', label: 'Words colour', values: ['auto', 'light', 'dark'], default: 'auto', style: true, when, names: { auto: 'To suit the shade' } }
  ]
  if (button) o.push({ key: 'buttonStyle', label: 'Button', values: ['solid', 'outline', 'link', 'none'], default: 'solid', style: true, names: { link: 'Text link', none: 'None (the poster still opens)' } })
  return o
}

export const IO_TYPES: IOTypeDef[] = [
  {
    type: 'full-width', name: 'Full-width image', blurb: 'One photo across the page, cropped for this use.',
    owners: ['story', 'collection', 'site'], slots: ['lead', 'body', 'end'], minPhotos: 1, maxPhotos: 1, tools: ['crop', 'keep'],
    text: [{ key: 'caption', label: 'Caption', long: true }], itemText: ['alt'],
    options: [
      { key: 'fade', label: 'Fade edge (where words may sit)', values: ['none', 'left', 'right', 'top', 'bottom'], default: 'none' },
      { key: 'captionOn', label: 'Caption', values: ['below', 'image'], default: 'below', style: true, names: { below: 'Below the photo', image: 'On the photo' } },
      ...wordsOnPhoto({ key: 'captionOn', is: ['image'] }, false)
    ]
  },
  {
    type: 'inset-image', name: 'Inset image', blurb: 'A small photo beside a paragraph of the write-up.',
    owners: ['story'], slots: ['body'], minPhotos: 1, maxPhotos: 1, tools: ['crop'],
    text: [{ key: 'caption', label: 'Caption', required: true, long: true }], itemText: ['alt'],
    options: [{ key: 'side', label: 'Side', values: ['auto', 'start', 'end'], default: 'auto' }]
  },
  {
    type: 'gallery-grid', name: 'Gallery grid', blurb: 'A grid of photos: chosen ones, or a whole Story or Collection.',
    owners: ['story', 'collection', 'site'], slots: ['end'], minPhotos: 0, maxPhotos: 0, tools: [],
    text: [{ key: 'headline', label: 'Headline' }, { key: 'caption', label: 'Caption', long: true }], itemText: [],
    options: [], source: true
  },
  {
    type: 'story-card', name: 'Story card', blurb: 'A square card that opens a Story.',
    owners: ['collection', 'site'], slots: ['end'], minPhotos: 1, maxPhotos: 1, tools: ['crop'], aspect: '1:1',
    text: [{ key: 'headline', label: 'Headline', required: true }, { key: 'summary', label: 'Summary', long: true }], itemText: ['alt'],
    options: [], destination: 'story'
  },
  {
    type: 'gallery-poster', name: 'Gallery poster', blurb: 'A large photo with big words that opens a Story or Collection.',
    owners: ['story', 'collection', 'site'], slots: ['lead', 'end'], minPhotos: 1, maxPhotos: 1, tools: ['crop', 'keep'],
    text: [{ key: 'headline', label: 'Headline', required: true }, { key: 'deck', label: 'Supporting line', long: true }, { key: 'actionLabel', label: 'Button words', hint: 'e.g. See the photographs' }], itemText: ['alt'],
    options: [{ key: 'layout', label: 'Words', values: ['overlay', 'split', 'below'], default: 'overlay' }, ...wordsOnPhoto({ key: 'layout', is: ['overlay'] }, true)], destination: 'any'
  },
  {
    type: 'photo-sequence', name: 'Photo sequence', blurb: 'Photos in a set order, each with a step caption.',
    owners: ['story', 'collection', 'site'], slots: ['body', 'end'], minPhotos: 2, maxPhotos: 0, tools: ['crop'],
    text: [{ key: 'headline', label: 'Headline' }, { key: 'deck', label: 'Introduction', long: true }], itemText: ['caption', 'alt'],
    options: []
  },
  {
    type: 'annotated-detail', name: 'Annotated detail', blurb: 'One photo with numbered marks and notes.',
    owners: ['story', 'collection', 'site'], slots: ['body', 'end'], minPhotos: 1, maxPhotos: 1, tools: ['crop', 'marks'],
    text: [{ key: 'caption', label: 'Caption', long: true }], itemText: ['alt'],
    options: []
  },
  {
    type: 'map-inset', name: 'Map inset', blurb: 'A small map of where the photos were taken; it opens larger.',
    owners: ['story', 'collection'], slots: ['body', 'end'], minPhotos: 0, maxPhotos: 0, tools: [],
    text: [{ key: 'headline', label: 'Headline' }], itemText: [],
    options: []
  },
  // 0.15 (IO Standard 0.4 §3 to §5 and §8)
  {
    type: 'map-group', name: 'Map group', blurb: 'A Story on a map: a Cover opens groups, each group opens its photos.',
    owners: ['story', 'collection'], slots: ['lead', 'body', 'end'], minPhotos: 1, maxPhotos: 1, tools: [],
    text: [], itemText: ['title', 'caption', 'alt'], options: [], selfDestination: true
  },
  {
    type: 'story-icon', name: 'Story icon', blurb: 'A small square marker for the Story on the Atlas.',
    owners: ['story'], slots: ['atlas'], minPhotos: 1, maxPhotos: 1, tools: ['crop'], aspect: '1:1',
    text: [], itemText: [], options: [], selfDestination: true
  },
  {
    type: 'story-bar', name: 'Story bar', blurb: 'A lead photo, headline, summary and a row of thumbnails beside a large map.',
    owners: ['story'], slots: ['atlas', 'end'], minPhotos: 1, maxPhotos: 1, tools: ['crop'],
    text: [{ key: 'headline', label: 'Headline', required: true }, { key: 'summary', label: 'Summary', long: true }], itemText: ['alt'],
    options: [], selfDestination: true
  },
  {
    type: 'comparison-pair', name: 'Comparison pair', blurb: 'Two photos side by side, each with a label, and one caption.',
    owners: ['story', 'collection', 'site'], slots: ['body', 'end'], minPhotos: 2, maxPhotos: 2, tools: ['crop', 'keep'],
    text: [{ key: 'headline', label: 'Headline' }, { key: 'caption', label: 'What the pair shows', required: true, long: true }], itemText: ['title', 'caption', 'alt'],
    options: [{ key: 'view', label: 'View', values: ['side', 'slider'], default: 'side', names: { side: 'Side by side', slider: 'Slider (one over the other)' } }],
    itemLimits: { title: 32 }
  }
]

/** 0.15: the photos a Map Group uses, in order (Cover, then each Representative followed by its Members). */
export function mapGroupPhotos(d: Pick<IOData, 'items' | 'groups'>): number[] {
  const out: number[] = []
  if (d.items[0]) out.push(d.items[0].photo)
  for (const g of d.groups ?? []) { out.push(g.representative.photo); for (const m of g.members) out.push(m.photo) }
  return out
}

/** 0.15: guides for a Map Group (outside them Facets warns but allows). */
export const MAP_GUIDES = { minGroups: 2, maxGroups: 8, maxMembers: 12 }

export const ioType = (t: string): IOTypeDef | undefined => IO_TYPES.find((x) => x.type === t)

export const SLOT_NAMES: Record<IOSlot, string> = { lead: 'Lead (top of the page)', body: 'In the write-up', end: 'After the write-up', atlas: 'On the Atlas' }

/** What is still missing before it can go (plain words; empty = complete). */
export function ioProblems(o: Pick<ImageObject, 'type' | 'items' | 'text' | 'destination' | 'source' | 'slot' | 'anchor'> & Partial<Pick<IOData, 'groups' | 'links' | 'thumbs'>>): string[] {
  const d = ioType(o.type)
  if (!d) return [`Unknown type ${o.type}`]
  const out: string[] = []
  const n = o.items.length
  if (!(d.source && o.source)) {
    if (n < d.minPhotos) out.push(d.minPhotos === 1 ? 'Choose a photo' : `Choose at least ${d.minPhotos} photos`)
    if (d.type === 'gallery-grid' && n === 0) out.push('Choose photos, or show a whole Story or Collection')
  }
  if (d.maxPhotos && n > d.maxPhotos) out.push(`Only ${d.maxPhotos} photo${d.maxPhotos === 1 ? '' : 's'} can be used`)
  for (const f of d.text) if (f.required && !(o.text[f.key] ?? '').trim()) out.push(`${f.label} is empty`)
  if (d.destination && !o.destination) out.push('Choose where it opens')
  if (d.type === 'annotated-detail' && !(o.items[0]?.marks ?? []).length) out.push('Place at least one mark')
  if (o.slot === 'body' && !o.anchor) out.push('Choose the paragraph it goes next to')
  // 0.15
  if (d.type === 'map-group') {
    const c = o.items[0]
    if (c && (!(c.title ?? '').trim() || !(c.description ?? '').trim())) out.push('The Cover needs a title and a description')
    const gs = o.groups ?? []
    if (!gs.length) out.push('Add at least one group')
    gs.forEach((g, i) => {
      if (!(g.representative.title ?? '').trim() || !(g.representative.description ?? '').trim()) out.push(`Group ${i + 1} needs a title and a description`)
      if (!g.members.length) out.push(`Group ${i + 1} needs at least one photo under it`)
    })
    const all = mapGroupPhotos({ items: o.items, groups: gs })
    if (new Set(all).size !== all.length) out.push('A photo is used twice (each photo once per Map Group)')
  }
  if (d.type === 'story-bar' && !o.links?.mapGroup && !(o.thumbs ?? []).length) out.push('Choose the thumbnails, or a Map Group to take them from')
  if (d.type === 'comparison-pair') {
    if (o.items.length === 2 && o.items[0].photo === o.items[1].photo) out.push('Choose two different photos')
    o.items.forEach((it, i) => { if (!(it.title ?? '').trim()) out.push(`Photo ${i + 1} needs a label`) })
  }
  return out
}

/** The opening words of a paragraph that identify it (IO Standard 0.1 §3: the first 60 characters of its plain text). */
export function quoteOf(paragraph: string): string {
  return plainText(paragraph).slice(0, 60).trimEnd()
}

/** Markdown paragraph → plain text (links keep their words, emphasis marks go, spaces collapsed). */
export function plainText(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+>]\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The write-up's paragraphs (blank-line separated, headings count, fenced blocks skipped). */
export function paragraphs(md: string): string[] {
  const out: string[] = []
  let fence = false
  for (const block of md.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const t = block.trim()
    if (!t) continue
    if (t.startsWith('```')) { const n = (t.match(/```/g) ?? []).length; if (n % 2 === 1) fence = !fence; continue }
    if (fence) { if ((t.match(/```/g) ?? []).length % 2 === 1) fence = false; continue }
    out.push(t)
  }
  return out
}

/** Keep a box inside the photo, with a minimum size. */
export function clampBox(b: Box, min = 0.01): Box {
  let [x, y, w, h] = b.map((v) => (Number.isFinite(v) ? v : 0)) as Box
  w = Math.max(min, Math.min(1, Math.abs(w)))
  h = Math.max(min, Math.min(1, Math.abs(h)))
  x = Math.max(0, Math.min(1 - w, x))
  y = Math.max(0, Math.min(1 - h, y))
  const r = (v: number): number => Math.round(v * 10000) / 10000
  return [r(x), r(y), r(w), r(h)]
}

// ---------------------------------------------------------------- 0.13: options, marks, limits

/** The guide lengths writers get (Editorial Exchange 1.4 `limits`), also each text field's maxLength. */
export const IO_LIMITS: Record<string, number> = { headline: 60, deck: 160, summary: 200, caption: 220, actionLabel: 28, title: 80, alt: 160, label: 32, note: 180, description: 300, mapTitle: 60 }
for (const t of IO_TYPES) for (const f of t.text) f.maxLength = IO_LIMITS[f.key]

/** An option's stored value ('overlay.kind' reads options.overlay.kind), or undefined when not chosen. */
export function optGet(o: IOOptions, key: string): string | number | undefined {
  const [a, b] = key.split('.')
  const v = o[a]
  if (b) return v && typeof v === 'object' ? (v as Record<string, string | number | undefined>)[b] : undefined
  return typeof v === 'string' ? v : undefined
}

/** The option's value, or its default. */
export function optVal(o: IOOptions, def: IOOption): string | number {
  return optGet(o, def.key) ?? def.default
}

/** Set (or with undefined, clear) an option; returns a new object. */
export function optSet(o: IOOptions, key: string, v: string | number | undefined): IOOptions {
  const [a, b] = key.split('.')
  const out: IOOptions = { ...o }
  if (!b) { if (v === undefined) delete out[a]; else out[a] = String(v); return out }
  const cur = { ...((typeof out[a] === 'object' ? out[a] : {}) as Record<string, unknown>) }
  if (v === undefined) delete cur[b]; else cur[b] = v
  if (Object.keys(cur).length) out[a] = cur as IOOverlay
  else delete out[a]
  return out
}

/** Is the option in play (its `when` condition holds)? */
export function optShown(o: IOOptions, def: IOOption, all: IOOption[]): boolean {
  if (!def.when) return true
  const dep = all.find((x) => x.key === def.when!.key)
  if (dep && !optShown(o, dep, all)) return false
  const v = dep ? optVal(o, dep) : optGet(o, def.when.key)
  return def.when.is.includes(String(v))
}

/** Keep only option values the type knows (cleanData). Unknown types keep plain strings as before. */
export function cleanOptions(raw: unknown, type?: string): IOOptions {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const d = type ? ioType(type) : undefined
  const out: IOOptions = {}
  if (!d) { for (const [k, v] of Object.entries(src)) if (typeof v === 'string') out[k] = v; return out }
  let res: IOOptions = out
  for (const o of d.options) {
    const [a, b] = o.key.split('.')
    const v = b ? (src[a] && typeof src[a] === 'object' ? (src[a] as Record<string, unknown>)[b] : undefined) : src[a]
    if (o.control === 'slider') { if (typeof v === 'number' && Number.isFinite(v)) res = optSet(res, o.key, Math.round(Math.max(0, Math.min(1, v)) * 100) / 100) }
    else if (typeof v === 'string' && o.values.includes(v)) res = optSet(res, o.key, v)
  }
  return res
}

const r4 = (v: number): number => Math.round(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * 10000) / 10000
export const clampPt = (p: unknown): Pt | undefined => (Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number') ? [r4(p[0]), r4(p[1])] : undefined)

/** Ramer–Douglas–Peucker: keeps the first and last points; tolerance in photo fractions. */
export function simplifyPath(pts: Pt[], tol = 0.003): Pt[] {
  if (pts.length < 3) return pts.slice()
  const keep = new Array(pts.length).fill(false)
  keep[0] = keep[pts.length - 1] = true
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()!
    const [ax, ay] = pts[i], [bx, by] = pts[j]
    const dx = bx - ax, dy = by - ay
    const len = Math.hypot(dx, dy)
    let far = -1, fd = 0
    for (let k = i + 1; k < j; k++) {
      const [px, py] = pts[k]
      const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay)
      if (d > fd) { fd = d; far = k }
    }
    if (far >= 0 && fd > tol) { keep[far] = true; stack.push([i, far], [far, j]) }
  }
  return pts.filter((_, k) => keep[k])
}

/** A freehand line as stored and sent: simplified, 2 to 200 points (tolerance grows until it fits). */
export function fitLine(pts: Pt[], tol = 0.003): Pt[] {
  const clean = pts.map((p) => clampPt(p)!).filter(Boolean)
  if (clean.length < 2) return clean.length === 1 ? [clean[0], clean[0]] : []
  let out = simplifyPath(clean, tol)
  let t = tol
  while (out.length > 200) { t *= 1.6; out = simplifyPath(clean, t) }
  if (out.length > 200) out = [...out.slice(0, 199), out[out.length - 1]]
  return out
}

/** A mark made safe (cleanData, export): known shape, coordinates clamped to 0–1, colour known. */
export function cleanMark(m: unknown): IOMark | null {
  if (!m || typeof m !== 'object') return null
  const x = m as Record<string, unknown>
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  const box = (b: unknown): Box | undefined => (Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number') ? clampBox(b as Box) : undefined)
  const base: IOMark = { shape: 'point', label: str(x.label), note: str(x.note) }
  if (typeof x.colour === 'string' && (MARK_COLOURS as string[]).includes(x.colour)) base.colour = x.colour as MarkColour
  if (x.labelOnPhoto === true) base.labelOnPhoto = true
  switch (x.shape) {
    case 'rect': return { ...base, shape: 'rect', box: box(x.box) ?? [0.4, 0.4, 0.2, 0.2] }
    case 'circle': return { ...base, shape: 'circle', box: box(x.box) ?? [0.4, 0.4, 0.2, 0.2] }
    case 'arrow': return { ...base, shape: 'arrow', from: clampPt(x.from) ?? [0.3, 0.7], to: clampPt(x.to) ?? [0.5, 0.5] }
    case 'line': {
      const pts = Array.isArray(x.points) ? (x.points.map(clampPt).filter(Boolean) as Pt[]) : []
      const line = fitLine(pts)
      return line.length >= 2 ? { ...base, shape: 'line', points: line } : null
    }
    default: return { ...base, shape: 'point', at: clampPt(x.at) ?? [0.5, 0.5] }
  }
}

/** Where a mark's number sits (IO Standard 0.2 §2.2). */
export function markAnchor(m: IOMark): Pt {
  switch (m.shape) {
    case 'point': return m.at ?? [0.5, 0.5]
    case 'arrow': return m.from ?? [0.5, 0.5]
    case 'line': return m.points?.[0] ?? [0.5, 0.5]
    default: return m.box ? [m.box[0], m.box[1]] : [0.5, 0.5]
  }
}

/** Move a whole mark by dx, dy (kept inside the photo). */
export function moveMark(m: IOMark, dx: number, dy: number): IOMark {
  const pts: Pt[] = m.shape === 'point' ? [m.at!] : m.shape === 'arrow' ? [m.from!, m.to!] : m.shape === 'line' ? m.points! : [[m.box![0], m.box![1]], [m.box![0] + m.box![2], m.box![1] + m.box![3]]]
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const ddx = Math.max(-Math.min(...xs), Math.min(1 - Math.max(...xs), dx))
  const ddy = Math.max(-Math.min(...ys), Math.min(1 - Math.max(...ys), dy))
  const mv = (p: Pt): Pt => [r4(p[0] + ddx), r4(p[1] + ddy)]
  if (m.shape === 'point') return { ...m, at: mv(m.at!) }
  if (m.shape === 'arrow') return { ...m, from: mv(m.from!), to: mv(m.to!) }
  if (m.shape === 'line') return { ...m, points: m.points!.map(mv) }
  return { ...m, box: clampBox([m.box![0] + ddx, m.box![1] + ddy, m.box![2], m.box![3]]) }
}

export const SHAPE_NAMES: Record<MarkShape, string> = { point: 'Point', rect: 'Rectangle', arrow: 'Arrow', circle: 'Circle', line: 'Freehand line' }
