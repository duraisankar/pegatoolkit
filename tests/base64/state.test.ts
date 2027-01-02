import { beforeEach, expect, it, vi } from 'vitest'
import { PEEK } from '#tools/base64/core/convert.ts'
import type { View } from '#tools/base64/core/look.ts'

vi.mock('#tools/base64/workers/convert.worker.ts?worker', () => ({ default: class {} }))
let copied = ''
beforeEach(() => void vi.stubGlobal('window', { navigator: { clipboard: { writeText: async (t: string) => void (copied = t) } } }))

async function copy(bytes: Buffer, view: View) {
  vi.resetModules()
  const { app } = await import('#tools/base64/ui/state.svelte.ts')
  const { notices } = await import('#shared/ui/notices.svelte.ts')
  const { decode } = await import('./helpers.ts')
  app.layout.mode = 'decode'
  app.open = true
  app.result = decode(bytes.toString('base64'))
  app.chosen = view
  expect(app.cut).toBe(true)
  await app.copy()
  return { fits: app.fits, told: notices.list.map((n) => `${n.is}: ${n.text}`) }
}
const long = 'a'.repeat(Math.max(PEEK, 250_000))

it('says that copied text has � for bytes after those that are shown', async () => {
  const { fits, told } = await copy(Buffer.from(`${long}\xe9 end`, 'latin1'), 'utf-8')
  expect(copied).toContain('\ufffd')
  expect(fits).toBe(false)
  expect(told).toEqual([expect.stringMatching(/^note: Copied the decoded text, but some bytes are not UTF-8/)])
  // Half a pair, far behind what is shown.
  const wide = await copy(Buffer.concat([Buffer.from(long, 'utf16le'), Buffer.from([0, 0xd8, 65, 0])]), 'utf-16le')
  expect(copied).toContain('\ufffd')
  expect(wide.told).toEqual([expect.stringContaining('are not UTF-16 LE')])
})
it('says only that it copied when all bytes fit', async () => {
  for (const [bytes, view] of [[Buffer.from(`${long}é`), 'utf-8'], [Buffer.from(`${long}\xe9`, 'latin1'), 'windows-1252'], [Buffer.from(`${long}é`, 'utf16le'), 'utf-16le']] as const) {
    const { fits, told } = await copy(bytes, view)
    expect(copied === `${long}é`).toBe(true)
    expect([fits, told]).toEqual([true, ['done: Copied the decoded text']])
  }
})
