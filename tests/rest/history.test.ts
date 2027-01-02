import { expect, it } from 'vitest'
import { copyAlone } from '#tools/rest/core/history.ts'
import type { Node } from '#tools/rest/core/postman.ts'
import { prepare } from '#tools/rest/core/prepare.ts'
import { setRaw } from '#tools/rest/core/url.ts'
import { collection } from './helpers.ts'

const auth = (token: string) => ({ type: 'bearer', bearer: [{ key: 'token', value: token }] })
const request = (more: Partial<Node['request']> = {}): Node => ({ id: '1', name: 'Get', request: { method: 'GET', url: setRaw({}, 'https://a.example.com/{{x}}'), ...more }, response: [{ body: 'long' }] })
const sent = (chain: Node[]) => prepare(chain, () => ({ value: '1' }), () => undefined).ready // prettier-ignore

it('a copy for the history sends the same without the folders around it', () => {
  const body = { mode: 'raw', raw: 'x' }
  for (const node of [request(), request({ auth: auth('own') }), request({ auth: { type: 'noauth' } }), request({ body })]) {
    for (const folder of [{}, { auth: auth('folder') }, { protocolProfileBehavior: { disableBodyPruning: true } }]) {
      const inside: Node = { name: 'F', item: [node], ...folder }
      const all = collection([inside], { auth: auth('root') })
      const before = JSON.stringify(all)
      const copy = copyAlone([all, inside, node])
      expect(sent([all, copy])).toEqual(sent([all, inside, node]))
      expect(sent([copy])).toEqual(sent([all, inside, node]))
      expect(JSON.stringify(all)).toBe(before)
      expect(copy.response).toEqual([])
      expect(copy.request!.url!.raw).toBe('https://a.example.com/{{x}}')
    }
  }
})
