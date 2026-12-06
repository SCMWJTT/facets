// Keyword paths typed as text (0.8.0): "Birds > Hummingbirds > Copper-rumped", optionally starting with a tree name
// ("Subject > Birds > …" or "Subject: Birds > …"). The same form is used in Quick keywords, in notes and briefs,
// and in editorial responses (new keyword proposals).

/** Split one path: "A > B > C" (also "›") into its labels; a leading "Tree:" is returned separately. [test] */
export function parsePath(text: string): { tree: string | null; labels: string[] } {
  let t = text.trim()
  let tree: string | null = null
  const m = /^([A-Za-z][A-Za-z ]{1,30}):\s*(.+)$/.exec(t)
  if (m) {
    tree = m[1].trim()
    t = m[2]
  }
  const labels = t.split(/\s*(?:>|›)\s*/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)
  return { tree, labels }
}

const STOP = new Set(['a', 'an', 'and', 'the', 'of', 'in', 'on', 'at', 'to', 'with', 'see', 'also', 'or', 'for', 'tag', 'as', 'is', 'are', 'was', 'kw', 'keyword', 'keywords'])

/** True when a Quick keyword entry is a path rather than a single word. */
export const isPath = (text: string): boolean => /[>›]/.test(text)

/**
 * Find keyword paths written in free text (notes, briefs, captions): two or more labels joined by ">".
 * Labels are words, spaces, hyphens and apostrophes. Duplicates are dropped. [test]
 */
export function findPaths(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const re = /([A-Za-z][\w'’ -]{0,40}?(?:\s*[>›]\s*[A-Za-z][\w'’ -]{0,40}?)+)(?=$|[.,;:()\n\]])/gm
  for (const m of (text || '').matchAll(re)) {
    const { labels } = parsePath(m[1])
    if (labels.length < 2) continue
    // In running text the first label may carry the words before it ("and a Birds > …"): keep at most its last
    // three words and drop leading small words.
    let first = labels[0].split(' ').slice(-3)
    while (first.length > 1 && STOP.has(first[0].toLowerCase())) first = first.slice(1)
    if (STOP.has(first[0].toLowerCase())) continue
    labels[0] = first.join(' ')
    const p = labels.join(' > ')
    if (!seen.has(p.toLowerCase())) {
      seen.add(p.toLowerCase())
      out.push(p)
    }
  }
  return out
}
