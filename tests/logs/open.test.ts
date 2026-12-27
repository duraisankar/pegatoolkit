import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CHUNK } from '#shared/core/zip.ts'
import { valueOf } from '#tools/logs/core/log.ts'
import { nodeOf, readContext, readFrame, tierOf } from '#tools/logs/core/meaning.ts'
import { openLogs, readAgain, type Reader, reader } from '#tools/logs/core/open.ts'
import { zip } from '../shared/zip.ts'
import { HASH, line, open, REQ, STACK } from './helpers.ts'

const messages = (log: Awaited<ReturnType<typeof open>>['log']) => log.messages.read(log.message)

describe('reading PegaRULES logs', () => {
  it('reads every part of a line', async () => {
    const { log } = await open({
      'a.log': line('09:00:00,123', 'Hello - world', {
        thread: 'Queue, Partitions=[1,2]', tab: 'TABTHREAD1', app: 'Shop:01.02', logger: 'com.example.Cart', level: 'WARN',
        ctx: `web-1|10.0.0.7|Rest|application|v2|cases_var${'0a'.repeat(16)}|A${'B1'.repeat(16)}X|Rule-Connect-REST.Shop.Pay`, req: REQ, user: 'Ann Lee',
      }),
    }) // prettier-ignore
    const get = (id: 'thread') => valueOf(log.columns[id], 0)
    const all = Object.fromEntries(Object.keys(log.columns).map((k) => [k, get(k as 'thread')]))
    expect(all).toMatchObject({
      thread: 'ue, Partitions=[1,2]', pegaThread: 'TABTHREAD1', tenant: '', app: 'Shop:01.02', logger: 'com.example.Cart', level: 'WARN',
      host: 'web-1', ip: '10.0.0.7', service: 'application/v2/cases_var', request: `A${'B1'.repeat(16)}X`, connector: 'Rule-Connect-REST.Shop.Pay',
      requestor: REQ, requestorType: 'Browser', user: 'Ann Lee', file: 'a.log',
    }) // prettier-ignore
    expect(await messages(log)).toEqual(['Hello - world'])
    expect(log.time[0]).toBe(Date.UTC(2026, 0, 5, 9, 0, 0, 123))
  })
  it('reads context, requestor and user the same at every level, also when some are empty', async () => {
    const levels = ['ERROR', 'WARN', 'INFO', 'DEBUG']
    const cases = [{ ctx: 'web-1|10.0.0.7', req: REQ, user: 'Ann' }, { req: REQ, user: 'Ann' }, { req: REQ }, { user: 'Ann' }, {}]
    for (const parts of cases)
      for (const level of levels) {
        const { log } = await open({ a: line('09:00:00,000', 'Hello', { ...parts, level }) })
        const got = Object.fromEntries((['level', 'host', 'requestor', 'user'] as const).map((k) => [k, valueOf(log.columns[k], 0)]))
        expect(got).toEqual({ level, host: parts.ctx ? 'web-1' : '', requestor: parts.req ?? '', user: parts.user ?? '' })
        expect(await messages(log)).toEqual(['Hello'])
      }
  })
  it('keeps lines below with their entry, and the hash with its exception', async () => {
    const text = [line('09:00:00,000', 'Broke', { level: 'ERROR' }), ...STACK, line('09:00:00,001', HASH, { level: 'ERROR' }), line('09:00:01,000', 'Next')].join('\n')
    for (const [name, t] of [['unix', text], ['windows', text.replaceAll('\n', '\r\n')], ['ending', text + '\n']]) {
      const { log } = await open({ [name]: t })
      expect(await messages(log), name).toEqual(['Broke', 'Next'])
      expect(log.lines, name).toBe(9)
      expect((await log.bodies.get(log.body[0])).replaceAll('\r', '')).toBe(STACK.join('\n'))
      expect(valueOf(log.columns.hash, 0)).toBe('abc123')
      expect(valueOf(log.columns.exception, 0)).toBe('java.lang.RuntimeException')
      expect(valueOf(log.columns.cause, 0)).toBe('java.net.ConnectException: Connection refused')
      expect(valueOf(log.columns.rule, 0)).toBe('loadorder (Activity), setdefaults (Data Transform)')
      expect(log.line[1]).toBe(9)
    }
  })
  it('does not join a hash to another thread', async () => {
    const { log } = await open({ a: [line('09:00:00,000', 'Broke'), line('09:00:00,001', HASH, { thread: 'other' })].join('\n') })
    expect(await messages(log)).toEqual(['Broke', HASH])
  })
  it.each([['level', { level: 'WARN' }], ['request', { ctx: `web-1|10.0.0.1|${'A1'.repeat(16)}` }], ['user', { user: 'Ann' }], ['application', { app: 'Shop:1' }]])('does not join a hash to an entry with another %s', async (_, other) => {
    const { log } = await open({ a: [line('09:00:00,000', 'Broke', other), line('09:00:00,001', HASH, { level: 'ERROR' })].join('\n') })
    expect(await messages(log)).toEqual(['Broke', HASH])
  })
  it('joins only one hash to an entry, and none with lines below', async () => {
    const [entry, first, second] = [line('09:00:00,000', 'Broke'), line('09:00:00,001', HASH), line('09:00:00,002', HASH.replace('abc123', 'def456'))]
    expect(await messages((await open({ a: [entry, first, second].join('\n') })).log)).toEqual(['Broke', HASH.replace('abc123', 'def456')])
    expect(await messages((await open({ a: [entry, first, 'and more', line('09:00:01,000', 'Next')].join('\n') })).log)).toEqual(['Broke', HASH, 'Next'])
  })
  it('loses nothing of lines in an unknown layout', async () => {
    const { log } = await open({ a: ['\tat cut.off.Frame(X.java:1)', '\tat Y', line('09:00:00,000', 'One'), '2026-01-05 09:00:02,000 [odd line', '2026-01-05 09:00:03,000 plain'].join('\n') })
    expect(await messages(log)).toEqual(['\tat cut.off.Frame(X.java:1)', 'One', '[odd line', 'plain'])
    expect(log.time[0]).toBe(log.time[1])
    expect((await log.bodies.get(log.body[0]))).toBe('\tat Y')
  })
  it('merges files by time and keeps equal times in file order', async () => {
    const { log } = await open({
      'web-1.PegaRULES.log': [line('09:00:01,000', 'a1'), line('09:00:03,000', 'a2'), line('09:00:03,000', 'a3'), line('09:00:02,000', 'late')].join('\n'),
      'web-2.PegaRULES.log': [line('09:00:00,000', 'b1'), line('09:00:03,000', 'b2')].join('\n'),
    })
    expect(await messages(log)).toEqual(['b1', 'a1', 'late', 'a2', 'a3', 'b2'])
    expect(Array.from(log.time, (_, i) => valueOf(log.columns.node, i))).toEqual(['web-2', 'web-1', 'web-1', 'web-1', 'web-1', 'web-2'])
  })
  it('reads names in any language', async () => {
    const { log } = await open({ a: line('09:00:00,000', 'Åpnet på nytt', { user: 'Bjørn' }) })
    expect(await messages(log)).toEqual(['Åpnet på nytt'])
    expect(valueOf(log.columns.user, 0)).toBe('Bjørn')
  })
})

