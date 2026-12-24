import { describe, expect, it } from 'vitest'
import { inside, scopeOf, visibleRows } from '#tools/trace/core/filter.ts'
import { hotPath, repeatedQueries, totalsBy } from '#tools/trace/core/totals.ts'
import type { Trace } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

const trace = (xml: string[]) => index(xml).t as unknown as Trace
const sql = (note: string, ms: number, f = {}) => ev('DB Query', 'SQL', { DBTNote: note, Elapsed: ms, ...f })

describe('focus', () => {
  // 0 [1 [2] 3] 4, then 5 on its own
  const t = trace([step('Begin', 1), step('Begin', 2), sql('a', 5), step('End', 2), step('End', 1), sql('b', 1)])
  const open = new Uint8Array(t.count).fill(1)

  it('marks contents, and the pair itself when in scope', () => {
    expect([...inside(t, 0)]).toEqual([0, 1, 1, 1, 0, 0])
    expect([...scopeOf(t, 0)]).toEqual([1, 1, 1, 1, 1, 0])
    expect([...scopeOf(t, 1)]).toEqual([0, 1, 1, 1, 0, 0])
  })
  it('lists only the row and its contents', () => {
    expect([...visibleRows(t, 'tree', open, null, 1)]).toEqual([1, 2])
    expect([...visibleRows(t, 'tree', open, null, 5)]).toEqual([5])
    expect([...visibleRows(t, 'tree', new Uint8Array(t.count), null, 0)]).toEqual([0])
    expect([...visibleRows(t, 'tree', open, new Uint8Array(t.count), 0)]).toEqual([])
  })
})

describe('totals', () => {
  const t = trace([
    step('Begin', 1), sql('a', 300), sql('b', 100), sql('a', 200), step('End', 1, { Elapsed: 1000 }), ev('Flow', 'F'),
  ]) // prettier-ignore
  const by = (scope: Uint8Array | null = null) => totalsBy(t, 'type', scope).map((g) => [t.strings[g.id], g.count, +g.own.toFixed(3), g.slowest])

  it('adds up own time once per pair', () => {
    expect(by()).toEqual([['DB Query', 3, 0.6, 1], ['Step', 1, 0.4, 0], ['Flow', 1, 0, 5]])
  })
  it('counts only what is in scope', () => expect(by(inside(t, 0))).toEqual([['DB Query', 3, 0.6, 1]]))
  it('groups absent and empty values together', () => {
    expect(totalsBy(t, 'stepMethod').map((g) => g.id)).toEqual([1])
  })
})

describe('repeated queries', () => {
  const many = (n: number, note: (i: number) => string, f = {}) => Array.from({ length: n }, (_, i) => sql(note(i), 10, f))
  it('finds the same query run often in one event', () => {
    const t = trace([step('Begin', 1), ...many(6, (i) => `RH_${i} get item`), ...many(4, () => 'rare'), step('End', 1)])
    expect(repeatedQueries(t)).toEqual([{ parent: 0, first: 1, count: 6, total: expect.closeTo(0.06) }])
    expect(repeatedQueries(t, new Uint8Array(t.count))).toEqual([])
  })
  it('keeps other tables, other parents and unnamed queries apart', () => {
    const t = trace([
      step('Begin', 1), ...many(3, () => 'q', { DBTTableName: 'A' }), ...many(3, () => 'q', { DBTTableName: 'B' }), ...many(9, () => ''), step('End', 1),
      step('Begin', 2), ...many(3, () => 'q', { DBTTableName: 'A' }), step('End', 2),
    ]) // prettier-ignore
    expect(repeatedQueries(t)).toEqual([])
  })
})

describe('hot path', () => {
  it('follows the slowest child until the time is spent in the row itself', () => {
    const t = trace([
      step('Begin', 1),
      sql('fast', 100),
      step('Begin', 2), sql('small', 50), step('End', 2, { Elapsed: 800 }),
      step('End', 1, { Elapsed: 1000 }),
    ]) // prettier-ignore
    expect(hotPath(t, 0)).toBe(2)
    expect(hotPath(t, 1)).toBe(1)
  })
  it('uses timestamps for an event without elapsed time', () => {
    const at = (s: number) => ({ DateTime: `20260101T0000${String(s).padStart(2, '0')}.000 GMT` })
    const t = trace([step('Begin', 1, at(0)), sql('q', 900), step('Begin', 2, at(1)), step('End', 2, at(9)), step('End', 1, at(10))])
    expect(hotPath(t, 0)).toBe(2)
  })
})
