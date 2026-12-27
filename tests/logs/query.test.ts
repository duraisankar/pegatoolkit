import { describe, expect, it } from 'vitest'
import { addText, doubts, highlights, matcher, parseQuery, picked, quote, setField, splitPipe, suggestFields, valueAt } from '#tools/logs/core/query.ts'

const bare = (q: string) => JSON.parse(JSON.stringify(parseQuery(q), (k, v) => (['from', 'to', 'wrapped'].includes(k) ? undefined : v)))
const text = (t: string, place = 'any') => ({ type: 'text', text: t, place })
const field = (f: string, ...values: string[]) => ({ type: 'field', field: f, values })

describe('query language', () => {
  it('reads words, quotes, fields and patterns', () => {
    expect(parseQuery('  ')).toBeNull()
    expect(bare('access token')).toEqual({ type: 'and', parts: [text('access'), text('token')] })
    expect(bare('"access  token"')).toEqual(text('access  token'))
    expect(bare('LEVEL:error,warn')).toEqual(field('level', 'error', 'warn'))
    expect(bare('operator:"Ann, Lee",Bo')).toEqual(field('user', '"Ann, Lee"', 'Bo'))
    expect(bare('/time ?out \\d+/')).toEqual({ type: 'regex', source: 'time ?out \\d+', place: 'any' })
    expect(bare('message:"a b"')).toEqual(text('a b', 'message'))
    expect(bare('stack:/x y/')).toEqual({ type: 'regex', source: 'x y', place: 'stack' })
  })
  it('reads what Splunk does', () => {
    const l = field('level', 'ERROR')
    for (const q of ['level=ERROR', 'level = ERROR', 'level= ERROR', 'level =ERROR', 'level==ERROR', 'level:ERROR']) expect(bare(q), q).toEqual(l)
    expect(bare('level="A B"')).toEqual(field('level', '"A B"'))
    expect(bare('user!=Bo')).toEqual({ ...field('user', 'Bo'), differs: true })
    for (const q of ['level IN (A, "b c",D*)', 'level IN(A,"b c", D*)']) expect(bare(q), q).toEqual(field('level', 'A', '"b c"', 'D*'))
    expect(bare('NOT level IN (A)')).toEqual({ type: 'not', part: field('level', 'A') })
    expect(bare('fail*')).toEqual(text('fail'))
    expect(bare('fail*ed')).toEqual({ type: 'regex', source: 'fail\\S*ed', place: 'any' })
    expect(bare('"SELECT *"')).toEqual(text('SELECT *'))
    expect(bare('message="*a b*" | stats count')).toEqual(text('*a b*', 'message'))
    expect(splitPipe('a "b|c" /x|y/ | top user | head 1')).toEqual(['a "b|c" /x|y/ ', ' top user | head 1'])
    expect(() => parseQuery('level IN (A')).toThrow(/not closed/)
  })
  it('puts OR below AND, and brackets above both', () => {
    expect(bare('a b OR c')).toEqual({ type: 'or', parts: [{ type: 'and', parts: [text('a'), text('b')] }, text('c')] })
    expect(bare('a AND (b OR c)')).toEqual({ type: 'and', parts: [text('a'), { type: 'or', parts: [text('b'), text('c')] }] })
    expect(bare('-level:info NOT x -(a b)')).toEqual({
      type: 'and',
      parts: [{ type: 'not', part: field('level', 'info') }, { type: 'not', part: text('x') }, { type: 'not', part: { type: 'and', parts: [text('a'), text('b')] } }],
    })
  })
  it('takes text from a log as it is', () => {
    for (const t of ['Obj-Open', 'java.lang.Thread.run(Thread.java:1583)', '/prweb/PRAuth/app', 'https://x.y/z', 'a-b', '09:00:01', 'x=(y)', '-']) expect(bare(t), t).toEqual(text(t))
  })
  it.each([['"open', /quote/], ['(a', /not closed/], ['a)', /too many/], ['level:', /value after/], ['a OR', /after OR/], ['OR a', /before OR/], ['()', /empty/], ['/(/', /not valid/], ['NOT', /after NOT/]])('explains %s', (q, message) => {
    expect(() => parseQuery(q)).toThrow(message)
  })
  it('takes a pattern as a value', () => {
    expect(bare('level=/err|warn/ x')).toEqual({ type: 'and', parts: [field('level', '/err|warn/'), text('x')] })
    expect(bare('level IN (/err/, INFO, /x y/)')).toEqual(field('level', '/err/', 'INFO', '/x y/'))
    expect(matcher('level', ['/^err|warn/'])('WARNING')).toBe(true)
    for (const q of ['level=/(/', 'level IN (a, /(/)']) expect(() => parseQuery(q), q).toThrow(/not valid/)
  })
  it('compares numbers, and says so when a field has none', () => {
    for (const q of ['kpi>2000', 'kpi > 2000']) expect(bare(q), q).toEqual({ ...field('kpi', '2000'), order: '>' })
    expect(() => parseQuery('level>3')).toThrow(/level is not a number/)
    expect(() => parseQuery('kpi>high')).toThrow(/Add a number/)
    for (const t of ['List<String>', 'a->b', '"level>3"']) expect(bare(t), t).toEqual(text(t.replaceAll('"', '')))
  })
  it('tells what may be wrong with a query that finds nothing', () => {
    expect(doubts('levle=ERROR x')).toEqual([expect.stringContaining('There is no field levle')])
    expect(doubts('"INFO  web-1 - Hello"')).toEqual([expect.stringContaining('one part of an entry')])
    expect(doubts('level=ERROR timeout -(x=1 OR "a b")')).toEqual([])
  })
  it('matches values', () => {
    const m = (f: 'logger', ...v: string[]) => matcher(f, v)
    expect(m('logger', 'demo')('com.example.Demo')).toBe(true)
    expect(m('logger', 'com.*')('com.example.Demo')).toBe(true)
    expect(m('logger', 'exam')('com.example.Demo')).toBe(false)
    expect(m('logger', '"a*"')('ab')).toBe(false)
    expect(m('logger', '*')('')).toBe(false)
    expect(m('logger', '""')('')).toBe(true)
    expect(m('logger', 'a.c*')('abcd')).toBe(false)
  })
})

