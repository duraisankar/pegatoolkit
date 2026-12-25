import { describe, expect, it } from 'vitest'
import { addFound, hitRows, inputOf, leftBy, NO, OPEN, planSearch, searchEvents, YES } from '#tools/trace/core/search.ts'
import { pickTest, setField, wantedProperties } from '#tools/trace/core/query.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { fieldFor } from '#tools/trace/core/fields.ts'
import type { Mode } from '#tools/trace/core/filter.ts'
import { TEXT_COLUMNS } from '#tools/trace/core/trace.ts'
import { ev, step } from './helpers.ts'

const page = (inner: string) => `<PrimaryPageName>pyWorkPage</PrimaryPageName><PrimaryPageContent><pagedata>${inner}</pagedata></PrimaryPageContent>`
const param = (inner: string) => `<ParameterPageContent><pagedata>${inner}</pagedata></ParameterPageContent>`
const at = (time: string) => ({ DateTime: `20261222T${time} GMT` })
const EVENTS = [
  step('Begin', 1, { StepMethod: 'Obj-Open', ...at('133225.879') }).replace('</TraceEvent>', `${page('<pyStatusWork>New</pyStatusWork>')}</TraceEvent>`), // 0
  ev('DB Query', 'SQL', { DBTNote: 'Get customer', Elapsed: 300, ...at('133226.000') }, '', param('<OrderID>O-17</OrderID><Total>9</Total>')), // 1
  ev('DB Query', 'SQL', { DBTNote: 'a &lt; b', Elapsed: 20, ...at('133300.000') }, '', param('<OrderID>O-18</OrderID><Total>100</Total><Note>naïve &#x20AC;</Note>')), // 2
  step('End', 1, { StepMethod: 'Obj-Open', Elapsed: 1000, mStepStatus: 'Fail', ...at('133401.000') }).replace('</TraceEvent>', `${page('<pyStatusWork>Open</pyStatusWork><pxCreateDateTime>20261222T100000.000 GMT</pxCreateDateTime>')}</TraceEvent>`), // 3
  ev('Alert', 'PEGA0001', { AlertLabel: 'Slow' }, '', '<ExtraNote>pyStatusWork=Closed took 1234 ms, "quoted &quot;text&quot;"</ExtraNote>'), // 4
]
const trace = indexTrace(new Blob([`<tracelog>${EVENTS.join('\n')}</tracelog>`]), 'x')

async function run(query: string, mode: Mode = 'table', workers = 1) {
  const t = await trace
  const plan = planSearch(t, query)!
  let read = 0
  for (let w = 0; w < workers; w++) await searchEvents(inputOf(t, plan), plan.leaves, w, workers, (f) => ((read += f.to - f.from), addFound(plan, f)))
  expect(read).toBe(plan.events.length)
  return { hits: [...hitRows(t, plan, mode)].flatMap((hit, i) => (hit ? [i] : [])), read: [...plan.events] }
}

