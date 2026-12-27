import { describe, expect, it } from 'vitest'
import { gzipSync } from 'node:zlib'
import { Engine } from '#tools/logs/core/engine.ts'
import { openLogs } from '#tools/logs/core/open.ts'
import { toText } from '#tools/logs/core/export.ts'
import { ask, HASH, line, REQ, STACK } from './helpers.ts'

const at = (ms: number) => new Date(Date.UTC(2026, 0, 5, 9) + ms).toISOString().slice(11, 23).replace('.', ',')
let seed = 5
const int = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n | 0

/** One log as it was written, with lines that were really logged several times in a millisecond. */
const stream = () => {
  const out: string[] = []
  for (let i = 0, ms = 0; i < 120; i++) {
    ms += int(3) * 40
    const who = { user: ['Ann', 'Bo'][int(2)], req: REQ, thread: `exec-${int(3)}`, ctx: 'web-1|10.0.0.7' }
    if (i % 9 === 4) out.push(line(at(ms), `Order ${i} failed`, { ...who, level: 'ERROR' }), ...STACK, line(at(ms), HASH, { ...who, level: 'ERROR' }))
    else if (i % 5 === 0) for (let k = 0; k <= int(4); k++) out.push(line(at(ms), 'Retry', { thread: 'exec-1' }))
    else out.push(line(at(ms), `Größe ${i}`, who))
  }
  return out.join('\n') + '\n'
}
/** All that can be seen of a log, but for the files that its entries are in. */
async function seen(engine: Engine) {
  const { log } = engine
  const out: string[] = []
  for (let i = 0; i < log.count; i++) {
    const { fields: { file, node, ...fields }, line, row, ...d } = await engine.details(i) // prettier-ignore
    out.push(JSON.stringify({ ...d, file: '', fields }))
  }
  return out.sort()
}
const open = async (files: Record<string, Uint8Array | string>) => {
  const opened = await openLogs(Object.entries(files).map(([name, b]) => ({ name, blob: new Blob([b as BlobPart]) })))
  return { ...opened, engine: new Engine(opened.log) }
}

describe('files with some of the same entries', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i))('give the log they were cut from, wherever they are cut (%i)', async (n) => {
    seed = n + 1
    const bytes = new TextEncoder().encode(stream())
    const all = await seen((await open({ 'PegaRULES.log': bytes })).engine)
    // Windows on the log that start and end at any byte, each reaching well into the next.
    const count = 2 + (n % 3)
    const cuts = Array.from({ length: count }, (_, i) => [Math.floor((i * bytes.length) / count), Math.floor(((i + 1) * bytes.length) / count)])
    const isInside = (at: number) => bytes[at] >= 0x80 && bytes[at] < 0xc0 // a character
    const windows = cuts.map(([from, to]) => {
      let [a, b] = [Math.max(0, from - 1500 - int(800)), Math.min(bytes.length, to + 1500 + int(800))]
      while (isInside(a)) a--
      while (isInside(b)) b++
      return bytes.slice(a, b)
    })
    if (n % 2) windows.reverse()
    const { engine, shared, skipped } = await open(Object.fromEntries(windows.map((w, i) => [`PegaRULES.log.${i}`, w])))
    expect(await seen(engine)).toEqual(all)
    expect(skipped).toEqual([])
    expect(shared.length).toBeGreaterThan(0)
  })
  it.each(Array.from({ length: 40 }, (_, i) => i))('do so too when they are in folders of their own (%i)', async (n) => {
    seed = n + 1
    const lines = stream()
    const all = await seen((await open({ 'PegaRULES.log': lines })).engine)
    const [from, to] = [Math.floor(lines.length / 3) - int(2000), Math.floor((lines.length * 2) / 3) + int(2000)]
    const { engine, shared } = await open({ 'monday/PegaRULES.log': lines.slice(0, to), 'tuesday/PegaRULES.log': lines.slice(from) })
    expect(await seen(engine)).toEqual(all)
    expect(shared.map((s) => s.unsure)).toEqual([undefined])
  })
  it('say how many they share, and are in the log once each', async () => {
    const lines = Array.from({ length: 10 }, (_, i) => line(at(i * 1000), `say ${i}`))
    const { log, shared, sources, engine } = await open({ 'PegaRULES.log.1': lines.slice(0, 7).join('\n') + '\n', 'PegaRULES.log': lines.slice(4).join('\n') })
    expect(shared).toEqual([{ kept: 'PegaRULES.log.1', other: 'PegaRULES.log', entries: 3 }])
    expect([log.count, log.files.map((f) => f.entries)]).toEqual([10, [7, 3]])
    expect(Array.from(log.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 4, 5, 6]) // as in their own file
    await ask(engine)
    const text = await toText(log, sources, engine.matched)
    for (const l of lines) expect(text.split(l).length, l).toBe(2)
  })
  it('are found in zips and gzips too, and when one is all in another', async () => {
    const lines = Array.from({ length: 10 }, (_, i) => line(at(i * 1000), `say ${i}`))
    const { log, skipped, shared } = await open({ 'PegaRULES.log': lines.join('\n'), 'other.log.gz': gzipSync(lines.slice(2, 6).join('\n').slice(0, -3)) })
    expect(log.count).toBe(10)
    expect(skipped).toEqual([{ name: 'other.log.gz', why: 'All its entries are in PegaRULES.log, which is open.' }])
    expect(shared).toEqual([])
  })
  it('may be a part that was picked out, such as saved search results', async () => {
    const lines = Array.from({ length: 30 }, (_, i) => line(at(i * 1000), `say ${i}`, { level: i % 3 ? 'INFO' : 'ERROR' }))
    const { log } = await open({ 'found.txt': lines.filter((_, i) => i % 3 === 0).join('\n'), 'PegaRULES.log': lines.join('\n') })
    expect(log.count).toBe(30)
  })
})

