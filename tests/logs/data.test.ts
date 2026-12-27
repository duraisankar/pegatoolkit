import { describe, expect, it } from 'vitest'
import { entryJson, entryText } from '#tools/logs/core/entry.ts'
import { logOf, nodeOf } from '#tools/logs/core/meaning.ts'
import { ask, found, HASH, line, open, REQ, STACK } from './helpers.ts'

/** An alert as Pega writes it: 36 values, its text, and nothing after the last star. */
function alert(text: string, values: Record<number, string> = {}, id = 'PEGA0005'): string {
  const all = Array.from({ length: 36 }, (_, n) => values[n] ?? 'NA')
  return [...['2026-01-05 09:00:00,000 GMT', '8', id, '2763', '500', 'web-1'], ...all.slice(6), text, ''].join('*')
}
const OWN = { 8: REQ, 9: 'ann', 11: 'Shop:01.02', 17: 'http-nio-8080-exec-7', 18: 'STANDARD', 19: 'com.example.Database', 20: 'shop.example|10.0.0.1', 22: 'Rule-Obj-Activity:LoadOrder', 24: '0', 25: 'false' }
const cloud = (message: string, level = 'INFO') => line('09:00:00,000', message, { level })
const LOGIN = { appName: 'Shop', eventCategory: 'Authentication event', eventType: 'Login', id: '1', ipAddress: '10.0.0.1', message: 'No such user', nodeID: 'web-1', operatorID: 'ann', outcome: 'Failure', tenantID: 'shared', timeStamp: 'Mon 2026 Jan 05, 09:00:01:250' }
const RUN = { type: '.RunStatusTransitionMessage', senderNodeId: 'batch-1', timestamp: 1767603600000, messageId: '2', runId: 'Indexer', previousStatus: 'READY', newStatus: 'STOPPED', originator: 'X', reason: 'Asked to' }

async function first(text: string, name = 'a.log') {
  const { engine, log } = await open({ [name]: text })
  await ask(engine)
  const [row] = await engine.rows([0], ['user'])
  return { engine, log, row, details: await engine.details(0) }
}

describe('alerts', () => {
  it.each([['after the start of a line', cloud(alert('Too slow: 2,763 ms', OWN), 'ALERT')], ['on their own', alert('Too slow: 2,763 ms', OWN)]])('are read %s', async (_, text) => {
    const { row, details, log } = await first(text)
    expect(row).toMatchObject({ message: 'PEGA0005: Too slow: 2,763 ms', below: 0, time: Date.UTC(2026, 0, 5, 9) })
    expect(details.fields).toMatchObject({ level: 'ALERT', alert: 'PEGA0005', kpi: '2763', user: 'ann', requestor: REQ, app: 'Shop:01.02', activity: 'Rule-Obj-Activity:LoadOrder' })
    expect(details.message).toBe('Too slow: 2,763 ms')
    expect(details.body).toBe('')
    expect(details.data.slice(0, 4)).toEqual([['KPI value', '2763'], ['KPI threshold', '500'], ['Server ID', 'web-1'], ['Requestor ID', REQ]])
    expect(details.data.map(([name]) => name)).not.toContain('Reserved')
    expect(log.kind[0]).toBe(1) // a warning, not an error
  })
  it('without a start of the line name the client they came from', async () => {
    expect((await first(alert('x', OWN))).details.fields).toMatchObject({ host: 'shop.example', ip: '10.0.0.1', logger: 'com.example.Database' })
  })
  it('keep what the start of the line says over what they say themselves', async () => {
    const text = line('09:00:00,000', alert('x', OWN), { level: 'ALERT', user: 'bo', app: 'Other:01' })
    expect((await first(text)).details.fields).toMatchObject({ user: 'bo', app: 'Other:01', requestor: REQ })
  })
  it('for an exception have its stack trace, rules and hash', async () => {
    const text = `[MSG][Order [17] failed][STACK][${STACK.join('<CR>')}<CR>][EXCEPTION-HASH][abc123]`
    const { details, row, engine } = await first(cloud(alert(text, OWN, 'EXCP0001'), 'ALERT'))
    expect(row).toMatchObject({ message: 'EXCP0001: Order [17] failed', below: STACK.length })
    expect(details.body).toBe(STACK.join('\n'))
    expect(details.data[0]).toEqual(['KPI value', '2763'])
    expect(details.fields).toMatchObject({ exception: 'java.lang.RuntimeException', cause: 'java.net.ConnectException: Connection refused', hash: 'abc123', rule: 'loadorder (Activity), setdefaults (Data Transform)' })
    expect(await found(engine, 'stack="Connection refused"')).toEqual([0])
  })
  it('have line breaks where Pega writes <CR>', async () => {
    expect((await first(alert('One<CR>Two'))).details.message).toBe('One\nTwo')
  })
  it('stay as they are in a version with other values, but keep their ID', async () => {
    const old = '2026-01-05 09:00:00,000 GMT*5*PEGA0005*900*500*web-1*x*Slow*'
    const { details } = await first(`${old}\nmore`)
    expect(details).toMatchObject({ message: old, data: [], body: 'more', fields: { alert: 'PEGA0005', kpi: '900' } })
  })
  it('keep the lines below them', async () => {
    const { details } = await first(`${alert('x', OWN)}\nmore\nand more\n`)
    expect(details).toMatchObject({ message: 'x', body: 'more\nand more' })
    expect(details.data[0][0]).toBe('KPI value')
  })
  it('can be searched, counted and grouped', async () => {
    const { engine } = await open({ a: [alert('Took 1 ms', OWN), alert('Took 2 ms', OWN), alert('Started', {}, 'PEGA0008')].join('\n') })
    expect(await found(engine, 'alert=PEGA0005 activity=LoadOrder | where kpi > 2000')).toEqual([0, 1])
    expect(await found(engine, 'PEGA0008')).toEqual([2])
    expect((await engine.groups(false, 9)).groups).toHaveLength(1)
    await ask(engine)
    expect((await engine.groups(false, 9)).groups.map((g) => [g.title, g.count])).toEqual([['PEGA0005: Took # ms', 2], ['PEGA0008: Started', 1]])
  })
})

