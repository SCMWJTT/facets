// 0.7.0: sticky selection at store level (spec 4).
import { describe, expect, it } from 'vitest'
import { useStore, pruneSelection } from '../src/renderer/src/store'
import type { PhotoRow } from '../src/shared/types'

const photo = (id: number): PhotoRow => ({ id } as unknown as PhotoRow)

describe('sticky selection', () => {
  it('survives changes of source, view and module; only the owner (or deleted photos) clears it', () => {
    const st = useStore.getState()
    st.set({ photos: [1, 2, 3, 4].map(photo), byId: new Map([1, 2, 3, 4].map((id) => [id, photo(id)])) })
    st.select([2, 3], 3)
    st.setSource({ kind: 'set', id: 9 })
    st.set({ view: 'table' })
    st.set({ workspace: 'series' })
    st.setSource({ kind: 'all' })
    st.set({ workspace: 'map' })
    expect([...useStore.getState().selected]).toEqual([2, 3])
    // A photo that no longer exists leaves the selection; the rest stays.
    useStore.getState().applyDelta({ removedPhotos: [3], canUndo: null, canRedo: null })
    expect([...useStore.getState().selected]).toEqual([2])
    expect(useStore.getState().focusId).toBe(2)
    // Select none.
    useStore.getState().select([])
    expect(useStore.getState().selected.size).toBe(0)
  })

  it('pruneSelection only changes anything when a photo is gone', () => {
    expect(pruneSelection(new Set([1, 2]), () => true)).toBeNull()
    expect([...pruneSelection(new Set([1, 2]), (id) => id === 1)!]).toEqual([1])
  })
})
