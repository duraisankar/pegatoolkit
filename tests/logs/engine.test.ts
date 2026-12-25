import { describe, expect, it } from 'vitest'
import { cell, toCsv, toLogs, toText } from '#tools/logs/core/export.ts'
import { template } from '#tools/logs/core/groups.ts'
import { openLogs } from '#tools/logs/core/open.ts'
import { ask, found, HASH, line, open, REQ, STACK } from './helpers.ts'

const status = (free: string) => ['System date: x', 'Total memory: 8,000', `Free memory: ${free}`, 'Requestor count: 3', 'Current number of threads: 9']
const FILES = {
  'web-0.PegaRULES.log': [
    line('09:00:00,000', 'System Start Date: today'), // 0
    line('09:00:01,000', 'Loading order 17', { user: 'Ann', req: REQ, app: 'Shop:1' }), // 1
    line('09:00:02,000', 'Order 17 failed', { level: 'ERROR', user: 'Ann', req: REQ, app: 'Shop:1' }), // 2
    ...STACK,
    line('09:00:02,001', HASH, { level: 'ERROR', user: 'Ann', req: REQ, app: 'Shop:1' }),
    line('09:00:04,000', 'Order 18 failed', { level: 'ERROR', user: 'Bo', app: 'Shop:1' }), // 4
    ...STACK,
    line('09:00:05,000', ''), // 5
    ...status('6,000'),
  ].join('\n'),
  'batch-0.PegaRULES.log': [
    line('09:00:03,000', 'Slow ÅNGSTRÖM query', { level: 'WARN', app: 'Batch:1' }), // 3
    line('09:00:06,000', 'PegaRULES shutdown complete', { level: 'DEBUG' }), // 6
  ].join('\n'),
}

