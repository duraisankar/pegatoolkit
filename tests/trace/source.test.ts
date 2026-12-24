import { describe, expect, it } from 'vitest'
import { CHUNK } from '#shared/core/zip.ts'
import { searchEvents } from '#tools/trace/core/search.ts'
import { indexTrace } from '#tools/trace/core/source.ts'
import { readEvent } from '#tools/trace/core/trace.ts'
import { zip, type ZipOptions } from '../shared/zip.ts'
import { ev } from './helpers.ts'

const events = [ev('Flow', 'one', { EventKey: 'A alpha' }), ev('Flow', 'two', { EventKey: 'A b&lt;c' }), ev('Flow', 'three', { EventKey: 'A gamma' })]
const xml = `<tracelog>${events.join('')}</tracelog>`

describe('opening files', () => {
  it.each<[string, ZipOptions]>([['deflated', {}], ['stored', { store: true }], ['zip64', { zip64: true }]])('reads a %s zip', async (_, o) => {
    const t = await indexTrace(zip({ 'notes.xml': '<a/>', 'dir/trace.xml': xml, '__MACOSX/._trace.xml': 'x'.repeat(5000) }, o), 'up (2).zip')
    expect(t.fileName).toBe('up (2).zip') // as opened, to tell copies apart
    expect(t.count).toBe(3)
    expect(await readEvent(t, 1)).toBe(events[1])
  })
  it('reads events across chunk edges after unzipping', async () => {
    const pad = `<Page>${'x'.repeat(CHUNK / 3)}</Page>`
    const big = Array.from({ length: 7 }, (_, i) => ev('Flow', `n${i}`, {}, '', pad))
    const t = await indexTrace(zip({ 'a.xml': big.join('') }), 'a.zip')
    expect(t.count).toBe(7)
    for (const i of [2, 5, 6]) expect(await readEvent(t, i)).toBe(big[i])
  })
  it.each<[string, Blob, RegExp]>([
    ['no XML inside', zip({ 'a.txt': 'x' }), /no XML/],
    ['a password', zip({ 'a.xml': xml }, { encrypted: true }), /password/],
    ['a wrong size', zip({ 'a.xml': xml }, { lieAboutSize: true }), /damaged/],
    ['a missing tail', zip({ 'a.xml': xml }).slice(0, 80), /damaged/],
    ['no events', new Blob(['<html></html>']), /No trace events/],
    ['nothing at all', new Blob([]), /No trace events/],
    ['UTF-16', new Blob([Buffer.from('\ufeff<a/>', 'utf16le')]), /UTF-16/],
  ])('explains a file with %s', async (_, file, message) => {
    await expect(indexTrace(file, 'x')).rejects.toThrow(message)
  })
  it('honours the declared encoding', async () => {
    const t = await indexTrace(new Blob([Buffer.from(`<?xml version="1.0" encoding="ISO-8859-1"?>${ev('Flow', 'caf\u00e9')}`, 'latin1')]), 'x')
    expect(t.strings[t.text.eventName[0]]).toBe('café')
  })
})

describe('search', () => {
  const run = async (q: string, workers = 1) => {
    const t = await indexTrace(new Blob([xml]), 'x')
    const hits: number[] = []
    let seen = 0
    for (let w = 0; w < workers; w++) await searchEvents(t, q, w, workers, (h, n) => ((seen += n), hits.push(...h)))
    expect(seen).toBe(3)
    return hits
  }
  it('ignores case', async () => expect(await run('GAMMA')).toEqual([2]))
  it('finds text typed plainly or escaped', async () => {
    expect(await run('b<c')).toEqual([1])
    expect(await run('b&lt;c')).toEqual([1])
  })
  it('covers every event once with several workers', async () => expect(await run('flow', 3)).toEqual([0, 1, 2]))
  it('does not match across two events', async () => expect(await run('</TraceEvent><TraceEvent')).toEqual([]))
})
