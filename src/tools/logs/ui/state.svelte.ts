import { type ColumnChoices, columnChoices, inOrder, isShown } from '#shared/core/columns.ts'
import { downloadDemo } from '#shared/core/demo.ts'
import { allPicked, excluded, toggledAll } from '#shared/core/facets.ts'
import { explain } from '#shared/core/failure.ts'
import { highlighter } from '#shared/core/query.ts'
import { each, flag, group, isFlag, one, size } from '#shared/core/settings.ts'
import { Dropped, WorkerClient } from '#shared/core/worker.ts'
import { copy } from '#shared/ui/copy.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { Opening, type Told } from '#shared/ui/opening.svelte.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import type { Facet, Range, Result, Row } from '../core/engine.ts'
import { FIELD, FIELDS, type Field, type FieldId, type Kind, kindOf } from '../core/fields.ts'
import { entriesOf } from '../core/behind.ts'
import { addText, highlights, matcher, picked, quote, setField, splitPipe } from '../core/query.ts'
import { isZone, toShown, type Zones } from '../core/zone.ts'
import type { Calls, LogInfo, Progress } from '../workers/log.worker.ts'
import LogWorker from '../workers/log.worker.ts?worker'
import { columnsFor } from './columns.ts'

const SAMPLE = 'demo-logs.zip'
interface Display {
  /** Their widths have the time too, as `time`. */
  columns: ColumnChoices
  newestFirst: boolean
  /** Whether messages are cut to the room there is, or shown in full. */
  fitMessages: boolean
  zones: Zones
}
interface Layout {
  /** Facets that are open, where that differs from the start. */
  facets: Record<string, boolean>
  showFacets: boolean
  /** Width of the details. */
  panel: number
}

export type View = 'list' | 'table' | 'groups'
/** Everything that decides what is shown, to go back to. */
interface Place {
  query: string
  range: Range | null
  selected: number
  view: View
}
const FACET_PAGE = 8
const BARS = 160
/** Rows asked for at once. */
const PAGE = 100

const FAILURES = {
  moved: 'A file moved or changed on disk. Open it again.',
  full: 'The browser ran out of memory for these logs. Close other tabs or open fewer files, then try again.',
  what: 'The logs',
}
const levelMatcher = (wanted: string[]) => matcher('level', wanted)
type LogClient = WorkerClient<Calls, Progress>

class LogState {
  info = $state.raw<LogInfo | null>(null)
  /** What is open: the zip, or the files. */
  name = $state('')
  opening = new Opening()
  error = $state('')

  /** The query that was run last. The query bar has its own text until Enter. */
  query = $state('')
  range = $state.raw<Range | null>(null)
  /** Why the query can't be run. The last results stay. */
  queryError = $state('')
  result = $state.raw<Result | null>(null)
  /** Changes with each result, for what follows from it. */
  version = $state(0)
  /** Whether a search takes long enough to say so. */
  busy = $state(false)
  view = $state<View>('list')

