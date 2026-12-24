import { describe, expect, it } from 'vitest'
import { coverOf, during, skyline } from '#tools/trace/core/cover.ts'
import type { Trace } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

const trace = (xml: string[]) => index(xml).t as unknown as Trace
const T0 = Date.UTC(2026, 0, 1)
const at = (ms: number, more = {}) => ({ DateTime: `20260101T000000.${String(ms).padStart(3, '0')} GMT`, ...more })
const sql = (ms: number, took: number, more = {}) => ev('DB Query', 'SQL', at(ms, { Elapsed: took, ...more }))

describe('time that events cover', () => {
  it('stretches parents over all they contain', () => {
    const t = trace([step('Begin', 1, at(100)), sql(700, 650), step('Begin', 2, at(720)), sql(800, 10)]) // neither begin has an end
    const c = coverOf(t)
    expect([c.from[0] - T0, c.to[0] - T0]).toEqual([50, 800])
  })

  it('marks what ran in a range, with what contains it', () => {
    const t = trace([step('Begin', 1, at(0)), sql(200, 100), sql(500, 100), step('End', 1, at(600)), sql(900, 50), ev('Flow', 'x')])
    const marks = (from: number, to: number) => [...during(t, coverOf(t), [T0 + from, T0 + to])]
    expect(marks(300, 450)).toEqual([1, 0, 1, 0, 0, 0])
    expect(marks(200, 200)).toEqual([1, 1, 0, 0, 0, 0]) // touching counts
    expect(marks(700, 800)).toEqual([0, 0, 0, 0, 0, 0])
  })

  it('sums the trace up as a skyline', () => {
    const t = trace([step('Begin', 1, at(0)), sql(400, 200), step('End', 1, at(800, { mStepStatus: 'Fail' }))])
    const s = skyline(t, coverOf(t), null, -1, [T0, T0 + 800], 8)
    expect([...s.depth]).toEqual([1, 1, 2, 2, 2, 1, 1, 1])
    expect([...s.flags].map((f) => f > 0)).toEqual([false, false, false, false, false, false, false, true])
  })
  it('survives a trace without timestamps', () => {
    const t = trace([ev('Flow', 'x')])
    const s = skyline(t, coverOf(t), null, -1, [0, 1], 4)
    expect([...s.depth, ...s.flags]).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
  })
})