describe('events', () => {
  it('of security are read with and without a start of the line', async () => {
    for (const text of [cloud(JSON.stringify(LOGIN)), `${JSON.stringify(LOGIN)}\r\n`]) {
      const { details, row } = await first(text)
      expect(row).toMatchObject({ message: 'Login: Failure, No such user', below: 0 })
      expect(details.fields).toMatchObject({ event: 'Login', outcome: 'Failure', user: 'ann', ip: '10.0.0.1', app: 'Shop' })
      expect(details.data).toContainEqual(['eventCategory', 'Authentication event'])
    }
  })
  it('that are only JSON take their time and place from it', async () => {
    const events = [LOGIN, { ...LOGIN, eventType: 'Logoff', timeStamp: 'Mon 2026 Jan 05, 09:00:02:000' }].map((e) => JSON.stringify(e))
    const { log, engine } = await open({ a: [events[0], 'odd line', events[1]].join('\n') })
    expect(Array.from(log.time)).toEqual([Date.UTC(2026, 0, 5, 9, 0, 1, 250), Date.UTC(2026, 0, 5, 9, 0, 2), Date.UTC(2026, 0, 5, 9, 0, 2)])
    expect(Array.from(log.line)).toEqual([1, 2, 3])
    expect(Array.from(log.start)).toEqual([0, events[0].length + 1, events[0].length + 10])
    expect((await engine.details(1)).message).toBe('odd line')
  })
  it('of data flows can be followed by their run', async () => {
    const { engine } = await open({ a: [cloud(JSON.stringify(RUN)), `2026-01-05 09:00:00,000 (com.example.Flow              ) INFO  - ${JSON.stringify({ ...RUN, runId: 'Other' })}`].join('\n') })
    expect(await found(engine, 'run=Indexer event=RunStatusTransition')).toEqual([0])
    expect((await engine.rows([0], []))[0].message).toBe('Indexer: Run status transition READY → STOPPED, Asked to')
    expect((await engine.details(1)).fields).toMatchObject({ run: 'Other', level: 'INFO', logger: 'com.example.Flow' })
  })
  it('leave other JSON alone', async () => {
    for (const json of ['{"type":"x"}', '{"a":', '{}']) expect((await first(cloud(json))).details).toMatchObject({ message: json, data: [], body: '' })
  })
  it('are copied with their values', async () => {
    const { details } = await first(cloud(JSON.stringify(RUN)))
    expect(entryText(details)).toContain('\nnewStatus: STOPPED\n')
    expect(JSON.parse(entryJson(details, { shown: '', written: 'UTC' }))).toMatchObject({ run: 'Indexer', data: { newStatus: 'STOPPED' } })
  })
})

