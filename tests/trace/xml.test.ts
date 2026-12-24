import { expect, test } from 'vitest'
import { levelsWithin } from '#tools/trace/ui/details/xml.ts'

/** Stands in for an element: only its children matter here. */
const el = (...children: unknown[]) => ({ children }) as unknown as Element
const leaves = (n: number) => Array.from({ length: n }, () => el())

test('opens every level when all of it fits', () => {
  expect(levelsWithin([], 200, 100)).toBe(0)
  expect(levelsWithin([el(), el()], 200, 100)).toBe(0)
  expect(levelsWithin([el(el(...leaves(3))), el()], 200, 100)).toBe(2)
})

test('stops before the level that would show too much', () => {
  expect(levelsWithin([el(el(...leaves(50)))], 200, 52)).toBe(2)
  expect(levelsWithin([el(el(...leaves(50)))], 200, 51)).toBe(1)
  expect(levelsWithin([el(...leaves(50))], 200, 10)).toBe(0)
})

test('counts only what a long list shows at first', () => {
  expect(levelsWithin([el(...leaves(5000))], 200, 201)).toBe(1)
})
