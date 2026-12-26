import { describe, expect, it } from 'vitest'
import { visibleRows } from '#tools/trace/core/filter.ts'
import { groupRows, headed, headOf, requestsOf, requestTotals } from '#tools/trace/core/requests.ts'
import { Flag, type Trace } from '#tools/trace/core/trace.ts'
import { ev, type Fields, index, step } from './helpers.ts'

const call = (id: string, more: Fields = {}): Fields => ({ DxAPIInteractionId: `GET-${id}`, DxAPIPathInfo: `/data_views/D_${id}`, RequestorID: id, ...more })
const query = (fields: Fields) => ev('DB Query', 'SQL', fields)

describe('requests', () => {
  it('puts the events of calls that take turns in the file together', () => {
    const { t } = index([step('Begin', 1, call('A')), step('Begin', 1, call('B')), query(call('A')), query(call('B')), step('End', 1, call('A')), step('End', 1, call('B'))])
    const { of, list } = requestsOf(t)
    expect([...of]).toEqual([0, 1, 0, 1, 0, 1])
    expect(list.map((r) => [t.strings[r.dxId], t.strings[r.dxPath]])).toEqual([['GET-A', '/data_views/D_A'], ['GET-B', '/data_views/D_B']]) // prettier-ignore
  })
  it('gives a call what its requestor did before the id was set', () => {
    const { t } = index([query({ RequestorID: 'A' }), query({ RequestorID: 'B' }), query(call('B')), query(call('A'))])
    const { of, list } = requestsOf(t)
    expect([...of]).toEqual([0, 1, 1, 0])
    expect(t.strings[list[0].dxPath]).toBe('/data_views/D_A')
  })
  it('does not guess the call when several ran in one interaction', () => {
    const { t } = index([query({ RequestorID: 'A' }), query(call('A')), query(call('A', { DxAPIInteractionId: 'GET-A2' }))])
    expect([...requestsOf(t).of]).toEqual([0, 1, 2])
  })
  it('tells other requests apart by requestor and interaction', () => {
    const { t } = index([query({ Interaction: 1 }), query({ Interaction: 2 }), query({ Interaction: 1 }), query({ Interaction: 1, RequestorID: 'H2' })])
    const { of, list } = requestsOf(t)
    expect([...of]).toEqual([0, 1, 0, 2])
    expect(list.map((r) => [r.dxId, t.strings[r.interaction], t.strings[r.requestor]])).toEqual([[0, '1', 'H1'], [0, '2', 'H1'], [0, '1', 'H2']]) // prettier-ignore
  })
  it('knows the node, also when only later events name it', () => {
    const { t } = index([query(call('A')), query(call('A', { NodeName: 'web-1' }))])
    expect(requestsOf(t).list.map((r) => t.strings[r.node])).toEqual(['web-1'])
  })
})

describe('rows by request', () => {
  const { t } = index([
    step('Begin', 1, call('A')), step('Begin', 1, call('B')), query(call('A')), query(call('B')),
    step('End', 1, call('A', { mStepStatus: 'Fail' })), step('End', 1, call('B')),
  ]) // prettier-ignore
  const requests = requestsOf(t)
  const [A, B] = [headOf(0), headOf(1)]
  const all = new Uint8Array(t.count).fill(1)
  const rows = (mode: 'table' | 'tree', open: number[], keep: Uint8Array | null = null) => [...groupRows(requests, visibleRows(t as Trace, mode, all, keep), Uint8Array.from(open))]

  it('lists each request with its events below it, in file order', () => {
    expect(rows('table', [1, 1])).toEqual([A, 0, 2, 4, B, 1, 3, 5])
    expect(rows('tree', [1, 1])).toEqual([A, 0, 2, B, 1, 3])
  })
  it('lists only the row of a closed request', () => {
    expect(rows('table', [0, 1])).toEqual([A, B, 1, 3, 5])
    expect(rows('table', [0, 0])).toEqual([A, B])
  })
  it('leaves out requests that a search found nothing in', () => {
    expect(rows('table', [0, 1], Uint8Array.from([0, 0, 0, 1, 0, 0]))).toEqual([B, 3])
  })
  it('never takes the row of a request for an event, or for none', () => {
    expect([A, B].map(headed)).toEqual([0, 1])
    expect([-1, 0, 5].map(headed)).toEqual([-1, -1, -1])
  })
  it('counts the listed events of each request and says whether they have problems', () => {
    expect(requestTotals(t, requests, all).map((r) => [r.events, (r.flags & Flag.fail) !== 0])).toEqual([[3, true], [3, false]]) // prettier-ignore
  })
})
