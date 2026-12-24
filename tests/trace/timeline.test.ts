import { describe, expect, it } from 'vitest'
import { clampRange, extentOf, spanOf, ticks } from '#tools/trace/core/timeline.ts'
import { ev, index, step } from './helpers.ts'

const at = (ms: number) => ({ DateTime: `20260101T000000.${String(ms).padStart(3, '0')} GMT` })
const T0 = Date.UTC(2026, 0, 1)

describe('timeline', () => {
  const { t } = index([
    step('Begin', 1, at(100)), ev('DB Query', 'SQL', { ...at(250), Elapsed: 100 }), step('End', 1, { ...at(400), Elapsed: 300 }),
    ev('DB Cache', 'x', at(500)), ev('Flow', 'no time'), ev('DB Query', 'SQL', { ...at(20), Elapsed: 50 }),
  ]) // prettier-ignore
  const span = (i: number) => spanOf(t, i)?.map((v) => v - T0) ?? null

  it('spans pairs by timestamps and singles back from their finish', () => {
    expect(span(0)).toEqual([100, 400])
    expect(span(1)).toEqual([150, 250])
    expect(span(3)).toEqual([500, 500])
    expect(span(4)).toBeNull()
  })
  it('covers every bar', () => expect(extentOf(t).map((v) => v - T0)).toEqual([-30, 500]))
  it('survives a trace without timestamps', () => expect(extentOf(index([ev('Flow', 'x')]).t)).toEqual([0, 1]))
  it('keeps zoom inside the trace', () => {
    expect(clampRange([-50, 50], [0, 1000])).toEqual([0, 100])
    expect(clampRange([950, 1100], [0, 1000])).toEqual([850, 1000])
    expect(clampRange([500, 501], [0, 1000])).toEqual([500, 505])
    expect(clampRange([-9, 5000], [0, 1000])).toEqual([0, 1000])
  })
  it('picks round ticks', () => {
    expect(ticks([1000, 2000], 1000, 5)).toEqual({ step: 200, at: [0, 200, 400, 600, 800, 1000] })
    expect(ticks([1130, 1160], 1000, 4).at).toEqual([130, 140, 150, 160])
  })
})
