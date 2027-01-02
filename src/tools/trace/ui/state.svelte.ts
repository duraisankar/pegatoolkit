import { type ColumnChoices, columnChoices, inOrder, isShown } from '#shared/core/columns.ts'
import { downloadDemo } from '#shared/core/demo.ts'
import { type Facet, firstOf, type Picked } from '#shared/core/facets.ts'
import { explain } from '#shared/core/failure.ts'
import { clauses, fieldOf, highlighter, matcher } from '#shared/core/query.ts'
import { choice, each, flag, group, isFlag, size } from '#shared/core/settings.ts'
import { WorkerClient } from '#shared/core/worker.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Opening, type Told } from '#shared/ui/opening.svelte.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import { isRow, type Mode, PROBLEM, problemsInside, rowFlags, rowOf, scopeOf, valueCounts, visibleRows, withAncestors } from '../core/filter.ts'
import { coverOf, during } from '../core/cover.ts'
import { listedEvents } from '../core/extract.ts'
import type { Asked } from '../core/behind.ts'
import { fieldFor } from '../core/fields.ts'
import { excludeValue, highlights, picked, pickTest, setField } from '../core/query.ts'
import { groupRows, requestsOf, requestTotals } from '../core/requests.ts'
import { hitRows, leftBy, OPEN } from '../core/search.ts'
import { clampRange, extentOf, type Range, spanOf } from '../core/timeline.ts'
import { hotPath, repeatedQueries } from '../core/totals.ts'
import { Flag, type TextColumn, type Trace } from '../core/trace.ts'
import type { Calls, Progress } from '../workers/index.worker.ts'
import IndexWorker from '../workers/index.worker.ts?worker'
import { COLUMNS, WATERFALL } from './columns.ts'
import { REPORTS } from './overview/reports.ts'
import { Search } from './search.svelte.ts'

const SAMPLE = 'demo.zip'
interface Display {
  columns: ColumnChoices
  /** Colour the rows of the table and the tree by type, instead of as Pega's own Tracer does. */
  types: boolean
  /** Put the events of each request together, in traces with DX API calls. */
  requests: boolean
}
/** Of the details: where they are, their height at the bottom and their width at the right. Of the filters: whether they show, and which are open where that differs from the start. */
interface Layout {
  panel: number
  panelWidth: number
  dock: 'right' | 'bottom'
  open: boolean
  showFilters: boolean
  filters: Record<string, boolean>
}

/** Why event data could not be read back after a trace was opened. */
export const UNREADABLE = 'The file moved or changed on disk since you opened it. Open it again.'
export const FAILURES = {
  moved: UNREADABLE,
  full: 'The browser ran out of memory for this trace. Close other tabs, then try again.',
  what: 'The trace',
}

/** Says that events of a trace lack their end, or nothing when all are complete. */
export function incompleteNote(t: Trace): string {
  const count = t.flags.reduce((n, f) => n + (f & Flag.corrupt ? 1 : 0), 0)
  if (count === 0) return ''
  const [events, its] = count === 1 ? ['1 event', 'its'] : [`${count.toLocaleString()} events`, 'their']
  return `${t.fileName} has ${events} without ${its} end, so some of ${its} data may be missing.`
}

const isProblem = (state: string) => state.toLowerCase() === 'problem'

export type View = 'tree' | 'table' | 'waterfall' | 'overview' | 'compare'
/** The views of one trace. Their order gives the number keys. */
export const VIEWS: [View, string][] = [['table', 'Table'], ['tree', 'Tree'], ['waterfall', 'Waterfall'], ['overview', 'Overview']] // prettier-ignore
/** The filters at the side that are open at first. */
const OPEN_FIRST: TextColumn[] = ['type', 'status', 'ruleset']
/** The view a trace opens in. */
export const FIRST = VIEWS[0][0]

