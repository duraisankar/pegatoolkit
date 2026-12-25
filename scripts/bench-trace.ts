// Times opening and searching traces: node scripts/bench-trace.ts <trace.zip|trace.xml ...>
import { openAsBlob } from 'node:fs'
import { indexTrace } from '#tools/trace/core/source.ts'
import { addFound, hitRows, inputOf, planSearch, searchEvents } from '#tools/trace/core/search.ts'
import { Flag } from '#tools/trace/core/trace.ts'

for (const path of process.argv.slice(2)) {
  const blob = await openAsBlob(path)
  const t0 = performance.now()
  const t = await indexTrace(blob, path)
  const s = (performance.now() - t0) / 1000
  const mb = t.store.size / 1e6
  const flagged = (f: number) => t.flags.reduce((n, x) => n + (x & f ? 1 : 0), 0)
  console.log(`${mb.toFixed(0)}MB in ${s.toFixed(2)}s (${(mb / s).toFixed(0)}MB/s)`, {
    events: t.count,
    strings: t.strings.length,
    maxDepth: t.depth.reduce((a, b) => Math.max(a, b), 0),
    pairs: t.partner.reduce((n, p) => n + (p >= 0 ? 1 : 0), 0) / 2,
    unmatched: flagged(Flag.unmatched),
    corrupt: flagged(Flag.corrupt),
    fail: flagged(Flag.fail),
    exception: flagged(Flag.exception),
    warn: flagged(Flag.warn),
    messages: flagged(Flag.messages),
    dxApi: t.hasDxApi,
  })
  // One worker here; the site has up to four.
  for (const q of ['type=Step own>0.01', 'type="DB Query" pxObjClass=Demo-Work', 'param.OrderID=O-1', 'pyLabel=*nothing*', 'NOT pxObjClass=*', 'lorem ipsum', '/label \\d{4}/']) {
    const start = performance.now()
    const plan = planSearch(t, q)!
    await searchEvents(inputOf(t, plan), plan.leaves, 0, 1, (found) => addFound(plan, found))
    const found = hitRows(t, plan, 'tree').reduce((n, x) => n + x, 0)
    console.log(`${(performance.now() - start).toFixed(0).padStart(6)} ms  ${q} (${plan.events.length.toLocaleString('en')} events read, ${found.toLocaleString('en')} rows found)`)
  }
}
