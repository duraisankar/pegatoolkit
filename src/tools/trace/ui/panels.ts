import type { Component } from 'svelte'
import type { Trace } from '../core/trace.ts'
import { INK } from './columns.ts'
import EventDiff from './details/EventDiff.svelte'
import { PAGES } from './details/pages.ts'
import { pair } from './details/pair.svelte.ts'
import Bookmarks from './overview/Bookmarks.svelte'
import { bookmarks } from './overview/bookmarks.svelte.ts'
import Hotspots from './overview/Hotspots.svelte'
import Repeats from './overview/Repeats.svelte'
import { app } from './state.svelte.ts'
import { compare } from './views/compare.svelte.ts'

export interface Tab {
  id: string
  label: string
  /** Text colour, when the tab has something to warn about. */
  ink?: string
  /** What the tab shows. Without one it is an event or a report. */
  content?: Component
}
const counted = (label: string, n: number) => `${label} ${n.toLocaleString()}`

/** The rows the details are about: the selected one, or one of each compared trace. */
export function subjects(): { t: Trace; row: number }[] {
  const { left, right, result, at } = compare
  const all = app.view === 'compare' ? [{ t: left, row: result?.left[at] ?? -1 }, { t: right, row: result?.right[at] ?? -1 }] : [{ t: app.trace, row: app.selected }]
  return all.filter((x): x is { t: Trace; row: number } => x.t !== null && x.row >= 0)
}

/** Tabs of the details, which are about the selected event. */
export function tabs(): Tab[] {
  const flags = subjects().reduce((all, { t, row }) => all | t.flags[app.partOf(t, row)], 0)
  return [
    { id: 'event', label: 'Event' },
    ...PAGES.filter((p) => flags & p.flag).map(({ id, label }) => ({ id, label })),
    ...(pair.events && app.view !== 'compare' ? [{ id: 'pair', label: 'Compare events', content: EventDiff }] : []),
  ]
}

/** Tabs of the overview, which are about the whole trace. Add an entry to add one; plain event lists go in reports.ts. */
export function lists(): Tab[] {
  return [
    ...app.reports.map((r) => ({ id: r.id, ink: r.tone && r.list.length > 0 ? INK[r.tone] : '', label: r.topN ? r.label : counted(r.label, r.list.length) })),
    { id: 'hotspots', label: 'Hotspots', content: Hotspots },
    { id: 'repeats', label: counted('Repeated queries', app.repeats.length), content: Repeats },
    { id: 'bookmarks', label: counted('Bookmarks', bookmarks.marks.size), content: Bookmarks },
  ]
}
