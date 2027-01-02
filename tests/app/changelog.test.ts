import { expect, it } from 'vitest'
import { CHANGELOG } from '#app/changelog.ts'
import { version } from '../../package.json'

it('the changelog starts with the current version', () => {
  expect(CHANGELOG[0].version).toBe(version)
})

it('every version has changes, and no kind without any', () => {
  for (const { version, changes } of CHANGELOG) {
    const lists = Object.values(changes)
    expect(lists.length, version).toBeGreaterThan(0)
    for (const list of lists) expect(list.length, version).toBeGreaterThan(0)
  }
})
