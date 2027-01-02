import { afterEach, describe, expect, it, vi } from 'vitest'
import { forget } from '#shared/ui/settings.svelte.ts'
import { KEY, loadMarks, saveMarks } from '#tools/trace/core/bookmarks.ts'
import type { Trace } from '#tools/trace/core/trace.ts'
import { bookmarks } from '#tools/trace/ui/overview/bookmarks.svelte.ts'
import { app } from '#tools/trace/ui/state.svelte.ts'

const trace = (size: number, count = 9) => ({ store: { size }, count, time: Float64Array.of(NaN, 5) }) as unknown as Trace
function memory(text: string | null = null) {
  return { getItem: () => text, setItem: (_: string, v: string) => void (text = v), text: () => text }
}

describe('bookmarks', () => {
  it('come back for the same trace only', () => {
    const store = memory()
    saveMarks(store, trace(1), new Map([[3, 'look'], [4, '']])) // prettier-ignore
    expect([...loadMarks(store, trace(1))]).toEqual([[3, 'look'], [4, '']]) // prettier-ignore
    expect(loadMarks(store, trace(2)).size).toBe(0)
  })
  it('leave nothing behind when all are removed', () => {
    const store = memory()
    saveMarks(store, trace(1), new Map([[3, '']]))
    saveMarks(store, trace(1), new Map())
    expect(store.text()).toBe('{}')
  })
  it('survive damaged storage and events that are not there', () => {
    expect(loadMarks(memory('{oops'), trace(1)).size).toBe(0)
    expect(loadMarks(memory('null'), trace(1)).size).toBe(0)
    const store = memory()
    saveMarks(store, trace(1), new Map([[3, ''], [99, '']])) // prettier-ignore
    expect([...loadMarks(store, trace(1)).keys()]).toEqual([3])
  })
  it('keep the 50 traces used last', () => {
    const store = memory()
    for (let i = 0; i < 60; i++) saveMarks(store, trace(i), new Map([[1, '']]))
    expect(Object.keys(JSON.parse(store.text()!))).toHaveLength(50)
    expect(loadMarks(store, trace(59)).size).toBe(1)
  })
})

describe('deleted bookmarks', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('do not come back with the next one in the open trace', () => {
    const items = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) })
    const t = trace(1)
    app.trace = t
    bookmarks.setNote(3, 'look')
    expect([...loadMarks(localStorage, t)]).toEqual([[3, 'look']])
    forget(KEY)
    expect([items.size, bookmarks.marks.size]).toEqual([0, 0])
    bookmarks.setNote(5, 'new')
    expect([...loadMarks(localStorage, t)]).toEqual([[5, 'new']])
    app.trace = null
  })
})
