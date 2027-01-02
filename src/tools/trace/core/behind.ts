/**
 * The query that finds the events with a value, for the buttons beside the
 * values of an event. It asks for the value where it is: on the same page, and
 * at the same position in a list.
 */
import type { FieldId, KnownId } from './fields.ts'
import { type Place, readReference, refersTo } from './properties.ts'
import { parseQuery, setField, textTest } from './query.ts'

/** What a query asks for to find a value. */
export interface Asked {
  field: FieldId
  value: string
}

/** Elements that a column of the index has just as they are, so that the file need not be read for them. */
const INDEXED = new Map<string, KnownId>([
  ['ThreadName', 'thread'], ['RequestorID', 'requestor'], ['Interaction', 'interaction'],
  ['DxAPIInteractionId', 'dxId'], ['DxAPIPathInfo', 'dxPath'], ['NodeName', 'node'],
]) // prettier-ignore

/** What finds a value by its place and text, or null when a query can't say exactly that. */
export function askedFor(place: Place, text: string): Asked | null {
  const value = text.trim()
  // A query is one line, and XML readers do not agree on what a line break is.
  if (/[\r\n]/.test(value)) return null
  const names = place.names.slice(0, place.depth)
  // The index keeps blanks around a value, and has an empty one also for events without the element.
  const indexed = place.holder === 'event' && names.length === 1 && value !== '' && value === text ? INDEXED.get(names[0]) : undefined
  if (indexed) return { field: indexed, value }

  const steps = names.map((name, i) => name + (place.indexes[i] && `(${place.indexes[i]})`))
  // What a page is called differs between events, and its place in them does not.
  const field: FieldId = `.${[place.holder, ...(place.holder === 'event' ? steps : steps.slice(1))].join('.')}`
  return saysSo({ field, value }, place) ? { field, value } : null
}

/** Whether a query is read as it was meant. Names and keys in XML can have characters that mean something else there. */
function saysSo({ field, value }: Asked, place: Place): boolean {
  try {
    const node = parseQuery(setField('', field, [value]))
    return node?.type === 'field' && node.field === field && refersTo(readReference(field), place) && textTest(node)(value)
  } catch {
    return false
  }
}
