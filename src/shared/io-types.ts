// 0.12: Image Objects (docs/IO_Standard_0.1.md, docs/Facets_0.12_IO_Build_1.md). One register drives the Inspector,
// the editor, the defaults, the checks and the export. Adding a type later = one entry here and its rough preview.

export type IOType = 'full-width' | 'inset-image' | 'gallery-grid' | 'story-card' | 'gallery-poster' | 'photo-sequence' | 'annotated-detail' | 'map-inset'
export type IOOwnerKind = 'story' | 'collection' | 'site'
export type IOSlot = 'lead' | 'body' | 'end'
export type IOTool = 'crop' | 'keep' | 'marks'
export type Box = [number, number, number, number] // x, y, width, height as fractions of the upright photo

export interface IOMark {
  shape: 'point' | 'rect'
  at?: [number, number]
  box?: Box
  label: string
  note: string
}

export interface IOItem {
  photo: number // library row id (Photo ID at export)
  crop?: Box
  keep?: Box
  marks?: IOMark[]
  title?: string
  caption?: string
  alt?: string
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
  options: Record<string, string>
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
  status: 'draft' | 'ready'
  revision: number
  created: string
  updated: string
  live: number[] // site ids that hold it (as last published)
  waiting: number[] // site ids with an order for it in the queue
}

export interface IOTextField {
  key: string
  label: string
  required?: boolean
  long?: boolean
  hint?: string
}

export interface IOOption {
  key: string
  label: string
  values: string[]
  default: string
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
}

export const IO_TYPES: IOTypeDef[] = [
  {
    type: 'full-width', name: 'Full-width image', blurb: 'One photo across the page, cropped for this use.',
    owners: ['story', 'collection', 'site'], slots: ['lead', 'body', 'end'], minPhotos: 1, maxPhotos: 1, tools: ['crop', 'keep'],
    text: [{ key: 'caption', label: 'Caption', long: true }], itemText: ['alt'],
    options: [{ key: 'fade', label: 'Fade edge (where words may sit)', values: ['none', 'left', 'right', 'top', 'bottom'], default: 'none' }]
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
    options: [{ key: 'layout', label: 'Words', values: ['overlay', 'split', 'below'], default: 'overlay' }], destination: 'any'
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
  }
]

export const ioType = (t: string): IOTypeDef | undefined => IO_TYPES.find((x) => x.type === t)

export const SLOT_NAMES: Record<IOSlot, string> = { lead: 'Lead (top of the page)', body: 'In the write-up', end: 'After the write-up' }

/** What is still missing before it can go (plain words; empty = complete). */
export function ioProblems(o: Pick<ImageObject, 'type' | 'items' | 'text' | 'destination' | 'source' | 'slot' | 'anchor'>): string[] {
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
