import { explain } from '#shared/core/failure.ts'
import { loadPrefs, savePrefs } from '#shared/ui/prefs.ts'
import { BEGIN } from '../core/event-types.ts'
import { type Filters, isRow, matchRows, type Mode, PROBLEM, problemsInside, rowFlags, rowOf, scopeOf, valueCounts, visibleRows, withAncestors } from '../core/filter.ts'
import { coverOf, during } from '../core/flame.ts'
import { NO_ROOM } from '../core/source.ts'
import { clampRange, extentOf, type Range, spanOf } from '../core/timeline.ts'
import { hotPath, repeatedQueries } from '../core/totals.ts'
import { Flag, type TextColumn, type Trace } from '../core/trace.ts'
import type { IndexMessage } from '../workers/index.worker.ts'
import IndexWorker from '../workers/index.worker.ts?worker'
import { startSearch } from '../workers/search-pool.ts'
import { COLUMNS, WATERFALL } from './columns.ts'
import { REPORTS } from './overview/reports.ts'
import { rulesetSlots } from './rulesets.ts'

const PREFS = 'tracer-viewer'
/** In public/. firebase.json lets the page connect to this address and no other. */
const DEMO = '/demo.zip'
interface Prefs {
  widths: Record<string, number>
  shown: Record<string, boolean>
  /** Size of the details: height at the bottom, width at the right. */
  panel: number
  panelWidth: number
  dock: 'bottom' | 'right'
  open: boolean
  /** Colour tree rows by ruleset. */
  rulesets: boolean
}
const DEFAULTS: Prefs = { widths: {}, shown: {}, panel: 280, panelWidth: 480, dock: 'bottom', open: true, rulesets: true }

const CHANGED = 'The file moved or changed on disk since you opened it. Open it again.'
/** Why event data could not be read back after a trace was opened. */
export const unreadable = (t: Trace) => (t.unzipped ? NO_ROOM : CHANGED)
const FAILURES = {
  moved: CHANGED,
  full: 'The browser ran out of memory or disk space for this trace. Close other tabs or free some disk space, then try again.',
  what: 'The trace',
}

export type View = 'tree' | 'table' | 'waterfall' | 'flame' | 'overview' | 'compare'
/** The views of one trace. Their order gives the number keys. */
export const VIEWS: [View, string][] = [['tree', 'Tree'], ['table', 'Table'], ['waterfall', 'Waterfall'], ['flame', 'Flame graph'], ['overview', 'Overview']] // prettier-ignore

class AppState {
  trace = $state.raw<Trace | null>(null)
  /** The file being opened. The demo is downloaded first; its size is 0 when the server gave none. */
  loading = $state.raw<{ name: string; read: number; size: number; events: number; downloading?: boolean } | null>(null)
  error = $state('')
  view = $state<View>('tree')
  /** Only the table lists begins and ends apart. */
  mode: Mode = $derived(this.view === 'table' ? 'table' : 'tree')
  filters = $state.raw<Filters>({})
  problems = $state(false)
  selected = $state(-1)
  /** The row whose contents are all that is shown, or -1 for the whole trace. */
  focus = $state(-1)
  panel = $state('event')
  /** The list shown in the overview. */
  list = $state('failed')
  /** Whether the view shows the events themselves, which filters act on. */
  listing = $derived(this.view !== 'overview' && this.view !== 'compare')
  /** The view to go back to from the overview. */
  #last: View = 'tree'
  /** Whether the details show the end of a begin and end pair. */
  showEnd = $state(false)
  prefs = $state(loadPrefs(PREFS, DEFAULTS))
  /** Set to ask the grid to bring a row into view. */
  target = $state.raw<{ row: number } | null>(null)

  query = $state('')
  /** 0 to 1 while running, null when idle. */
  searching = $state<number | null>(null)
  hitsOnly = $state(false)
  #hits = $state.raw<{ marks: Uint8Array } | null>(null)
  // Wrapped so that in-place edits can be announced by replacing the wrapper.
  #expanded = $state.raw({ marks: new Uint8Array(0) })

