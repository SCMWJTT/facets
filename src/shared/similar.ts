// Keyword suggestions (0.7.0, spec 6.4): Facet keywords with the same or a similar label or alias:
// ignoring case, singular/plural, and spelling differences of at most two letters.

/** Lower case, accents and punctuation dropped, spaces squeezed. */
export function normLabel(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** A simple English singular of each word: "berries" → "berry", "boxes" → "box", "birds" → "bird". */
export function singular(s: string): string {
  return s
    .split(' ')
    .map((w) => {
      if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
      if (w.length > 4 && /(ches|shes|sses|xes|zes)$/.test(w)) return w.slice(0, -2)
      if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
      return w
    })
    .join(' ')
}

/** Edit distance (insert, delete, change one letter), stopping early once it passes `max`. */
export function distance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (cur[j] < best) best = cur[j]
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/**
 * How well two labels match: 0 = the same (ignoring case and plurals), 1–2 = spelling distance, null = not similar.
 * Up to two letters apart for longer words; shorter words need to be closer, so "Cat" does not suggest "Bat":
 * four letters or fewer must be the same, five or six may differ by one letter. [test]
 */
export function similarity(a: string, b: string): number | null {
  const x = singular(normLabel(a))
  const y = singular(normLabel(b))
  if (!x || !y) return null
  if (x === y) return 0
  const n = Math.min(x.length, y.length)
  const max = n <= 4 ? 0 : n <= 6 ? 1 : 2
  if (max === 0) return null
  const d = distance(x, y, max)
  return d <= max ? d : null
}

/** The best match between a keyword (label and aliases) and a candidate (label and aliases), or null. */
export function bestSimilarity(a: string[], b: string[]): number | null {
  let best: number | null = null
  for (const x of a) for (const y of b) {
    const d = similarity(x, y)
    if (d !== null && (best === null || d < best)) best = d
  }
  return best
}