class AppState {
  trace = $state.raw<Trace | null>(null)
  opening = new Opening()
  error = $state('')
  view = $state(FIRST)
  /** Only the table lists begins and ends apart. */
  mode: Mode = $derived(this.view === 'table' ? 'table' : 'tree')
  selected = $state(-1)
  /** The row whose contents are all that is shown, or -1 for the whole trace. */
  focus = $state(-1)
  panel = $state('event')
  /** The list shown in the overview. */
  list = $state('failed')
  /** Whether the view shows the events themselves, which filters act on. */
  listing = $derived(this.view !== 'overview' && this.view !== 'compare')
  /** The last view that listed events, and the last one that was not the overview. */
  #last = FIRST
  #before = FIRST
  /** Whether the details show the end of a begin and end pair. */
  showEnd = $state(false)
  settings = new Settings<Display, Layout>(
    'tracer-viewer',
    group({ columns: columnChoices, types: flag(false), requests: flag(true) }),
    group({ panel: size(280), panelWidth: size(400), dock: choice('right', 'bottom'), open: flag(true), showFilters: flag(false), filters: each(isFlag) }),
  )
  display = this.settings.display
  layout = this.settings.layout
  /** Set to ask the grid to bring a row into view. */
  target = $state.raw<{ row: number } | null>(null)

