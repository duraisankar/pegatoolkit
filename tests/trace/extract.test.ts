import { describe, expect, it } from 'vitest'
import { eventAtLine, extract, lineRange, pathText } from '#tools/trace/core/extract.ts'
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
