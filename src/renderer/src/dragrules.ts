// Moving and copying photos between Story sections (0.9, Overhaul 2 §4.4, Interface principle 7). Pure: tested.

export type DropAction = 'move' | 'copy' | 'ask' | 'add'

/**
 * What a drop does. Windows conventions: a plain drag moves; Ctrl copies; Shift forces a move; a right-button drag
 * asks on release. Photos dragged in from outside the Collection (Library, Working group, Map) are added to it,
 * into the section dropped on.
 */
export function dropAction(o: { right?: boolean; ctrl?: boolean; shift?: boolean; fromOutside?: boolean }): DropAction {
  if (o.fromOutside) return 'add'
  if (o.right) return 'ask'
  if (o.shift) return 'move'
  if (o.ctrl) return 'copy'
  return 'move'
}

/** The drag badge text: "Move 12", "Copy 12", "Add 12", or "12…" while the right button decides. */
export function dropBadge(a: DropAction, n: number): string {
  return a === 'ask' ? `${n}…` : `${a === 'move' ? 'Move' : a === 'copy' ? 'Copy' : 'Add'} ${n}`
}

/**
 * What the drop changes, as one action. `from` is the section the photos were dragged from (a Story id, or null for
 * "Not in a Story" and the whole Collection), `to` the section dropped on (null = "Not in a Story").
 * - move to a Story: into it, out of `from` (out of every other Story when `from` is null)
 * - move to "Not in a Story": out of `from` (take out of the Story they came from)
 * - copy: into `to`, staying where they were (copying into "Not in a Story" does nothing)
 * - add: from outside, into the Collection and into `to` when it is a Story
 */
export function dropPlan(a: Exclude<DropAction, 'ask'>, from: number | null, to: number | null):
  | { kind: 'moveTo'; from: number | null; to: number | null }
  | { kind: 'copyTo'; to: number }
  | { kind: 'addTo'; to: number | null }
  | { kind: 'none' } {
  if (a === 'add') return { kind: 'addTo', to }
  if (from === to) return { kind: 'none' }
  if (a === 'copy') return to === null ? { kind: 'none' } : { kind: 'copyTo', to }
  return { kind: 'moveTo', from, to }
}
