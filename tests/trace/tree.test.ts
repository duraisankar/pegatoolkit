import { describe, expect, it } from 'vitest'
import { matchRows, problemsInside, scopeOf, valueCounts, visibleRows, withAncestors } from '#tools/trace/core/filter.ts'
import { Flag, type Trace } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

const unmatched = (t: { flags: Uint16Array }) => [...t.flags].flatMap((f, i) => (f & Flag.unmatched ? [i] : []))
const sql = (ms: number, f = {}) => ev('DB Query', 'SQL', { Elapsed: ms, ...f })

describe('tree', () => {
  it('nests events and splits elapsed time', () => {
    const { t } = index([step('Begin', 1), step('Begin', '1.1'), sql(300), step('End', '1.1', { Elapsed: 500 }), sql(100), step('End', 1, { Elapsed: 1000 })])
    expect([...t.parent]).toEqual([-1, 0, 1, 0, 0, -1])
    expect([...t.partner]).toEqual([5, 3, -1, 1, -1, 0])
    expect([...t.depth]).toEqual([0, 1, 2, 1, 1, 0])
    expect(t.own[5]).toBeCloseTo(0.4)
    expect(t.children[5]).toBeCloseTo(0.6)
    expect(t.own[3]).toBeCloseTo(0.2)
    expect(t.own[2]).toBeCloseTo(0.3)
  })
  it('keeps the open stack when an end has no begin', () => {
    const { t } = index([step('Begin', 1), step('End', 9), step('End', 1)])
    expect(unmatched(t)).toEqual([1])
    expect(t.partner[0]).toBe(2)
  })
  it('flags begins that never end', () => {
    const { t } = index([step('Begin', 1), step('Begin', 2), step('End', 1), step('Begin', 3)])
    expect(unmatched(t)).toEqual([1, 3])
  })
  it.each([
    ['requestors', { RequestorID: 'A' }, { RequestorID: 'B' }],
    ['DX API calls', { DxAPIInteractionId: 'A' }, { DxAPIInteractionId: 'B' }],
  ])('pairs interleaved %s separately', (_, a, b) => {
    const { t } = index([step('Begin', 1, a), step('Begin', 1, b), step('End', 1, a), step('End', 1, b)])
    expect([...t.partner]).toEqual([2, 3, 0, 1])
    expect(unmatched(t)).toEqual([])
    expect(t.parent[1]).toBe(-1)
  })
  it('matches Stream Rules by name', () => {
    const s = (m: string, k: string) => ev('Stream Rules', 'Stream Rules', { StepMethod: `Stream ${m}`, EventKey: `C ${k}` })
    const { t } = index([s('Begin', 'a'), s('Begin', 'b'), s('End', 'b'), s('End', 'a')])
    expect([...t.partner]).toEqual([3, 2, 1, 0])
  })
})

describe('rows and filters', () => {
  const { t: raw, get } = index([
    step('Begin', 1), step('Begin', 2), sql(5), step('End', 2, { mStepStatus: 'Fail' }), step('End', 1, { mStepStatus: 'Good' }), sql(1),
  ]) // prettier-ignore
  const t = raw as unknown as Trace
  const open = new Uint8Array(t.count).fill(1)
  const id = (s: string) => t.strings.indexOf(s)

  it('lists tree and table rows', () => {
    expect([...visibleRows(t, 'tree', open, null)]).toEqual([0, 1, 2, 5])
    expect([...visibleRows(t, 'tree', new Uint8Array(t.count), null)]).toEqual([0, 5])
    expect([...visibleRows(t, 'table', open, null)]).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('filters on the end status and keeps ancestors in the tree', () => {
    const m = matchRows(t, 'tree', { status: new Set([id('Fail')]) }, false, null)!
    expect([...m]).toEqual([0, 1, 0, 0, 0, 0])
    expect([...visibleRows(t, 'tree', open, withAncestors(t, m))]).toEqual([0, 1])
    expect([...matchRows(t, 'tree', {}, true, null)!]).toEqual([...m])
    expect(matchRows(t, 'tree', {}, false, null)).toBeNull()
  })
  it('marks parents of problems, not the problem itself', () => {
    expect([...problemsInside(t)]).toEqual([Flag.fail, 0, 0, 0, 0, 0])
  })
  it('restricts to search hits, including hits on the end event', () => {
    const hits = new Uint8Array(t.count)
    hits[3] = 1
    expect([...matchRows(t, 'tree', {}, false, hits)!]).toEqual([0, 1, 0, 0, 0, 0])
  })
  it('counts values per row, not per event', () => {
    const counts = valueCounts(t, 'tree', 'type').map((v) => [t.strings[v.id], v.count])
    expect(counts).toEqual([['Step', 2], ['DB Query', 2]]) // prettier-ignore
    expect(get('type', 0)).toBe('Step')
  })
  it('counts only the values left by the other filters', () => {
    const named = (...args: Parameters<typeof valueCounts>) => valueCounts(...args).map((v) => [t.strings[v.id], v.count])
    const failed = matchRows(t, 'tree', { status: new Set([id('Fail')]) }, false, null)
    expect(named(t, 'tree', 'type', [failed, null])).toEqual([['Step', 1]])
    const inFirst = scopeOf(t, 0)
    expect(named(t, 'tree', 'type', [null, inFirst])).toEqual([['Step', 2], ['DB Query', 1]]) // prettier-ignore
    expect(named(t, 'tree', 'type', [failed, inFirst])).toEqual([['Step', 1]])
  })
  it('still lists picked values that no row is left for', () => {
    const failed = matchRows(t, 'tree', { status: new Set([id('Fail')]) }, false, null)
    const counts = valueCounts(t, 'tree', 'type', [failed], [id('DB Query')])
    expect(counts.map((v) => [t.strings[v.id], v.count])).toEqual([['Step', 1], ['DB Query', 0]]) // prettier-ignore
  })
})
