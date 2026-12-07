// Menu rules (0.9, Overhaul 2 §3, Interface principle 4): at most eight items at the top level; the same photo menu
// everywhere, plus a short block for the place you are in; Remove/Delete last. Pure, tested in tests/v090b.test.ts.
import type { MenuItem } from './components/ui'

export const MENU_MAX = 8

/** The labels of the "always" block of the photo menu, in order. */
export const ALWAYS_LABELS = ['Add to', 'Describe and classify', 'Websites', 'Editorial request…', 'Remember this selection', 'File']

/** Items that count toward the eight (not headings or separators). */
export function topCount(items: MenuItem[]): number {
  return items.filter((i) => !i.sep && !i.head).length
}

/**
 * Put a photo menu together: heading, the place block, the always block, then Remove/Delete. When the place block
 * would take the menu over eight, it is folded into one submenu named after the place.
 */
export function assemblePhotoMenu(head: string, placeName: string, place: MenuItem[], always: MenuItem[], remove: MenuItem[] = []): MenuItem[] {
  const room = MENU_MAX - topCount(always) - topCount(remove)
  const placeBlock = topCount(place) > room ? [{ label: placeName, icon: 'more', sub: () => [{ head: placeName }, ...place] } as MenuItem] : place
  return [
    { head },
    ...placeBlock,
    ...(placeBlock.length ? [{ sep: true } as MenuItem] : []),
    ...always,
    ...(remove.length ? [{ sep: true } as MenuItem, ...remove] : [])
  ]
}

/** Any other menu: keep the first seven, fold the rest into "More". Delete-type items (marked) stay last. */
export function capMenu(items: MenuItem[], dangerous: MenuItem[] = []): MenuItem[] {
  const n = topCount(items) + topCount(dangerous)
  if (n <= MENU_MAX) return [...items, ...(dangerous.length ? [{ sep: true } as MenuItem, ...dangerous] : [])]
  const keep: MenuItem[] = []
  const more: MenuItem[] = []
  const limit = MENU_MAX - 1 - topCount(dangerous)
  for (const i of items) {
    if (i.sep || i.head) { if (topCount(keep) < limit) keep.push(i); continue }
    if (topCount(keep) < limit) keep.push(i)
    else more.push(i)
  }
  return [...keep, { label: 'More', icon: 'more', sub: () => more }, ...(dangerous.length ? [{ sep: true } as MenuItem, ...dangerous] : [])]
}