  /** Rows by their place in the result. */
  rows = $state.raw(new Map<number, Row>())
  /** The selected entry, or -1, and its place in the result, or -1 when it is not in it. */
  selected = $state(-1)
  place = $state(-1)
  /** Set to ask the list to bring a place into view. */
  target = $state.raw<{ place: number } | null>(null)
  #back = $state.raw<Place[]>([])
  canGoBack = $derived(this.#back.length > 0)

  finds = $state<Partial<Record<FieldId, string>>>({})
  limits = $state<Partial<Record<FieldId, number>>>({})
  settings = new Settings<Display, Layout>(
    'log-viewer',
    group({ columns: columnChoices, newestFirst: flag(false), fitMessages: flag(true), zones: group<Zones>({ shown: one('', isZone), written: one('UTC', isZone) }) }),
    group({ facets: each(isFlag), showFacets: flag(false), panel: size(520) }),
  )
  display = this.settings.display
  layout = this.settings.layout
  /** All columns there are, shown or not. */
  allColumns = $derived(columnsFor((this.info?.logs.length ?? 0) > 1))
  columns = $derived(inOrder(this.allColumns, this.display.columns.order).filter((c) => isShown(this.display.columns, c)))
  /** What to ask for with each row. Its message always comes along. */
  #fields = $derived(this.columns.map((c) => c.id).filter((id) => id !== 'message'))
  facets = $derived(new Map<FieldId, Facet>(this.result?.facets.map((f) => [f.field, f])))
  /** The time that the histogram covers. */
  window: Range = $derived(this.range ?? this.info?.extent ?? [0, 1])

  /** The commands of the query, or null without any. */
  #commands = $derived(commandsOf(this.query))
  /** The commands that `view` was chosen for. */
  #settled: string | null = null

  /** What to highlight in the text of entries, or null. */
  marker = $derived(highlighter(highlights(this.query)))

  client: LogClient | null = null
  #asked = new Set<number>()
  /** Counts the searches, to know the newest. */
  #turn = 0

  open(files: File[]) {
    return this.#open(files.map((f) => f.name), async () => files) // prettier-ignore
  }
  /** Downloads the sample log that comes with the site, then opens it like any other file. */
  trySample() {
    return this.#open([SAMPLE], async (told, signal) => {
      told({ downloading: true })
      return [await downloadDemo(SAMPLE, 'log', signal, (read, size) => told({ read, size }))]
    })
  }
  async #open(names: string[], get: (told: Told, signal: AbortSignal) => Promise<File[]>) {
    if (!this.info) this.error = '' // else it is about the search in the open logs
    notices.drop('open')
    try {
      const opened = await this.opening.run(names, async (told, signal) => {
        const files = await get(told, signal)
        // Unzipped logs are about 15 times as large as their zip, but only the zip's size is known.
        const size = files.every((f) => !/\.(zip|gz)$/i.test(f.name)) ? files.reduce((n, f) => n + f.size, 0) : 0
        told({ read: 0, size, downloading: false })
        const client: LogClient = new WorkerClient(new LogWorker(), told, signal)
        try {
          return { client, info: await client.ask('open', files.map((f) => ({ name: f.name, blob: f }))) } // prettier-ignore
        } catch (e) {
          client.close()
          throw e
        }
      })
      if (!opened) return
      this.close()
      this.client = opened.client
      this.info = opened.info
      this.name = names.length > 1 ? `${names.length} files` : names[0]
    } catch (e) {
      const why = explain(e as Error, FAILURES)
      if (this.info) notices.failed(why, 'open')
      else this.error = why
      return
    }
    await this.search()
  }
  close() {
    this.client?.close()
    this.client = null
    notices.clear()
    this.#turn++
    this.busy = false
    this.#settled = null
    this.info = this.result = null
    this.error = this.query = this.queryError = ''
    this.range = null
    this.view = 'list'
    this.rows = new Map()
    this.selected = this.place = -1
    this.#back = []
    this.finds = {}
    this.limits = {}
  }

  // Searching.

  isOpen = (f: FieldId) => this.layout.facets[f] ?? (FIELD[f].facet === 'open' || this.isPicked(f))
  isPicked = (f: FieldId) => {
    const p = picked(this.query, f)
    return p.only.length + p.not.length > 0
  }

  /** Runs the query, and keeps the selected entry in view when it is still there. With `stay` the list is not scrolled. */
  async search(stay = false) {
    const { client, range, selected } = this
    if (!client) return
    const turn = ++this.#turn
    const late = setTimeout(() => turn === this.#turn && (this.busy = true), 200)
    const { newestFirst, fitMessages, zones } = this.display
    try {
      const request = {
        query: this.query,
        range: range && ([...range] as const),
        facets: this.layout.showFacets ? this.facetFields.filter((f) => this.isOpen(f.id)).map((f) => ({ field: f.id, find: this.finds[f.id] ?? '', limit: this.limits[f.id] ?? FACET_PAGE })) : [],
        bars: BARS,
        ahead: toShown(this.window[0], zones) - this.window[0],
      }
      // Shown even when a newer search is under way: the worker answers from what it found last, and so must the page.
      const { result, first, rows } = await client.ask('search', request, { around: selected, fromEnd: newestFirst, size: PAGE, fields: this.#fields, full: !fitMessages })
      this.queryError = ''
      this.#asked.clear()
      this.rows = new Map(rows.map((r, i) => [first + i, r]))
      this.result = result
      const at = rows.findIndex((r) => r.row === this.selected)
      this.place = at < 0 ? -1 : first + at
      this.version++
      if (!stay) this.target = { place: this.place >= 0 ? this.place : newestFirst ? result.count - 1 : 0 }
      if (turn === this.#turn) this.#settleView(result)
    } catch (e) {
      if (e instanceof Dropped || turn !== this.#turn) return
      if ((e as Error).name === 'QueryError') this.queryError = (e as Error).message
      else this.error = explain(e as Error, FAILURES)
    } finally {
      clearTimeout(late)
      if (turn === this.#turn) this.busy = false
    }
  }
  /** Goes to the table that new commands make. While they stay the same, so does the view that was chosen. */
  #settleView({ table }: Result) {
    if (!table && this.view === 'table') this.view = 'list'
    else if (table && this.#commands !== this.#settled) this.view = 'table'
    this.#settled = this.#commands
  }

  setQuery(query: string) {
    this.query = query.trim()
    this.queryError = ''
    return this.search()
  }
  /** Shows a stretch of time, or all of it. */
  setRange(range: Range | null) {
    const [from, to] = this.info!.extent
    if (range) {
      range = [Math.max(from, Math.min(range[0], to)), Math.min(to, Math.max(range[1], from))]
      if (range[1] - range[0] < 1) range = [range[0], range[0] + 1]
      if (range[0] <= from && range[1] >= to) range = null
    }
    this.range = range
    return this.search()
  }
  /** Moves the shown time by a share of its length, or zooms it around its middle. */
  shift(by: number, zoom = 1) {
    const [from, to] = this.window
    const [half, middle] = [((to - from) / 2) * zoom, (from + to) / 2 + by * (to - from)]
    return this.setRange([middle - half, middle + half])
  }

  /** Changes how times are shown. The search runs again as bars then start at other times. */
  setZones(zones: Zones) {
    this.display.zones = zones
    return this.search(true)
  }

  /** Asks for the rows at some places that are not here yet. */
  async need(first: number, last: number) {
    const { client, version } = this
    const from = Math.floor(first / PAGE) * PAGE
    const missing: number[] = []
    for (let p = from; p < Math.min(this.result?.count ?? 0, Math.ceil(last / PAGE) * PAGE); p++) if (!this.rows.has(p) && !this.#asked.has(p)) missing.push(p)
    if (!client || missing.length === 0) return
    for (const p of missing) this.#asked.add(p)
    const rows = await client.ask('rows', missing, this.#fields, !this.display.fitMessages)
    if (this.client !== client || this.version !== version) return
    // Keep what is around, so memory stays small however far one scrolls.
    const next = new Map(this.rows.size > 3000 ? [...this.rows].filter(([p]) => Math.abs(p - first) < 1000) : this.rows)
    if (this.rows.size > 3000) this.#asked = new Set(next.keys())
    rows.forEach((r, i) => next.set(missing[i], r))
    this.rows = next
  }
  /** Columns changed, or how much of a message they show, so all rows have to be asked for again. */
  reloadRows() {
    this.#asked.clear()
    this.version++
    this.rows = new Map()
  }

  // Facets.

  toggleFacets() {
    this.layout.showFacets = !this.layout.showFacets
    this.settings.saveLayout()
    if (this.layout.showFacets) this.search()
  }
  toggleFacet(f: FieldId) {
    this.layout.facets[f] = !this.isOpen(f)
    this.settings.saveLayout()
    if (this.layout.facets[f]) this.search()
  }
  pick(f: FieldId, only: string[], not: string[] = []) {
    if (!this.isOpen(f)) this.layout.facets[f] = true
    return this.setQuery(setField(this.query, f, only, not))
  }
  /** The filter at the side to bring into view. */
  revealed = $state.raw<FieldId | null>(null)
  /** Picks from the head of a column, and shows the same filter at the side. */
  async pickInColumn(f: FieldId, only: string[], not: string[]) {
    await this.pick(f, only, not)
    if (this.layout.showFacets) this.revealed = f
  }

  /** The values to offer in the filter of a column. */
  async choices(f: FieldId, find: string, limit: number): Promise<Omit<Facet, 'field'>> {
    try {
      // Picking a value replaces a query that can't be run.
      return await this.client!.ask('choices', this.queryError ? '' : this.query, this.range && [...this.range], f, find, limit)
    } catch (e) {
      notices.failed(explain(e as Error, FAILURES), 'choices')
      return { values: [], total: 0 }
    }
  }

  exclude(f: FieldId, value: string) {
    const { only, not } = excluded(picked(this.query, f), value)
    return this.pick(f, only, not)
  }

  /** Searches for a text as well, or leaves out the entries that have it. */
  addText(text: string, not = false) {
    return this.setQuery(addText(this.query, text, not))
  }

  /** The filters to show. One that the query uses stays, so that it can be cleared. */
  facetFields = $derived(FIELDS.filter((f: Field) => f.facet && (this.info?.filters.includes(f.id as FieldId) || this.isPicked(f.id as FieldId))))

  /** The levels of the log that are drawn as one kind, such as ERROR and FATAL. */
  levelsOf = (kind: Kind) => this.info?.levels.filter((l) => kindOf(l) === kind) ?? []
  isKindPicked = (kind: Kind) => allPicked(this.levelsOf(kind), picked(this.query, 'level'), levelMatcher)
  toggleKind(kind: Kind) {
    const { only, not } = toggledAll(picked(this.query, 'level'), this.levelsOf(kind), levelMatcher)
    return this.pick('level', only, not)
  }

  // Selecting.

  select(place: number) {
    const row = this.rows.get(place)
    if (!row) return
    this.selected = row.row
    this.place = place
  }
  async selectPlace(place: number) {
    const count = this.result?.count ?? 0
    if (count === 0) return
    place = Math.max(0, Math.min(count - 1, place))
    const { version } = this
    await this.need(place, place + 1)
    if (this.version !== version) return // another entry has this place now
    this.select(place)
    this.target = { place }
  }
  /** Selects the next or previous error in the result. */
  async nextError(step: 1 | -1) {
    if (this.display.newestFirst) step = step === 1 ? -1 : 1
    const from = this.place >= 0 ? this.place : step === 1 ? -1 : (this.result?.count ?? 0)
    const { version } = this
    const place = await this.client!.ask('nextError', from, step)
    if (place >= 0 && this.version === version) {
      this.view = 'list'
      await this.selectPlace(place)
    }
  }

  /** Does something that asks the worker first, and says so when that fails. */
  async doing(job: () => Promise<unknown>) {
    notices.drop('action')
    try {
      await job()
    } catch (e) {
      notices.failed(explain(e as Error, FAILURES), 'action')
    }
  }
  /** Copies text, which may still have to be looked up. `what` completes "Copied …". */
  copy = (what: string, make: () => string | Promise<string>) => copy(what, make, FAILURES)

  // Going somewhere, with a way back.

  #remember() {
    this.#back = [...this.#back.slice(-19), { query: this.query, range: this.range, selected: this.selected, view: this.view }]
  }
  back() {
    const last = this.#back[this.#back.length - 1]
    if (!last) return
    this.#back = this.#back.slice(0, -1)
    ;({ query: this.query, range: this.range, selected: this.selected, view: this.view } = last)
    this.#settled = this.#commands
    return this.search()
  }
  /** Shows everything with one value, such as all that a requestor did, around the selected entry. */
  follow(f: FieldId, value: string) {
    this.#remember()
    this.range = null
    this.view = 'list'
    return this.setQuery(`${f}=${quote(value)}`)
  }
  /** Shows what a file has before and after an entry. */
  surroundings(row: number, file: string) {
    this.selected = row
    this.#remember()
    this.range = null
    this.view = 'list'
    // Entries that several files had are listed with one of them, so without the others there would be a gap.
    const files = new Set([file])
    for (const f of files) for (const { kept, other, unsure } of this.info!.shared) if (!unsure && (f === kept || f === other)) files.add(kept).add(other)
    return this.setQuery(setField('', 'file', [...files]))
  }
  /** Shows what all nodes logged shortly before and after an entry. */
  nearby(row: number, time: number, by: number) {
    this.selected = row
    this.#remember()
    this.query = ''
    this.view = 'list'
    return this.setRange([time - by, time + by])
  }
  /** Counts the entries that the search finds for each value of a field. */
  countBy(f: FieldId) {
    this.#remember()
    this.view = 'table'
    let entries = ''
    try {
      entries = entriesOf(this.query)
    } catch {
      // A query that can't be run finds nothing to count, so all entries are.
    }
    return this.setQuery(`${entries} | stats count by ${f} | sort -count`)
  }
  /** Shows the entries of a group, or what a line of a table stands for. */
  drill(query: string, range = this.range) {
    this.#remember()
    this.range = range
    this.view = 'list'
    return this.setQuery(query)
  }
}

function commandsOf(query: string): string | null {
  try {
    return splitPipe(query)[1]?.trim() ?? null
  } catch {
    return null
  }
}

export const logs = new LogState()
