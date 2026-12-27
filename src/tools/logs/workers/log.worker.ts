import { report, serve } from '#shared/core/worker.ts'
import { Engine, type Range, type Request, type Result, type Row } from '../core/engine.ts'
import { toLogs, toText } from '../core/export.ts'
import type { FieldId } from '../core/fields.ts'
import { BLANK, type LogFile } from '../core/log.ts'
import type { Shared } from '../core/overlap.ts'
import { type Input, openLogs, type Skipped, type Source } from '../core/open.ts'
import { readersFor } from './readers.ts'

/** What the page knows about the open logs. The entries themselves stay here. */
export interface LogInfo {
  count: number
  lines: number
  size: number
  files: LogFile[]
  skipped: Skipped[]
  /** Files that had some of the same entries. */
  shared: Shared[]
  extent: Range
  /** The different levels, as written. */
  levels: string[]
  /** The different kinds of logs, such as PegaRULES-ALERT. */
  logs: string[]
  /** The fields worth a filter, as these logs have several values for them. */
  filters: FieldId[]
}

export interface Progress {
  read: number
  found: number
}

/** The rows to show with a search: around an entry, or without one the first or last. */
export interface Page {
  /** The entry, or -1. */
  around: number
  fromEnd: boolean
  size: number
  fields: FieldId[]
  full: boolean
}

let engine: Engine
let logSources: Source[]

/** What the page can ask for. */
const calls = {
  async open(files: Input[]): Promise<LogInfo> {
    let last = 0
    const { log, sources, skipped, shared } = await openLogs(files, {
      readersFor,
      onProgress(read, found) {
        const now = performance.now()
        if (now - last < 50) return
        last = now
        report({ read, found } satisfies Progress)
      },
    })
    logSources = sources
    engine = new Engine(log)
    return {
      count: log.count,
      lines: log.lines,
      size: log.files.reduce((n, f) => n + f.size, 0),
      files: log.files,
      skipped,
      shared,
      extent: [log.time[0], log.time[log.count - 1]],
      levels: engine.levels(),
      logs: log.columns.log.strings.slice(BLANK + 1),
      filters: await engine.choosable(),
    }
  },
  /** One answer with all that the page needs, so that it never shows the rows of one search with the counts of another. */
  async search(request: Request, { around, fromEnd, size, fields, full }: Page): Promise<{ result: Result; first: number; rows: Row[] }> {
    const result = await engine.search(request)
    const at = around >= 0 ? engine.placeOf(around) : fromEnd ? result.count - 1 : 0
    const first = Math.max(0, at - size / 2)
    return { result, first, rows: await engine.rows(Array.from({ length: size }, (_, i) => first + i), fields, full) } // prettier-ignore
  },
  rows: (places: number[], fields: FieldId[], full: boolean) => engine.rows(places, fields, full),
  details: (row: number) => engine.details(row),
  nextError: (place: number, step: 1 | -1) => engine.nextError(place, step),
  /** Values of a field in all entries, for suggestions. */
  values: (field: FieldId, find: string, limit: number) => engine.facet(field, null, find, limit),
  choices: (query: string, range: Range | null, field: FieldId, find: string, limit: number) => engine.choices(query, range, field, find, limit),
  groups: (errorsOnly: boolean, limit: number) => engine.groups(errorsOnly, limit),
  logs: () => toLogs(engine.log, logSources, engine.matched),
  text: () => toText(engine.log, logSources, engine.matched),
}
export type Calls = typeof calls

serve(calls, 'search')
