import { report, serve } from '#shared/core/worker.ts'
import { Engine, type Range, type Request } from '../core/engine.ts'
import { toCsv, toLogs } from '../core/export.ts'
import type { FieldId } from '../core/fields.ts'
import { nodeHealth } from '../core/health.ts'
import type { LogFile } from '../core/log.ts'
import { type Input, openLogs, type Skipped } from '../core/open.ts'
import type { Zones } from '../core/zone.ts'
import { Readers } from './readers.ts'

/** What the page knows about the open logs. The entries themselves stay here. */
export interface LogInfo {
  count: number
  lines: number
  size: number
  files: LogFile[]
  skipped: Skipped[]
  extent: Range
}

export interface Progress {
  read: number
  entries: number
}

let engine: Engine

/** What the page can ask for. */
const calls = {
  async open(files: Input[]): Promise<LogInfo> {
    let last = 0
    const readers = new Readers()
    const { log, skipped } = await openLogs(files, (read, entries) => {
      const now = performance.now()
      if (now - last < 50) return
      last = now
      report({ read, entries } satisfies Progress)
    }, readers.for).finally(() => readers.close()) // prettier-ignore
    engine = new Engine(log)
    setTimeout(prepare, 300) // after the first list is shown
    return {
      count: log.count,
      lines: log.lines,
      size: log.files.reduce((n, f) => n + f.size, 0),
      files: log.files,
      skipped,
      extent: [log.time[0], log.time[log.count - 1]],
    }
  },
  search: (request: Request) => engine.search(request),
  rows: (places: number[], fields: FieldId[]) => engine.rows(places, fields),
  details: (row: number) => engine.details(row),
  placeOf: (row: number) => engine.placeOf(row),
  nextError: (place: number, step: 1 | -1) => engine.nextError(place, step),
  /** Values of a field in all entries, for suggestions. */
  values: (field: FieldId, find: string, limit: number) => engine.facet(field, everything(), find, limit),
  groups: (errorsOnly: boolean, limit: number) => engine.groups(errorsOnly, limit),
  health: () => nodeHealth(engine.log),
  csv: (zones: Zones) => toCsv(engine.log, engine.matched, zones),
  logs: () => toLogs(engine.log, engine.matched),
}
export type Calls = typeof calls

let all: Uint32Array | undefined
const everything = () => (all ??= Uint32Array.from({ length: engine.log.count }, (_, i) => i))

/** Gets ready for text searches, a little at a time so that questions still get an answer at once. */
function prepare() {
  if (engine.prepare()) setTimeout(prepare)
}

serve(calls, 'search')