describe('entries that were really logged twice are kept', () => {
  it('and all that may be repeated are counted, also those cut off at an edge', async () => {
    const same = Array.from({ length: 5 }, (_, i) => line(at(5), `Order ${i}`))
    const [before, after] = [line(at(5), 'Cut at the start'), line(at(5), 'Cut at the end')]
    const { log, shared } = await open({
      'PegaRULES.log.1': [line(at(0), 'first'), before, ...same, after.slice(0, -6)].join('\n'),
      'PegaRULES.log': [before.slice(40), ...same, after, line(at(9), 'last')].join('\n'),
    })
    expect(shared).toEqual([{ kept: 'PegaRULES.log.1', other: 'PegaRULES.log', entries: 7, unsure: true }])
    expect(log.count).toBe(9 + 7) // 9 different ones
  })
  it('in one file', async () => {
    const twice = line(at(0), 'Retry')
    expect((await open({ a: [twice, twice, line(at(5), 'x'), twice].join('\n') })).log.count).toBe(4)
  })
  it('when a log goes on in the next file within a millisecond', async () => {
    const twice = line(at(5), 'Retry')
    const { log, shared } = await open({ 'PegaRULES.log.1': [line(at(0), 'first'), twice, twice].join('\n'), 'PegaRULES.log': [twice, line(at(9), 'last')].join('\n') })
    expect([log.count, shared]).toEqual([5, [{ kept: 'PegaRULES.log.1', other: 'PegaRULES.log', entries: 1, unsure: true }]]) // and that is said
  })
  it('as often as the file that has them most', async () => {
    const [a, b, c] = [line(at(0), 'a'), line(at(5), 'b'), line(at(9), 'c')]
    expect((await open({ 'PegaRULES.log.1': [a, b, b].join('\n'), 'PegaRULES.log': [a, b, b, b, c].join('\n') })).log.count).toBe(5)
  })
  it('by two nodes that start at the same moment', async () => {
    const start = [line(at(0), 'Starting'), line(at(5), 'Started')]
    const { log, shared } = await open({ 'web-0.PegaRULES.log': [...start, line(at(7), 'zero')].join('\n'), 'web-1.PegaRULES.log': [...start, line(at(8), 'one')].join('\n') })
    expect([log.count, shared]).toEqual([6, []])
  })
  it('by two nodes that do the same at the same times, again and again', async () => {
    // As jobs do that run by the clock, among entries of their own.
    const node = (name: string) => Array.from({ length: 200 }, (_, i) => (i % 5 ? line(at(i * 1000), `${name} ${i}`) : line(at(i * 1000), 'Job failed', { level: 'ERROR' }))).join('\n')
    const { engine, log, shared, skipped } = await open({ 'web-0.PegaRULES.log': node('zero'), 'web-1.PegaRULES.log': node('one') })
    expect([log.count, shared, skipped]).toEqual([400, [], []])
    expect((await ask(engine, 'level=ERROR')).count).toBe(80)
  })
  it('by two nodes that logged little else', async () => {
    const both = [line(at(0), 'Starting'), line(at(5), 'Started')]
    const { log, skipped } = await open({ 'web-0.PegaRULES.log': both.join('\n'), 'web-1.PegaRULES.log': both.join('\n'), 'web-2.PegaRULES.log': [...both, line(at(9), 'more')].join('\n') })
    expect([log.count, skipped]).toEqual([7, []])
  })
  it('when files of one name have the same entries here and there, which is said', async () => {
    const node = (name: string) => Array.from({ length: 30 }, (_, i) => line(at(i * 1000), i % 5 ? `${name} ${i}` : 'Job failed')).join('\n')
    const { log, shared } = await open({ 'PegaRULES.log.1': node('zero'), 'PegaRULES.log': node('one') })
    expect([log.count, shared]).toEqual([60, [{ kept: 'PegaRULES.log.1', other: 'PegaRULES.log', entries: 6, unsure: true }]])
  })
  it('when only the thread, the user or the lines below differ', async () => {
    const log = (o: object, below: string[] = []) => [line(at(0), 'a', o), ...below, line(at(5), 'b', o), ...below].join('\n')
    for (const other of [log({ thread: 'x' }), log({ user: 'Ann' }), log({}, ['\tat X'])]) expect((await open({ 'PegaRULES.log.1': log({}), 'PegaRULES.log': other })).log.count).toBe(4)
  })
  it('also when many have one time', async () => {
    const many = Array.from({ length: 3000 }, (_, i) => line(at(0), `say ${i % 1000}`))
    const { log } = await open({ 'PegaRULES.log.1': many.join('\n'), 'PegaRULES.log': [...many, line(at(5), 'end')].join('\n') })
    expect(log.count).toBe(6001) // one time only, so it can't be told
  })
})
