import { beforeEach, expect, it } from 'vitest'
import type { Trace } from '#tools/trace/core/trace.ts'
import { dock } from '#tools/trace/ui/details/dock.svelte.ts'
import { app } from '#tools/trace/ui/state.svelte.ts'
import { ev, index } from './helpers.ts'

beforeEach(() => {
  app.layout.open = true
  app.show(index([ev('Flow', 'one'), ev('Flow', 'two')]).t as unknown as Trace)
})

it('the details stay closed with a new trace, and open with the first event that is selected', () => {
  expect(dock.open).toBe(false)
  app.selected = 0
  expect(dock.open).toBe(true)
  app.show(app.trace!)
  expect(dock.open).toBe(false)
})

it('details that the user closed stay closed when an event is selected', () => {
  app.layout.open = false
  app.selected = 1
  expect(dock.open).toBe(false)
})
