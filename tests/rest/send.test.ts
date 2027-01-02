import { openAsBlob } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import type { Content } from '#tools/rest/core/prepare.ts'
import { onlyOnce, sends } from '#tools/rest/ui/keys.ts'
import { send } from '#tools/rest/ui/send.ts'
import { listen } from './helpers.ts'

let server: Awaited<ReturnType<typeof listen>>
let folder: string
beforeAll(async () => {
  vi.stubGlobal('location', { protocol: 'http:' })
  server = await listen()
  folder = await mkdtemp(join(tmpdir(), 'rest-'))
})
afterAll(async () => {
  vi.unstubAllGlobals()
  server.server.close()
  await rm(folder, { recursive: true })
})

it('names a file that changed since it was chosen, and sends nothing', async () => {
  const path = join(folder, 'body.txt')
  await writeFile(path, 'first')
  const file = Object.assign(await openAsBlob(path), { name: 'body.txt' }) as unknown as File
  const go = (content: Content) => send({ method: 'POST', url: server.url, headers: [], dropped: [], content }, new AbortController().signal)
  expect((await go({ is: 'file', file })).status).toBe(200)
  expect(server.last().body.toString()).toBe('first')
  await writeFile(path, 'second, and longer')
  const before = server.last()
  for (const content of [{ is: 'file', file }, { is: 'form', parts: [{ name: 'a', text: 'x' }, { name: 'f', file }] }] as Content[]) {
    await expect(go(content)).rejects.toThrow('body.txt was changed, moved or deleted since you chose it, so nothing was sent.')
  }
  expect(server.last()).toBe(before)
})

it('a key that is held down sends once', () => {
  const key = (more: object) => ({ key: 'Enter', ctrlKey: true, metaKey: false, repeat: false, ...more }) as KeyboardEvent
  expect([{}, { ctrlKey: false, metaKey: true }, { repeat: true }, { ctrlKey: false }, { key: 'a' }].map((m) => sends(key(m)))).toEqual([true, true, false, false, false])
  const stopped = (more: object) => {
    const preventDefault = vi.fn()
    onlyOnce(key({ ctrlKey: false, preventDefault, ...more }))
    return preventDefault.mock.calls.length === 1
  }
  expect([{}, { repeat: true }, { repeat: true, key: 'a' }].map(stopped)).toEqual([false, true, false])
})