describe('searching a trace', () => {
  it.each<[string, number[]]>([
    // Fields
    ['type=Step', [0, 3]],
    ['TYPE:"db query"', [1, 2]],
    ['name=*customer* OR is=alert', [1, 4]],
    ['name="a < b"', [2]],
    ['name=/^get|^slow/', [1, 4]],
    ['status=*', [3, 4]],
    ['status!=Fail', [4]],
    ['method IN (Obj-Open, Call) NOT status=Fail', [0]],
    ['is=problem', [3]],
    ['is!=begin', [1, 2, 3, 4]],
    // Numbers
    ['elapsed>0.02', [1, 3]],
    ['elapsed >= 20ms elapsed < 1', [1, 2]],
    ['elapsed=0.3', [1]],
    ['elapsed!=0.3', [2, 3]],
    ['elapsed=*', [1, 2, 3]],
    ['size<1B', []],
    ['time=13:32', [0, 1]],
    ['time>13:32', [2, 3]],
    ['time<=13:32:26', [0, 1]],
    // Properties
    ['pyStatusWork=Open', [3]],
    ['pyStatusWork=*', [0, 3]],
    ['pyStatusWork!=Open', [0]],
    ['NOT pyStatusWork=Open', [0, 1, 2, 4]],
    ['pyWorkPage.pyStatusWork IN (new, open)', [0, 3]],
    ['param.OrderID=O-1*', [1, 2]],
    ['param.OrderID=/8$/', [2]],
    ['primary.OrderID=*', []],
    ['param.*=O-17', [1]],
    ['Total>9', [2]],
    ['Total <= 9', [1]],
    ['Note="naïve €"', [2]],
    ['pxCreateDateTime>=20261222', [3]],
    ['pxCreateDateTime>20261222', []],
    ['pxCreateDateTime<20261222T11', [3]],
    ['.type=x', []],
    ['type=Step (pyStatusWork=New OR elapsed>0.9)', [0, 3]],
    // Text
    ['OBJ-OPEN fail', [3]],
    ['"Get customer"', [1]],
    ['a<b', []],
    ['"a < b"', [2]],
    ['"a &lt; b"', [2]],
    ['"pyStatusWork=Closed"', [4]],
    ['/took \\d{4} ms/', [4]],
    ['/quoted "text"/', [4]],
    ['get*mer', []],
    ['cust*mer', [1]],
    ['"</TraceEvent>\n<TraceEvent"', []],
  ])('%s', async (query, expected) => expect((await run(query)).hits).toEqual(expected))

  it('takes a begin and its end as one row in the tree', async () => {
    const tree = async (q: string) => (await run(q, 'tree')).hits
    expect(await tree('type=Step')).toEqual([0])
    expect(await tree('pyStatusWork=Open')).toEqual([0]) // on the end
    expect(await tree('pyStatusWork=New status=Fail')).toEqual([0]) // one on each
    expect(await tree('NOT pyStatusWork=Open')).toEqual([1, 2, 4])
    expect(await tree('type=Step NOT status=Fail')).toEqual([])
    expect(await tree('status=""')).toEqual([1, 2]) // the step has one, on its end
  })
  it('reads only the events that the index leaves open', async () => {
    const read = async (q: string) => (await run(q)).read
    expect(await read('type=Step elapsed>0.5')).toEqual([])
    expect(await read('type=Alert took')).toEqual([4])
    expect(await read('param.OrderID=O-17')).toEqual([1, 2])
    expect(await read('elapsed<0.1 param.OrderID=O-17')).toEqual([2])
    expect(await read('local.x=1')).toEqual([])
    // The tree needs both ends of a step when only one of them has the status.
    expect(await read('status=Fail pyStatusWork=New')).toEqual([0, 3])
    expect(await read('is=alert OR took')).toEqual([0, 1, 2, 3])
  })
  it('gives the same result with several workers', async () => {
    for (const q of ['flow OR query', 'pyStatusWork=*']) expect(await run(q, 'table', 3)).toEqual(await run(q))
  })
  it('knows nothing of events it has not read', async () => {
    const t = await trace
    const hits = (q: string) => hitRows(t, planSearch(t, q)!, 'table').reduce((n, x) => n + x, 0)
    expect(hits('NOT pyStatusWork=Open')).toBe(0)
    expect(hits('is=alert OR pyStatusWork=Open')).toBe(1)
  })
  it('does not read again what the last search read', async () => {
    const t = await trace
    const first = planSearch(t, 'type="DB Query" param.OrderID=O-1*')!
    await searchEvents(inputOf(t, first), first.leaves, 0, 1, (f) => addFound(first, f))
    const narrower = planSearch(t, 'param.OrderID=O-1* elapsed<0.1', first)!
    expect([...narrower.events]).toEqual([])
    expect([...hitRows(t, narrower, 'table')]).toEqual([0, 0, 1, 0, 0])
    expect([...planSearch(t, 'customer OR param.OrderID=O-1*', first)!.events]).toEqual([0, 3, 4])
    expect([...planSearch(t, 'param.OrderID=O-2', first)!.events]).toEqual([1, 2])
  })
  it('reads far apart events by themselves', async () => {
    const gap = ' '.repeat(300 << 10)
    const t = await indexTrace(new Blob([[EVENTS[1], EVENTS[0], EVENTS[2]].join(gap)]), 'x')
    const plan = planSearch(t, 'param.OrderID=*')!
    const batches: number[] = []
    await searchEvents(inputOf(t, plan), plan.leaves, 0, 1, (f) => (batches.push(f.to - f.from), addFound(plan, f)))
    expect(batches).toEqual([1, 1])
    expect([...hitRows(t, plan, 'table')]).toEqual([1, 0, 1])
  })
})

describe('filters in a query', () => {
  it('can ask for every text column', () => {
    for (const c of TEXT_COLUMNS) expect(planSearch({ count: 0, text: {}, strings: [] } as never, `${fieldFor(c)}=x`)!.leaves, c).toEqual([])
  })
  it('picks the values it was set to, whatever is in them', () => {
    for (const v of ['.pySections(1).pyBody(2)', '=unnamed=', '-1', '/a/', 'a, "b" \\ c', 'x*', 'OR', '<b>', '']) {
      for (const values of [[v], ['other', v]]) {
        const passes = pickTest(planSearch({ count: 0, text: {}, strings: [] } as never, setField('word', 'stepPage', values))!.node, 'stepPage')!
        expect([v, 'something else', 'xy'].map(passes), v).toEqual([true, false, false])
      }
    }
  })
  it('picks nothing by leaving values out', async () => {
    const pick = async (q: string) => pickTest(planSearch(await trace, q)!.node, 'type')
    expect(await pick('NOT type=Step type!=Alert')).toBeNull()
    expect(await pick('type=Step OR word')).toBeNull()
    expect((await pick('type=S*'))!('Step')).toBe(true)
  })
  it('tells which events the rest of a query leaves', async () => {
    const t = await trace
    const rest = (q: string) => leftBy(t, planSearch(t, q)!, 'type', 'table')
    expect(rest('type=Step')).toBeNull()
    expect([...rest('type=Step status=*')!]).toEqual([NO, NO, NO, YES, YES])
    expect(rest('type=Step word')).toContain(OPEN)
  })
})

describe('queries for a trace', () => {
  it.each([
    ['elapsed>slow', /such as 0.5/], ['elapsed>*', /such as 0.5/], ['time=noon', /16:43/], ['step>a', /number/],
    ['is=broken', /one of these: problem/], ['is>problem', /one of these/], ['type=', /value after/], ['x | stats count', /quotes/],
  ])('explains %s', async (q, message) => {
    const t = await trace
    expect(() => planSearch(t, q)).toThrow(message)
  }) // prettier-ignore
  it('is nothing without words', async () => expect(planSearch(await trace, '  ')).toBeNull())
  it('takes what only looks like a property as text', async () => {
    const t = await trace
    for (const q of ['https://x.y/z?a', 'abc==', 'List<String>', 'java.lang.Thread.run(Thread.java:1583)', 'RULE-OBJ:x']) expect(planSearch(t, q)!.node.type, q).toBe('text')
  })
  it('tells which properties to show as found', () => {
    expect(wantedProperties('a=1 NOT b=2 (c=3 OR type=x) word').map((w) => w.reference.steps.at(-1)!.literal)).toEqual(['a', 'c'])
    expect(wantedProperties('a="')).toEqual([])
  })
})
