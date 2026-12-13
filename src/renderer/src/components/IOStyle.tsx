// 0.13 (IO Standard 0.2 §2.1): words on a photo, drawn the same way on the editor's canvas (as a guide over the crop)
// and in the rough preview. The site decides the final look; this shows the overlay, the place, the tone and the button.
import type { CSSProperties } from 'react'
import { IO_LIMITS, ioType, optVal, wordsOnImage, type Box, type IOOptions, type IOTextBox } from '@shared/io-types'

/** Are the words on the photo for this type and these options? */
export const wordsOn = wordsOnImage

const val = (type: string, o: IOOptions, key: string): string => {
  const def = ioType(type)?.options.find((x) => x.key === key)
  return def ? String(optVal(o, def)) : ''
}

/** Where the words sit: `auto` is the 0.1 rule, the side away from the keep box. */
export function resolvePosition(pos: string, crop?: Box, keep?: Box): string {
  if (pos && pos !== 'auto') return pos
  if (!keep) return 'bottom-left'
  const cx = crop ? (keep[0] + keep[2] / 2 - crop[0]) / crop[2] : keep[0] + keep[2] / 2
  return cx > 0.5 ? 'bottom-left' : 'bottom-right'
}

const fromOf = (pos: string): string => (pos.startsWith('top') ? 'top' : pos === 'left' ? 'left' : pos === 'right' ? 'right' : 'bottom')
const OPP: Record<string, string> = { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }

export interface Look { position: string; shade: string; tone: 'light' | 'dark'; button: string }

/** The worked-out look: position, CSS background of the shade, words colour and button style. */
export function lookOf(type: string, o: IOOptions, crop?: Box, keep?: Box): Look {
  const position = resolvePosition(val(type, o, 'textPosition'), crop, keep)
  const kind = val(type, o, 'overlay.kind') || 'gradient'
  const s = Number(val(type, o, 'overlay.strength') || 0.55)
  const dark = (val(type, o, 'overlay.colour') || 'dark') === 'dark'
  const c = dark ? '0, 0, 0' : '255, 255, 255'
  const fromV = val(type, o, 'overlay.from')
  const from = !fromV || fromV === 'auto' ? fromOf(position) : fromV
  const shade = kind === 'none' ? 'none' : kind === 'solid' ? `rgba(${c}, ${s})` : `linear-gradient(to ${OPP[from]}, rgba(${c}, ${s}) 0%, rgba(${c}, 0) 70%)`
  const toneV = val(type, o, 'textTone') || 'auto'
  const tone: 'light' | 'dark' = toneV === 'light' || toneV === 'dark' ? toneV : kind === 'none' || dark ? 'light' : 'dark'
  return { position, shade, tone, button: type === 'gallery-poster' ? val(type, o, 'buttonStyle') || 'solid' : 'none' }
}

const PLACE: Record<string, CSSProperties> = {
  'bottom-left': { alignItems: 'flex-end', justifyContent: 'flex-start', textAlign: 'left' },
  'bottom-right': { alignItems: 'flex-end', justifyContent: 'flex-end', textAlign: 'right' },
  'top-left': { alignItems: 'flex-start', justifyContent: 'flex-start', textAlign: 'left' },
  'top-right': { alignItems: 'flex-start', justifyContent: 'flex-end', textAlign: 'right' },
  left: { alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left' },
  right: { alignItems: 'center', justifyContent: 'flex-end', textAlign: 'right' },
  center: { alignItems: 'center', justifyContent: 'center', textAlign: 'center' }
}

/** 0.14: words past their guide length are shown faded (the rest of the text stays readable). */
function Guided({ text, field }: { text: string; field: string }) {
  const max = IO_LIMITS[field]
  if (!max || text.length <= max) return <>{text}</>
  return <>{text.slice(0, max)}<span className="w-over" title={`${text.length} of ${max}: past the guide length`}>{text.slice(max)}</span></>
}

export type WordsView = 'show' | 'faint' | 'hide'

/** 0.14: the Words view (Show · Faint · Hide), remembered on this computer. */
export function readWordsView(): WordsView {
  try { const v = localStorage.getItem('facets.io.wordsView'); return v === 'faint' || v === 'hide' ? v : 'show' } catch { return 'show' }
}
export function saveWordsView(v: WordsView): void {
  try { localStorage.setItem('facets.io.wordsView', v) } catch { /* ignore */ }
}

const PANEL: Record<string, string> = { dark: '0, 0, 0', light: '255, 255, 255' }
const SIZE: Record<string, string> = { s: 'sz-s', m: 'sz-m', l: 'sz-l' }

/**
 * The shade and the words over a photo. `crop` places the layer on the crop when the parent shows the whole photo
 * (the canvas); with `inCrop` the parent already shows only the crop (the rough preview). `guide` = drawn faintly and
 * never catches the mouse. 0.14: with a text box the words sit in it (panel, alignment, size); `view` Faint = 40%.
 */
export function WordsLayer({ type, options, text, crop, keep, inCrop, guide, textBox, view = 'show' }: { type: string; options: IOOptions; text: Record<string, string>; crop?: Box; keep?: Box; inCrop?: boolean; guide?: boolean; textBox?: IOTextBox | null; view?: WordsView }) {
  if (view === 'hide') return null
  const look = lookOf(type, options, crop, keep)
  const at: CSSProperties = !inCrop && crop ? { left: `${crop[0] * 100}%`, top: `${crop[1] * 100}%`, width: `${crop[2] * 100}%`, height: `${crop[3] * 100}%` } : { inset: 0 }
  const poster = type === 'gallery-poster'
  const words = (
    <>
      {poster ? (
        <>
          <div className="w-h">{text.headline ? <Guided text={text.headline} field="headline" /> : 'Headline'}</div>
          {text.deck && <div className={'w-d' + (textBox?.deck === 'shorten' ? ' clamp' : '')}><Guided text={text.deck} field="deck" /></div>}
          {look.button !== 'none' && <span className={'w-b ' + look.button}>{text.actionLabel || 'See the photographs'}</span>}
        </>
      ) : (
        <div className="w-c">{text.caption ? <Guided text={text.caption} field="caption" /> : 'Caption'}</div>
      )}
    </>
  )
  const op: CSSProperties = view === 'faint' ? { opacity: 0.4 } : {}
  if (textBox) {
    const [x, y, w, h] = textBox.box
    const p = textBox.panel
    const panel = p.colour !== 'none' ? `rgba(${PANEL[p.colour]}, ${p.opacity})` : 'none'
    return (
      <div className={'io-words tone-' + look.tone + (guide ? ' guide' : '')} style={{ ...at, background: look.shade, ...op }}>
        <div className={'io-tbox ' + (SIZE[textBox.size] ?? 'sz-m') + (p.corners === 'rounded' ? ' rounded' : '') + (textBox.deck === 'shorten' ? ' shorten' : '')}
          style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`, background: panel, textAlign: textBox.align, alignItems: textBox.align === 'center' ? 'center' : textBox.align === 'right' ? 'flex-end' : 'flex-start' }}>
          {words}
        </div>
      </div>
    )
  }
  return (
    <div className={'io-words tone-' + look.tone + (guide ? ' guide' : '')} style={{ ...at, background: look.shade, ...op }}>
      <div className="io-words-in" style={PLACE[look.position] ?? PLACE['bottom-left']}>
        <div className="io-words-box">{words}</div>
      </div>
    </div>
  )
}
