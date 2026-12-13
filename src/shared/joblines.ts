// 0.13 (spec A): one line saying what a publish job is doing or how it ended. Used by every job row, the progress
// line at the top of Publish, the status bar and the Queue tab's "Last job" line. Pure, so it is tested.

export interface JobLineInput {
  result: string | null // live | received | build_failed | refused | failed | waiting | saved | running
  state: string
  resultCode: string | null
  error: string | null
  createdAt: string
  finishedAt?: string | null
  orders: number
  rollbackOf?: string | null
}

export interface RunInput { step: string; text: string; done?: number; total?: number; finished?: boolean; result?: string; code?: string; error?: string }

/** "09:41" in the computer's own time. */
export const hhmm = (iso: string | null | undefined): string => {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const cut = (s: string, n = 120): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}
const lower = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)
const orders = (n: number): string => (n ? ` · ${n} order${n === 1 ? '' : 's'}` : '')

/** A finished (or remembered) job. */
export function jobLine(h: JobLineInput): string {
  const t = hhmm(h.finishedAt || h.createdAt)
  const why = h.error ? `${h.resultCode ? `${h.resultCode}: ` : ''}${cut(h.error)}` : h.resultCode ?? ''
  if (h.rollbackOf) return h.state === 'live' ? `Rolled back to ${h.rollbackOf} ${t}` : `Rolling back to ${h.rollbackOf}`
  switch (h.result) {
    case 'live': return `Live ${t}${orders(h.orders)}`
    case 'received': return 'Received, build not confirmed'
    case 'build_failed': return `Website build failed ${t}${why ? ` · ${why}` : ''}`
    case 'refused': return `Refused by the site ${t}${why ? ` · ${why}` : ''}`
    case 'failed': return `Failed (nothing sent) ${t}${why ? ` · ${why}` : ''}`
    case 'waiting': return `Sent ${t}, waiting for the site to receive it`
    case 'saved': return `Saved to folder ${t}${orders(h.orders)}`
    default:
      if (h.state === 'uploading') return 'Sending · uploading images'
      if (h.state === 'sending') return 'Sending · committing to GitHub'
      if (h.state === 'processing') return 'Sent · the site is receiving it'
      if (h.state === 'building' || h.state === 'live') return 'Waiting for the website build'
      return `Running${t ? ` since ${t}` : ''}`
  }
}

/** A job while it runs (from the progress messages). */
export function runLine(p: RunInput, now = new Date().toISOString()): string {
  if (p.finished) {
    if (p.result) return jobLine({ result: p.result, state: '', resultCode: p.code ?? null, error: p.result === 'live' || p.result === 'saved' ? null : p.error ?? (p.result === 'failed' ? p.text : null), createdAt: now, orders: 0 })
    return p.step === 'failed' ? `Failed (nothing sent) ${hhmm(now)} · ${p.code ? `${p.code}: ` : ''}${cut(p.text)}` : cut(p.text)
  }
  const n = p.total ? ` ${p.done ?? 0} of ${p.total}` : ''
  switch (p.step) {
    case 'checking': return `Checking · ${lower(p.text)}`
    case 'images': return `Preparing · making images${n}`
    case 'uploading': return /^Checking images/.test(p.text) ? `Sending · checking images at the public address${n}` : p.total ? `Sending · uploading images${n}` : `Sending · ${lower(p.text)}`
    case 'sending': return `Sending · committing to GitHub${p.total ? ` (file${n})` : ''}`
    case 'processing': return 'Sent · the site is receiving it'
    case 'building': return 'Waiting for the website build'
    default: return cut(p.text)
  }
}
