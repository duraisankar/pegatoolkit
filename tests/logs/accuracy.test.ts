/**
 * What people have to be able to trust: a search finds what is in the file and
 * nothing else, and a number is the number of entries that open behind it.
 */
import { describe, expect, it } from 'vitest'
import { behindGroup, behindRow, entriesOf } from '#tools/logs/core/behind.ts'
import { Engine } from '#tools/logs/core/engine.ts'
import { readNumber } from '#tools/logs/core/numbers.ts'
import { openLogs } from '#tools/logs/core/open.ts'
import { toLogs } from '#tools/logs/core/export.ts'
import { ask, found, HASH, line, open, REQ, STACK } from './helpers.ts'

const alert = (time: string, id: string, kpi: string, user: string, text: string) =>
  [`2026-01-05 ${time} GMT`, '8', id, kpi, '500', 'web-1', 'NA', 'NA', REQ, user, 'Work', 'Shop:01.02', 'x', 'N', '1', 'NA', '1', 'exec-7', 'STANDARD', 'com.example.Database', 'NA', 'NA', 'Rule-Obj-Activity:LoadOrder', ...Array(13).fill('NA'), text, ''].join('*')
const event = (operatorID: string, outcome: string) => JSON.stringify({ appName: 'Shop', eventType: 'Login', ipAddress: '10.0.0.9', operatorID, outcome, timeStamp: 'Mon 2026 Jan 05, 09:00:01:250' })

/** Two nodes with all kinds of entries. Some values differ only in letter case, or lack. */
const web = Array.from({ length: 60 }, (_, i) => {
  const at = (ms: number) => `09:${String(i).padStart(2, '0')}:00,${String(ms).padStart(3, '0')}`
  const who = { user: ['Ann', 'ann', 'Bo Li', undefined][i % 4], req: i % 4 < 3 ? REQ : undefined, app: i % 2 ? 'Shop:01.02' : '', ctx: i % 3 ? `web-1|10.0.0.${i % 5}|Rest|application|v2|cases_var${'0a'.repeat(16)}|A${'B1'.repeat(16)}X` : undefined, logger: ['com.example.Http', 'org.example.Http', 'com.example.Lock'][i % 3] }
  const level = i % 20 === 4 ? 'ERROR' : 'WARN'
  if (i % 10 === 4) return [line(at(0), `Order ${i} failed`, { ...who, level }), ...STACK, line(at(1), HASH, { ...who, level })].join('\n')
  if (i % 10 === 7) return line(at(5), `Order ${i} failed`, { ...who, level: 'FATAL' })
  return line(at(i * 7), `GET /orders/${i} took ${(i * 317) % 2000} ms, "quoted" a|b`, { ...who, level: ['INFO', 'DEBUG'][i % 2] })
}).join('\n')
const FILES = {
  'web-1.PegaRULES.log': web,
  'batch-1.PegaRULES.log': [line('08:30:00,000', 'Browser session of a tomcat'), line('09:15:00,500', 'refused by queue', { level: 'WARN' }), line('09:15:00,500', 'timeout')].join('\n'),
  'web-1.PegaRULES-ALERT.log': [alert('09:20:00,000', 'PEGA0005', '600', 'Ann', 'Slow query'), alert('09:21:00,000', 'PEGA0005', '2500', 'Bo Li', 'Slow query'), alert('09:22:00,000', 'PEGA0001', 'NA', 'Ann', 'Slow page')].join('\n'),
  'web-1.PegaRULES-SECURITYEVENT.log': [line('09:30:00,000', event('Ann', 'Success')), line('09:31:00,000', event('ann', 'Failure'))].join('\n'),
}

