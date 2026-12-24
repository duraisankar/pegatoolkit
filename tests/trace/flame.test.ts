import { describe, expect, it } from 'vitest'
import { problemsInside } from '#tools/trace/core/filter.ts'
import { boxesOf, coverOf, during, planOf, skyline } from '#tools/trace/core/flame.ts'
import type { Trace } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

const trace = (xml: string[]) => index(xml).t as unknown as Trace
const T0 = Date.UTC(2026, 0, 1)
const at = (ms: number, more = {}) => ({ DateTime: `20260101T000000.${String(ms).padStart(3, '0')} GMT`, ...more })
const sql = (ms: number, took: number, more = {}) => ev('DB Query', 'SQL', at(ms, { Elapsed: took, ...more }))
const draw = (t: Trace, root = -1, from = 0, to = 900, width = 900) => {
  const cover = coverOf(t)
  const plan = planOf(t, cover, root)
  return { plan, boxes: boxesOf(t, cover, plan, problemsInside(t), [T0 + from, T0 + to], width) }
}

describe('flame graph', () => {
  it('stretches parents over all they contain', () => {
    const t = trace([step('Begin', 1, at(100)), sql(700, 650), step('Begin', 2, at(720)), sql(800, 10)]) // neither begin has an end
    const c = coverOf(t)
    expect([c.from[0] - T0, c.to[0] - T0, c.levels[0]]).toEqual([50, 800, 3])
    expect(draw(t).boxes.map((b) => [b.row, b.x, b.width, b.level])).toEqual([[0, 50, 750, 0], [1, 50, 650, 1], [2, 720, 80, 1], [3, 790, 10, 2]])
  })

  it('gives each requestor a lane, and more when its own rows overlap', () => {
    const a = { RequestorID: 'A' }
    const t = trace([sql(300, 300, a), sql(250, 200, { RequestorID: 'B' }), sql(400, 98, a), sql(500, 400, a)])
    const { plan } = draw(t)
    expect(plan.headings.map((h) => [t.strings[h.id], h.level])).toEqual([['A', 0], ['B', 3]])
    expect(plan.roots).toEqual([{ row: 0, level: 1 }, { row: 2, level: 1 }, { row: 3, level: 2 }, { row: 1, level: 4 }])
    expect(plan.levels).toBe(5)
  })

  it('draws one row and its contents when focused', () => {
    const t = trace([step('Begin', 1, at(0)), step('Begin', 2, at(100)), sql(300, 100), step('End', 2, at(400)), sql(700, 100), step('End', 1, at(900))])
    expect(draw(t, 1).boxes.map((b) => [b.row, b.level])).toEqual([[1, 0], [2, 1]])
  })

  it('leaves out what is outside the range', () => {
    const t = trace([sql(100, 50), sql(500, 50), sql(900, 50)])
    expect(draw(t, -1, 400, 600).boxes.map((b) => b.row)).toEqual([1])
  })

  it('merges narrow neighbours but keeps their problems', () => {
    const t = trace([
      sql(100, 0), sql(100, 0), // the second adds nothing
      step('Begin', 1, at(100)), ev('Exception', 'x', at(100, { mStepStatus: 'Exception' })), step('End', 1, at(100)),
      sql(800, 0),
    ]) // prettier-ignore
    const { boxes } = draw(t, -1, 0, 9000)
    expect(boxes.map((b) => [b.row, b.small, b.flags > 0])).toEqual([[0, true, false], [2, true, true], [5, true, false]])
  })

  it('dims what the filters leave out, but not a narrow match among others', () => {
    const t = trace([sql(100, 0), sql(100, 0), sql(100, 0), sql(800, 300)])
    const match = new Uint8Array([0, 1, 0, 0])
    const cover = coverOf(t)
    const boxes = boxesOf(t, cover, planOf(t, cover, -1), problemsInside(t), [T0, T0 + 900], 900, { match, keep: match })
    expect(boxes.map((b) => [b.row, b.dim])).toEqual([[0, true], [1, false], [3, true]])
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
    expect(draw(t)).toEqual({ plan: { roots: [], headings: [], levels: 0 }, boxes: [] })
  })
})
