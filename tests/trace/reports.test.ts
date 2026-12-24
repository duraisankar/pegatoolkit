import { describe, expect, it } from 'vitest'
import type { Trace } from '#tools/trace/core/trace.ts'
import { REPORTS } from '#tools/trace/ui/overview/reports.ts'
import { ev, index, step } from './helpers.ts'

const { t } = index([
  ev('Activity Begin', 'Activity Begin'),
  step('Begin', 1),
  ev('Flow', 'x', {}, '', '<PrimaryPageContent><pagedata><PZ__ERROR>no</PZ__ERROR></pagedata></PrimaryPageContent>'),
  step('End', 1, { Elapsed: 30, Note: 'x'.repeat(900) }),
  step('End', 7),
])
const run = (id: string, scope: Uint8Array | null = null) => REPORTS.find((r) => r.id === id)!.rows(t as Trace, scope)

describe('reports', () => {
  it('lists begins without an end and ends without a begin', () => expect(run('unmatched')).toEqual([0, 4]))
  it('lists events with page messages', () => expect(run('messages')).toEqual([2]))
  it('lists the largest events, an end apart from its begin', () => {
    expect(run('largest')[0]).toBe(3)
    expect(run('largest')).toHaveLength(5)
  })
  it('lists the slowest once per pair', () => expect(run('slowest')).toEqual([1]))
  it('stays in scope', () => expect(run('largest', Uint8Array.of(0, 0, 1, 0, 0))).toEqual([2]))
})
