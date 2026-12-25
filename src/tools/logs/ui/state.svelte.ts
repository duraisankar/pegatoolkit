import { type ColumnChoices, columnChoices, inOrder, isShown } from '#shared/core/columns.ts'
import { downloadDemo } from '#shared/core/demo.ts'
import { explain } from '#shared/core/failure.ts'
import { highlighter } from '#shared/core/query.ts'
import { each, flag, group, isFlag, one, size } from '#shared/core/settings.ts'
import { Dropped, WorkerClient } from '#shared/core/worker.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import type { Facet, Range, Result, Row } from '../core/engine.ts'
import { FIELD, FIELDS, type Field, type FieldId } from '../core/fields.ts'
import { highlights, picked, quote, setField, splitPipe } from '../core/query.ts'
import { isZone, toShown, type Zones } from '../core/zone.ts'
import type { Calls, LogInfo, Progress } from '../workers/log.worker.ts'
import LogWorker from '../workers/log.worker.ts?worker'
import { COLUMNS } from './columns.ts'

const DEMO = 'demo-logs.zip'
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
type LogClient = WorkerClient<Calls, Progress>

class LogState {
  info = $state.raw<LogInfo | null>(null)
  /** What was opened: the zip, or the files. */
  name = $state('')
  loading = $state.raw<{ names: string[]; read: number; size: number; events: number; downloading?: boolean } | null>(null)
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
    group({ facets: each(isFlag), showFacets: flag(true), panel: size(520) }),
  )
  display = this.settings.display
  layout = this.settings.layout
  columns = $derived(inOrder(COLUMNS, this.display.columns.order).filter((c) => isShown(this.display.columns, c)))
  /** What to ask for with each row. Its message always comes along. */
  #fields = $derived(this.columns.map((c) => c.id).filter((id) => id !== 'message'))
  facetFields = FIELDS.filter((f: Field) => f.facet)
  facets = $derived(new Map<FieldId, Facet>(this.result?.facets.map((f) => [f.field, f])))
  /** The time that the histogram covers. */
  window: Range = $derived(this.range ?? this.info?.extent ?? [0, 1])

  /** The query without its commands. */
  searchPart = $derived.by(() => {
    try {
      return splitPipe(this.query)[0].trim()
    } catch {
      return ''
    }
  })

  /** What to highlight in the text of entries, or null. */
  marker = $derived(highlighter(highlights(this.query)))

  client: LogClient | null = null
  #opening: LogClient | null = null
  #download: AbortController | null = null
  #asked = new Set<number>()

  async open(files: File[]) {
    this.cancelLoad()
    this.error = ''
    const names = files.map((f) => f.name)
    // Unzipped logs are about 15 times as large as their zip, but only the zip's size is known.
    const size = files.every((f) => !/\.(zip|gz)$/i.test(f.name)) ? files.reduce((n, f) => n + f.size, 0) : 0
    this.loading = { names, read: 0, size, events: 0 }
    const client = (this.#opening = new WorkerClient<Calls, Progress>(new LogWorker(), (p) => (this.loading = { names, size, read: p.read, events: p.entries })))
    try {
      const info = await client.ask('open', files.map((f) => ({ name: f.name, blob: f }))) // prettier-ignore
      this.close()
      this.client = client
      this.info = info
      this.name = names.length > 1 ? `${names.length} files` : names[0]
      await this.search()
    } catch (e) {
      client.close()
      if (this.#opening === client) this.error = explain(e as Error, FAILURES)
    } finally {
      if (this.#opening === client) {
        this.#opening = null
        this.loading = null
      }
    }
  }
  /** Downloads the demo log that comes with the site, then opens it like any other file. */
  async openDemo() {
    this.cancelLoad()
    this.error = ''
    const { signal } = (this.#download = new AbortController())
    const progress = (read: number, size: number) => (this.loading = { names: [DEMO], read, size, events: 0, downloading: true })
    progress(0, 0)
    let file: File
    try {
      file = await downloadDemo(DEMO, signal, progress)
    } catch {
      if (signal.aborted) return // cancelled, or another file was opened
      this.cancelLoad()
      this.error = 'The demo log could not be downloaded. Check your connection and try again.'
      return
    }
    if (!signal.aborted) await this.open([file])
  }
  cancelLoad() {
    this.#download?.abort()
    this.#download = null
    this.#opening?.close()
    this.#opening = null
    this.loading = null
  }
  close() {
    this.client?.close()
    this.client = null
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
    const { client } = this
    if (!client) return
    const late = setTimeout(() => (this.busy = true), 200)
    const query = this.query
    const range = this.range
    try {
      const result = await client.ask('search', {
        query,
        range: range && [...range],
        facets: this.layout.showFacets ? this.facetFields.filter((f) => this.isOpen(f.id)).map((f) => ({ field: f.id, find: this.finds[f.id] ?? '', limit: this.limits[f.id] ?? FACET_PAGE })) : [],
        bars: BARS,
        ahead: toShown(this.window[0], this.display.zones) - this.window[0],
      })
      const near = this.selected >= 0 ? await client.ask('placeOf', this.selected) : 0
      const start = Math.max(0, (this.display.newestFirst && this.selected < 0 ? result.count - 1 : near) - PAGE / 2)
      const rows = await client.ask('rows', places(start, start + PAGE), this.#fields, !this.display.fitMessages)
      if (this.client !== client || this.query !== query || this.range !== range) return
      const hadTable = this.result?.table
      this.queryError = ''
      this.#asked.clear()
      this.rows = new Map(rows.map((r, i) => [start + i, r]))
      this.result = result
      this.place = this.rows.get(near)?.row === this.selected ? near : -1
      this.version++
      if (!stay) this.target = { place: this.place >= 0 ? this.place : this.display.newestFirst ? result.count - 1 : 0 }
      if (result.table) {
        if (this.view === 'list' || this.view === 'groups') this.view = 'table'
      } else if (hadTable && this.view === 'table') this.view = 'list'
    } catch (e) {
      if (e instanceof Dropped || this.client !== client) return
      if ((e as Error).name === 'QueryError') this.queryError = (e as Error).message
      else this.error = explain(e as Error, FAILURES)
    } finally {
      clearTimeout(late)
      this.busy = false
    }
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

  exclude(f: FieldId, value: string) {
    const { only, not } = picked(this.query, f)
    return this.pick(f, only.filter((v) => v !== value), not.includes(value) ? not : [...not, value]) // prettier-ignore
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
    await this.need(place, place + 1)
    this.select(place)
    this.target = { place }
  }
  /** Selects the next or previous error in the result. */
  async nextError(step: 1 | -1) {
    if (this.display.newestFirst) step = step === 1 ? -1 : 1
    const from = this.place >= 0 ? this.place : step === 1 ? -1 : (this.result?.count ?? 0)
    const place = await this.client!.ask('nextError', from, step)
    if (place >= 0) {
      this.view = 'list'
      await this.selectPlace(place)
    }
  }

  // Going somewhere, with a way back.

  #remember() {
    this.#back = [...this.#back.slice(-19), { query: this.query, range: this.range, selected: this.selected, view: this.view }]
  }
  back() {
    const last = this.#back[this.#back.length - 1]
    if (!last) return
    this.#back = this.#back.slice(0, -1)
    ;({ query: this.query, range: this.range, selected: this.selected, view: this.view } = last)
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
    return this.follow('file', file)
  }
  /** Shows the entries of a group, or what a line of a table stands for. */
  drill(query: string, range = this.range) {
    this.#remember()
    this.range = range
    this.view = 'list'
    return this.setQuery(query)
  }
}

const places = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i)

export const logs = new LogState()
