// The editing table (0.4.0): a spreadsheet of the photos you are working on. Filename comes first and identifies
// each row. Type into a cell, copy rows out to Excel, and paste them back: rows are matched by Filename, and a
// preview shows every change before anything is written. Each edit or paste is one undo step.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { PhotoRow } from '@shared/types'
import { act, thumbUrl } from '../api'
import { useStore } from '../store'
import { visibleTrees, type Ctx } from '../logic'
import { FIELDS, LAYOUTS, fieldOf, normalise, planPaste, tsvCell } from '../paste'
import { Icon } from './Icon'
import { Dialog, openMenuAt, prompt, type MenuItem } from './ui'
import { clickSelect, contextMenu, startDrag } from './LibraryView'

// ---------------------------------------------------------------- the table

export function EditTable({ list, ctx }: { list: PhotoRow[]; ctx: Ctx }) {
  const ref = useRef<HTMLDivElement>(null)
  const stored = useStore((s) => s.ui.tableColumns)
  const layouts = useStore((s) => s.ui.tableLayouts)
  const sort = useStore((s) => s.ui.sort)
  const setUi = useStore((s) => s.setUi)
  const selected = useStore((s) => s.selected)
  const focusId = useStore((s) => s.focusId)
  const snapshot = useStore((s) => s.tableRows)
  const byId = useStore((s) => s.byId)
  const cols = useMemo(() => ['filename', ...stored.filter((c) => c !== 'filename' && c !== 'rawKey' && fieldOf(c, ctx))], [stored, ctx])
  const rows = useMemo(() => {
    if (!snapshot) return list
    const order = new Map(list.map((p, i) => [p.id, i]))
    return snapshot.map((id) => byId.get(id)).filter((p): p is PhotoRow => !!p).sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9))
  }, [snapshot, list, byId])
  const [at, setAt] = useState<{ row: number; col: number } | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  const v = useVirtualizer({ count: rows.length, getScrollElement: () => ref.current, estimateSize: () => 34, overscan: 12 })
  const colWidths = useStore((s) => s.ui.colWidths)
  const wOf = (c: string): number => colWidths[c] ?? fieldOf(c, ctx)?.w ?? 120
  // Drag the right edge of a column heading to change its width (remembered on this computer).
  const startResize = (e: React.MouseEvent, c: string): void => {
    e.preventDefault()
    e.stopPropagation()
    const x0 = e.clientX
    const w0 = wOf(c)
    const move = (ev: MouseEvent): void => {
      const w = Math.round(Math.max(40, Math.min(900, w0 + ev.clientX - x0)))
      useStore.getState().setUi({ colWidths: { ...useStore.getState().ui.colWidths, [c]: w } })
    }
    const up = (): void => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  const allSel = rows.length > 0 && rows.every((p) => selected.has(p.id))
  const toggleRow = (id: number): void => {
    const st = useStore.getState()
    const n = new Set(st.selected)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    useStore.setState({ selected: n, focusId: id, anchorId: id })
  }

  // Coming to the table with several photos selected shows just those.
  useEffect(() => {
    const s = useStore.getState()
    if (s.tableRows === null && s.selected.size > 1) s.set({ tableRows: [...s.selected] })
  }, [])
  useEffect(() => {
    if (focusId === null) return
    const i = rows.findIndex((p) => p.id === focusId)
    if (i >= 0) v.scrollToIndex(i, { align: 'auto' })
  }, [focusId]) // eslint-disable-line react-hooks/exhaustive-deps

  const width = cols.reduce((a, c) => a + wOf(c) + 12, 12 + 34)
  const commit = (row: number, col: number, raw: string): void => {
    const p = rows[row]
    const f = fieldOf(cols[col], ctx)
    if (!p || !f?.edit) return
    const n = normalise(f, raw)
    if (!n.ok) return void useStore.getState().toast(`"${raw}" is not a valid ${f.label.toLowerCase()}`, 'warn')
    if (n.show === f.get(p, ctx)) return
    void act('editRows', [{ id: p.id, field: f.edit, value: n.value }], `Edit ${f.label.toLowerCase()}`)
  }
  const move = (dr: number, dc: number): void => {
    setAt((a) => {
      const r = Math.max(0, Math.min(rows.length - 1, (a?.row ?? 0) + dr))
      const c = Math.max(0, Math.min(cols.length - 1, (a?.col ?? 1) + dc))
      const p = rows[r]
      if (p && dr) useStore.getState().select([p.id], p.id)
      v.scrollToIndex(r, { align: 'auto' })
      return { row: r, col: c }
    })
  }
  const copy = (which: 'all' | 'selected'): void => {
    const take = which === 'all' ? rows : rows.filter((p) => selected.has(p.id))
    const header = cols.filter((c) => c !== 'thumb').map((c) => fieldOf(c, ctx)!.label)
    const lines = [header, ...take.map((p) => cols.filter((c) => c !== 'thumb').map((c) => fieldOf(c, ctx)!.get(p, ctx)))]
    void navigator.clipboard.writeText(lines.map((r) => r.map(tsvCell).join('\t')).join('\r\n'))
    useStore.getState().toast(`${take.length} row${take.length === 1 ? '' : 's'} copied with a header row. Paste into Excel, edit, then copy them back and Paste here.`)
  }
  const paste = async (): Promise<void> => {
    const text = await navigator.clipboard.readText()
    if (!text.trim()) return void useStore.getState().toast('The clipboard is empty', 'warn')
    const plan = planPaste(text, rows, cols, ctx, at, selected, useStore.getState().photos)
    if (!plan.changes.length && !plan.unmatched.length && !plan.bad.length)
      return void useStore.getState().toast(plan.how.startsWith('Click') ? plan.how : 'Nothing to change: the pasted values match what is already there.')
    useStore.getState().openDialog('pastePreview', { plan })
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (edit !== null) return
    const k = e.key
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && k.toLowerCase() === 'c') { e.preventDefault(); copy(selected.size > 1 ? 'selected' : 'all'); return }
    if (ctrl && k.toLowerCase() === 'v') { e.preventDefault(); void paste(); return }
    const m: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], PageUp: [-15, 0], PageDown: [15, 0] }
    if (m[k]) { e.preventDefault(); move(...m[k]); return }
    if (k === 'Tab') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); return }
    if (!at) return
    const f = fieldOf(cols[at.col], ctx)
    if (!f?.edit) return
    if (k === 'Enter' || k === 'F2') { e.preventDefault(); setEdit(f.get(rows[at.row], ctx)); return }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); commit(at.row, at.col, ''); return }
    if (k.length === 1 && !ctrl && !e.altKey) { e.preventDefault(); setEdit(k) }
  }
  const layoutMenu = (el: HTMLElement): void => {
    const all = [...Object.keys(FIELDS).filter((k) => k !== 'filename'), ...visibleTrees(ctx).map((h) => `h:${h.key}`)]
    const items: MenuItem[] = [
      { head: 'Layouts' },
      ...Object.entries({ ...LAYOUTS, ...layouts }).map(([name, c]) => ({ label: name, onClick: () => setUi({ tableColumns: c }) })),
      { label: 'Save these columns as a layout…', icon: 'save', onClick: async () => { const n = await prompt('Save layout', '', 'A name for this set of columns', 'Save'); if (n?.trim()) setUi({ tableLayouts: { ...layouts, [n.trim()]: stored } }) } },
      ...(Object.keys(layouts).length ? [{ label: 'Delete a saved layout', sub: () => Object.keys(layouts).map((n) => ({ label: n, onClick: () => { const x = { ...layouts }; delete x[n]; setUi({ tableLayouts: x }) } })) }] : []),
      { sep: true },
      { head: 'Columns (Filename is always first)' },
      ...all.map((c) => ({
        label: (fieldOf(c, ctx)?.label || 'Thumbnail') + (fieldOf(c, ctx)?.edit ? '' : '  (read only)'),
        icon: stored.includes(c) ? 'check' : undefined,
        onClick: () => setUi({ tableColumns: stored.includes(c) ? stored.filter((x) => x !== c) : [...stored, c] })
      }))
    ]
    openMenuAt(el, items)
  }

  return (
    <div className="etable-wrap">
      <div className="etable-bar">
        <div className="seg" title="Which photos the table lists">
          <button className={!snapshot ? 'on' : ''} onClick={() => useStore.getState().set({ tableRows: null })}>This view ({list.length.toLocaleString()})</button>
          <button className={snapshot ? 'on' : ''} disabled={!selected.size && !snapshot} onClick={() => useStore.getState().set({ tableRows: [...useStore.getState().selected] })}
            title="List only the selected photos (click again to refresh from the current selection)">Selected ({(snapshot ? rows.length : selected.size).toLocaleString()})</button>
        </div>
        <button className="btn small ghost" onClick={(e) => layoutMenu(e.currentTarget)}><Icon name="table" size={13} />Columns…</button>
        <span className="grow" />
        <button className="btn small ghost" onClick={() => copy(selected.size > 1 ? 'selected' : 'all')} title="Copy rows with a header row, ready for Excel (Ctrl+C)"><Icon name="copy" size={13} />Copy {selected.size > 1 ? 'selected' : 'all'} for Excel</button>
        <button className="btn small" onClick={() => void paste()} title="Paste from Excel (Ctrl+V). Rows are matched by Filename; you see every change before it is made."><Icon name="paste" size={13} />Paste from Excel…</button>
      </div>
      <div className="viewport table etable" ref={ref} tabIndex={0} onKeyDown={onKey}>
        <div className="thead" style={{ width }}>
          <div className="th tick" title={allSel ? 'Clear the selection' : 'Select every row'} onClick={() => useStore.getState().select(allSel ? [] : rows.map((p) => p.id))}>
            <span className={'tickbox' + (allSel ? ' on' : selected.size ? ' some' : '')}>{allSel && <Icon name="check" size={10} stroke={2.6} />}</span>
          </div>
          {cols.map((c) => {
            const f = fieldOf(c, ctx)!
            return (
              <div key={c} className={'th' + (f.sort && sort.key === f.sort ? ' on' : '') + (f.edit ? ' ed' : '')} style={{ width: wOf(c) + 12 }}
                title={(f.edit ? 'Editable' : 'Read only') + ' · drag the right edge to resize'}
                onClick={() => f.sort && setUi({ sort: { key: f.sort, dir: sort.key === f.sort ? (sort.dir === 1 ? -1 : 1) : 1 } })}>
                {f.label}{f.sort && sort.key === f.sort ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                <span className="col-grip" onMouseDown={(e) => startResize(e, c)} onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => { e.stopPropagation(); const cw = { ...useStore.getState().ui.colWidths }; delete cw[c]; setUi({ colWidths: cw }) }} />
              </div>
            )
          })}
        </div>
        <div style={{ height: v.getTotalSize(), position: 'relative', width }}>
          {v.getVirtualItems().map((vi) => {
            const p = rows[vi.index]
            return (
              <div key={p.id} className={'trow' + (selected.has(p.id) ? ' sel' : '') + (focusId === p.id ? ' focus' : '')} style={{ top: vi.start, height: 34 }}
                draggable={edit === null} onDragStart={(e) => startDrag(e, p.id)} onContextMenu={(e) => contextMenu(e, p.id)}>
                <div className="td tick" onMouseDown={(e) => { e.stopPropagation(); if (e.button === 0) toggleRow(p.id) }} title="Tick to add or remove this row from the selection">
                  <span className={'tickbox' + (selected.has(p.id) ? ' on' : '')}>{selected.has(p.id) && <Icon name="check" size={10} stroke={2.6} />}</span>
                </div>
                {cols.map((c, ci) => {
                  const f = fieldOf(c, ctx)!
                  const active = at?.row === vi.index && at.col === ci
                  const val = f.get(p, ctx)
                  return (
                    <div key={c} className={'td' + (f.edit ? ' ed' : '') + (active ? ' act' : '') + (c === 'filename' ? ' key' : '')} style={{ width: wOf(c) + 12 }}
                      onMouseDown={(e) => { if (e.button !== 0) return; clickSelect(e, p.id, rows); setAt({ row: vi.index, col: ci }); if (edit !== null && !active) setEdit(null) }}
                      onDoubleClick={() => { if (f.edit) { setAt({ row: vi.index, col: ci }); setEdit(val) } }}
                      title={val.length > 30 ? val : undefined}>
                      {active && edit !== null ? (
                        <CellEditor initial={edit} long={f.kind === 'long'}
                          onDone={(value, how) => {
                            setEdit(null)
                            if (value !== null) commit(vi.index, ci, value)
                            if (how === 'down') move(1, 0)
                            else if (how === 'right') move(0, 1)
                            else if (how === 'left') move(0, -1)
                            ref.current?.focus()
                          }} />
                      ) : c === 'thumb' ? (
                        thumbUrl(p.id, p.thumbVer) ? <img src={thumbUrl(p.id, p.thumbVer)!} alt="" /> : null
                      ) : f.kind === 'rating' ? (
                        <span className="rnum">{p.rating ? <>{p.rating} <span style={{ color: 'var(--accent)' }}>{'★'.repeat(p.rating)}</span></> : <span className="miss">0</span>}</span>
                      ) : val ? val : <span className="miss">{f.edit ? '' : '—'}</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="etable-foot muted">
        {selected.size > 0 ? <b style={{ color: 'var(--text2)', marginRight: 6 }}>{selected.size.toLocaleString()} selected ·</b> : null}
        Tick boxes (or Ctrl-click, Shift-click) select several rows · Drag a heading's edge to resize · Click a cell and type to edit · Enter saves and moves down · Tab moves across · Esc cancels · Delete clears · Ctrl+C copies for Excel · Ctrl+V pastes (with a preview) · Keywords are edited in Details.
      </div>
    </div>
  )
}

function CellEditor({ initial, long, onDone }: { initial: string; long: boolean; onDone: (v: string | null, how: 'down' | 'right' | 'left' | 'stay') => void }) {
  const [v, setV] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  const finish = (val: string | null, how: 'down' | 'right' | 'left' | 'stay'): void => {
    if (done.current) return
    done.current = true
    onDone(val, how)
  }
  return (
    <textarea ref={ref} className={'cell-edit' + (long ? ' long' : '')} value={v} rows={long ? 4 : 1}
      onChange={(e) => setV(e.target.value)}
      onMouseDown={(e) => e.stopPropagation()}
      onBlur={() => finish(v, 'stay')}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); finish(null, 'stay') }
        else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); finish(v, 'down') }
        else if (e.key === 'Tab') { e.preventDefault(); finish(v, e.shiftKey ? 'left' : 'right') }
      }} />
  )
}

// ---------------------------------------------------------------- paste preview

export function PastePreviewDialog({ close, plan }: { close: () => void; plan: ReturnType<typeof planPaste> }) {
  const byField = new Map<string, number>()
  for (const c of plan.changes) byField.set(c.label, (byField.get(c.label) ?? 0) + 1)
  const photos = new Set(plan.changes.map((c) => c.id)).size
  const apply = async (): Promise<void> => {
    await act('editRows', plan.changes.map((c) => ({ id: c.id, field: c.field, value: c.value })), 'Paste from spreadsheet')
    close()
  }
  return (
    <Dialog title="Paste from a spreadsheet" sub={plan.how} wide onClose={close}
      foot={<><button className="btn ghost" onClick={close}>Cancel</button><button className="btn primary" disabled={!plan.changes.length} onClick={() => void apply()}>
        Apply {plan.changes.length.toLocaleString()} change{plan.changes.length === 1 ? '' : 's'}</button></>}>
      <div className="paste-sum">
        {plan.changes.length ? (
          <div><b>{plan.changes.length.toLocaleString()}</b> value{plan.changes.length === 1 ? '' : 's'} will change on <b>{photos.toLocaleString()}</b> photo{photos === 1 ? '' : 's'}: {[...byField].map(([l, n]) => `${n} ${l.toLowerCase()}`).join(', ')}. One undo step.</div>
        ) : <div>No values would change.</div>}
        {plan.unmatched.length > 0 && <div className="warnbox"><Icon name="alert" size={14} /><div><b>{plan.unmatched.length}</b> row{plan.unmatched.length === 1 ? '' : 's'} not found in the library and skipped: {plan.unmatched.slice(0, 12).join(', ')}{plan.unmatched.length > 12 ? '…' : ''}</div></div>}
        {plan.bad.length > 0 && <div className="warnbox"><Icon name="alert" size={14} /><div><b>{plan.bad.length}</b> value{plan.bad.length === 1 ? '' : 's'} skipped: {plan.bad.slice(0, 6).join('; ')}{plan.bad.length > 6 ? '…' : ''}</div></div>}
        {plan.ignored.length > 0 && <div className="muted">Columns ignored (read only or not recognised): {plan.ignored.join(', ')}</div>}
      </div>
      {plan.changes.length > 0 && (
        <div className="paste-list">
          <div className="pr head"><span>Filename</span><span>Field</span><span>Now</span><span>Becomes</span></div>
          {plan.changes.slice(0, 300).map((c, i) => (
            <div key={i} className="pr"><span className="mono">{c.file}</span><span>{c.label}</span><span className="old">{c.old || '—'}</span><span className="new">{c.show || '—'}</span></div>
          ))}
          {plan.changes.length > 300 && <div className="muted" style={{ padding: 6 }}>…and {plan.changes.length - 300} more</div>}
        </div>
      )}
    </Dialog>
  )
}
