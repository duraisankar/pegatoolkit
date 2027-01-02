import { expect, it } from 'vitest'
import { History } from '#tools/json/core/history.ts'

it('goes back and forth between the texts', () => {
  const history = new History()
  history.change('', '[1]')
  history.change('[1]', '[\n1\n]')
  expect(history.step(1, '[\n1\n]')).toBeNull()
  expect(history.step(-1, '[\n1\n]')).toBe('[1]')
  expect(history.step(-1, '[1]')).toBe('')
  expect(history.step(-1, '')).toBeNull()
  expect(history.step(1, '')).toBe('[1]')
  expect(history.step(1, '[1]')).toBe('[\n1\n]')
})
it('leaves what was typed to the browser, and then goes on', () => {
  const history = new History()
  history.change('', 'a')
  history.typed()
  expect(history.step(-1, 'ab')).toBeNull()
  expect(history.step(-1, 'a')).toBe('')
})
it('keeps what was typed before a change, and forgets what was undone once something else is typed', () => {
  const history = new History()
  history.change('', 'a')
  history.change('a typed', 'b')
  expect(history.step(-1, 'b')).toBe('a typed')
  expect(history.step(-1, 'a typed')).toBe('a')
  history.typed()
  expect(history.step(1, 'a')).toBeNull()
  history.reset('new')
  expect(history.step(-1, 'new')).toBeNull()
})
it('does not grow without end', () => {
  const history = new History()
  for (let i = 0; i < 100; i++) history.change(`${i}`, `${i + 1}`)
  let [text, steps] = ['100', 0]
  for (let next; (next = history.step(-1, text)) !== null; text = next) steps++
  expect(steps).toBe(19)
})
