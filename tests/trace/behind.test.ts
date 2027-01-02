/**
 * The buttons beside a value in the details: what they ask for has to find
 * every event with that value in that place, and no other. What has it is
 * worked out from what was written to the file.
 */
import { describe, expect, it } from 'vitest'
import { askedFor } from '#tools/trace/core/behind.ts'
import { eachValue } from '#tools/trace/core/properties.ts'
import { excludeValue, parseQuery, setField } from '#tools/trace/core/query.ts'
import { addFound, hitRows, inputOf, planSearch, searchEvents } from '#tools/trace/core/search.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { readEvent, type Trace } from '#tools/trace/core/trace.ts'

let seed = 11
const random = (n: number) => Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n)
const pick = <T>(list: T[]) => list[random(list.length)]
const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const VALUES = ['Oslo', 'oslo', 'New York', 'a < b', 'Q&A', '"quoted"', 'Zürich', 'x* (1), y', '*', '', ' padded ', '-1', '/a/', 'a=b', 'a|b', 'OR', 'back\\slash', 'a\tb', '20260101T101500.000 GMT', '1.0E7']
/** Each place that a value can have, with the XML around it. The same names are on both pages and in the event itself. */
const PLACES: Record<string, (v: string) => string> = {
  'event ThreadName': (v) => `<ThreadName>${v}</ThreadName>`,
  'event NodeName': (v) => `<NodeName>${v}</NodeName>`,
  'event City': (v) => `<City>${v}</City>`,
  'event status': (v) => `<status>${v}</status>`,
  'event optional': (v) => `<OptionalProperties><pagedata><City>${v}</City></pagedata></OptionalProperties>`,
  'primary City': (v) => primary(`<City>${v}</City>`),
  'primary Address.City': (v) => primary(`<Address><City>${v}</City></Address>`),
  'primary list 1': (v) => primary(`<Items REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><City>${v}</City></rowdata></Items>`),
  'primary list 2': (v) => primary(`<Items REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="2"><City>${v}</City></rowdata></Items>`),
  'primary group': (v) => primary(`<Groups REPEATINGTYPE="PageGroup"><rowdata REPEATINGINDEX="A.b-c"><City>${v}</City></rowdata></Groups>`),
  'param City': (v) => `<ParameterPageName>=unnamed=</ParameterPageName><ParameterPageContent><pagedata><City>${v}</City></pagedata></ParameterPageContent>`,
  'local City': (v) => `<LocalVariables><pagedata><City>${v}</City></pagedata></LocalVariables>`,
}
const primary = (inner: string) => `<PrimaryPageName>${pick(['pyWorkPage', 'Other'])}</PrimaryPageName><PrimaryPageContent><pagedata>${inner}</pagedata></PrimaryPageContent>`

const MADE = Array.from({ length: 500 }, () => ({ place: pick(Object.keys(PLACES)), value: pick(VALUES) }))
const open = (inner: string[]) => indexTrace(new Blob([`<tracelog>${inner.map((s, i) => `<TraceEvent><Sequence>${i}</Sequence><EventType>Flow</EventType>${s}</TraceEvent>`).join('\n')}</tracelog>`]), 'x')
const trace = open(MADE.map(({ place, value }) => PLACES[place](escaped(value))))

async function found(t: Trace, query: string): Promise<number[]> {
  const plan = planSearch(t, query)!
  await searchEvents(inputOf(t, plan), plan.leaves, 0, 1, (f) => addFound(plan, f))
  return [...hitRows(t, plan, 'table')].flatMap((hit, i) => (hit ? [i] : []))
}
/** What the buttons of the last value in an event ask for. */
async function lastAsked(t: Trace, event: number) {
  let asked: ReturnType<typeof askedFor> = null
  eachValue(await readEvent(t, event), (place, text) => void (asked = askedFor(place, text())))
  return asked as ReturnType<typeof askedFor>
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

describe('filtering by a value of an event', () => {
  it('finds all events with that value in that place and no others, and excluding it all others', async () => {
    const t = await trace
    const done = new Set<string>()
    for (const [i, { place, value }] of MADE.entries()) {
      if (done.size === done.add(`${place} ${value}`).size) continue
      const asked = await lastAsked(t, i)
      expect(asked, `${place} ${value}`).not.toBeNull()
      const has = MADE.map((m) => m.place === place && same(m.value, value))
      const where = (holds: boolean) => has.flatMap((h, k) => (h === holds ? [k] : []))
      expect(await found(t, setField('', asked!.field, [asked!.value])), `${place} ${value}`).toEqual(where(true))
      expect(await found(t, excludeValue('', asked!.field, asked!.value)), `not ${place} ${value}`).toEqual(where(false))
    }
    expect(done.size).toBeGreaterThan(150)
  })

  it('is written as people would type it', async () => {
    const written = async (place: string, value = 'Oslo') => {
      const asked = await lastAsked(await open([PLACES[place](value)]), 0)
      return setField('', asked!.field, [asked!.value])
    }
    expect(await written('event ThreadName')).toBe('thread=Oslo')
    expect(await written('event status')).toBe('event.status=Oslo')
    expect(await written('primary City', 'New York')).toBe('primary.City="New York"')
    expect(await written('primary list 2')).toBe('primary.Items(2).City=Oslo')
    expect(await written('param City', '')).toBe('param.City=""')
  })

  it('is not offered when a query can not say exactly what is asked', async () => {
    const at = async (inner: string) => lastAsked(await open([inner]), 0)
    expect(await at(PLACES['primary City']('two\nlines'))).toBeNull()
    expect(await at(PLACES['primary City']('two&#13;lines'))).toBeNull()
    for (const key of ['a b', 'a(b', 'a)b', 'a=b', 'a&quot;b']) {
      expect(await at(primary(`<Groups><rowdata REPEATINGINDEX="${key}"><City>x</City></rowdata></Groups>`)), key).toBeNull()
    }
    expect(await at('<a:City>x</a:City>')).toBeNull()
    expect(await at('<Größe>x</Größe>')).toBeNull()
  })
})

describe('excluding a value', () => {
  it.each([
    ['', 'NOT primary.City=Oslo'],
    ['type=Flow', 'type=Flow NOT primary.City=Oslo'],
    ['a OR b', '(a OR b) NOT primary.City=Oslo'],
    ['primary.City=O*', 'primary.City=O* NOT primary.City=Oslo'],
    ['NOT primary.City=*x', 'NOT primary.City=*x NOT primary.City=Oslo'],
    ['primary.City=oslo type=Flow', 'type=Flow NOT primary.City=Oslo'],
    ['primary.City IN (Oslo, Rome)', 'primary.City IN (Oslo, Rome) NOT primary.City=Oslo'],
    ['x NOT primary.City=Oslo', 'x NOT primary.City=Oslo'],
    ['"open', 'NOT primary.City=Oslo'],
  ])('from %s keeps the rest as it is written', (query, expected) => {
    const made = excludeValue(query, '.primary.City', 'Oslo')
    expect(made).toBe(expected)
    expect(() => parseQuery(made)).not.toThrow()
  })
})