describe('the other logs of a self-hosted Pega', () => {
  const fit = (s: string, n = 20) => `[${s.padStart(n)}]`
  const start = `2026-01-05 09:00:00,000 ${fit('main')} ${fit('')} ${fit('Shop:01')} (com.example.Demo              )`
  it.each([
    ['PegaCLUSTER', `${start} INFO  ctx ${REQ} ann - Joined - now`, { thread: 'main', app: 'Shop:01', requestor: REQ, user: 'ann', message: 'Joined - now' }],
    ['PegaCLUSTER without a user', `${start} INFO     - Joined`, { thread: 'main', app: 'Shop:01', requestor: '', user: '', message: 'Joined' }],
    ['PegaBIX', `${start} WARN  ctx ann - Extracted`, { level: 'WARN', app: 'Shop:01', requestor: '', user: 'ann', message: 'Extracted' }],
    ['PegaBIX without a user', `${start} WARN    - Extracted`, { level: 'WARN', requestor: '', user: '', message: 'Extracted' }],
    ['PegaDATAFLOW', '2026-01-05 09:00:00,000 (com.example.Flow              ) ERROR - Broke - badly', { level: 'ERROR', logger: 'com.example.Flow', thread: '', message: 'Broke - badly' }],
  ])('%s is read', async (_, text, { message, ...fields }) => {
    const { details } = await first(text)
    expect(details).toMatchObject({ message, fields })
  })
  it('joins a hash to its exception there too', async () => {
    const { log } = await open({ a: [`${start} ERROR    - Broke`, ...STACK, `${start} ERROR    - ${HASH}`].join('\n') })
    expect(log.count).toBe(1)
  })
  it('reads a thread name with brackets', async () => {
    const { details } = await first(line('09:00:00,000', 'x', { thread: ', Work=[1,2,3]] (a' }))
    expect(details.fields.thread).toBe(', Work=[1,2,3]] (a')
  })
})

it('only fields with at least two values in the log get a filter', async () => {
  const one = await open({ 'web-1.PegaRULES.log': [line('09:00:00,000', 'a', { user: 'ann' }), line('09:00:01,000', 'b', { user: 'bo' })].join('\n') })
  expect(await one.engine.choosable()).toEqual(['user'])
  const two = await open({ 'web-1.PegaRULES.log': cloud('a'), 'web-2.PegaRULES-ALERT.log': alert('b') })
  const filters = await two.engine.choosable()
  expect(filters).toEqual(expect.arrayContaining(['level', 'log', 'node', 'file']))
  expect(filters).not.toContain('alert') // only one ID
})

describe('the name of a file', () => {
  it.each([
    ['pega-web-f9dfd5d5c-8zl6l.pega-web-tomcat.PegaRULES-ALERTSECURITY.log', 'PegaRULES-ALERTSECURITY', 'pega-web-f9dfd5d5c-8zl6l'],
    ['pega-batch-0.pega-web-tomcat.PegaDATAFLOW.log', 'PegaDATAFLOW', 'pega-batch-0'],
    ['node1/PegaRULES-SecurityEvent.log', 'PegaRULES-SECURITYEVENT', 'node1'],
    ['node1_PegaMOBILEBUILD.log.gz', 'PegaMOBILEBUILD', 'node1'],
    ['PegaUAT1_PegaRULES-ALERT-2026-01-05.log', 'PegaRULES-ALERT', 'PegaUAT1'],
    ['PegaRULES-ALERT.log', 'PegaRULES-ALERT', 'PegaRULES'],
    ['PegaRULES-ALERT-2026-01-05.log', 'PegaRULES-ALERT', 'PegaRULES-2026-01-05'],
    ['PegaBIX.log', 'PegaBIX', 'PegaBIX'],
    ['server.log', '', 'server'],
  ])('%s tells the log and the node', (file, log, node) => expect([logOf(file), nodeOf(file)]).toEqual([log, node]))
  it('tells the logs of one node apart in a search', async () => {
    const { engine } = await open({ 'web-1.PegaRULES.log': cloud('one'), 'web-1.PegaRULES-ALERT.log': alert('two') })
    expect(await found(engine, 'node=web-1')).toEqual([0, 1])
    expect(await found(engine, 'log=PegaRULES-ALERT')).toEqual([1])
  })
})