  #loader: Worker | null = null
  #download: AbortController | null = null
  #haltSearch = () => {}

  columns = $derived(
    this.view === 'waterfall' ? WATERFALL : COLUMNS.filter((c) => (!c.dxOnly || this.trace?.hasDxApi) && (this.prefs.shown[c.id] ?? c.initial)),
  )
  /** Marks the events in focus, or null for the whole trace. */
  scope = $derived(this.trace && this.focus >= 0 ? scopeOf(this.trace, this.focus) : null)
  /** All the time the trace covers. Times are shown from its start. */
  whole: Range = $derived(this.trace ? extentOf(this.trace) : [0, 1])
  /** The time in focus, and the part of it the waterfall and flame graph show. */
  extent: Range = $derived(this.trace && this.scope ? extentOf(this.trace, this.scope) : this.whole)
  range = $state.raw<Range>([0, 1])
  /** Whether only part of the time is shown. Rounding may leave a range a hair short of the extent. */
  zoomed = $derived(this.range[0] > this.extent[0] + 0.5 || this.range[1] < this.extent[1] - 0.5)
  cover = $derived(this.trace && coverOf(this.trace))
  /** The waterfall lists only what ran in the chosen time. Null when that is everything. */
  inTime = $derived(this.trace && this.view === 'waterfall' && this.zoomed ? during(this.trace, this.cover!, this.range) : null)
  /** Rows that pass the filters, and those with their ancestors. Null when nothing is filtered. */
  match = $derived.by(() => {
    const match = this.#matching(this.filters)
    if (match) for (const only of [this.scope, this.inTime]) if (only) for (let i = 0; i < match.length; i++) match[i] &= only[i]
    return match
  })
  keep = $derived.by(() => {
    if (this.mode === 'table') return this.match ?? this.scope
    return this.trace && this.match ? withAncestors(this.trace, this.match) : this.inTime
  })
  rows = $derived(this.trace ? visibleRows(this.trace, this.mode, this.#expanded.marks, this.keep, this.focus) : new Int32Array(0))
  matchCount = $derived(this.match ? this.match.reduce((n, x) => n + x, 0) : null)
  hitRows = $derived.by(() => {
    const t = this.trace
    if (!t || !this.#hits) return []
    const { marks } = this.#hits
    const out: number[] = []
    for (let i = 0; i < t.count; i++) {
      if ((!this.scope || this.scope[i]) && isRow(t, this.mode, i) && this.isHit(i, marks)) out.push(i)
    }
    return out
  })
  /** Colour slot by ruleset string id, or null when rows are not coloured. */
  slots = $derived(this.trace && this.view === 'tree' && this.prefs.rulesets ? rulesetSlots(this.trace) : null)
  inside = $derived(this.trace ? problemsInside(this.trace) : new Uint8Array(0))
  reports = $derived(this.trace ? REPORTS.map((r) => ({ ...r, list: r.rows(this.trace!, this.scope) })) : [])
  repeats = $derived(this.trace ? repeatedQueries(this.trace, this.scope) : [])
  problemRows = $derived.by(() => {
    const out: number[] = []
    const t = this.trace
    if (t) for (let i = 0; i < t.count; i++) if ((!this.scope || this.scope[i]) && isRow(t, this.mode, i) && rowFlags(t, this.mode, i) & PROBLEM) out.push(i)
    return out
  })
  /** How many begin events never ended. */
  openEnded = $derived.by(() => {
    const t = this.trace
    let n = 0
    if (t) for (let i = 0; i < t.count; i++) if (t.kind[i] === BEGIN && t.flags[i] & Flag.unmatched) n++
    return n
  })
  /** The event whose details are shown, or -1. */
  shown = $derived(this.trace ? this.partOf(this.trace, this.selected) : this.selected)
  /** The selected event's tree row, or -1. */
  row = $derived(this.trace && this.selected >= 0 ? rowOf(this.trace, 'tree', this.selected) : -1)
  /** Where the hot path from the selected event ends. */
  hot = $derived(this.trace && this.row >= 0 ? hotPath(this.trace, this.row) : -1)
  /** Whether the selected event has contents to focus on. */
  canFocus = $derived(this.trace !== null && this.row >= 0 && this.row !== this.focus && this.trace.firstChild[this.row] >= 0)

  /** Whether a row stands for a begin and its end. */
  hasParts(t: Trace, row: number): boolean {
    return this.mode === 'tree' && row >= 0 && t.partner[row] > row
  }
  /** The event whose details stand for a row: its begin or its end. */
  partOf(t: Trace, row: number): number {
    return this.showEnd && this.hasParts(t, row) ? t.partner[row] : row
  }
  isHit(row: number, marks = this.#hits?.marks): boolean {
    if (!marks) return false
    const p = this.trace!.partner[row]
    return marks[row] === 1 || (this.mode === 'tree' && p > row && marks[p] === 1)
  }
  isExpanded = (row: number) => this.#expanded.marks[row] === 1
  isContext = (row: number) => this.match !== null && this.match[row] === 0

  /** Indexes a file in a worker, with progress, and hands over the trace. */
  load(file: File, done: (t: Trace) => void) {
    this.cancelLoad()
    this.error = ''
    this.loading = { name: file.name, read: 0, size: file.size, events: 0 }
    const worker = (this.#loader = new IndexWorker())
    const fail = (name: string, message: string) => {
      this.cancelLoad()
      this.error = explain({ name, message }, FAILURES)
    }
    worker.onerror = (e) => fail('RangeError', e.message)
    worker.onmessage = ({ data: m }: MessageEvent<IndexMessage>) => {
      if (m.type === 'progress') this.loading = { name: file.name, ...m }
      else if (m.type === 'error') fail(m.name, m.message)
      else {
        this.cancelLoad()
        done(m.trace)
      }
    }
    worker.postMessage(file)
  }

  /** Downloads the demo trace that comes with the site, then opens it like any other file. */
  async loadDemo(done: (t: Trace) => void) {
    this.cancelLoad()
    this.error = ''
    const name = DEMO.slice(1)
    const { signal } = (this.#download = new AbortController())
    this.loading = { name, read: 0, size: 0, events: 0, downloading: true }
    let file: File
    try {
      const response = await fetch(DEMO, { signal })
      if (!response.ok) throw new Error(`${response.status}`)
      const size = Number(response.headers.get('content-length'))
      const parts: Uint8Array<ArrayBuffer>[] = []
      const reader = response.body!.getReader()
      for (let read = 0; ; ) {
        const { done: end, value } = await reader.read()
        if (end) break
        parts.push(value)
        read += value.length
        this.loading = { name, read, size, events: 0, downloading: true }
      }
      file = new File(parts, name)
    } catch {
      if (signal.aborted) return // cancelled, or another file was opened
      this.cancelLoad()
      this.error = 'The demo trace could not be downloaded. Check your connection and try again.'
      return
    }
    if (!signal.aborted) this.load(file, done)
  }

  cancelLoad() {
    this.#download?.abort()
    this.#download = null
    this.#loader?.terminate()
    this.#loader = null
    this.loading = null
  }

  show(t: Trace) {
    this.clearSearch()
    this.filters = {}
    this.problems = false
    this.view = 'tree'
    this.panel = 'event'
    const marks = new Uint8Array(t.count)
    for (let i = 0; i < t.count; i++) if (t.depth[i] === 0) marks[i] = 1
    this.#expanded = { marks }
    this.focus = -1
    this.showEnd = false
    this.trace = t
    this.range = this.extent
    this.selected = 0
    this.target = { row: 0 }
  }

  /** Closes the trace, which leads back to the start page. */
  close() {
    this.clearSearch()
    this.error = ''
    this.trace = null
    this.selected = this.focus = -1
  }

  setView(view: View) {
    if (this.listing) this.#last = this.view
    this.view = view
    if (this.selected >= 0) this.reveal(this.selected)
  }

  setRange(wanted: Range) {
    this.range = clampRange(wanted, this.extent)
  }
  /** Zooms by a factor around a point, by default the selected event. */
  zoom(factor: number, around?: number) {
    const [from, to] = this.range
    const span = this.selected >= 0 ? spanOf(this.trace!, this.selected) : null
    const mid = span ? (span[0] + span[1]) / 2 : NaN
    const at = around ?? (mid >= from && mid <= to ? mid : (from + to) / 2)
    this.setRange([at - (at - from) * factor, at + (to - at) * factor])
  }
  zoomToSelected() {
    const s = spanOf(this.trace!, this.selected)
    if (!s) return
    const pad = Math.max(2, (s[1] - s[0]) * 0.05)
    this.setRange([s[0] - pad, s[1] + pad])
  }

  /** Scrolls time sideways or zooms it at the pointer. True when the wheel was meant for time. */
  timeWheel(e: WheelEvent, x: number, width: number): boolean {
    const [from, to] = this.range
    if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(e.deltaY * 0.01), from + (x / width) * (to - from))
    else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.pan(e.deltaX / width)
    else return false
    e.preventDefault()
    return true
  }
  /** Moves the shown time by a share of its length. */
  pan(by: number) {
    const [from, to] = this.range
    this.setRange([from + by * (to - from), to + by * (to - from)])
  }

  /** Shows only one row and its contents, or the whole trace again for -1. */
  setFocus(row: number) {
    if (row >= 0) this.toggle(row, true)
    const back = this.focus
    this.focus = row
    this.range = this.extent
    if (this.scope && !this.scope[this.selected]) this.selected = row
    this.reveal(this.selected >= 0 ? this.selected : back)
  }
  goHot() {
    if (this.hot >= 0) this.reveal(this.hot)
  }

  #matching(filters: Filters) {
    return this.trace && matchRows(this.trace, this.mode, filters, this.problems, this.hitsOnly ? (this.#hits?.marks ?? null) : null)
  }
  /** The values to offer in a column's filter: those left by everything but that filter, and those it has picked. */
  valuesOf(col: TextColumn) {
    const { [col]: picked, ...others } = this.filters
    return valueCounts(this.trace!, this.mode, col, [this.#matching(others), this.scope, this.inTime], picked)
  }
  setFilter(col: TextColumn, ids: Set<number>) {
    if (!this.listing) this.setView(this.#last) // where the filter shows
    const next = { ...this.filters, [col]: ids }
    if (ids.size === 0) delete next[col]
    this.filters = next
    this.#openMatches()
  }
  toggleProblems() {
    this.problems = !this.problems
    this.#openMatches()
  }
  toggleHitsOnly() {
    this.hitsOnly = !this.hitsOnly
    this.#openMatches()
  }
  clearFilters() {
    this.filters = {}
    this.problems = false
    this.hitsOnly = false
    if (this.selected >= 0) this.reveal(this.selected)
  }

  /** Opens the path to every match, so filtering a tree shows its results. */
  #openMatches() {
    const t = this.trace
    const keep = this.keep
    if (!t || !keep || !this.match) return
    if (this.mode === 'tree') {
      const { marks } = this.#expanded
      for (let i = 0; i < t.count; i++) if (keep[i] && t.parent[i] >= 0) marks[t.parent[i]] = 1
      this.#expanded = { marks }
    }
    const row = keep[this.selected] ? this.selected : this.rows[0]
    if (row !== undefined) this.target = { row }
  }

  toggle(row: number, open = !this.isExpanded(row)) {
    this.#expanded.marks[row] = open ? 1 : 0
    this.#expanded = { marks: this.#expanded.marks }
  }
  expandAll(open: boolean) {
    this.#expanded = { marks: new Uint8Array(this.trace!.count).fill(open ? 1 : 0) }
    if (this.focus >= 0) this.#expanded.marks[this.focus] = 1
    if (this.selected >= 0) {
      let row = rowOf(this.trace!, 'tree', this.selected)
      if (!open) while (row !== this.focus && this.trace!.parent[row] >= 0) row = this.trace!.parent[row]
      this.selected = row
      this.target = { row }
    }
  }

  /** Selects an event wherever it is hidden: opens parents, drops focus and filters. */
  reveal(event: number) {
    const t = this.trace!
    const row = rowOf(t, this.mode, event)
    if (this.scope && !this.scope[row]) {
      this.focus = -1
      this.range = this.extent
    }
    // Slide the chosen time along when the event lies outside it.
    const s = spanOf(t, row)
    const [from, to] = this.range
    if (s && (s[1] < from || s[0] > to)) this.setRange([s[0] - (to - from) / 4, s[0] + ((to - from) * 3) / 4])
    else if (this.inTime && !this.inTime[row]) this.range = this.extent // its time is unknown
    if (this.keep && !this.keep[row]) {
      this.filters = {}
      this.problems = false
      this.hitsOnly = false
    }
    if (this.mode === 'tree') {
      let changed = false
      for (let p = t.parent[row]; p >= 0; p = t.parent[p]) {
        if (!this.isExpanded(p)) {
          this.#expanded.marks[p] = 1
          changed = true
        }
      }
      if (changed) this.#expanded = { marks: this.#expanded.marks }
    }
    this.selected = row
    this.target = { row }
  }

  /** Selects exactly this event, which in the tree may be the end of a pair. */
  goTo(event: number) {
    this.showEnd = rowOf(this.trace!, 'tree', event) !== event
    this.reveal(event)
  }

  search(query: string) {
    this.clearSearch()
    const t = this.trace
    if (!t || query.trim() === '') return
    this.query = query
    this.searching = 0
    const marks = new Uint8Array(t.count)
    this.#hits = { marks }
    let done = 0
    let found = false
    let painted = performance.now()
    this.#haltSearch = startSearch(t, query, (m) => {
      if ('error' in m) {
        this.clearSearch()
        this.error = m.error === 'NotReadableError' ? unreadable(t) : explain({ name: m.error, message: 'search failed' }, FAILURES)
        return
      }
      done += m.events
      for (const i of m.hits) marks[i] = 1
      const finished = done === t.count
      // Repaint at most ten times a second, but show the first hits at once.
      if (finished || (!found && m.hits.length > 0) || performance.now() - painted > 100) {
        found ||= m.hits.length > 0
        painted = performance.now()
        this.#hits = { marks }
        this.searching = done / t.count
      }
      if (finished) {
        this.#stopSearch()
        if (this.hitRows.length > 0 && !this.isHit(this.selected)) this.nextHit(1)
      }
    })
  }
  #stopSearch() {
    this.#haltSearch()
    this.searching = null
  }
  clearSearch() {
    this.#stopSearch()
    this.query = ''
    this.hitsOnly = false
    this.#hits = null
  }
  nextHit(step: 1 | -1) {
    this.#next(this.hitRows, step)
  }
  nextProblem(step: 1 | -1) {
    this.#next(this.problemRows, step)
  }
  /** Goes to the next row of a list after the selected one, around the ends. */
  #next(h: number[], step: 1 | -1) {
    if (h.length === 0) return
    const at = step > 0 ? h.findIndex((r) => r > this.selected) : h.findLastIndex((r) => r < this.selected)
    this.reveal(h[at >= 0 ? at : step > 0 ? 0 : h.length - 1])
  }

  savePrefs() {
    savePrefs(PREFS, this.prefs)
  }
}

export const app = new AppState()
