import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flag, group } from '#shared/core/settings.ts'
import { forget, isKept, onForget, Settings } from '#shared/ui/settings.svelte.ts'

let full = false
beforeEach(() => {
  const items = new Map<string, string>()
  full = false
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => items.get(k) ?? null,
    setItem(k: string, v: string) {
      if (full) throw new Error('full')
      items.set(k, v)
    },
    removeItem: (k: string) => void items.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())
const make = () => new Settings('x', group({ dense: flag(false), tint: flag(true) }), group({ open: flag(true) }))

it('has something to save until it is saved', () => {
  const s = make()
  s.display.dense = true
  expect(s.changed).toBe(true)
  s.save()
  expect([s.changed, s.failed, make().display.dense]).toEqual([false, false, true])
})

it('a failure to save is about the settings as they were then', () => {
  const s = make()
  full = true
  s.display.dense = true
  s.save()
  expect([s.changed, s.failed]).toEqual([true, true])
  s.display.tint = false
  expect([s.changed, s.failed]).toEqual([true, false])
  s.display.tint = true
  s.display.dense = false
  expect([s.changed, s.failed]).toEqual([false, false])
})

it('deleted settings are gone for the next visit, and can be saved again from a page that still shows them', () => {
  const s = make()
  s.display.dense = true
  s.save()
  s.layout.open = false
  s.saveLayout()
  expect([isKept('x'), forget('x'), isKept('x')]).toEqual([true, true, false])
  expect([make().display.dense, make().layout.open]).toEqual([false, true])
})

it('a page that still shows deleted settings has them to save', () => {
  const s = make()
  s.display.dense = true
  s.save()
  forget('x')
  expect([s.display.dense, s.changed]).toEqual([true, true])
  s.save()
  expect(make().display.dense).toBe(true)
})

it('deletes only the item it is asked to, and tells who holds it', () => {
  localStorage.setItem('a', '1')
  localStorage.setItem('b', '2')
  const told: string[] = []
  onForget('a', () => told.push('a'))
  onForget('b', () => told.push('b'))
  forget('a')
  expect([isKept('a'), isKept('b'), told]).toEqual([false, true, ['a']])
})

it('blocked storage has nothing, and is not said to be deleted', () => {
  const refuse = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('localStorage', { getItem: refuse, removeItem: refuse })
  expect([isKept('x'), forget('x')]).toEqual([false, false])
})
