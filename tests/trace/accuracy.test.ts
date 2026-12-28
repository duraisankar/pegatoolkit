/**
 * What people have to be able to trust: a search finds what is in the file and
 * nothing else, and a number is the number of events that open behind it.
 *
 * The events are made here, so what a query has to find is worked out from what
 * was written to the file, and not by the code under test.
 */
import { describe, expect, it, vi } from 'vitest'
import { fieldFor } from '#tools/trace/core/fields.ts'
import { type Mode, valueCounts } from '#tools/trace/core/filter.ts'
import { setField } from '#tools/trace/core/query.ts'
import { eachValue } from '#tools/trace/core/properties.ts'
import { addFound, hitRows, inputOf, type Plan, planSearch, searchEvents } from '#tools/trace/core/search.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { ownTime, totalsBy } from '#tools/trace/core/totals.ts'
import { Flag, TEXT_COLUMNS, type TextColumn, type Trace } from '#tools/trace/core/trace.ts'
import { app } from '#tools/trace/ui/state.svelte.ts'
import { ev, index, step } from './helpers.ts'

// The queries on the page here are answered by the index, so no worker is needed.
vi.mock('#tools/trace/workers/search.worker.ts?worker', () => ({ default: class {} }))
vi.mock('#tools/trace/workers/index.worker.ts?worker', () => ({ default: class {} }))

const open = (events: string[]) => indexTrace(new Blob([`<tracelog>${events.join('\n')}</tracelog>`]), 'x')
async function found(t: Trace, query: string, mode: Mode = 'table', workers = 1): Promise<number[]> {
  const plan = planSearch(t, query)!
  for (let w = 0; w < workers; w++) await searchEvents(inputOf(t, plan), plan.leaves, w, workers, (f) => addFound(plan, f))
  return [...hitRows(t, plan, mode)].flatMap((hit, i) => (hit ? [i] : []))
}
const page = (inner: string) => `<PrimaryPageName>pyWorkPage</PrimaryPageName><PrimaryPageContent><pagedata>${inner}</pagedata></PrimaryPageContent>`
const noted = (note: string) => ev('Flow', 'x', {}, '', page(`<Note>${note}</Note>`))
const activity = (kind: 'Begin' | 'End', name: string, fields = {}) => ev(`Activity ${kind}`, `Activity ${kind}`, { EventKey: `RULE-OBJ-ACTIVITY WORK ${name}`, ...fields })

let seed = 7
const random = (n: number) => Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n)
const pick = <T>(list: T[]) => list[random(list.length)]

