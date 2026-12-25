import { type Suggestion, suggestNames, withValue } from '#shared/core/query.ts'
import { type Field, FIELDS, knownField } from '../core/fields.ts'
import { valueCounts } from '../core/filter.ts'
import { eachValue, isReference, PAGE_ELEMENTS, type Place, readReference, refersTo } from '../core/properties.ts'
import { valueAt } from '../core/query.ts'
import { readEvent, type Trace } from '../core/trace.ts'
import { app } from './state.svelte.ts'

const NAMES: [string, string][] = [
  ...FIELDS.slice(0, 5).map(named),
  ...Object.entries(PAGE_ELEMENTS).map(([id, p]): [string, string] => [`${id}.`, p.label]),
  ['page.', 'Any of these pages'],
  ['event.', 'The event itself, such as event.NodeName'],
  ...FIELDS.slice(5).map(named),
]
function named(f: Field): [string, string] {
  return [f.id + ('number' in f ? '>' : '='), f.label]
}

interface Value extends Place {
  text: string
}
/** Enough for any page a person looks through, and quick to go through on each key. */
const MOST = 20_000
const LONGEST = 200
let read: { t: Trace; event: number; values: Promise<Value[]> } | null = null

/** The values in the selected event, as an example of what the trace holds. */
function selectedValues(): Promise<Value[]> {
  const [t, event] = [app.trace, app.shown]
  if (!t || event < 0) return Promise.resolve([])
  if (read?.t !== t || read.event !== event) {
    const values = readEvent(t, event).then(valuesOf, () => []) // the details say why it can't be read
    read = { t, event, values }
  }
  return read.values
}
function valuesOf(xml: string): Value[] {
  const out: Value[] = []
  eachValue(xml, ({ holder, names, indexes, depth }, text) => {
    if (out.length < MOST) out.push({ holder, names: names.slice(0, depth), indexes: indexes.slice(0, depth), depth, text: text().trim() })
  })
  return out
}

/** Ways to write the property of a value: by its own name, or once there is a dot, all the way from its page. */
function namesOf({ holder, names, depth }: Value, whole: boolean): string[] {
  if (!whole) return [names[depth - 1]]
  if (holder === 'event') return [`event.${names.join('.')}`]
  return [[holder, ...names.slice(1)].join('.'), names.join('.')]
}

/** What fits at the cursor: fields, properties of the selected event, or values. */
export async function suggest(q: string, at: number): Promise<Suggestion[]> {
  const value = valueAt(q, at)
  if (value) {
    const typed = value.typed.replaceAll('*', '').toLowerCase()
    return (await valuesFor(value.field))
      .filter(([v]) => v.toLowerCase().includes(typed))
      .slice(0, 50)
      .map(([v, note]) => ({ label: v, note, ...withValue(q, value.from, at, v) }))
  }
  const typed = /[\w@.()-]*$/.exec(q.slice(0, at))![0]
  const names = new Map(NAMES)
  if (typed) {
    for (const v of await selectedValues()) {
      for (const name of namesOf(v, typed.includes('.'))) if (!names.has(`${name}=`) && isReference(name)) names.set(`${name}=`, v.text.slice(0, LONGEST))
    }
  }
  names.delete(typed.toLowerCase()) // a page that is already typed
  return suggestNames(q, at, [...names])
}

/** Values to offer for a field, with a note on each. */
async function valuesFor(id: string): Promise<[value: string, note: string][]> {
  const field = id[0] === '.' ? undefined : knownField(id)
  if (!field) {
    const reference = readReference(id)
    const values = (await selectedValues()).filter((v) => v.text && v.text.length <= LONGEST && refersTo(reference, v))
    return [...new Set(values.map((v) => v.text))].map((v) => [v, 'In the selected event'])
  }
  if ('states' in field) return Object.keys(field.states).map((v) => [v, ''])
  if ('number' in field) return []
  const t = app.trace!
  return valueCounts(t, app.mode, field.text).flatMap(({ id, count }) => (t.strings[id] ? [[t.strings[id], count.toLocaleString()]] : []))
}