describe('text search', () => {
  it('finds the entries that a plain look at the file finds, for every word in it', async () => {
    const { engine, log } = await open(FILES)
    const raw = Array.from(log.time, (_, i) => FILES[log.files[log.file[i]].name as keyof typeof FILES].slice(log.start[i], log.end[i]).toLowerCase())
    // The parts of a line are looked in one by one, so words are cut where a part ends.
    const words = new Set(raw.flatMap((t) => t.split(/[\s|[\]()*]+/)).filter((w) => w.length > 1 && !w.includes('"')))
    // The line of a hash is part of the entry before, and its time is not kept.
    for (const w of words) if (/^09:\d\d:00,001$/.test(w) && raw.some((t) => t.includes(HASH.toLowerCase()) && t.includes(w))) words.delete(w)
    expect(words.size).toBeGreaterThan(150)
    // A number alone is not looked for in the time that a line starts with.
    const untimed = raw.map((t) => t.replace(/^[\d-]+ [\d:,]+ (?=\[)/gm, ''))
    for (const w of words) expect(await found(engine, `"${w}"`), w).toEqual((/^[\d,.-]+$/.test(w) && !/\d{4}-\d\d/.test(w) ? untimed : raw).flatMap((t, i) => (t.includes(w) ? [i] : [])))
  })
  it.each([
    ['"2026-01-05 09:15"', 3], ['"09:15:00,500"', 2], ['09:15:00.500', 2], ['/09:1[56]:/', 4], ['"EXCEPTION-HASH generated"', 6], ['"Rest|application|v2"', 40],
    ['tomcat', 1], ['browser', 1], ['web-1', 43], ['PegaRULES', 6], ['kpi>550', 2], ['kpi>=2500', 1], ['kpi<600', 0],
  ])('%s finds %i', async (q, n) => {
    const { engine } = await open(FILES)
    expect((await ask(engine, q)).count).toBe(n)
  }) // prettier-ignore
})

it('finds every word of an alert for an exception, also those that only name its parts', async () => {
  const stack = ['java.lang.StackOverflowError', '\tat com.example.Loop.run(Loop.java:3)'].join('<CR>')
  const text = (hash: string) => alert('09:20:00,000', 'EXCP0001', '1', 'Ann', `[MSG][Order [17] failed][STACK][${stack}<CR>]${hash}`)
  for (const failed of [text('[EXCEPTION-HASH][abc123]'), text('[EXCEPTION-HASH][]'), text('')]) {
    const { engine } = await open({ 'web-1.PegaRULES-ALERT.log': [failed, alert('09:21:00,000', 'PEGA0005', '600', 'Bo', 'Slow query')].join('\n') })
    const lines = [failed, alert('09:21:00,000', 'PEGA0005', '600', 'Bo', 'Slow query')].map((l) => l.toLowerCase())
    const words = ['exception', 'exception-hash', 'EXCEPTION-HASH]', '[MSG]', '[STACK]', ...failed.slice(28).split(/[\s|[\]()*]+|<CR>/)].filter((w) => w.length > 1 && !/^\d+$/.test(w))
    for (const w of words) expect(await found(engine, `"${w}"`), w).toEqual(lines.flatMap((t, i) => (t.includes(w.toLowerCase()) ? [i] : [])))
  }
})

const SEARCHES = ['', 'took OR refused', 'level=ERROR OR level=WARN', 'user=ann', 'user!=Ann level IN (ERROR, WARN, INFO)', 'level=FATAL', 'rule=loadorder', 'logger=Http']
const PASSING = ['', '| search order', '| rex "took (?<ms>\\d+) ms" | where ms > 600', '| head 20', '| search order | tail 5', '| dedup user', '| where user == "ann"', '| where _time < "2026-01-05 09:20"']
const at = (h: number, m: number) => Date.UTC(2026, 0, 5, h, m)

describe('a number', () => {
  const MAKING = ['stats count by user', 'stats count max(kpi) by logger, level | sort -count', 'top 5 user', 'rare logger', 'stats count by message', 'stats count by node, message | where count > 0', 'stats count by rule', 'timechart span=7m count', 'timechart span=20m count by user', 'rex "(?<what>[a-z]+)" | stats count by what, user']
  it.each(SEARCHES.flatMap((s) => PASSING.map((p) => `${s} ${p}`.trim())))('in a table is that of the entries behind it, after %s', async (entries) => {
    const { engine } = await open(FILES)
    for (const range of [null, [at(9, 5), at(9, 40)] as const])
      for (const make of MAKING) {
        const query = `${entries} | ${make}`
        const { table } = await ask(engine, query, { range })
        for (const row of table!.rows) {
          const behind = behindRow(query, table!, row, range)
          expect(behind, query).not.toBeNull()
          const wanted = table!.columns.reduce((n, c, i) => (c.name === 'count' || (table!.series && !c.by) ? n + (row[i] as number) : n), 0)
          const { count } = await ask(engine, behind!.query, { range: behind!.range })
          expect([behind!.query, count]).toEqual([behind!.query, wanted])
        }
      }
  })
  it.each(SEARCHES.flatMap((s) => PASSING.map((p) => `${s} ${p}`.trim())))('of a group is that of its entries, after %s', async (query) => {
    const { engine } = await open(FILES)
    for (const levels of [null, ['ERROR', 'FATAL']]) {
      await ask(engine, query)
      for (const g of (await engine.groups(levels !== null, 100)).groups) expect((await ask(engine, behindGroup(query, g.id, levels))).count, `${query}: ${g.title}`).toBe(g.count)
    }
  })
  it.each(SEARCHES.flatMap((s) => PASSING.map((p) => `${s} ${p}`.trim())))('beside a filter is that of the entries it leaves, after %s', async (query) => {
    const { engine } = await open(FILES)
    const { count, facets, histogram } = await ask(engine, query, { facets: [{ field: 'node', find: '', limit: 99 }] })
    expect(histogram.counts.reduce((a, b) => a + b)).toBe(count)
    expect(facets[0].values.reduce((n, v) => n + v.count, 0)).toBe(count)
    expect(await engine.choices(query, null, 'node', '', 99)).toEqual(facets[0])
    expect((await ask(engine, entriesOf(`${query} | stats count`))).count).toBe(count)
  })
  it('is not offered for a row that no longer tells which entries it has', async () => {
    const { engine } = await open(FILES)
    for (const q of ['| stats count by user, level | table user count', '| stats count', '| stats latest(user) AS user']) {
      const { table } = await ask(engine, q)
      expect(behindRow(q, table!, table!.rows[0], null), q).toBeNull()
    }
  })
  it('of a median is between the two in the middle', async () => {
    const { engine } = await open({ a: [1, 2, 4, 9].map((n) => line(`09:00:0${n},000`, `took ${n}`)).join('\n') })
    expect((await ask(engine, '| rex "took (?<n>\\d+)" | stats median(n)')).table!.rows).toEqual([[3]])
  })
  it.each([['1,234.5', 1234.5], ['12,34,567', 1234567], ['1,5', 1.5], ['0,125', 0.125], [' 7 ', 7], ['-3', -3], ['.5', 0.5], ['1.2.3', NaN], ['NA', NaN], ['', NaN]])('%s is read as %d', (text, n) => expect(readNumber(text)).toBe(n))
})

describe('files', () => {
  const said = async (e: Engine) => (await ask(e), (await e.rows(Array.from({ length: e.log.count }, (_, i) => i), ['user'])).map((r) => [r.message, r.fields.user, r.undated ?? false]))
  it('that are the same are listed once, and named', async () => {
    const { log, sources, skipped } = await open({ 'a/PegaRULES.log': web, 'b/PegaRULES.log': web, 'c/PegaRULES.log': `${web}\n${line('10:00:00,000', 'more')}` })
    expect(log.files.map((f) => f.name)).toEqual(['a/PegaRULES.log', 'c/PegaRULES.log'])
    expect([log.count, sources.length]).toEqual([61, 2]) // the last has one more
    expect(skipped).toEqual([{ name: 'b/PegaRULES.log', why: 'It is the same as a/PegaRULES.log, which is open.' }])
  })
  it('keep the log at its real time when an event is cut off, and mark that', async () => {
    const { log, engine } = await open({ 'PegaRULES-SecurityEvent.log': `${event('Ann', 'Success')}\n{"eventType":"Login","outco` })
    expect(Array.from(log.time)).toEqual([Date.UTC(2026, 0, 5, 9, 0, 1, 250), Date.UTC(2026, 0, 5, 9, 0, 1, 250)])
    expect((await said(engine)).map((r) => r[2])).toEqual([false, true])
  })
  it('without any time go to the start of the log, and are told apart', async () => {
    const { log, engine } = await open({ 'x.log': event('Ann', 'Success').replace(/Mon.*250/, 'soon'), 'web.log': line('09:00:05,000', 'Hello') })
    expect(new Set(log.time)).toEqual(new Set([Date.UTC(2026, 0, 5, 9, 0, 5)]))
    expect(log.files.map((f) => f.dated)).toEqual([false, true])
    expect((await said(engine)).map((r) => r[2])).toEqual([true, false])
  })
  it('read times of events in either layout', async () => {
    const { log } = await open({ x: event('Ann', 'Success').replace(/Mon.*250/, '2026-01-05T09:00:01.250Z') })
    expect(log.time[0]).toBe(Date.UTC(2026, 0, 5, 9, 0, 1, 250))
  })
  const TEXT = [line('09:00:00,000', 'Bestellung gelöscht – 5 €', { user: 'José' }), line('09:00:01,000', 'Größe ok', { user: 'Åse' })].join('\r\n')
  const windows = Uint8Array.from(TEXT, (c) => ({ '–': 0x96, '€': 0x80 })[c] ?? c.charCodeAt(0))
  const wide = (big: boolean) => {
    const view = new DataView(new ArrayBuffer(TEXT.length * 2 + 2))
    ;[...`\ufeff${TEXT}`].forEach((c, i) => view.setUint16(i * 2, c.charCodeAt(0), !big))
    return new Uint8Array(view.buffer)
  }
  /** Gives a file in small pieces, so that characters are cut in two. */
  const inPieces = (bytes: Uint8Array<ArrayBuffer>, size: number) => {
    const blob = new Blob([bytes])
    blob.slice = ((from = 0, to = bytes.length) => {
      const part = new Blob([bytes.slice(from, to)])
      part.stream = () => new ReadableStream({ start: (c) => { for (let i = from; i < Math.min(to, bytes.length); i += size) c.enqueue(bytes.slice(i, Math.min(to, i + size))); c.close() } }) // prettier-ignore
      return part
    }) as typeof blob.slice
    return blob
  }
  it.each([['UTF-8', new TextEncoder().encode(TEXT)], ['Windows-1252', windows], ['UTF-16 LE', wide(false)], ['UTF-16 BE', wide(true)]])('in %s give the same text, also when saved', async (_, bytes) => {
    for (const blob of [new Blob([bytes]), inPieces(bytes, 7)]) {
      const { log, sources } = await openLogs([{ name: 'a.log', blob }])
      const engine = new Engine(log)
      expect(await said(engine)).toEqual([['Bestellung gelöscht – 5 €', 'José', false], ['Größe ok', 'Åse', false]])
      expect(await found(engine, 'GELÖSCHT')).toEqual([0])
      const saved = await toLogs(log, sources, Uint32Array.of(0, 1))
      expect((await saved.blob.text()).replace('\ufeff', '')).toBe(TEXT)
    }
  })
  it('that mix encodings keep what is right', async () => {
    const mixed = new Uint8Array([...new TextEncoder().encode(line('09:00:00,000', 'größer ') ), 0xe9, 0x20, 0xc3])
    expect((await said(new Engine((await openLogs([{ name: 'a', blob: new Blob([mixed]) }])).log)))[0][0]).toBe('größer é Ã')
  })
})
