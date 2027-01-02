import type { Trace } from './trace.ts'

/** Notes by event. A bookmark without a note has an empty one. */
export type Marks = ReadonlyMap<number, string>
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Saved = Record<string, { used: number; marks: [number, string][] }>

export const KEY = 'tracer-viewer-bookmarks'
const TRACES = 50

/** Tells traces apart by their contents, so a zip, its XML and a renamed copy share bookmarks. */
export const traceKey = (t: Trace) => `${t.store.size} ${t.count} ${t.time.find((ms) => !Number.isNaN(ms)) ?? 0}`

function read(store: Store): Saved {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? '{}')
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

export function loadMarks(store: Store, t: Trace): Marks {
  const marks = read(store)[traceKey(t)]?.marks
  return new Map(Array.isArray(marks) ? marks.filter(([i]) => i >= 0 && i < t.count) : [])
}

/** Throws when the browser refuses. Keeps the traces used last. */
export function saveMarks(store: Store, t: Trace, marks: Marks) {
  const saved = read(store) // again, as another tab may have saved since
  delete saved[traceKey(t)]
  if (marks.size > 0) saved[traceKey(t)] = { used: Date.now(), marks: [...marks] }
  const latest = Object.entries(saved).sort(([, a], [, b]) => b.used - a.used).slice(0, TRACES) // prettier-ignore
  store.setItem(KEY, JSON.stringify(Object.fromEntries(latest)))
}
