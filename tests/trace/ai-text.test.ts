import { describe, expect, it } from 'vitest'
import { dataInput, dataText, overviewText } from '#tools/trace/core/ai-text.ts'
import { type Fields, toonText, writeFields } from '#tools/trace/core/toon.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { readXml, valueOf } from '#tools/trace/core/xml-values.ts'
import { ev, step } from './helpers.ts'

const open = (events: string[]) => indexTrace(new Blob([`<tracelog>${events.join('')}</tracelog>`]), 'trace.xml')
const page = '<PrimaryPageContent><pagedata><pyFullName>Ann Secret</pyFullName></pagedata></PrimaryPageContent>'
const key = '<EventKey>RULE-OBJ-ACTIVITY MY-CLASS SAVE</EventKey>'
const at = (ms: number) => ({ DateTime: `20260105T090000.${String(ms).padStart(3, '0')} GMT` })
const t = await open([
  ev('Activity Begin', 'Activity Begin', { Sequence: 0, ...at(0) }, '', key + page),
  step('Begin', 2, { StepMethod: 'Obj-Open', ...at(10) }),
  ev('DB Query', 'SQL', { DBTNote: 'Orders, all', Elapsed: 20, ...at(40) }),
  step('End', 2, { StepMethod: 'Obj-Open', mStepStatus: 'Fail', Elapsed: 40, ...at(50) }),
  ev('Activity End', 'Activity End', { Elapsed: 60, ...at(60) }, '', key),
])
const all = new Uint8Array(t.count).fill(1)
const only = (...events: number[]) => all.map((_, i) => Number(events.includes(i)))
const rows = (text: string) => text.split('\n').filter((l) => l.startsWith('  ') && l.includes(','))

describe('text in TOON', () => {
  it.each([
    ['Obj-Open', 'Obj-Open'], ['two words', 'two words'], ['Größe', 'Größe'], ['12', '12'], ['1.10', '"1.10"'], ['007', '"007"'], ['', '""'], ['null', '"null"'], ['true', 'true'], ['-1.5', '-1.5'], ['12345678901234567890', '"12345678901234567890"'],
    ['-x', '"-x"'], ['#x', '"#x"'], [' x', '" x"'], ['a,b', '"a,b"'], ['D_Page[ID:1]', '"D_Page[ID:1]"'], ['say "hi"\\\n', '"say \\"hi\\"\\\\\\n"'], ['\b', '"\\u0008"'],
  ])('writes %j as %s', (text, written) => expect(toonText(text)).toBe(written)) // prettier-ignore
})

describe('overview of events', () => {
  it('gives a begin and its end one line, with the outcome and times of the end', () => {
    const text = overviewText(t, all)
    expect(text).toContain('events[3]{line,end,depth,type,name,step,method,status,at,total,own}:')
    expect(rows(text).map((l) => l.trim().split(',').slice(1).join())).toEqual([
      '5,0,Activity,MY-CLASS SAVE,null,null,null,0,0.06,0.02',
      '4,1,Step,Step Begin,2,Obj-Open,Fail,0.01,0.04,0.02',
      'null,2,DB Query,"Orders, all",null,null,null,0.02,0.02,0.02',
    ])
  })
  it('says once what is the same in all events', () => {
    expect(overviewText(t, all)).toContain('same_in_all_events:\n  interaction: 1\n  requestor: H1\n')
    expect(overviewText(t, all)).toContain('started: "2026-01-05T09:00:00.000Z"')
  })
  it('lists a pair when only its end was found, and says how many events are left out', () => {
    const text = overviewText(t, only(3))
    expect(rows(text)).toHaveLength(1)
    expect(text).toContain('rows_not_in_this_text: 2\n')
    expect(overviewText(t, all)).not.toContain('rows_not_in_this_text')
  })
  it('keeps the events of each requestor together, so that the depth is right', async () => {
    const mixed = await open([step('Begin', 1), ev('Flow', 'other', { RequestorID: 'B9' }), ev('Flow', 'inside'), step('End', 1)])
    expect(rows(overviewText(mixed, new Uint8Array(4).fill(1))).map((l) => l.split(',').slice(2, 5).join())).toEqual(['0,Step,Step Begin', '1,Flow,inside', '0,Flow,other'])
  })
})

