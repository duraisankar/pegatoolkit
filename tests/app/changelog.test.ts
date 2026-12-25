import { expect, it } from 'vitest'
import { CHANGELOG } from '#app/changelog.ts'
import { version } from '../../package.json'

it('the changelog starts with the current version', () => {
  expect(CHANGELOG[0].version).toBe(version)
})
