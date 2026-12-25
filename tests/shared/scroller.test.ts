import { expect, it } from 'vitest'
import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'

it('keys go to a row in the list, also from none and past its ends', () => {
  const list = new Scroller(() => 100)
  list.height = HEAD + ROW * 11
  const goals = (at: number) => ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].map((k) => list.goal(k, at))
  expect(goals(50)).toEqual([51, 49, 60, 40, 0, 99])
  expect(goals(-1)).toEqual([0, 0, 9, 0, 0, 99])
  expect(goals(99)).toEqual([99, 98, 99, 89, 0, 99])
  expect(list.goal('Enter', 5)).toBe(undefined)
})