describe('searching', () => {
  it.each<[string, number[]]>([
    ['', [0, 1, 2, 3, 4, 5, 6]],
    ['ORDER', [1, 2, 4]],
    ['"order 17"', [1, 2]],
    ['refused', [2, 4]],
    ['message:refused', []],
    ['stack:refused', [2, 4]],
    ['stack:order', [2, 4]],
    ['ångström', [3]],
    ['ann', [1, 2]],
    ['level:error', [2, 4]],
    ['-level:error,info', [3, 6]],
    ['level:error user:bo', [4]],
    ['user:bo OR level:warn', [3, 4]],
    ['user:*', [1, 2, 4]],
    ['user:""', [0, 3, 5, 6]],
    ['rule:loadorder', [2, 4]],
    ['-rule:loadorder order', [1]],
    ['exception:RuntimeException', [2, 4]],
    ['cause:*ConnectException*', [2, 4]],
    ['hash:abc123', [2]],
    ['node:batch-0', [3, 6]],
    ['/order 1[78] f/', [2, 4]],
    ['/^loading/', [1]],
    ['nothing like this', []],
    [`requestor:${REQ}`, [1, 2]],
    ['order (user:ann OR user:bo) -message:loading', [2, 4]],
    ['user!=Ann', [4]],
    ['NOT user=Ann', [0, 3, 4, 5, 6]],
    ['level IN (error, warn)', [2, 3, 4]],
    ['ord*fail*', []],
    ['l*ing', [1]],
  ])('%s', async (q, rows) => {
    const { engine } = await open(FILES)
    expect(await found(engine, q)).toEqual(rows)
    expect(await found(engine, q)).toEqual(rows) // from memory
  })
  it('does not match across two texts', async () => {
    const { engine } = await open({ a: [line('09:00:00,000', 'abc'), line('09:00:01,000', 'def')].join('\n') })
    expect(await found(engine, 'cd')).toEqual([])
    expect(await found(engine, '"c\\u0000d"')).toEqual([])
  })
  it('keeps to a stretch of time, both ends included', async () => {
    const { engine } = await open(FILES)
    const at = (s: number) => Date.UTC(2026, 0, 5, 9, 0, s)
    const r = await ask(engine, '', { range: [at(1), at(3)] })
    expect(Array.from(engine.matched)).toEqual([1, 2, 3])
    expect(r.extent).toEqual([at(1), at(3)])
    expect((await ask(engine, 'zzz')).extent).toBeNull()
  })
  it('counts a facet as if its own filter was not there', async () => {
    const { engine } = await open(FILES)
    const facets = (['level', 'user', 'rule', 'node'] as const).map((field) => ({ field, find: '', limit: 10 }))
    const r = await ask(engine, 'level:error user:ann', { facets })
    expect(r.count).toBe(1)
    expect(r.facets[0].values).toEqual([{ value: 'ERROR', count: 1 }, { value: 'INFO', count: 1 }])
    expect(r.facets[1].values).toEqual([{ value: 'Ann', count: 1 }, { value: 'Bo', count: 1 }])
    expect(r.facets[2].values.map((v) => v.value)).toEqual(['loadorder (Activity)', 'setdefaults (Data Transform)'])
    expect(r.facets[3].values).toEqual([{ value: 'web-0', count: 1 }])
    const cut = (await ask(engine, '', { facets: [{ field: 'level', find: 'r', limit: 1 }] })).facets[0]
    expect(cut).toEqual({ field: 'level', values: [{ value: 'ERROR', count: 2 }], total: 2 })
  })
  it('offers the values that the rest of a query leaves, and keeps the last search', async () => {
    const { engine } = await open(FILES)
    await ask(engine, 'level:error user:ann')
    expect(await engine.choices('level:error user:ann', null, 'user', '', 1)).toEqual({ field: 'user', values: [{ value: 'Ann', count: 1 }], total: 2 })
    expect((await engine.choices('level:error', null, 'level', 'warn', 9)).values).toEqual([{ value: 'WARN', count: 1 }])
    const at = (s: number) => Date.UTC(2026, 0, 5, 9, 0, s)
    expect((await engine.choices('', [at(3), at(4)], 'level', '', 9)).values.map((v) => v.value)).toEqual(['ERROR', 'WARN'])
    expect(Array.from(engine.matched)).toEqual([2])
  })
  it('tells the levels of the log, and a blank one only when an entry has none', async () => {
    expect((await open(FILES)).engine.levels().sort()).toEqual(['DEBUG', 'ERROR', 'INFO', 'WARN'])
    const { engine } = await open({ a: ['the end of an older entry', line('09:00:00,000', 'a'), line('09:00:01,000', 'b', { level: 'WARN' })].join('\n') })
    expect(engine.levels()).toEqual(['INFO', 'WARN', ''])
    expect(await found(engine, 'level IN (INFO, "")')).toEqual([0, 1])
  })
  it('puts every entry in the histogram once', async () => {
    const { engine } = await open(FILES)
    for (const bars of [1, 3, 100, 5000]) expect((await ask(engine, '', { bars })).histogram.counts.reduce((a, b) => a + b)).toBe(7)
  })
  it('starts bars on whole hours of the clock that is shown', async () => {
    const { engine } = await open({ a: [line('00:10:00,000', 'a'), line('23:50:00,000', 'b')].join('\n') })
    const { from, step } = (await ask(engine, '', { bars: 24, ahead: 5.5 * 3_600_000 })).histogram
    expect([step, (from + 5.5 * 3_600_000) % step]).toEqual([3_600_000, 0])
  })
  it('gives rows, details and places', async () => {
    const { engine } = await open(FILES)
    await ask(engine, 'order')
    const [row] = await engine.rows([1, 99], ['user'])
    expect(row).toMatchObject({ row: 2, message: 'Order 17 failed', below: STACK.length, fields: { user: 'Ann' } })
    expect(await engine.details(2)).toMatchObject({ body: STACK.join('\n'), line: 3, file: 'web-0.PegaRULES.log' })
    expect([engine.placeOf(4), engine.placeOf(3), engine.placeOf(6)]).toEqual([2, 2, 3])
    expect([engine.nextError(-1, 1), engine.nextError(1, 1), engine.nextError(2, 1), engine.nextError(1, -1)]).toEqual([1, 2, -1, -1])
    await ask(engine, '')
    expect((await engine.rows([5], []))[0].message).toContain('Free memory: 6,000')
  })
  it('cuts a long message in a row, and says so, unless asked for it in full', async () => {
    const long = 'word '.repeat(400) + 'end'
    const { engine } = await open({ a: line('09:00:00,000', long) })
    await ask(engine)
    expect((await engine.rows([0], []))[0].message).toMatch(/^word .{500,600}…$/)
    expect((await engine.rows([0], [], true))[0].message).toBe(long)
  })
})

