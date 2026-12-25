import { beforeEach, expect, it } from 'vitest'
import { drag } from '#shared/ui/drag.ts'

const event = (type: string, pointerId = 1, button = 0) => Object.assign(new Event(type), { pointerId, button }) as unknown as PointerEvent
let el: EventTarget & { captured?: number }
let log: string[]
beforeEach(() => {
  log = []
  el = Object.assign(new EventTarget(), { setPointerCapture: (id: number) => void (el.captured = id) })
  el.addEventListener('pointerdown', (e) => drag(e as PointerEvent, (m) => log.push(`move ${m.pointerId}`), (letGo) => log.push(letGo ? 'let go' : 'taken away'))) // prettier-ignore
})
const send = (...events: PointerEvent[]) => events.forEach((e) => el.dispatchEvent(e))

it('follows a pointer until it is let go', () => {
  send(event('pointerdown'), event('pointermove'), event('pointerup'), event('pointermove'))
  expect([el.captured, log]).toEqual([1, ['move 1', 'let go']])
})

it('ends when the browser takes the pointer away, and does not go on after', () => {
  send(event('pointerdown'), event('pointercancel'), event('pointermove'))
  expect(log).toEqual(['taken away'])
})

it('a second finger neither starts another drag nor moves or ends this one', () => {
  send(event('pointerdown'), event('pointerdown', 2), event('pointermove', 2), event('pointerup', 2), event('pointermove'), event('pointerup'))
  expect(log).toEqual(['move 1', 'let go'])
})

it('leaves other buttons alone', () => {
  send(event('pointerdown', 1, 2), event('pointermove'))
  expect(log).toEqual([])
})

it('can be started again', () => {
  send(event('pointerdown'), event('pointerup'), event('pointerdown', 2), event('pointermove', 2))
  expect(log).toEqual(['let go', 'move 2'])
})
