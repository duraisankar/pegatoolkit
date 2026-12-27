/** One entry as text, and the words in it. */
import type { Details } from './engine.ts'
import { stamp, toShown, type Zones } from './zone.ts'

/** The message, the values of an alert or event, and the lines below. */
export const entryText = ({ message, data, body }: Details) => [message, ...data.map(([name, v]) => `${name}: ${v}`), body].filter(Boolean).join('\n')

/** An entry with the names that a query uses. The time is as it is shown. */
export function entryJson({ time, fields, line, message, data, body }: Details, zones: Zones): string {
  const known = Object.entries(fields).filter(([id, value]) => value.trim() && id !== 'group')
  return JSON.stringify({ time: stamp(toShown(time, zones)), ...(zones.shown && { zone: zones.shown }), ...Object.fromEntries(known), line, message, ...(data.length > 0 && { data: Object.fromEntries(data) }), ...(body && { stack: body }) }, null, 2)
}

/** The word at a place in a text, without the marks around it. Names, paths and IDs are one word. */
export function wordAt(text: string, at: number): string {
  const ends = /[\s"'`()[\]{}<>,;=|]/
  let [from, to] = [at, at]
  while (from > 0 && !ends.test(text[from - 1])) from--
  while (to < text.length && !ends.test(text[to])) to++
  return text.slice(from, to).replace(/^[.:!?…-]+|[.:!?…-]+$/g, '')
}
