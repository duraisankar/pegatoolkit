// Times opening and searching logs: node scripts/bench-logs.ts <file.zip|file.log ...>
import { openAsBlob } from 'node:fs'
import { Engine } from '#tools/logs/core/engine.ts'
import type { FieldId } from '#tools/logs/core/fields.ts'
import { openLogs } from '#tools/logs/core/open.ts'

const paths = process.argv.slice(2)
if (paths.length === 0) throw new Error('usage: bench-log.ts <file> ...')
const files = await Promise.all(paths.map(async (name) => ({ name, blob: await openAsBlob(name) })))
const time = async <T>(label: string, run: () => T | Promise<T>, note: (v: T) => string = () => '') => {
  const t0 = performance.now()
  const v = await run()
  console.log(`${(performance.now() - t0).toFixed(0).padStart(6)} ms  ${label} ${note(v)}`)
  return v
}

const { log } = await time('open', () => openLogs(files))
const mb = log.files.reduce((n, f) => n + f.size, 0) / 1e6
console.log(`           ${mb.toFixed(0)} MB, ${log.count.toLocaleString('en')} entries, ${log.lines.toLocaleString('en')} lines, ${log.messages.count.toLocaleString('en')} messages, ${log.bodies.count.toLocaleString('en')} stack traces`)
const engine = new Engine(log)
await time('prepare for text search', () => {
  while (engine.prepare());
})
const facets = (['level', 'node', 'exception', 'app', 'logger'] as FieldId[]).map((field) => ({ field, find: '', limit: 8 }))
const ask = (query: string) => time(query || '(everything)', () => engine.search({ query, range: null, facets, bars: 160 }), (r) => `(${r.count.toLocaleString('en')} found)`)
for (const q of ['', 'level=ERROR', 'level=ERROR node=*web*', 'level IN (ERROR, WARN) node=*web*', 'timeout', 'connection refused', 'level=ERROR refused', '/took \\d{4} ms/', 'NOT level=DEBUG user=*', 'level=ERROR | stats count by logger, node', '| rex "took (?<ms>\\d+) ms" | timechart max(ms)']) await ask(q)
await ask('')
await time('groups of errors', () => engine.groups(true, 100), (g) => `(${g.total.toLocaleString('en')} groups)`)
await time('groups again', () => engine.groups(false, 100))
console.log(`           ${(process.memoryUsage.rss() / 1e6).toFixed(0)} MB of memory in use`)
