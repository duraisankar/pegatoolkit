import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flag, group } from '#shared/core/settings.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'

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