describe('changing a query from the facets', () => {
  it('adds, replaces and removes a field', () => {
    expect(setField('', 'level', ['ERROR'])).toBe('level=ERROR')
    expect(setField('timeout level:ERROR "a  b"', 'level', ['ERROR', 'WARN'])).toBe('timeout "a  b" level IN (ERROR, WARN)')
    expect(setField('x level IN (ERROR, WARN) y', 'level', ['WARN'])).toBe('x y level=WARN')
    expect(setField('timeout level = ERROR', 'level', [])).toBe('timeout')
    expect(setField('x user!=Bo', 'user', [], ['Bo', 'Ann Lee'])).toBe('x NOT user IN (Bo, "Ann Lee")')
    expect(setField('level=ERROR AND x', 'level', [])).toBe('x')
    expect(setField('x AND level=ERROR AND y', 'level', [])).toBe('x AND y')
  })
  it('leaves the commands after a | alone', () => {
    expect(setField('x level=A | stats count by level', 'level', ['B'])).toBe('x level=B | stats count by level')
    expect(setField('| top user', 'level', ['B'])).toBe('level=B | top user')
    expect(setField('"a|b" | top user', 'level', [])).toBe('"a|b" | top user')
  })
  it('keeps an OR together', () => {
    expect(setField('a OR b', 'level', ['ERROR'])).toBe('(a OR b) level=ERROR')
    expect(setField(setField('a OR b', 'level', ['ERROR']), 'level', [])).toBe('(a OR b)')
    expect(parseQuery(setField('(a) OR (b)', 'level', ['X']))!.type).toBe('and')
  })
  it('never writes a query that means something else', () => {
    for (const v of ['a b', 'a|b', 'a=b', 'x"y', 'c:\\d', 'a,b', '(z)', 'st*r', '', '/a/', 'cause: x']) {
      const q = setField('word', 'cause', [v], [])
      expect(picked(q, 'cause').only, q).toEqual([v])
      expect(matcher('cause', (parseQuery(q) as any).parts[1].values)(v), q).toBe(true)
      expect(quote(v)).toBeTruthy()
    }
  })
  it('adds a text, once, and keeps the rest', () => {
    expect(addText('', 'JNDI')).toBe('"JNDI"')
    expect(addText('level=ERROR | top user', 'a b', true)).toBe('level=ERROR NOT "a b" | top user')
    expect(addText('a OR b', 'c')).toBe('(a OR b) "c"')
    expect(addText('x "', 'c')).toBe('"c"')
    expect([addText('x jndi', 'JNDI'), addText('NOT x', 'X', true), addText('x', 'x', true)]).toEqual(['x jndi', 'NOT x', 'x NOT "x"'])
    for (const t of ['level=ERROR', 'OR', '-x', 'say "hi" c:\\d', 'a|b', '/x/', 'st*r', '(']) expect(bare(addText('', t)), t).toEqual(text(t))
  })
  it('tells what is picked', () => {
    expect(picked('level:a,b -level:c level!=e (level:d OR x) | top level', 'level')).toEqual({ only: ['a', 'b'], not: ['c', 'e'] })
    expect(picked('level:"', 'level')).toEqual({ only: [], not: [] })
  })
})

describe('help while typing', () => {
  it('suggests fields', () => {
    const [s] = suggestFields('x -ru', 5, false)
    expect(s).toMatchObject({ query: 'x -rule=', at: 8 })
    expect(suggestFields('level:e', 7, false)).toEqual([])
  })
  it('knows the value at the cursor', () => {
    expect(valueAt('x level:er', 10)).toEqual({ field: 'level', typed: 'er', from: 8 })
    expect(valueAt('level:"a b",wa', 14)).toEqual({ field: 'level', typed: 'wa', from: 12 })
    expect(valueAt('-user:"Ann L', 12)).toEqual({ field: 'user', typed: 'Ann L', from: 6 })
    expect(valueAt('user IN (Bo, An', 15)).toEqual({ field: 'user', typed: 'An', from: 13 })
    expect(valueAt('level!=IN', 9)).toEqual({ field: 'level', typed: 'IN', from: 7 })
    expect(valueAt('hello', 5)).toBeNull()
  })
  it('highlights what has to match, not what must not', () => {
    expect(highlights('foo -bar "a b" level:x /q+/')).toEqual([{ text: 'foo', regex: false }, { text: 'a b', regex: false }, { text: 'q+', regex: true }])
  })
})