describe('groups', () => {
  it('hides what differs between messages', () => {
    expect(template("Job 12 at 2026-01-05T09:00:00.008Z(GMT) by HDEMO00000000000000000000000000001 id 3ef5bb24-abaa-420d-9ebd-492d1ad4cd60, 1.5 s")).toBe('Job # at <time> by <id> id <id>, # s')
    expect(template('Date: Thu, 24 Dec 2026 19:19:18 GMT, or Wed Dec 23 13:19:37 GMT 2026.')).toBe('Date: <time>, or <time>.')
    expect(template('ACCESSCONTROLPOLICYCONDITION')).toBe('ACCESSCONTROLPOLICYCONDITION')
  })
  it('joins entries that differ only in that, and can be searched by', async () => {
    const { log, engine } = await open(FILES)
    await ask(engine)
    const { groups, total } = await engine.groups(true, 10)
    expect(total).toBe(1)
    expect(groups[0]).toMatchObject({ count: 2, title: 'Order # failed', exception: 'java.lang.RuntimeException', nodes: ['web-0'], users: 2, row: 4 })
    expect(groups[0].spark.reduce((a, b) => a + b)).toBe(2)
    expect(await found(engine, `group:${groups[0].id}`)).toEqual([2, 4])
    await ask(engine)
    expect(await engine.groups(false, 2)).toMatchObject({ total: 6, entries: log.count })
    expect((await (await open(FILES)).engine.groups(true, 1)).groups).toEqual([])
  })
})

describe('exporting', () => {
  it('writes cells that a spreadsheet shows and does not run', () => {
    expect([cell('a'), cell('a,"b"'), cell('=1+1'), cell('-x\ny')]).toEqual(['a', '"a,""b"""', "'=1+1", '"\'-x\ny"'])
  })
  it('writes a table', async () => {
    const { log } = await open(FILES)
    const csv = await (await toCsv(log, Uint32Array.of(2, 3), { shown: '', written: 'UTC' })).text()
    expect(csv).toMatch(/^\ufeff?Time,Level,Node/)
    expect(csv).toContain('"2026-01-05 09:00:02,000",ERROR,web-0,')
    const moved = await (await toCsv(log, Uint32Array.of(2, 3), { shown: 'Asia/Kolkata', written: 'UTC' })).text()
    expect(moved).toMatch(/^\ufeff?Time \(Asia\/Kolkata\),Level,Node/)
    expect(moved).toContain('"2026-01-05 14:30:02,000",ERROR,web-0,')
  })
  it('writes logs that open again with the same entries', async () => {
    const { log, sources, engine } = await open(FILES)
    const all = await toLogs(log, sources, Uint32Array.from({ length: log.count }, (_, i) => i))
    expect(all.zip).toBe(true)
    const again = (await openLogs([{ name: 'x.zip', blob: all.blob }])).log
    expect(again.files.map((f) => [f.name, f.node]).sort()).toEqual([['batch-0.PegaRULES.txt', 'batch-0'], ['web-0.PegaRULES.txt', 'web-0']])
    expect(again.files.map((f) => f.size).sort()).toEqual(log.files.map((f) => f.size).sort())
    expect(Array.from(again.time)).toEqual(Array.from(log.time))
    await found(engine, 'level:error')
    const some = await toLogs(log, sources, engine.matched)
    expect(some.zip).toBe(false)
    const text = await some.blob.text()
    expect(text).toContain(HASH)
    expect(text.split('\n').filter((l) => l.startsWith('2026'))).toHaveLength(3)
  })
  it('writes text to paste, which names the files when there are several', async () => {
    const { log, sources } = await open(FILES)
    const one = await toText(log, sources, Uint32Array.of(2))
    expect(one.split('\n')).toEqual(FILES['web-0.PegaRULES.log'].split('\n').slice(2, 4 + STACK.length))
    const two = await toText(log, sources, Uint32Array.of(1, 3))
    const lines = (file: keyof typeof FILES, n: number) => `==> ${file} <==\n${FILES[file].split('\n')[n]}`
    expect(two).toBe(`${lines('web-0.PegaRULES.log', 1)}\n\n${lines('batch-0.PegaRULES.log', 0)}`)
  })
  it('does not copy more than can be pasted', async () => {
    const { log, sources } = await open(FILES)
    await expect(toText(log, sources, Uint32Array.of(2), 100)).rejects.toThrow('Narrow the search')
  })
})