interface Made {
  type: string
  thread: string
  ms: number
  status: string
  /** On the primary page. Undefined when the event lacks it. */
  city?: string
  total?: number
}
const CITIES = ['Oslo', 'New York', 'a < b', 'Q&A', '"quoted"', 'Zürich', 'x* (1), y', '']
const MADE = Array.from({ length: 300 }, (): Made => ({
  type: pick(['Flow', 'DB Query', 'When']),
  thread: pick(['STANDARD', 'Portal']),
  ms: pick([0, 1, 20, 500, 501, 12_000]),
  status: pick(['', 'Good', 'Fail']),
  city: pick([undefined, ...CITIES]),
  total: pick([undefined, -3, 0, 9, 10, 100]),
}))
const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const XML = MADE.map((m) =>
  ev(m.type, 'x', { ThreadName: m.thread, Elapsed: m.ms, mStepStatus: m.status }, '', page(`${m.city === undefined ? '' : `<City>${escaped(m.city)}</City>`}${m.total === undefined ? '' : `<Total>${m.total}</Total>`}`)),
)
const trace = open(XML)
const quoted = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`

type Asked = [query: string, holds: (m: Made) => boolean]
const same = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase()
const ASKED: Asked[] = [
  ...['Flow', 'DB Query', 'When'].map((v): Asked => [`type=${quoted(v)}`, (m) => m.type === v]),
  ['thread!=portal', (m) => m.thread !== 'Portal'],
  ['is=problem', (m) => m.status === 'Fail'],
  ['status=*', (m) => m.status !== ''],
  ...[0, 1, 500, 12_000].flatMap((ms): Asked[] => [
    [`elapsed=${ms}ms`, (m) => m.ms === ms],
    [`elapsed>${ms}ms`, (m) => m.ms > ms],
    [`elapsed<=${ms / 1000}`, (m) => m.ms <= ms],
  ]),
  ...CITIES.flatMap((v): Asked[] => [
    [`City=${quoted(v)}`, (m) => same(m.city, v)],
    [`primary.City!=${quoted(v)}`, (m) => !!m.city && !same(m.city, v)],
  ]),
  ['City=*', (m) => !!m.city],
  ['City=*o*', (m) => /o/i.test(m.city ?? '')],
  ['City=/^[a-q]/', (m) => /^[a-q]/i.test(m.city ?? '')],
  ...[-3, 0, 9, 10].flatMap((n): Asked[] => [
    [`Total>${n}`, (m) => m.total !== undefined && m.total > n],
    [`Total<=${n}`, (m) => m.total !== undefined && m.total <= n],
  ]),
]
const expected = (holds: Asked[1]) => MADE.flatMap((m, i) => (holds(m) ? [i] : []))

describe('a search', () => {
  it('has every event where it is in the file', async () => {
    const t = await trace
    const file = new TextEncoder().encode(`<tracelog>${XML.join('\n')}</tracelog>`)
    expect(t.count).toBe(XML.length)
    XML.forEach((xml, i) => expect(new TextDecoder().decode(file.subarray(t.offset[i], t.offset[i] + t.length[i]))).toBe(xml))
  })
  it('finds the events that have what was asked, and no others', async () => {
    const t = await trace
    for (const [q, holds] of ASKED) expect(await found(t, q), q).toEqual(expected(holds))
  })
  it('stays right however AND, OR, NOT and brackets are combined, with any number of workers', async () => {
    const t = await trace
    const make = (deep: number): Asked => {
      if (deep === 0) return pick(ASKED)
      const [[a, isA], [b, isB]] = [make(deep - 1), make(deep - 1)]
      return pick<Asked>([
        [`(${a} ${b})`, (m) => isA(m) && isB(m)],
        [`(${a} OR ${b})`, (m) => isA(m) || isB(m)],
        [`NOT (${a} OR ${b})`, (m) => !(isA(m) || isB(m))],
        [`(${a} NOT ${b})`, (m) => isA(m) && !isB(m)],
      ])
    }
    for (let i = 0; i < 150; i++) {
      const [q, holds] = make(1 + random(3))
      expect(await found(t, q, 'table', 1 + random(4)), q).toEqual(expected(holds))
      // Without begins and ends the tree has the same rows.
      expect(await found(t, q, 'tree'), q).toEqual(expected(holds))
    }
  })
  it('finds each word that a plain look at the file finds', async () => {
    const t = await trace
    const raw = XML.map((xml) => xml.toLowerCase())
    const words = new Set(raw.flatMap((xml) => xml.split(/[^\p{L}\d]+/u)).filter((w) => w.length > 1))
    expect(words.size).toBeGreaterThan(300)
    for (const w of words) expect(await found(t, quoted(w)), w).toEqual(raw.flatMap((xml, i) => (xml.includes(w) ? [i] : [])))
  })
  it('gives the same results after another search as on its own', async () => {
    const t = await trace
    let before: Plan | undefined
    for (let i = 0; i < 60; i++) {
      const [[a, isA], [b, isB]] = [pick(ASKED), pick(ASKED)]
      const plan: Plan = planSearch(t, `${a} ${b}`, before)!
      await searchEvents(inputOf(t, plan), plan.leaves, 0, 1, (f) => addFound(plan, f))
      expect([...hitRows(t, plan, 'table')].flatMap((hit, k) => (hit ? [k] : [])), `${a} ${b}`).toEqual(expected((m) => isA(m) && isB(m)))
      before = plan
    }
  })

  // The text of an event is shown with its characters, so that is what people look for.
  it.each([
    ['an apostrophe, which Pega writes as &#39;', 'status = &#39;Open&#39;', '"status = \'Open\'"'],
    ['a letter written as a number', 'na&#xEF;ve', '"naïve"'],
    ['a > left as it is, beside an escaped &', 'x > 1 &amp; y', '"x > 1 & y"'],
    ['a <> of which only the < is escaped', 'a &lt;> b', '"a <> b"'],
    ['an escaped character that a pattern has a dot for', 'Q &amp; A', '/Q . A/'],
  ])('finds %s', async (_, xml, q) => expect(await found(await open([noted('other'), noted(xml)]), q)).toEqual([1]))
  it('finds each property of a query, whichever comes first in the event', async () => {
    const t = await open([noted('a</Note><City>b</City><Note>c'), noted('c</Note><City>a</City><Note>a'), noted('b')])
    expect(await found(t, 'City=b Note=c')).toEqual([0])
    expect(await found(t, 'Note=a Note=c')).toEqual([0, 1])
    expect(await found(t, 'Note=a NOT City=a')).toEqual([0])
    expect(await found(t, 'Note!=c')).toEqual([0, 1, 2])
    expect(await found(t, 'NOT Note=c')).toEqual([2])
  })
  it('finds a text however its characters are written', async () => {
    const CHARS = ['a', 'B', ' ', '&', '<', '>', '"', "'", 'ï', '€', '😀', ';', '#', 'lt']
    const NAMES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
    const write = (c: string): string => {
      const code = c.codePointAt(0)!
      const plain = NAMES[c] && c !== '>' && c !== "'" && c !== '"' ? NAMES[c] : c
      return c.length > 1 && c !== '😀' ? c : pick([plain, plain, NAMES[c] ?? plain, `&#${code};`, `&#x${code.toString(16)};`, `&#x${code.toString(16).toUpperCase()};`, c === '&' ? plain : `<![CDATA[${c}]]>`])
    }
    const texts = Array.from({ length: 200 }, () => Array.from({ length: 1 + random(6) }, () => pick(CHARS)))
    const xml = texts.map((chars) => noted(`[${chars.map(write).join('')}]`))
    const t = await open(xml)
    for (const chars of texts.slice(0, 80)) {
      const wanted = `[${chars.join('')}]`.toLowerCase()
      // As it is shown, or as the file has it.
      const holds = texts.flatMap((other, i) => (`[${other.join('')}]`.toLowerCase().includes(wanted) || xml[i].toLowerCase().includes(wanted) ? [i] : []))
      expect(await found(t, quoted(wanted)), wanted).toEqual(holds)
      expect(await found(t, `Note=${quoted(wanted)}`), wanted).toEqual(texts.flatMap((other, i) => (`[${other.join('')}]`.toLowerCase() === wanted ? [i] : [])))
    }
  })
  it('finds a long text, however its characters are written', async () => {
    const long = `${'select a from b where c = 1 and '.repeat(1000)}d = 'x'`
    const t = await open([noted(long.replaceAll("'", '&#39;')), noted(`${long.slice(0, -3)}&#39;y&#39;`), noted(long), noted(`<![CDATA[${long}]]>`)])
    expect(await found(t, quoted(long))).toEqual([0, 2, 3])
  })
  it('takes no text for another that only looks like it when escaped', async () => {
    const t = await open([noted('(&amp;lt;)'), noted('&#38;#39;'), noted('<![CDATA[&gt;]]>'), noted('&constructor;')])
    for (const q of ['"(<)"', '"\'"', '"<Note>>"', 'function']) expect(await found(t, q), q).toEqual([])
    expect(await found(t, '"&lt;"')).toEqual([0])
    expect(await found(t, '"&#39;"')).toEqual([1])
  })
  it('compares numbers that Java writes with an exponent', async () => expect(await found(await open([noted('5'), noted('1.0E7')]), 'Note>9')).toEqual([1]))
  it('finds a property on the primary page of an event with broken XML', async () => {
    const t = await open([noted('Open').replace('<PrimaryPageName>', '<Bad><b>x</Bad><PrimaryPageName>')])
    expect(await found(t, 'primary.Note=Open')).toEqual([0])
  })
  it('takes the text out of CDATA in a column', async () => {
    const t = await open([ev('DB Query', 'SQL', { DBTNote: '<![CDATA[a < b]]>' })])
    expect(await found(t, 'name="a < b"')).toEqual([0])
  })
})

