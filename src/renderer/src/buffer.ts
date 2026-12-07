// The selection buffer (0.9, Overhaul 2 §6.2, decision D4): the last five selections of two or more photos, plus
// pinned ones, kept per library and through restarts. Pure functions here; the store keeps the list. Tested.

export interface BufferEntry {
  ids: number[]
  where: string // "Collection: St Clair › Birds", "Working group G3"…
  at: string // ISO time
  pinned: boolean
}

export const BUFFER_SIZE = 5

const sameSet = (a: number[], b: number[]): boolean => a.length === b.length && a.every((x) => b.includes(x))

/**
 * Put a selection into the buffer: only selections of two or more photos; never the same set of photos twice (the
 * newer one moves to the top, keeping a pin); at most five unpinned entries (pinned ones do not count and never drop off).
 */
export function pushSelection(list: BufferEntry[], ids: number[], where: string, at = new Date().toISOString()): BufferEntry[] {
  if (ids.length < 2) return list
  const sorted = [...ids].sort((a, b) => a - b)
  const old = list.find((e) => sameSet(e.ids, sorted))
  const rest = list.filter((e) => e !== old)
  const next = [{ ids: sorted, where, at, pinned: old?.pinned ?? false }, ...rest]
  let unpinned = 0
  return next.filter((e) => e.pinned || ++unpinned <= BUFFER_SIZE)
}

/** Pin or unpin an entry (pinned entries stay until unpinned). */
export function pinEntry(list: BufferEntry[], index: number, pinned: boolean): BufferEntry[] {
  const out = list.map((e, i) => (i === index ? { ...e, pinned } : e))
  let unpinned = 0
  return out.filter((e) => e.pinned || ++unpinned <= BUFFER_SIZE)
}

export const bufferKey = (libraryPath: string): string => `facets.buffer.${libraryPath}`

export function loadBuffer(libraryPath: string): BufferEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(bufferKey(libraryPath)) ?? '[]') as BufferEntry[]
    return Array.isArray(v) ? v.filter((e) => Array.isArray(e.ids)) : []
  } catch {
    return []
  }
}

export function saveBuffer(libraryPath: string, list: BufferEntry[]): void {
  try {
    localStorage.setItem(bufferKey(libraryPath), JSON.stringify(list))
  } catch {
    /* storage full or unavailable: the buffer lives for this session only */
  }
}
