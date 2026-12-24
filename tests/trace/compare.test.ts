import { describe, expect, it } from 'vitest'
import { aligner } from '#tools/trace/core/align.ts'
import { type Comparison, compareTraces, listRows, Side, swapSides } from '#tools/trace/core/compare.ts'
import type { Trace } from '#tools/trace/core/trace.ts'
import { ev, index, step } from './helpers.ts'

let seed = 7
const rnd = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % 65521 % n
const random = (length: number, keys: number) => Int32Array.from({ length }, () => rnd(keys))

function longest(a: Int32Array, b: Int32Array): number {
  let row = new Int32Array(b.length + 1)
  for (const x of a) {
    const up = row.slice()
    for (let j = 0; j < b.length; j++) row[j + 1] = x === b[j] ? up[j] + 1 : Math.max(up[j + 1], row[j])
  }
  return row[b.length]
}

describe('aligner', () => {
  it('finds a longest common subsequence', () => {
    for (let round = 0; round < 400; round++) {
      const keys = 1 + rnd(round % 2 ? 4 : 60)
      const [a, b] = [random(rnd(150), keys), random(rnd(150), keys)]
      const match = new Int32Array(a.length).fill(-1)
      aligner(a, b, keys, match)(0, a.length, 0, b.length)
      const pairs = [...match].flatMap((j, i) => (j >= 0 ? [[i, j]] : []))
      expect(pairs.length).toBe(longest(a, b))
      pairs.forEach(([i, j], k) => {
        expect(a[i]).toBe(b[j])
        if (k > 0) expect(j).toBeGreaterThan(pairs[k - 1][1])
      })
    }
  })
  it('stays fast when long traces have nothing or everything in common', () => {
    const [a, b] = [random(60_000, 9), random(60_000, 9)]
    const match = new Int32Array(a.length).fill(-1)
    const start = performance.now()
    aligner(a, b, 9, match)(0, a.length, 0, b.length)
    expect(performance.now() - start).toBeLessThan(5000)
  })
})

const trace = (xml: string[]) => index(xml).t as unknown as Trace
const sql = (note: string, f = {}) => ev('DB Query', 'SQL', { DBTNote: note, ...f })
const kinds = (c: Comparison) => [...c.kind]
const { same, status, left, right } = Side

describe('compareTraces', () => {
  it('lines up equal events and leaves gaps for the rest', () => {
    const c = compareTraces(trace(['a', 'b', 'c', 'd'].map((s) => sql(s))), trace(['a', 'c', 'x', 'd'].map((s) => sql(s))))
    expect([...c.left]).toEqual([0, 1, 2, -1, 3])
    expect([...c.right]).toEqual([0, -1, 1, 2, 3])
    expect(kinds(c)).toEqual([same, left, same, right, same])
    expect([...c.blocks]).toEqual([1, 2, 3, 4])
    expect(kinds(swapSides(c))).toEqual([same, right, same, left, same])
  })
  it('treats a begin and end as one row and compares how it ended', () => {
    const run = (s: string) => trace([step('Begin', 1), sql('a'), step('End', 1, { mStepStatus: s })])
    const c = compareTraces(run('Good'), run('Fail'))
    expect([...c.left]).toEqual([0, 1])
    expect(kinds(c)).toEqual([status, same])
    expect(kinds(compareTraces(run('Good'), run('good')))).toEqual([same, same])
  })
  it('ignores sizes shown as a status', () => {
    const run = (n: number) => trace([ev('Interaction', 'Interaction Begin', { InteractionBytes: n })])
    expect(kinds(compareTraces(run(49), run(1200)))).toEqual([same])
  })
  it.each([
    ['generated page names', { PrimaryPageName: 'TempReportPage_947249767426383' }, { PrimaryPageName: 'TempReportPage_182384046637' }],
    ['page parameters', { EventKey: 'X D_Case[ID:A-1]' }, { EventKey: 'X D_Case[ID:B-22]' }],
    ['step pages', { PrimaryPageName: 'pyWorkPage' }, { PrimaryPageName: 'Other' }],
  ])('matches across %s', (_, a, b) => {
    expect(kinds(compareTraces(trace([ev('Flow', 'x', a)]), trace([ev('Flow', 'x', b)])))).toEqual([same])
  })
  it('matches interactions whatever they request', () => {
    const run = (q: string) => trace([ev('Interaction', 'Interaction Begin', { InteractionQueryParam: q })])
    expect(kinds(compareTraces(run('pyActivity=A'), run('id=2')))).toEqual([same])
  })
  it('prefers the exact event over a similar one', () => {
    const c = compareTraces(trace([sql('Q 2')]), trace([sql('Q 1'), sql('Q 2')]))
    expect([...c.left]).toEqual([-1, 0])
  })
  it('keeps every event of both traces, in order', () => {
    const run = () => trace(Array.from({ length: 80 }, () => sql(`q${rnd(12)}`)))
    const c = compareTraces(run(), run())
    const all = Array.from({ length: 80 }, (_, i) => i)
    expect([...c.left].filter((i) => i >= 0)).toEqual(all)
    expect([...c.right].filter((i) => i >= 0)).toEqual(all)
  })
})

describe('listRows', () => {
  const at = (size: number, ...blocks: number[]): Comparison => {
    const none = new Int32Array(size)
    return { left: none, right: none, kind: new Uint8Array(size), blocks: Int32Array.from(blocks) }
  }
  const none = new Set<number>()
  it('folds what matches, away from the differences', () => {
    expect([...listRows(at(20, 8, 9), true, none, 2)]).toEqual([~0, 6, 7, 8, 9, 10, ~11])
    expect([...listRows(at(20, 8, 9), true, new Set([11]), 2)]).toEqual([~0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
    expect(listRows(at(20, 8, 9), false, none).length).toBe(20)
  })
  it('does not fold short runs or repeat rows', () => {
    expect([...listRows(at(9, 1, 2, 6, 7), true, none, 2)]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect([...listRows(at(3, 0, 3), true, none, 2)]).toEqual([0, 1, 2])
    expect([...listRows(at(5), true, none, 2)]).toEqual([~0])
  })
})
