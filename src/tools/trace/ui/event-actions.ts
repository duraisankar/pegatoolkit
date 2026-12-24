import type { IconName } from '#shared/ui/Icon.svelte'
import { END } from '../core/event-types.ts'
import { lineOf, pathText } from '../core/extract.ts'
import { rowOf } from '../core/filter.ts'
import { readEvent, type TextColumn, type Trace } from '../core/trace.ts'
import { COLUMNS } from './columns.ts'
import { dock } from './details/dock.svelte.ts'
import { PAGES } from './details/pages.ts'
import { pair } from './details/pair.svelte.ts'
import { copy, save } from './files.ts'
import { bookmarks } from './overview/bookmarks.svelte.ts'
import { app } from './state.svelte.ts'

export interface Action {
  label: string
  icon: IconName
  run: () => void
  /** The shortcut that does the same. */
  key?: string
  disabled?: boolean
}
const nameOf = COLUMNS.find((c) => c.id === 'name')!.value
const when = (test: boolean, action: () => Action): Action[] => (test ? [action()] : [])

const details = (tab = 'event') => () => ((app.panel = tab), void dock.focus())
const compareWith = (a: number, b: number) => () => (pair.open(a, b), void dock.focus())

function view(t: Trace, row: number): Action[] {
  const partner = t.partner[row]
  const isEnd = t.kind[row] === END
  const flags = t.flags[app.partOf(t, row)] // as for the tabs these open
  return [
    { label: 'View details', icon: 'details', key: 'Enter', run: details() },
    ...PAGES.flatMap(({ id, flag, view }) => (view && flags & flag ? [{ label: view, icon: 'page' as const, run: details(id) }] : [])),
    ...when(app.view === 'table' && partner >= 0, () => ({ label: isEnd ? 'Go to begin event' : 'Go to end event', icon: isEnd ? 'up' : 'down', run: () => app.goTo(partner) })),
  ]
}

function navigate(t: Trace, row: number): Action[] {
  const open = app.isExpanded(row)
  return [
    ...when(app.mode === 'tree' && app.view !== 'flame' && t.firstChild[row] >= 0, () => ({ label: open ? 'Collapse' : 'Expand', icon: open ? 'collapse' : 'expand', key: open ? '←' : '→', run: () => app.toggle(row) })),
    app.focus >= 0 && app.row === app.focus
      ? { label: 'Show whole trace', icon: 'back', key: 'Shift+F', run: () => app.setFocus(-1) }
      : { label: 'Focus on this event', icon: 'focus', key: 'F', disabled: !app.canFocus, run: () => app.setFocus(app.row) },
    { label: 'Follow hot path', icon: 'path', key: 'H', disabled: app.hot === app.row, run: () => app.goHot() },
    ...when(app.view === 'waterfall' || app.view === 'flame', () => ({ label: 'Zoom to event', icon: 'fit', key: 'Z', run: () => app.zoomToSelected() })),
  ]
}

function mark(t: Trace, row: number): Action[] {
  const { marked } = pair
  const partner = t.partner[row]
  return [
    { label: bookmarks.at(row) >= 0 ? 'Remove bookmark' : 'Add bookmark', icon: 'bookmark', key: 'B', run: () => bookmarks.toggle(row) },
    marked >= 0 && marked !== row
      ? { label: `Compare with line ${lineOf(t, marked)}`, icon: 'compare', run: compareWith(marked, row) }
      : { label: 'Select to compare', icon: 'compare', disabled: marked === row, run: () => (pair.marked = row) },
    ...when(partner >= 0, () => ({ label: 'Compare begin and end', icon: 'swap', run: compareWith(Math.min(row, partner), Math.max(row, partner)) })),
  ]
}

function filter(t: Trace, row: number): Action[] {
  const only = (col: TextColumn, label: string) => {
    const id = t.text[col][row]
    return when(t.strings[id] !== '', () => ({ label, icon: 'filter', run: () => app.setFilter(col, new Set([id])) }))
  }
  return [...only('name', 'Show only this name'), ...only('type', 'Show only this type')]
}

function share(t: Trace, row: number): Action[] {
  const name = nameOf(t, app.mode, row)
  const whole = rowOf(t, 'tree', row) // a begin and its end
  return [
    ...when(name !== '', () => ({ label: 'Copy name', icon: 'copy', run: () => void copy(t, name) })),
    { label: 'Copy path', icon: 'copy', run: () => void copy(t, pathText(t, whole)) },
    { label: 'Copy XML', icon: 'copy', run: () => void copy(t, readEvent(t, row)) },
    { label: 'Save with contents as XML', icon: 'save', run: () => void save(t, whole) },
  ]
}

/** What the right-click menu offers for an event, in groups. Add an entry to a group, or a group here. */
export function actionsFor(t: Trace, row: number): Action[][] {
  // Two traces share the compare view, so what works on the open one is left out there.
  const groups = app.view === 'compare' ? [view, share] : [view, navigate, mark, filter, share]
  return groups.map((g) => g(t, row)).filter((g) => g.length > 0)
}