describe('the events of a file', () => {
  const pages = page('<A>x</A>') + '<LocalVariables><pagedata><B>y</B></pagedata></LocalVariables>'
  const one = ev('Flow', 'one', { mStepStatus: 'Fail' }, 'inskey="K a"', pages)
  const next = [ev('Flow', 'two', { mStepStatus: 'Good' }, 'inskey="K b"', pages), ev('When', 'three')]
  it('are all there wherever one is cut off', () => {
    const start = one.indexOf('>') + 1 // within its first tag nothing tells that it is an event
    for (let at = start; at < one.length; at++) {
      const cut = one.slice(0, at)
      const xml = [cut, '\n', ...next]
      const { t, get, bytes } = index(xml)
      const slices = Array.from({ length: t.count }, (_, i) => new TextDecoder().decode(bytes.subarray(t.offset[i], t.offset[i] + t.length[i])))
      expect(slices, cut).toEqual([cut.trimEnd(), ...next])
      expect([...t.flags].map((f) => f & Flag.corrupt), cut).toEqual([Flag.corrupt, 0, 0])
      expect([get('eventName', 1), get('status', 1), get('eventName', 2)], cut).toEqual(['two', 'Good', 'three'])
      expect(index(xml, 1 + (at % 37)).t, cut).toEqual(t)
    }
  })
  it('can have a property with the name of an event', () => {
    const xml = [ev('Flow', 'x', {}, '', '<Page><TraceEvent>1</TraceEvent><Sequence>7</Sequence><TraceEvent/><A><TraceEvent><B>1</B></TraceEvent></A></Page>'), ev('When', 'y')]
    const { t } = index(xml)
    expect([t.count, ...t.flags]).toEqual([2, 0, 0])
  })
  it('have their pages known however broken their XML is', () => {
    const PIECES = ['<a>', '</a>', '<b>', '</b>', '<b/>', 'x < 2', '<c', '</c', '<![CDATA[</a>]]>', '<!-- <a> -->', pages, pages, '<A>x</A>']
    for (let n = 0; n < 2000; n++) {
      const xml = ev('Flow', 'x', {}, '', Array.from({ length: 1 + random(8) }, () => pick(PIECES)).join(''))
      const { t } = index([xml, ev('When', 'y')])
      const holders = new Set<string>()
      eachValue(xml, ({ holder }) => holders.add(holder))
      expect(t.count, xml).toBe(2)
      expect([(t.flags[0] & Flag.primary) !== 0, (t.flags[0] & Flag.locals) !== 0], xml).toEqual([holders.has('primary'), holders.has('local')])
    }
  })
  it('that are not complete are named on the page', async () => {
    const cut = (xml: string) => xml.replace('</TraceEvent>', '')
    app.show(await open([ev('Flow', 'one'), ev('Flow', 'two')]))
    expect(app.error).toBe('')
    const t = await open([cut(ev('Flow', 'one')), cut(ev('Flow', 'two')), ev('Flow', 'three')])
    app.show(t)
    expect(app.error).toMatch(/^x has 2 events without their end/)
    expect(await found(t, 'is=incomplete')).toEqual([0, 1])
  })
  it('are all there when one of them has no end', async () => {
    const t = await open([ev('Flow', 'one'), ev('Flow', 'two').replace('</TraceEvent>', ''), ev('Flow', 'three', { mStepStatus: 'Fail' }), ev('Flow', 'four')])
    expect(await found(t, 'is=problem')).toEqual([2])
  })
  it('are paired by name when an end is missing', async () => {
    const t = await open([activity('Begin', 'A'), activity('Begin', 'B'), activity('End', 'A')])
    expect([...t.partner]).toEqual([2, -1, 0])
  })
  it('are not paired with one of another name', async () => {
    const t = await open([activity('Begin', 'B'), activity('End', 'A'), activity('End', 'B')])
    expect([...t.partner]).toEqual([2, -1, 0])
    const blank = await open([activity('Begin', 'A'), step('Begin', 1), step('End', 1, { EventKey: 'C x' }), activity('End', 'A')])
    expect([...blank.partner]).toEqual([3, 2, 1, 0])
  })
  it('are paired when their names differ only in letter case', async () => {
    const t = await open([activity('Begin', 'Save'), activity('Begin', 'Other'), activity('End', 'SAVE', { Elapsed: 10 })])
    expect([...t.partner]).toEqual([2, -1, 0])
    expect(t.own[2]).toBeCloseTo(0.01)
  })
  it('have the right depth however deep they are', async () => {
    const t = await open(Array.from({ length: 66_000 }, (_, i) => step('Begin', i)))
    expect(t.depth[65_999]).toBe(65_999)
  })
})

