// 0.13 (IO Standard 0.2 §2.1): words on a photo, drawn the same way on the editor's canvas (as a guide over the crop)
// and in the rough preview. The site decides the final look; this shows the overlay, the place, the tone and the button.
import type { CSSProperties } from 'react'
import { ioType, optVal, type Box, type IOOptions } from '@shared/io-types'

/** Are the words on the photo for this type and these options? */
export function wordsOn(type: string, o: IOOptions): boolean {
  const d = ioType(type)
  if (!d) return false
  if (type === 'gallery-poster') return optVal(o, d.options.find((x) => x.key === 'layout')!) === 'overlay'
  if (type === 'full-width') return optVal(o, d.options.find((x) => x.key === 'captionOn')!) === 'image'
  return false
}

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

/**
 * The shade and the words over a photo. `crop` places the layer on the crop when the parent shows the whole photo
 * (the canvas); with `inCrop` the parent already shows only the crop (the rough preview). `guide` = drawn faintly and
 * never catches the mouse.
 */
export function WordsLayer({ type, options, text, crop, keep, inCrop, guide }: { type: string; options: IOOptions; text: Record<string, string>; crop?: Box; keep?: Box; inCrop?: boolean; guide?: boolean }) {
  const look = lookOf(type, options, crop, keep)
  const at: CSSProperties = !inCrop && crop ? { left: `${crop[0] * 100}%`, top: `${crop[1] * 100}%`, width: `${crop[2] * 100}%`, height: `${crop[3] * 100}%` } : { inset: 0 }
  const poster = type === 'gallery-poster'
  return (
    <div className={'io-words tone-' + look.tone + (guide ? ' guide' : '')} style={{ ...at, background: look.shade }}>
      <div className="io-words-in" style={PLACE[look.position] ?? PLACE['bottom-left']}>
        <div className="io-words-box">
          {poster ? (
            <>
              <div className="w-h">{text.headline || 'Headline'}</div>
              {text.deck && <div className="w-d">{text.deck}</div>}
              {look.button !== 'none' && <span className={'w-b ' + look.button}>{text.actionLabel || 'See the photographs'}</span>}
            </>
          ) : (
            <div className="w-c">{text.caption || 'Caption'}</div>
          )}
        </div>
      </div>
    </div>
  )
}
