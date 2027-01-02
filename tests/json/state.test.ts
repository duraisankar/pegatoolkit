import { beforeEach, expect, it, vi } from 'vitest'
import { EDITABLE, EDITABLE_LINES } from '#tools/json/core/open.ts'

vi.mock('#tools/json/workers/open.worker.ts?worker', () => ({ default: class {} }))

async function start() {
  vi.resetModules()
  const { app } = await import('#tools/json/ui/state.svelte.ts')
  const { notices } = await import('#shared/ui/notices.svelte.ts')
  return { app, told: () => notices.list.map((n) => `${n.is}: ${n.text}`) }
}
beforeEach(() => vi.unstubAllGlobals())

it('asks before text is replaced that nothing else has', async () => {
  const { app } = await start()
  expect(app.only).toBe(false)
  app.start()
  expect(app.only).toBe(false)
  app.edit('{"a":1}')
  expect(app.only).toBe(true)
  app.edit(' ')
  expect(app.only).toBe(false)
  app.trySample()
  expect(app.only).toBe(false)
  app.edit(`${app.text} `)
  expect(app.only).toBe(true)
  app.close()
  expect(app.only).toBe(false)
})

it('refuses to paste more into a text than can be edited, and leaves the text as it was', async () => {
  const { app, told } = await start()
  app.start()
  app.edit('{')
  for (const much of [`{${'x'.repeat(EDITABLE)}`, `{${'\n'.repeat(EDITABLE_LINES)}`]) {
    expect(app.insert(much)).toBe(false)
    expect(app.text).toBe('{')
    expect(told()).toEqual([expect.stringMatching(/^failed: This is too much .* 1 MB and 50,000 lines/)])
  }
  expect(app.insert(`{${' '.repeat(EDITABLE - 2)}}`)).toBe(true)
  expect(app.laid).not.toBe(null)
  expect(app.history.step(-1, app.text!)).toBe('{')
})
