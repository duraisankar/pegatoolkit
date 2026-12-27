import { describe, expect, it } from 'vitest'
import { ask, line, open } from './helpers.ts'

const FILE = [
  line('09:00:00,000', 'GET took 100 ms', { user: 'Ann', logger: 'a.Http' }),
  line('09:10:00,000', 'GET took 300 ms', { user: 'Bo', logger: 'a.Http' }),
  line('09:20:00,000', 'Lock failed', { user: 'Ann', logger: 'a.Lock', level: 'ERROR' }),
  line('11:00:00,000', 'GET took 1,000 ms', { user: 'Ann', logger: 'a.Http', level: 'WARN' }),
  line('11:00:00,000', 'Idle', { logger: 'a.Job' }),
].join('\n')
const table = async (q: string) => {
  const t = (await ask((await open({ a: FILE })).engine, q)).table!
  return [t.columns.map((c) => c.name), ...t.rows]
}
const at = (h: number, m = 0) => Date.UTC(2026, 0, 5, h, m)

describe('commands after a |', () => {
  it('counts by one or more fields, leaving out entries without them', async () => {
    expect(await table('| stats count')).toEqual([['count'], [5]])
    expect(await table('| stats count by user')).toEqual([['user', 'count'], ['Ann', 3], ['Bo', 1]])
    expect(await table('took | stats count AS n, dc(user) by logger, level')).toEqual([['logger', 'level', 'n', 'dc(user)'], ['a.Http', 'INFO', 2, 2], ['a.Http', 'WARN', 1, 1]])
    expect(await table('zzz | stats count')).toEqual([['count'], [0]])
  })
  it('works on numbers taken from the text', async () => {
    expect(await table('| rex "took (?<ms>[\\d,]+) ms" | stats count(ms) min(ms) max(ms) avg(ms) median(ms) p90(ms) sum(ms)')).toEqual([
      ['count(ms)', 'min(ms)', 'max(ms)', 'avg(ms)', 'median(ms)', 'p90(ms)', 'sum(ms)'],
      [3, 100, 1000, 1400 / 3, 300, 1000, 1400],
    ])
    expect(await table('| rex field=message "took (?P<ms>[\\d,]+)" | where ms >= 300 | table user ms')).toEqual([['user', 'ms'], ['Ann', '1,000'], ['Bo', '300']])
    expect(await table('level=ERROR | rex "(?<ms>\\d+)" | stats max(ms)')).toEqual([['max(ms)'], [null]])
  })
  it('sorts, filters and cuts tables', async () => {
    const q = '| stats count by user, logger '
    expect((await table(`${q}| sort -count`))[1]).toEqual(['Ann', 'a.Http', 2])
    expect(await table(`${q}| sort - logger, user | head 2`)).toEqual([['user', 'logger', 'count'], ['Ann', 'a.Lock', 1], ['Ann', 'a.Http', 2]])
    expect(await table(`${q}| where count > 1 AND user=ann | table count`)).toEqual([['count'], [2]])
    expect(await table('| top 1 level')).toEqual([['level', 'count', 'percent'], ['INFO', 3, 60]])
    expect(await table('| top limit=1 level')).toEqual(await table('| top 1 level'))
    expect((await table('| rare level'))[1]).toEqual(['ERROR', 1, 20])
  })
  it('gives times', async () => {
    expect(await table('| stats earliest(_time) latest(_time) latest(user) values(level)')).toEqual([['earliest(_time)', 'latest(_time)', 'latest(user)', 'values(level)'], [at(9), at(11), 'Ann', 'ERROR, INFO, WARN']])
    expect(await table('| table _time user | head 1')).toEqual([['_time', 'user'], [at(11), '']])
    expect(await table('| where _time < "2026-01-05 09:10" | table _time')).toEqual([['_time'], [at(9)]])
    expect(await table('| table _time | where _time > "2026-01-05 09:20"')).toEqual([['_time'], [at(11)], [at(11)]])
  })
  it('charts over time, with empty bars', async () => {
    expect(await table('| timechart span=1h count')).toEqual([['_time', 'count'], [at(9), 3], [at(10), 0], [at(11), 2]])
    expect(await table('| timechart span=1h count by level')).toEqual([['_time', 'INFO', 'ERROR', 'WARN'], [at(9), 2, 1, 0], [at(10), 0, 0, 0], [at(11), 1, 0, 1]])
    expect(await table('| rex "took (?<ms>[\\d,]+)" | timechart span=1h max(ms)')).toEqual([['_time', 'max(ms)'], [at(9), 300], [at(10), null], [at(11), 1000]])
    expect((await table('zzz | timechart count')).length).toBe(1)
  })
  it('charts days of the clock that is shown', async () => {
    const ahead = -10 * 3_600_000 // the first three entries are still in the day before
    const t = (await ask((await open({ a: FILE })).engine, '| timechart span=1d count', { ahead })).table!
    expect(t.rows).toEqual([[at(-14), 3], [at(10), 2]])
  })
  it('takes the newest entries first, as Splunk does, and passes them on to the list', async () => {
    const { engine } = await open({ a: FILE })
    const rows = async (q: string) => (expect((await ask(engine, q)).table).toBeNull(), Array.from(engine.matched))
    expect(await rows('| head 2')).toEqual([3, 4])
    expect(await rows('| head 0')).toEqual([])
    expect(await rows('| tail 2')).toEqual([0, 1])
    expect(await rows('| dedup user')).toEqual([1, 3])
    expect(await table('| stats first(user) last(user) earliest(level) latest(level)')).toEqual([['first(user)', 'last(user)', 'earliest(level)', 'latest(level)'], ['Ann', 'Ann', 'INFO', 'INFO']])
    expect(await rows('user=* | search took | where level != INFO')).toEqual([3])
  })
  it('tells letter case apart only when asked to', async () => {
    const { engine } = await open({ a: FILE })
    expect([(await ask(engine, '| where user = ann')).count, (await ask(engine, '| where user == ann')).count, (await ask(engine, '| where user == Ann')).count]).toEqual([3, 0, 3])
  })
  it('says how many values a chart has no room for', async () => {
    const file = Array.from({ length: 9 }, (_, i) => line(`09:00:0${i},000`, `took ${i} ms`, { user: `u${i}` })).join('\n')
    const chart = async (q: string) => (await ask((await open({ a: file })).engine, q)).table!
    expect((await chart('| rex "took (?<ms>\\d+)" | timechart avg(ms) by user')).omitted).toBe(2)
    const counted = await chart('| timechart span=1h count by user')
    expect([counted.omitted, counted.columns.at(-1)!.name, counted.rows[0].at(-1)]).toEqual([undefined, 'OTHER', 2])
  })
  it.each([
    ['|', /Add a command/], ['| where _time > 5', /Write a time/], ['| evil x', /no command evil/], ['| stats', /written like this/], ['| stats count by', /written like this/], ['| stats count by nope', /no field nope/],
    ['| stats sum', /written like this/], ['| rex "a"', /written like this/], ['| rex "(?<a>"', /not valid/], ['| sort x', /works on a table/], ['| top user | sort nope', /no column nope/],
    ['| top user | rex "(?<a>x)"', /works on entries/], ['| timechart span=1x count', /written like this/], ['| timechart span=1s count | head 1', /never/], ['| where a', /written like this/],
  ] as [string, RegExp][])('explains %s', async (q, message) => {
    const { engine } = await open({ a: FILE })
    if (message.source === 'never') expect((await ask(engine, q)).table!.rows).toHaveLength(1)
    else await expect(ask(engine, q)).rejects.toThrow(message)
  })
})
