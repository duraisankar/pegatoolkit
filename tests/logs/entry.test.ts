import { expect, it } from 'vitest'
import { entryJson, entryText, wordAt } from '#tools/logs/core/entry.ts'
import { line, open, STACK } from './helpers.ts'

it('writes an entry as text and as JSON, without what is blank', async () => {
  const { engine } = await open({ 'web-0.log': [line('09:00:00,000', 'Order 17 failed', { level: 'ERROR', user: 'Ann' }), ...STACK].join('\n') })
  const d = await engine.details(0)
  expect(entryText(d)).toBe(['Order 17 failed', ...STACK].join('\n'))
  const json = JSON.parse(entryJson(d, { shown: '', written: 'UTC' }))
  expect(json).toMatchObject({ time: '2026-01-05 09:00:00,000', level: 'ERROR', user: 'Ann', message: 'Order 17 failed', stack: STACK.join('\n'), line: 1 })
  expect(Object.keys(json)).not.toEqual(expect.arrayContaining(['group']))
  expect(json).not.toHaveProperty('requestor')
  expect(JSON.parse(entryJson(d, { shown: 'Asia/Kolkata', written: 'UTC' }))).toMatchObject({ time: '2026-01-05 14:30:00,000', zone: 'Asia/Kolkata' })
})
it('finds the word at a place, without the marks around it', () => {
  const text = 'Loading [com.example.Demo], user="Ann-1": done.'
  const at = (part: string) => wordAt(text, text.indexOf(part) + 1)
  expect([at('Load'), at('example'), at('Ann'), at('done')]).toEqual(['Loading', 'com.example.Demo', 'Ann-1', 'done'])
  expect([wordAt('a  b', 2), wordAt('', 0), wordAt('end', 3)]).toEqual(['', '', 'end'])
})