describe('opening log files', () => {
  const one = line('09:00:00,000', 'one')
  const two = line('09:00:01,000', 'two')
  const run = async (files: Record<string, Blob>) => {
    const { log, skipped } = await openLogs(Object.entries(files).map(([name, blob]) => ({ name, blob })))
    return { messages: await messages(log), files: log.files.map((f) => f.name), skipped: skipped.map((s) => s.name) }
  }
  it.each([['deflated', {}], ['stored', { store: true }], ['zip64', { zip64: true }]])('reads all logs in a %s zip, and names the rest', async (_, o) => {
    const file = zip({ 'web/PegaRULES.log': one, 'batch.PegaRULES.log': two, 'notes.txt': 'hello', '__MACOSX/._web': 'x', '.DS_Store': 'x', empty: '' }, o)
    expect(await run({ 'x.zip': file })).toEqual({ messages: ['one', 'two'], files: ['web/PegaRULES.log', 'batch.PegaRULES.log'], skipped: ['notes.txt', 'empty'] })
  })
  it('reads a zip with one log, a gzip, a plain file, and zips and gzips in a zip', async () => {
    expect((await run({ 'x.zip': zip({ 'a.log': one }) })).messages).toEqual(['one'])
    expect(await run({ 'a.log.gz': new Blob([gzipSync(one)]) })).toMatchObject({ messages: ['one'], files: ['a.log.gz'] })
    expect((await run({ a: new Blob([one]), b: new Blob([two]) })).messages).toEqual(['one', 'two'])
    const inner = new Uint8Array(await zip({ 'in.log': two }).arrayBuffer())
    expect(await run({ 'x.zip': zip({ 'a.log.gz': gzipSync(one), 'in.zip': inner }) })).toMatchObject({ messages: ['one', 'two'], files: ['a.log.gz', 'in.log'] })
  })
  it('opens the good files when others are bad', async () => {
    expect(await run({ 'a.log': new Blob([one]), 'bad.zip': zip({ x: two }).slice(0, 60), 'bad.gz': new Blob([gzipSync(two).subarray(0, 20)]) })).toEqual({ messages: ['one'], files: ['a.log'], skipped: ['bad.zip', 'bad.gz'] })
  })
  it('reads a file that is longer than one chunk', async () => {
    const lines = Array.from({ length: Math.ceil((CHUNK * 1.2) / 1000) }, (_, i) => line('09:00:00,000', `${i} ${'x'.repeat(850)}`))
    for (const file of [new Blob([lines.join('\n')]), zip({ a: lines.join('\n') }), new Blob([gzipSync(lines.join('\n'))])]) {
      const found = (await run({ a: file })).messages
      expect(found).toHaveLength(lines.length)
      expect(found.every((m, i) => m.startsWith(`${i} x`) && m.endsWith('x'))).toBe(true)
    }
  })
  it('keeps a text that several files have once, and tells their entries apart', async () => {
    const files = ['a', 'b', 'c'].map((name, n) => ({ name, blob: new Blob([[line(`09:00:0${n},000`, 'same', { user: `user ${n}` }), ...STACK].join('\n')]) }))
    const { log } = await openLogs(files)
    expect([log.messages.count, log.bodies.count]).toEqual([2, 2]) // with the empty one
    expect(Array.from(log.time, (_, i) => [valueOf(log.columns.file, i), valueOf(log.columns.user, i), log.line[i]])).toEqual([['a', 'user 0', 1], ['b', 'user 1', 1], ['c', 'user 2', 1]])
  })
  it('gives the same log however many files are read at once', async () => {
    const files = Array.from({ length: 5 }, (_, n) => ({
      name: `web-${n}.PegaRULES.log`,
      blob: new Blob([Array.from({ length: 9 - n }, (_, i) => line(`09:00:0${i},000`, i % 2 ? 'same' : `${n} ${i}`, { user: `user ${(n + i) % 3}`, ctx: `web-${n}|10.0.0.${i}`, level: 'ERROR' }) + '\n' + STACK.join('\n')).join('\n')]),
    }))
    files.splice(2, 0, { name: 'notes.txt', blob: new Blob(['hello']) }, { name: 'bad.zip', blob: zip({ x: one }).slice(0, 60) })
    const seen = async (readers: Reader[]) => {
      const { log, skipped, sources } = await openLogs(files, { readersFor: () => readers })
      const [said, below] = [await messages(log), await log.bodies.read(log.body)]
      const rows = Array.from(log.time, (t, i) => [t, said[i], below[i], ...Object.values(log.columns).map((c) => valueOf(c!, i))])
      return { rows, files: log.files, skipped, sources: sources.map((s) => s.job.name), texts: [log.messages.count, log.bodies.count] }
    }
    const late = (): Reader => {
      const { read } = reader()
      return {
        async *read(job) {
          for await (const piece of read(job)) {
            await new Promise((r) => setTimeout(r, 3))
            yield piece
          }
        },
      }
    }
    const alone = await seen([reader()])
    expect(alone.skipped.map((s) => s.name)).toEqual(['notes.txt', 'bad.zip'])
    expect(alone.texts[1]).toBe(2) // the empty one and the stack trace
    expect(await seen([late(), reader(), late()])).toEqual(alone)
  })
  it('folds a hash into its exception wherever the file is cut, and reads every line once', async () => {
    const count = 3000 // over 2 MB, so the file is read in several stretches
    const text = Array.from({ length: count }, (_, i) => [line('09:00:00,000', `failed ${i} ${'x'.repeat(i % 900)}`, { level: 'ERROR' }), ...STACK, line('09:00:00,001', `${HASH}${i}`, { level: 'ERROR' })].join('\n')).join('\n')
    const { log } = await openLogs([{ name: 'a', blob: new Blob([text]) }])
    expect([log.count, log.lines]).toEqual([count, count * (STACK.length + 2)])
    expect(Array.from(log.time, (_, i) => valueOf(log.columns.hash, i))).toEqual(Array.from({ length: count }, (_, i) => `abc123${i}`))
    expect(Array.from(log.line)).toEqual(Array.from({ length: count }, (_, i) => i * (STACK.length + 2) + 1))
    expect(text.slice(log.start[count - 1], log.end[count - 1])).toBe(text.slice(text.lastIndexOf('failed') - text.slice(0, text.lastIndexOf('failed')).split('\n').at(-1)!.length))
  })
  it('keeps nothing of a file that turns out to be damaged', async () => {
    const lines = Array.from({ length: Math.ceil((CHUNK * 1.2) / 1000) }, (_, i) => line('09:00:00,000', `${i} ${'x'.repeat(850)}`)).join('\n')
    const damaged = new Blob([gzipSync(lines).subarray(0, -200)])
    expect(await run({ 'bad.gz': damaged, 'good.log': new Blob([two]) })).toEqual({ messages: ['two'], files: ['good.log'], skipped: ['bad.gz'] })
  })
  it('reads one log again, also from a zip', async () => {
    const { sources } = await openLogs([{ name: 'x.zip', blob: zip({ 'a.log': one, 'notes.txt': 'hello', 'b.log': two }) }])
    const again = await Promise.all(sources.map(async (s) => {
      let text = ''
      for await (const chunk of readAgain(s)) text += new TextDecoder().decode(chunk)
      return text
    })) // prettier-ignore
    expect(again).toEqual([one, two])
  })
  it('stops when all files together are too large', async () => {
    const files = ['a', 'b'].map((name) => ({ name, blob: new Blob([one]) }))
    await expect(openLogs(files, { max: one.length * 1.5 })).rejects.toMatchObject({ name: 'FileError', message: expect.stringMatching(/over 1 GB/) })
  })
  it.each<[string, Blob, RegExp]>([
    ['no log', zip({ 'a.txt': 'x' }), /a\.txt can't be opened.*not a kind of log/],
    ['nothing', zip({}), /no log in this file/],
    ['a password', zip({ a: one }, { encrypted: true }), /password/],
    ['a wrong size', zip({ a: one }, { lieAboutSize: true }), /damaged/],
    ['an empty file', new Blob([]), /empty/],
  ])('explains a file with %s', async (_, blob, message) => {
    await expect(openLogs([{ name: 'x', blob }])).rejects.toThrow(message)
  })
})

describe('what names mean', () => {
  it.each([
    ['pega-web-f9dfd5d5c-8zl6l.pega-web-tomcat.PegaRULES.log', 'pega-web-f9dfd5d5c-8zl6l'],
    ['logs/node1/PegaRULES.log', 'node1'],
    ['node2_PegaRULES-2026-01-05.log', 'node2'],
    ['PegaRULES.log', 'PegaRULES'],
    ['server.log', 'server'],
  ])('the node of %s is %s', (file, node) => expect(nodeOf(file)).toBe(node))
  it('finds the kind of a pod', () => {
    expect(tierOf('pega-web-f9dfd5d5c-8zl6l')).toBe('pega-web')
    expect(tierOf('pega-stream-0')).toBe('pega-stream')
    expect(tierOf('PegaRULES')).toBe('')
  })
  it('reads a context without a request', () => {
    expect(readContext('EMAIL.Shop.Listener')).toMatchObject({ service: 'EMAIL.Shop.Listener', host: '' })
    expect(readContext('Rule-Connect-REST.Shop.Pay')).toMatchObject({ connector: 'Rule-Connect-REST.Shop.Pay', service: '' })
    expect(readContext('web-1|null')).toMatchObject({ host: 'web-1', ip: '', service: '' })
    expect(readContext('Java|Shop|Shop-Work|Notify')).toMatchObject({ service: 'Java/Shop/Shop-Work/Notify', host: '' })
    expect(readContext(`File.Shop|${REQ}|-12.34`)).toMatchObject({ service: 'File.Shop', request: REQ, host: '' })
    expect(readContext('shop.example|10.0.0.1')).toMatchObject({ host: 'shop.example', ip: '10.0.0.1', service: '' })
  })
  it('names rules from generated classes', () => {
    expect(readFrame(STACK[1])).toEqual({ name: 'loadorder', type: 'Activity', step: '3' })
    expect(readFrame('\tat com.pegarules.generated.hasAccess_080101__671538575874756926.invoke(x)')).toEqual({ name: 'hasAccess', type: 'Function', step: '' })
    expect(readFrame(STACK[3])).toBeNull()
  })
})