describe('a number', () => {
  /** Values of a column whose count differs from what choosing them lists. */
  async function wrong(t: Trace, mode: Mode): Promise<string[]> {
    const out: string[] = []
    for (const col of TEXT_COLUMNS) {
      for (const { id, count } of valueCounts(t, mode, col)) {
        const opens = (await found(t, setField('', fieldFor(col), [t.strings[id]]), mode)).length
        if (opens !== count) out.push(`${col}=${t.strings[id]} says ${count}, opens ${opens}`)
      }
    }
    return out
  }
  const steps = [step('Begin', 1, { StepMethod: 'Call' }), ev('DB Query', 'SQL', { DBTNote: 'Q' }), step('End', 1, { StepMethod: 'Call', mStepStatus: 'Good' }), step('Begin', 2), step('End', 2, { mStepStatus: 'Fail' })]

  it('beside a value to filter by is the number of rows it lists', async () => {
    expect(await wrong(await trace, 'table')).toEqual([])
    for (const mode of ['table', 'tree'] as const) expect(await wrong(await open(steps), mode), mode).toEqual([])
  })
  it('counts values that differ only in letter case together, as choosing one lists both', async () => {
    expect(await wrong(await open([ev('Flow', 'x', { StepMethod: 'Java' }), ev('Flow', 'x', { StepMethod: 'java' })]), 'table')).toEqual([])
  })
  it('counts a value in the tree that only the end of a step has', async () => {
    const paged = (kind: 'Begin' | 'End', n: number, name: string) => step(kind, n, { StepPageName: name })
    expect(await wrong(await open([paged('Begin', 1, 'A'), paged('End', 1, 'A'), paged('Begin', 2, 'B'), paged('End', 2, 'A')]), 'tree')).toEqual([])
  })
  it.each<TextColumn>(['name', 'type'])('in Hotspots by %s is the number of events that a click lists', async (by) => {
    const t = await open([activity('Begin', 'Save'), activity('End', 'Save', { Elapsed: 10 })])
    app.show(t)
    app.search('type=Flow') // what is filtered elsewhere does not change the totals
    app.setView('overview')
    const [top] = totalsBy(t, by)
    app.listTotal(by, t.strings[top.id])
    await vi.waitFor(() => expect(app.query).toContain(by))
    expect(app.view).toBe('tree')
    expect(app.hitRows).toHaveLength(top.count)
  })
  it('in Hotspots is right when a begin and its end differ, and in letter case', async () => {
    const named = (kind: 'Begin' | 'End', n: number, name: string, ms = 0) => step(kind, n, { StepPageName: name, StepMethod: pick(['Java', 'java']), ...(ms && { Elapsed: ms }) })
    const t = await open([named('Begin', 1, 'A'), named('End', 1, 'B', 10), named('Begin', 2, 'b'), named('End', 2, 'B', 20), step('Begin', 3), named('End', 3, 'A', 40)])
    for (const col of TEXT_COLUMNS) {
      for (const g of totalsBy(t, col)) {
        const rows = await found(t, setField('', fieldFor(col), [t.strings[g.id]]), 'tree')
        expect(rows, `${col}=${t.strings[g.id]}`).toHaveLength(g.count)
        expect(rows.reduce((sum, i) => sum + t.own[t.partner[i]], 0), `${col}=${t.strings[g.id]}`).toBeCloseTo(g.own)
      }
    }
    expect(ownTime(t)).toEqual({ rows: 3, own: expect.closeTo(0.07) })
  })

  const total = (t: Trace) => totalsBy(t, 'type').reduce((sum, g) => sum + g.own, 0)
  it('of own time adds up to the time of the whole', async () => {
    const t = await open([activity('Begin', 'A'), step('Begin', 1), ev('DB Query', 'SQL', { Elapsed: 300 }), step('End', 1, { Elapsed: 400 }), activity('End', 'A', { Elapsed: 1000 })])
    expect(total(t)).toBeCloseTo(1)
  })
  it('of own time counts nothing twice when a step has no time', async () => {
    const t = await open([activity('Begin', 'A'), step('Begin', 1), ev('DB Query', 'SQL', { Elapsed: 300 }), step('End', 1), activity('End', 'A', { Elapsed: 1000 })])
    expect(total(t)).toBeCloseTo(1)
    const cut = await open([activity('Begin', 'A'), step('Begin', 1), step('Begin', 2), ev('DB Query', 'SQL', { Elapsed: 300 }), activity('End', 'A', { Elapsed: 1000 })])
    expect(total(cut)).toBeCloseTo(1)
  })
  it.each([
    ['has no end', { Elapsed: 400 }, null, 0.6],
    ['has no end, and less time than what it contains', { Elapsed: 0 }, null, 0.7],
    ['has an end with the time', { Elapsed: 400 }, { Elapsed: 400 }, 0.6],
    ['has an end without a time', { Elapsed: 400 }, {}, 0.6],
  ])('of own time leaves out a step once when its begin has a time and it %s', async (_, begin, end, own) => {
    const t = await open([activity('Begin', 'A'), step('Begin', 1, begin), ev('DB Query', 'SQL', { Elapsed: 300 }), ...(end ? [step('End', 1, end)] : []), activity('End', 'A', { Elapsed: 1000 })])
    expect(t.own[t.count - 1]).toBeCloseTo(own)
    expect(t.children[t.count - 1]).toBeCloseTo(1 - own)
  })
  it('of own time is not taken for unknown when it is a second below zero', async () => {
    const t = await open([activity('Begin', 'A'), ev('DB Query', 'SQL', { Elapsed: 2000 }), activity('End', 'A', { Elapsed: 1000 })])
    expect(await found(t, 'own=* type=Activity')).toEqual([2])
  })
})