describe('data of events', () => {
  const toon = (xml: string) => {
    const out: string[] = []
    writeFields(out, 0, new Map([['x', valueOf(readXml(xml)!)]]) as Fields)
    return out.join('\n')
  }
  const row = (index: string, inside: string) => `<rowdata REPEATINGINDEX="${index}">${inside}</rowdata>`

  it('writes a list of pages as a table', () => {
    expect(toon(`<L REPEATINGTYPE="PageList">${row('1', '<a>1</a><b>x &amp; y</b>')}${row('2', '<a>2</a><b/>')}</L>`)).toBe('x[2]{a,b}:\n  1,x & y\n  2,""')
  })
  it('writes pages that differ as a list', () => {
    expect(toon(`<L>${row('1', '<a>1</a><b>2</b>')}${row('2', '<c>3</c>')}</L>`)).toBe('x[2]:\n  - a: 1\n    b: 2\n  - c: 3')
  })
  it('keeps the names in a group', () => {
    expect(toon(`<L REPEATINGTYPE="PageGroup">${row('Home', '<a>1</a>')}${row('Work', '<a>2</a>')}</L>`)).toBe('x[2:]{a}:\n  Home: 1\n  Work: 2')
    expect(toon(`<L>${row('3', 'one')}</L>`)).toBe('x:\n  "3": one')
  })
  it('writes values in a list on one line', () => expect(toon(`<L>${row('1', 'a')}${row('2', 'b,c')}</L>`)).toBe('x[2]: a,"b,c"'))
  it('keeps attributes, texts and a message with its property', () => {
    expect(toon('<P><PZ__ERROR DATAFLD="pyLabel">Too long</PZ__ERROR><a>1</a><![CDATA[<raw>]]></P>')).toBe('x:\n  PZ__ERROR:\n    DATAFLD: pyLabel\n    text: Too long\n  a: 1\n  text: <raw>')
  })
  it('loses nothing of an attribute and an element with one name', () => expect(toon('<P a="1"><a>2</a></P>')).toBe('x:\n  a: 1\n  "@a": 2'))
  it('reads broken XML to its end', () => expect(toon('<P><a>1 < 2</a><b>cut o')).toBe('x:\n  a: 1 < 2\n  b: cut o'))

  it('has all of each marked event, by its line', async () => {
    const text = await (await dataText(dataInput(t, only(0, 3)))).text()
    expect(text).toMatch(/^data\[2\]:\n  - line: 1\n/)
    expect(text).toContain('\n    PrimaryPageContent:\n      pyFullName: Ann Secret\n')
    expect(text).toContain(`\n  - line: ${t.line[3]}\n`)
    expect(text).toContain('\n    mStepStatus: Fail\n')
    expect(text).not.toContain('Orders, all')
  })
  it('names the line of a page that did not change, and writes one that did', async () => {
    const big = (v: string) => `<PrimaryPageName>pyWorkPage</PrimaryPageName><PrimaryPageContent><pagedata><v>${v}</v><w>${'w'.repeat(100)}</w></pagedata></PrimaryPageContent>`
    const many = await open(['a', 'a', 'b', 'b'].map((v) => ev('Flow', 'f', {}, '', big(v))))
    const text = await (await dataText(dataInput(many, new Uint8Array(4).fill(1)))).text()
    const [a, , b] = many.line
    expect(text.match(/same as line \d+/g)).toEqual([`same as line ${a}`, `same as line ${b}`])
    expect(text.match(/v: [ab]/g)).toEqual(['v: a', 'v: b'])
  })
  it('does not copy more than can be pasted', async () => {
    await expect(dataText(dataInput(t, all), 100)).rejects.toThrow('Narrow the search')
  })
})
