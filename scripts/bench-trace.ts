// node scripts/bench-trace.ts <trace.zip|trace.xml>
import { openAsBlob } from 'node:fs'
import { indexTrace } from '#tools/trace/core/source.ts'
import { Flag } from '#tools/trace/core/trace.ts'

for (const path of process.argv.slice(2)) {
  const blob = await openAsBlob(path)
  const t0 = performance.now()
  const t = await indexTrace(blob, path)
  const s = (performance.now() - t0) / 1000
  const mb = t.blob.size / 1e6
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
}
