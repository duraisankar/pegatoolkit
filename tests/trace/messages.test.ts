import { expect, test } from 'vitest'
import { findProperty, messagesOf } from '#tools/trace/ui/details/messages.ts'

/** Stands in for an element. */
const el = (tagName: string, inside: string | Element[] = '', attrs: Record<string, string> = {}) =>
  ({
    tagName,
    textContent: typeof inside === 'string' ? inside : '',
    children: typeof inside === 'string' ? [] : inside,
    getAttribute: (name: string) => attrs[name] ?? null,
  }) as unknown as Element
const message = (text: string, DATAFLD?: string) => el('PZ__ERROR', text, DATAFLD === undefined ? {} : { DATAFLD })
const row = (index: string, ...inside: Element[]) => el('rowdata', inside, { REPEATINGINDEX: index })

test('groups messages by the property they are about', () => {
  const values = [el('pyLabel', 'x'), message('(Demo-Work)Label-TooLong', 'pyLabel'), message('Is required', '.Address.Street'), message('Not allowed', 'pyLabel')]
  expect(messagesOf(values)).toEqual([
    { property: 'pyLabel', texts: ['(Demo-Work)Label-TooLong', 'Not allowed'] },
    { property: 'Address.Street', texts: ['Is required'] },
  ])
})

test('keeps messages that name no property, as those of the page', () => {
  expect(messagesOf([message('Could not save'), message('Try again', '')])).toEqual([{ property: '', texts: ['Could not save', 'Try again'] }])
  expect(messagesOf([el('pyLabel', 'x')])).toEqual([])
})

test('finds a property on the page, on embedded pages and in lists', () => {
  const name = el('Name')
  const street = el('Street')
  const values = [el('Address', [street]), el('Items', [row('1', el('Name')), row('2', name)])]
  expect(findProperty(values, 'Address.Street')).toBe(street)
  expect(findProperty(values, 'Items(2).Name')).toBe(name)
  expect(findProperty(values, 'Items(3).Name')).toBeUndefined()
  expect(findProperty(values, '')).toBeUndefined()
})
