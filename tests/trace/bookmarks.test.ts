import { describe, expect, it } from 'vitest'
import { loadMarks, saveMarks } from '#tools/trace/core/bookmarks.ts'
import type { Trace } from '#tools/trace/core/trace.ts'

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
