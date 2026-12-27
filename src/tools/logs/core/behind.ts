/**
 * The query for the entries behind a number: a row of a table, or a group. It
 * has to find exactly as many as the number says, so it keeps the commands that
 * chose the entries. Where a query can't say that, there is none.
 */
import { fieldNamed, kindOf } from './fields.ts'
import type { Range } from './engine.ts'
import { type Cell, entryCommands, namesIn, type Table } from './pipe.ts'
import { addField, picked, setField, splitPipe } from './query.ts'
import { stamp } from './zone.ts'

/** A query without the command that makes a table, and what follows that. */
export function entriesOf(query: string): string {
  const [search, pipe] = splitPipe(query)
  return pipe === null ? search.trim() : [search.trim(), ...entryCommands(pipe).texts.map((t) => `| ${t}`)].filter(Boolean).join(' ')
}

interface Wanted {
  name: string
  /** One of these, or without any, just some value. */
  values: string[]
  /** Whether it has to be the same letter for letter. */
  exact?: boolean
}

/** Narrows a query to the entries that have all this, or null when a query can't say so. */
function narrow(query: string, wanted: Wanted[], times: Range | null): string | null {
  const [search, pipe] = splitPipe(query)
  const { texts, stages, ordered } = pipe === null ? { texts: [], stages: [], ordered: false } : entryCommands(pipe)
  const made = new Set(stages.flatMap((s) => (s.does === 'rex' ? namesIn(s.pattern) : [])))
  // After `head` and the like, as those would take other entries of a narrower search.
  let [before, after] = [search.trim(), '']
  const tests: string[] = []
  const quoted = (v: string) => `"${v.replace(/["\\]/g, '\\$&')}"`
  for (const { name, values, exact } of wanted) {
    const field = made.has(name) ? undefined : fieldNamed(name)
    if (field && !exact) {
      // An entry can have several rules, and several levels may be asked for, so those are added to what is asked already.
      const add = (q: string) => (values.length === 1 && field !== 'rule' ? setField(q, field, values) : addField(q, field, values))
      if (ordered) after = add(after)
      else before = add(before)
    } else if (values.length === 0) tests.push(`${name} != ""`)
    else if (values.length > 1 || values[0] === '' || /[\r\n]/.test(values[0])) return null
    else tests.push(`${name} == ${quoted(values[0])}`)
  }
  if (times && ordered) tests.push(`_time >= ${quoted(stamp(times[0]))}`, `_time <= ${quoted(stamp(times[1]))}`)
  // What was taken from the text is not needed when nothing asks for it any more.
  if (tests.length === 0) while (stages.at(-1)?.does === 'rex') (stages.pop(), texts.pop())
  return [before, ...texts.map((t) => `| ${t}`), after && `| search ${after}`, tests.length && `| where ${tests.join(' AND ')}`].filter(Boolean).join(' ')
}

/** The entries of a group. With `levels`, only those with one of these, as when only errors were counted. */
export function behindGroup(query: string, id: string, levels: string[] | null): string {
  const only = picked(query, 'level').only
  const known = only.length > 0 && only.every((l) => kindOf(l) === 'error')
  return narrow(entriesOf(query), [{ name: 'group', values: [id] }, ...(levels && !known ? [{ name: 'level', values: levels }] : [])], null)!
}

/** The entries behind a row, when they were looked for in `range`. Null when the row does not tell which they are. */
export function behindRow(query: string, table: Table, row: Cell[], range: Range | null): { query: string; range: Range | null } | null {
  const wanted: Wanted[] = []
  let times: Range | null = null
  table.columns.forEach((c, i) => {
    if (!c.by) return
    if (c.type !== 'time') {
      const value = String(row[i] ?? '')
      // The rules of an entry are in one cell.
      for (const v of fieldNamed(c.by) === 'rule' ? value.split(', ') : [value]) wanted.push({ name: c.by, values: [v], exact: c.alike?.includes(v) })
      return
    }
    const at = row[i] as number
    const last = at + (table.span ?? 1) - 1
    // A bar may start before what was chosen, or end after it.
    times = range ? [Math.max(at, range[0]), Math.min(last, range[1])] : [at, last]
  })
  if (wanted.length === 0 && !times) return null
  if (table.series) wanted.push({ name: table.series, values: [] })
  try {
    const { ordered } = entryCommands(splitPipe(query)[1] ?? '')
    const found = narrow(query, wanted, times)
    return found === null ? null : { query: found, range: times && !ordered ? times : range }
  } catch {
    return null // the query was changed to one that can't be run
  }
}
