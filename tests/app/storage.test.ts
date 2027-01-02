import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { TOOLS } from '#app/tools.ts'

const textsOf = (id: string) => {
  const folder = fileURLToPath(new URL(`../../src/tools/${id}`, import.meta.url))
  return readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), 'utf8')) // prettier-ignore
}

// What is not listed would stay in the browser after someone deleted everything.
it.each(TOOLS)('the Storage dialog knows all that $name keeps', ({ id, stored, storedApart }) => {
  const texts = textsOf(id)
  const settings = texts.flatMap((t) => [...t.matchAll(/\bnew Settings(?:<[^(]*>)?\(\s*'([^']+)'/g)].map((m) => m[1]))
  const others = texts.filter((t) => /\bsetItem\(KEY\b/.test(t)).flatMap((t) => [...t.matchAll(/\bKEY = '([^']+)'/g)].map((m) => m[1]))
  expect(texts.join('').split('new Settings').length - 1).toBe(settings.length)
  expect(texts.join('').split('.setItem(').length - 1).toBe(others.length)
  expect(stored.map(([key]) => key).sort()).toEqual([...settings, ...others].sort())
  expect(storedApart !== undefined).toBe(texts.some((t) => /\bindexedDB\b/.test(t)))
})

it('no two tools keep something under the same key', () => {
  const keys = ['color-scheme', ...TOOLS.flatMap((t) => t.stored.map(([key]) => key))]
  expect(new Set(keys).size).toBe(keys.length)
})