  #search = new Search()
  /** The query that was run last. Filters are part of it, and only what it finds is listed. */
  query = $derived(this.#search.query)
  /** What is wrong with the query. */
  queryError = $derived(this.#search.error)
  /** 0 to 1 while running, null when idle. */
  searching = $derived(this.#search.running)
  // Wrapped so that in-place edits can be announced by replacing the wrapper.
  #expanded = $state.raw({ marks: new Uint8Array(0) })

  columns = $derived(
    this.view === 'waterfall' ? WATERFALL : inOrder(COLUMNS, this.display.columns.order).filter((c) => (!c.dxOnly || this.trace?.hasDxApi) && isShown(this.display.columns, c)),
  )
  /** Marks the events in focus, or null for the whole trace. */
  scope = $derived(this.trace && this.focus >= 0 ? scopeOf(this.trace, this.focus) : null)
  /** All the time the trace covers. Times are shown from its start. */
  whole: Range = $derived(this.trace ? extentOf(this.trace) : [0, 1])
  /** The time in focus, and the part of it the waterfall shows. */
  extent: Range = $derived(this.trace && this.scope ? extentOf(this.trace, this.scope) : this.whole)
  range = $state.raw<Range>([0, 1])
  /** Whether only part of the time is shown. Rounding may leave a range a hair short of the extent. */
  zoomed = $derived(this.range[0] > this.extent[0] + 0.5 || this.range[1] < this.extent[1] - 0.5)
  cover = $derived(this.trace && coverOf(this.trace))
  /** The waterfall lists only what ran in the chosen time. Null when that is everything. */
  inTime = $derived(this.trace && this.view === 'waterfall' && this.zoomed ? during(this.trace, this.cover!, this.range) : null)
  /** The rows to list, and those with their ancestors. Null when nothing is filtered. */
  match = $derived.by(() => {
    const match = this.#hits ? this.#hits.slice() : null
    if (match) for (const only of [this.scope, this.inTime]) if (only) for (let i = 0; i < match.length; i++) match[i] &= only[i]
    return match
  })
  keep = $derived.by(() => {
    if (this.mode === 'table') return this.match ?? this.scope
    return this.trace && this.match ? withAncestors(this.trace, this.match) : this.inTime
  })
  /** The requests of a trace with DX API calls. Others have one request at a time, so file order tells them apart. */
  requests = $derived(this.trace?.hasDxApi ? requestsOf(this.trace) : null)
  #openRequests = $state.raw({ marks: new Uint8Array(0) })
  /** The requests that the list is grouped by, or null when it is not. What is in focus is part of one request. */
  grouped = $derived(this.display.requests && this.focus < 0 && (this.view === 'table' || this.view === 'tree') ? this.requests : null)
  #events = $derived(this.trace ? visibleRows(this.trace, this.mode, this.#expanded.marks, this.keep, this.focus) : new Int32Array(0))
  /** The rows of the list: events, and when grouped also those that `headOf` makes. */
  rows = $derived(this.grouped ? groupRows(this.grouped, this.#events, this.#openRequests.marks) : this.#events)
  /** Marks the events that the view lists, also those in collapsed rows. */
  listed = $derived(this.trace ? listedEvents(this.trace, this.mode, this.keep, this.scope) : new Uint8Array(0))
  /** What is listed of each request. */
  totals = $derived(this.trace && this.grouped ? requestTotals(this.trace, this.grouped, this.listed) : [])
  /** Marks the rows that the search found, or null without one. */
  #hits = $derived(this.trace && this.#search.plan && hitRows(this.trace, this.#search.plan, this.mode))
  /** The same with begins and ends apart, as in the table. */
  #hitEvents = $derived(this.trace && this.#search.plan && hitRows(this.trace, this.#search.plan, 'table'))
  hitRows = $derived.by(() => {
    const out: number[] = []
    this.#hits?.forEach((hit, i) => hit && (!this.scope || this.scope[i]) && out.push(i))
    return out
  })
  /** Whether the list shows only problems. */
  problems = $derived(picked(this.query, 'is').only.some(isProblem))
  /** What to highlight in the text of events, or null. */
  marker = $derived(highlighter(highlights(this.query)))
  /** What colours the rows. In the waterfall the bars have the colours. */
  colours = $derived(this.view !== 'table' && this.view !== 'tree' ? null : this.display.types ? 'type' : 'pega')
  inside = $derived(this.trace ? problemsInside(this.trace) : new Uint8Array(0))
  reports = $derived(this.trace ? REPORTS.map((r) => ({ ...r, list: r.rows(this.trace!, this.scope) })) : [])
  repeats = $derived(this.trace ? repeatedQueries(this.trace, this.scope) : [])
  problemRows = $derived.by(() => {
    const out: number[] = []
    const t = this.trace
    if (t) for (let i = 0; i < t.count; i++) if ((!this.scope || this.scope[i]) && isRow(t, this.mode, i) && rowFlags(t, this.mode, i) & PROBLEM) out.push(i)
    return out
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
  isHit = (row: number) => this.#hits?.[row] === 1
  isExpanded = (row: number) => this.#expanded.marks[row] === 1
  isOpenRequest = (request: number) => this.#openRequests.marks[request] === 1
  /** The request whose row stands in for an event that is hidden as that request is closed, or -1. */
  closedAround(event: number): number {
    const request = this.grouped && event >= 0 ? this.grouped.of[event] : -1
    return request >= 0 && !this.isOpenRequest(request) ? request : -1
  }
  isContext = (row: number) => this.match !== null && this.match[row] === 0

  /** Indexes files one after the other, and hands over each trace once it is there. */
  open(files: File[], done: (t: Trace) => void) {
    return this.#open(files.map((f) => f.name), async () => files, done) // prettier-ignore
  }
  /** Downloads the sample trace that comes with the site, then opens it like any other file. */
  trySample(done: (t: Trace) => void) {
    const files = async (told: Told, signal: AbortSignal) => {
      told({ downloading: true })
      return [await downloadDemo(SAMPLE, 'trace', signal, (read, size) => told({ read, size }))]
    }
    return this.#open([SAMPLE], files, done)
  }
  async #open(names: string[], files: (told: Told, signal: AbortSignal) => Promise<File[]>, done: (t: Trace) => void) {
    if (!this.trace) this.error = '' // else it is about the open trace
    notices.drop('open')
    try {
      await this.opening.run(names, async (told, signal) => {
        for (const [at, file] of (await files(told, signal)).entries()) {
          told({ at, read: 0, size: file.size, found: 0, downloading: false })
          const client = new WorkerClient<Calls, Progress>(new IndexWorker(), told, signal)
          try {
            done(await client.ask('index', file))
          } finally {
            client.close()
          }
        }
      })
    } catch (e) {
      this.fail(explain(e as Error, FAILURES), 'open')
    }
  }
  /** Says what went wrong: on the start page in its place, and otherwise without taking room from the open trace. */
  fail(text: string, about: string) {
    if (this.trace) notices.failed(text, about)
    else this.error = text
  }

  show(t: Trace) {
    this.clearSearch()
    this.view = FIRST
    this.panel = 'event'
    const marks = new Uint8Array(t.count)
    for (let i = 0; i < t.count; i++) if (t.depth[i] === 0) marks[i] = 1
    this.#expanded = { marks }
    this.focus = -1
    this.showEnd = false
    this.trace = t
    const note = incompleteNote(t)
    this.error = note && `${note} Search for is=incomplete to see where.`
    this.range = this.extent
    // Several requests are closed at first, which shows at a glance what the trace has.
    const requests = this.requests?.list.length ?? 0
    this.#openRequests = { marks: new Uint8Array(requests).fill(requests === 1 ? 1 : 0) }
    this.selected = -1 // no details until someone chooses an event
    this.target = { row: 0 }
  }

  /** Closes the trace, which leads back to the start page. */
  close() {
    this.clearSearch()
    notices.clear()
    this.error = ''
    this.trace = null
    this.selected = this.focus = -1
  }

  setView(view: View) {
    if (this.listing) this.#last = this.view
    if (this.view !== 'overview') this.#before = this.view
    this.view = view
    this.#openMatches()
    this.#keepSelected()
  }
  /** Shows the selected event in a list that has changed. What a search leaves out stays hidden: another view must not end the search. */
  #keepSelected() {
    if (this.selected >= 0 && this.#passes(rowOf(this.trace!, this.mode, this.selected))) this.reveal(this.selected)
  }
  groupByRequest(on: boolean) {
    this.display.requests = on
    this.#openMatches()
    this.#keepSelected()
  }

  /** Opens the overview, or goes back to the view before it. */
  toggleOverview() {
    this.setView(this.view === 'overview' ? this.#before : 'overview')
  }

  /** Leaves the compare view, as there is no comparison any more, and forgets it as the view to go back to. */
  leaveCompare() {
    if (this.view === 'compare') this.setView(FIRST)
    if (this.#before === 'compare') this.#before = FIRST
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

  /** The values to offer in a column's filter: those left by the rest of the query, and those it has picked. The counts are `exact` once all of them are known. */
  valuesOf(col: TextColumn) {
    const { plan } = this.#search
    const rest = plan && leftBy(this.trace!, plan, fieldFor(col), this.mode)
    return { values: valueCounts(this.trace!, this.mode, col, [rest, this.scope, this.inTime], this.picked(col)), exact: !rest?.includes(OPEN) }
  }
  /** Changes with whatever the values and their counts are made of. */
  basis = $derived({ trace: this.trace, mode: this.mode, plan: this.#search.plan, scope: this.scope, inTime: this.inTime })
  /** The first values of a column that hold a text, for the filters at the side. */
  facet(col: TextColumn, find: string, limit: number): Facet {
    const { values, exact } = this.valuesOf(col)
    const named = values.map(({ id, count }) => ({ value: this.trace!.strings[id], count: exact ? count : null }))
    return firstOf(named, find, limit, this.asked(col), matcher)
  }
  /** What the query asks for or excludes in a column, as it is written. */
  asked = (col: TextColumn): Picked => picked(this.query, fieldFor(col))
  toggleFilters() {
    this.layout.showFilters = !this.layout.showFilters
    this.settings.saveLayout()
  }
  isOpen = (col: TextColumn) => this.layout.filters[col] ?? (OPEN_FIRST.includes(col) || this.isAsked(col))
  toggleFilter(col: TextColumn) {
    this.layout.filters[col] = !this.isOpen(col)
    this.settings.saveLayout()
  }
  /** The values of a column that the query picks. */
  picked(col: TextColumn): number[] {
    const { plan } = this.#search
    const passes = plan && pickTest(plan.node, fieldFor(col))
    return passes ? valueCounts(this.trace!, this.mode, col).flatMap(({ id }) => (passes(this.trace!.strings[id]) ? [id] : [])) : []
  }
  /** Whether the query asks something of a column. */
  isAsked(col: TextColumn): boolean {
    return clauses(this.#search.plan?.node ?? null).some((c) => fieldOf(c) === fieldFor(col))
  }
  /** Lists only events with one of these values in a column, or with any for none, and leaves out others. */
  setFilter(col: TextColumn, values: string[], not: string[] = []) {
    // Letter case makes no difference to a query.
    const different = new Map(values.map((v) => [v.toLowerCase(), v]))
    this.#filter(setField(this.query, fieldFor(col), [...different.values()], not))
  }
  /** Lists only events with a value that the details show, or leaves those out. */
  setValue({ field, value }: Asked, not = false) {
    this.#filter(not ? excludeValue(this.query, field, value) : setField(this.query, field, [value]))
  }
  /** Lists the rows that a total in the overview is of. Totals are of tree rows, and of the whole trace or what is in focus, so nothing else may filter them. */
  listTotal(col: TextColumn, value: string) {
    this.setView('tree')
    this.search(setField('', fieldFor(col), [value]))
  }
  /** The filter at the side to bring into view, once its values are counted. */
  revealed = $state.raw<TextColumn | null>(null)
  /** Filters from the head of a column, and shows the same filter at the side. */
  setColumnFilter(col: TextColumn, values: string[], not: string[]) {
    if (this.layout.showFilters) {
      if (!this.isOpen(col)) this.toggleFilter(col)
      this.revealed = col
    }
    this.setFilter(col, values, not)
  }
  toggleProblems() {
    const { only, not } = picked(this.query, 'is')
    this.#filter(setField(this.query, 'is', this.problems ? only.filter((v) => !isProblem(v)) : ['problem'], not))
  }
  #filter(query: string) {
    if (!this.listing) this.setView(this.#last) // where the filter shows
    this.search(query)
  }
  /** Whether the search leaves a row in the list, for itself or, in the tree, for something in it. */
  #passes(row: number): boolean {
    const hits = this.#hits
    return !hits || (this.mode === 'tree' ? withAncestors(this.trace!, hits) : hits)[row] === 1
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
    if (this.grouped) {
      const { marks } = this.#openRequests
      for (let i = 0; i < t.count; i++) if (keep[i]) marks[this.grouped.of[i]] = 1
      this.#openRequests = { marks }
    }
    const row = keep[this.selected] ? this.selected : this.rows[0]
    if (row !== undefined) this.target = { row }
  }

  toggle(row: number, open = !this.isExpanded(row)) {
    this.#expanded.marks[row] = open ? 1 : 0
    this.#expanded = { marks: this.#expanded.marks }
  }
  toggleRequest(request: number, open = !this.isOpenRequest(request)) {
    this.#openRequests.marks[request] = open ? 1 : 0
    this.#openRequests = { marks: this.#openRequests.marks }
  }
  expandAll(open: boolean) {
    if (this.grouped) this.#openRequests = { marks: new Uint8Array(this.grouped.list.length).fill(open ? 1 : 0) }
    if (this.mode === 'table') {
      this.target = { row: this.selected }
      return
    }
    this.#expanded = { marks: new Uint8Array(this.trace!.count).fill(open ? 1 : 0) }
    if (this.focus >= 0) this.#expanded.marks[this.focus] = 1
    if (this.selected >= 0) {
      let row = rowOf(this.trace!, 'tree', this.selected)
      if (!open) while (row !== this.focus && this.trace!.parent[row] >= 0) row = this.trace!.parent[row]
      this.selected = row
      this.target = { row }
    }
  }

  /** Selects an event wherever it is hidden: opens parents, and drops the focus or the search that leaves it out. */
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
    if (!this.#passes(row)) this.clearSearch()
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
    const closed = this.closedAround(row)
    if (closed >= 0) this.toggleRequest(closed, true)
    this.selected = row
    this.target = { row }
  }

  /** Selects exactly this event, which in the tree may be the end of a pair. */
  goTo(event: number) {
    this.showEnd = rowOf(this.trace!, 'tree', event) !== event
    this.reveal(event)
  }

  /** Lists what a query asks for, and selects a match. */
  async search(query: string) {
    const t = this.trace
    if (!t) return
    const listed = this.#search.plan !== null
    query = query.trim()
    try {
      if (await this.#search.run(t, query)) this.#found()
      else if (!query && listed && this.selected >= 0) this.reveal(this.selected) // among all events again
    } catch (e) {
      this.error = explain(e as Error, FAILURES)
    }
  }
  /** The search is complete. */
  #found() {
    this.#openMatches()
    if (!this.isHit(this.selected)) {
      // One in the time that the waterfall shows, if there is any.
      const listed = this.hitRows.filter((row) => this.match![row])
      this.#next(listed.length > 0 ? listed : this.hitRows, 1)
    }
    this.#showHit()
  }
  clearSearch() {
    this.#search.clear()
  }
  nextHit(step: 1 | -1) {
    this.#next(this.hitRows, step)
    this.#showHit()
  }
  /** Shows the details of the event that was found, when that is only one of a begin and its end. */
  #showHit() {
    const t = this.trace
    if (!t || !this.#hitEvents || !this.hasParts(t, this.selected)) return
    const [begin, end] = [this.#hitEvents[this.selected], this.#hitEvents[t.partner[this.selected]]]
    if (begin !== end) this.showEnd = end === 1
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
}

export const app = new AppState()
