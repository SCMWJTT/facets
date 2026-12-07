// 0.8.0: the Back button. Remembers the last five places (module, view, source, Series and Part, what was selected
// and in focus) and takes you back exactly there. Selection changes alone are not places; moving somewhere is.
import { useSyncExternalStore } from 'react'
import { useStore, type LibState } from './store'

type Place = Pick<LibState, 'workspace' | 'view' | 'source' | 'seriesTarget' | 'partFocus' | 'explorerNode' | 'explorerTree' | 'focusId'> & { selected: number[] }

const MAX = 5
let stack: Place[] = []
let restoring = false
const subs = new Set<() => void>()
const emit = (): void => subs.forEach((f) => f())

const key = (s: LibState): string => JSON.stringify([s.workspace, s.view, s.source, s.seriesTarget, s.partFocus, s.explorerNode, s.explorerTree])
const placeOf = (s: LibState): Place => ({
  workspace: s.workspace, view: s.view, source: s.source, seriesTarget: s.seriesTarget, partFocus: s.partFocus,
  explorerNode: s.explorerNode, explorerTree: s.explorerTree, focusId: s.focusId, selected: [...s.selected]
})

export function startNavHistory(): () => void {
  return useStore.subscribe((s, prev) => {
    if (restoring || !s.library) return
    if (s.library !== prev.library) { stack = []; emit(); return }
    if (key(s) === key(prev)) return
    stack = [...stack, placeOf(prev)].slice(-MAX)
    emit()
  })
}

export function goBack(): void {
  const p = stack.pop()
  if (!p) return
  emit()
  const s = useStore.getState()
  const exists = (id: number): boolean => s.byId.has(id)
  restoring = true
  try {
    s.set({ workspace: p.workspace, view: p.view, source: p.source, seriesTarget: p.seriesTarget, partFocus: p.partFocus, explorerNode: p.explorerNode, explorerTree: p.explorerTree })
    const sel = p.selected.filter(exists)
    s.select(sel, p.focusId !== null && exists(p.focusId) ? p.focusId : sel[0] ?? null)
  } finally {
    restoring = false
  }
  // Scroll the restored photo into view once the module has drawn.
  if (p.focusId !== null) setTimeout(() => document.querySelector(`[data-id="${p.focusId}"]`)?.scrollIntoView({ block: 'nearest' }), 60)
}

const NAMES: Record<string, string> = { library: 'Library', map: 'Map', series: 'Collections', editorial: 'Editorial', publish: 'Publish', hierarchies: 'Hierarchies', registry: 'Registry', history: 'History' }
/** What Back would go to, for the button's tooltip; null when there is nowhere to go. */
export function useBackLabel(): string | null {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f) },
    () => {
      const p = stack[stack.length - 1]
      if (!p) return null
      const s = useStore.getState()
      const ser = p.seriesTarget !== null && p.workspace === 'series' ? s.series.find((x) => x.id === p.seriesTarget) : undefined
      return `${NAMES[p.workspace] ?? p.workspace}${p.workspace === 'library' && p.view === 'single' ? ' (large view)' : ''}${ser ? `: ${ser.title}` : ''}`
    }
  )
}
