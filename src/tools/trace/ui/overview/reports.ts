import { EVENT_TYPES } from '../../core/event-types.ts'
import { isRow, type Mode, rowFlags, sourceOf } from '../../core/filter.ts'
import { Flag, type Trace } from '../../core/trace.ts'

/** Overview list registry. Add an entry to add a tab. */
export interface Report {
  id: string
  label: string
  empty: string
  /** `scope` marks the events to look at, or is null for all. */
  rows: (t: Trace, scope: Uint8Array | null) => number[]
  /** Hide the count when the list is a fixed-size top N. */
  topN?: boolean
  /** Column ids, when the usual ones don't fit. */
  cols?: string[]
  /** Lists begins and ends apart. */
  events?: boolean
  /** Colours the tab when the list has entries. */
  tone?: 'bad' | 'alert'
}

// Lists use tree rows, so a begin/end pair appears once.
const MODE: Mode = 'tree'
const where = (test: (t: Trace, i: number) => boolean) => (t: Trace, scope: Uint8Array | null) => {
  const out: number[] = []
  for (let i = 0; i < t.count; i++) if ((!scope || scope[i]) && isRow(t, MODE, i) && test(t, i)) out.push(i)
  return out
}
const ALERT = EVENT_TYPES.findIndex((e) => e.special === 'alert')
const TOP = 100

const own = (t: Trace, i: number) => (isRow(t, MODE, i) ? t.own[sourceOf(t, MODE, i, true)] : NaN)

/** The events with the highest values above zero. */
const highest = (value: (t: Trace, i: number) => number) => (t: Trace, scope: Uint8Array | null) => {
  const sorted = (a: number[]) => a.sort((x, y) => value(t, y) - value(t, x)).slice(0, TOP)
  let top: number[] = []
  let floor = 0
  for (let i = 0; i < t.count; i++) {
    if ((scope && !scope[i]) || !(value(t, i) > floor)) continue // nor when it is not known
    top.push(i)
    if (top.length >= TOP * 4) {
      top = sorted(top)
      floor = value(t, top[TOP - 1])
    }
  }
  return sorted(top)
}

export const REPORTS: Report[] = [
  { id: 'failed', tone: 'bad', label: 'Failed', empty: 'No event has a failed status.', rows: where((t, i) => (rowFlags(t, MODE, i) & Flag.fail) !== 0) },
  { id: 'exceptions', tone: 'bad', label: 'Exceptions', empty: 'No event has an exception status.', rows: where((t, i) => (rowFlags(t, MODE, i) & Flag.exception) !== 0) },
  { id: 'alerts', tone: 'alert', label: 'Alerts', empty: 'This trace has no alerts.', rows: where((t, i) => t.typeIndex[i] === ALERT) },
  { id: 'slowest', label: 'Slowest', empty: 'No event in this trace has an elapsed time.', rows: highest(own), topN: true },
  { id: 'largest', label: 'Largest', empty: 'This trace has no events.', rows: highest((t, i) => t.length[i]), topN: true, events: true, cols: ['line', 'name', 'type', 'eventName', 'size'] },
  { id: 'messages', label: 'Page messages', empty: 'No event has messages on its primary page.', rows: where((t, i) => (rowFlags(t, MODE, i) & Flag.messages) !== 0) },
  { id: 'unmatched', label: 'Unmatched', empty: 'Every begin has its end, and every end its begin.', rows: where((t, i) => (rowFlags(t, MODE, i) & Flag.unmatched) !== 0), cols: ['line', 'name', 'type', 'missing', 'requestor', 'interaction'] },
]
