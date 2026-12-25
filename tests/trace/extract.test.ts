import { describe, expect, it } from 'vitest'
import { StoreWriter } from '#shared/core/packed.ts'
import { eventAtLine, extract, lineRange, listedEvents, pathText, toTrace, toXml } from '#tools/trace/core/extract.ts'
import { withAncestors } from '#tools/trace/core/filter.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { ev, step } from './helpers.ts'

const key = '<EventKey>RULE-OBJ-ACTIVITY MY-CLASS SAVE</EventKey>'
const open = async (xml: string) => indexTrace(new Blob([xml]), 'trace.xml')
const source = [
  ev('Activity Begin', 'Activity Begin', {}, '', key),
  step('Begin', 2),
  ev('DB Query', 'SQL', { DBTNote: 'Größe &lt; 5' }),
  ev('DB Query', 'SQL', { DBTNote: 'other requestor', RequestorID: 'B9' }),
  step('End', 2, { Elapsed: 40 }),
  ev('Activity End', 'Activity End', { Elapsed: 50 }, '', key),
  ev('Flow', 'after'),
]
const t = await open(`<tracelog>\n${source.join('\n')}\n</tracelog>`)
const name = (x: typeof t, i: number) => x.strings[x.text.name[i]]

describe('lines', () => {
  it('finds an event by the line shown', () => {
    const [first, last] = lineRange(t)
    expect(last - first).toBe(6)
    expect(eventAtLine(t, first + 3)).toBe(3)
    expect(eventAtLine(t, last + 1)).toBe(-1)
  })
})

describe('pathText', () => {
  it('names each level, with its step', () => expect(pathText(t, 2)).toBe('MY-CLASS SAVE --> Step Begin[Step-2] --> Größe < 5'))
})

describe('extract', () => {
  it('saves a pair and its contents as a trace that opens again', async () => {
    const part = await open(await (await extract(t, 1)).text())
    expect(part.count).toBe(3) // without the other requestor's event in between
    expect(name(part, 1)).toBe('Größe < 5')
    expect(part.partner[0]).toBe(2)
    expect([...part.line]).toEqual([1, 2, 4].map((i) => t.line[i]))
  })
  it('saves a single event', async () => expect((await open(await (await extract(t, 6)).text())).count).toBe(1))
  it('keeps the bytes and says how they are encoded', async () => {
    const bytes = Uint8Array.from('<?xml version="1.0" encoding="iso-8859-1"?><tracelog><TraceEvent><EventType>DB Query</EventType><DBTNote>\xe9</DBTNote></TraceEvent></tracelog>', (c) => c.charCodeAt(0))
    const latin = await indexTrace(new Blob([bytes]), 'latin.xml')
    const again = await indexTrace(await extract(latin, 0), 'again.xml')
    expect(name(again, 0)).toBe('é')
  })
})

describe('exporting what is listed', () => {
  const only = (...rows: number[]) => Uint8Array.from({ length: t.count }, (_, i) => Number(rows.includes(i)))
  const places = (marks: Uint8Array) => [...marks].flatMap((is, i) => (is ? [i] : []))

  it('takes everything when nothing is filtered', () => expect(places(listedEvents(t, 'tree', null, null))).toHaveLength(t.count))
  it('takes begins and ends apart in the table', () => expect(places(listedEvents(t, 'table', only(4), null))).toEqual([4]))
  it('takes the end of each row of the tree, also of those around what was found', () => {
    expect(places(listedEvents(t, 'tree', withAncestors(t, only(2)), null))).toEqual([0, 1, 2, 4, 5])
  })
  it('leaves out what is not in focus', () => {
    const focus = Uint8Array.from([0, 1, 1, 0, 1, 0, 0])
    expect(places(listedEvents(t, 'tree', withAncestors(t, only(2)), focus))).toEqual([1, 2, 4])
  })
  it('saves events that are apart as a trace that opens again', async () => {
    const part = await open(await (await toTrace(t, only(0, 2, 3, 6))).text())
    expect([...part.line]).toEqual([0, 2, 3, 6].map((i) => t.line[i]))
  })
  it('copies the events as they are in the file', async () => {
    expect(await toXml(t, only(2, 6))).toBe(`<tracelog>\n${source[2]}\n${source[6]}\n</tracelog>\n`)
  })
  it('does not copy more than can be pasted', async () => {
    await expect(toXml(t, only(2), 10)).rejects.toThrow('Narrow the search')
  })
  it('saves events far apart in a large packed trace', async () => {
    const xml = Array.from({ length: 60 }, (_, i) => ev('Flow', `n${i}`, { Data: String(i).padEnd(200_000, 'x') }))
    const text = `<tracelog>${xml.join('\n')}</tracelog>`
    const large = await open(text)
    const writer = new StoreWriter()
    await writer.add(new TextEncoder().encode(text))
    const packed = { ...large, store: await writer.finish() }
    const some = [0, 1, 3, 20, 21, 45, 59]
    const marks = Uint8Array.from(xml, (_, i) => Number(some.includes(i)))
    for (const from of [large, packed]) {
      const saved = await (await toTrace(from, marks)).text()
      expect(some.every((i) => saved.includes(xml[i]))).toBe(true)
      expect((await open(saved)).count).toBe(some.length)
    }
  })
})
