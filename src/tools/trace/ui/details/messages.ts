import { MESSAGE_TAGS } from '../../core/trace.ts'
import { indexOf } from './xml.ts'

export const isMessage = (el: Element) => MESSAGE_TAGS.includes(el.tagName)
export const holdsMessage = (el: Element) => el.querySelector(MESSAGE_TAGS.join()) !== null

/** The property that a message is about, or '' when it is about the page itself. */
export const propertyOf = (message: Element) => (message.getAttribute('DATAFLD') ?? '').replace(/^\./, '')

/** The messages about one property, or about the page itself when `property` is empty. */
export interface About {
  property: string
  texts: string[]
}

/** Messages among the values of a page, by property. */
export function messagesOf(values: Element[]): About[] {
  const found = new Map<string, string[]>()
  for (const el of values.filter(isMessage)) {
    const property = propertyOf(el)
    found.set(property, [...(found.get(property) ?? []), el.textContent!.trim()])
  }
  return [...found].map(([property, texts]) => ({ property, texts }))
}

/** The element of a property such as "Address.Street" or "Items(2).Name", if the page has it. */
export function findProperty(values: Element[], property: string): Element | undefined {
  let among = values
  let el: Element | undefined
  for (const part of property.split('.')) {
    const [, name, index] = /^([^(]*)(?:\((.*)\))?$/.exec(part) ?? []
    el = among.find((v) => v.tagName === name && (!index || !indexOf(v) || indexOf(v) === index))
    if (el && index && !indexOf(el)) el = [...el.children].find((v) => indexOf(v) === index)
    if (!el) return
    among = [...el.children]
  }
  return el
}

/** The fields of an event that say what went wrong. Steps that were skipped or left early also give a reason, so that counts only for a `problem`. */
export const errorFields = (fields: Element[], problem: boolean) =>
  fields.filter((el) => (el.tagName === 'ExceptionTrace' || (problem && el.tagName === 'mStepStatusInfo')) && el.textContent!.trim() !== '')

/** What such a field says. Of a stack trace only the exceptions, without the calls that led to them. */
export function errorTexts(field: Element): string[] {
  const text = field.textContent!.trim()
  if (field.tagName !== 'ExceptionTrace') return [text]
  const [first, ...rest] = text.split(/\r?\n/)
  return [first, ...rest.filter((line) => line.startsWith('Caused by:'))]
}
