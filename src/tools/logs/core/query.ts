/** The query language of src/shared/core/query.ts with the names of log entries. pipe.ts reads what follows a `|`. */
import * as language from '#shared/core/query.ts'
import { FIELD, type FieldId, FIELDS, fieldNamed } from './fields.ts'
import { compare, readNumber } from './numbers.ts'

export { clauses, fieldOf, QueryError, quote, splitPipe, unquote } from '#shared/core/query.ts'

/** Where plain text is looked for: everywhere, or in one part of the entry. */
export type Place = 'any' | 'message' | 'stack'
export type Node = language.Node<FieldId, Place>

export const { parseQuery, picked, setField, addField, addText, highlights, valueAt } = language.queryLanguage<FieldId, Place>({
  fieldNamed,
  places: { message: 'message', msg: 'message', stack: 'stack', trace: 'stack', _raw: 'any' },
  anywhere: 'any',
  wild: '\\S*',
  pipes: true,
  compares: true,
  check({ field, order, values }) {
    if (!order) return
    if (!FIELD[field].number) throw new language.QueryError(`${field} is not a number, so ${order} can't compare it. Use ${field}=, or put the text in quotes.`)
    if (Number.isNaN(readNumber(language.unquote(values[0])))) throw new language.QueryError(`Add a number after ${field}${order}`)
  },
})

/** Whether a value of a field passes what a part of a query asks for. */
export function fieldTest({ field, values, differs, order }: language.FieldNode<FieldId>): (value: string) => boolean {
  if (order) return (v) => compare(v, order, language.unquote(values[0]))
  const passes = matcher(field, values)
  return differs ? (v) => v !== '' && !passes(v) : passes
}

/** What may surprise in a query that finds nothing: a name that is no field, or a text that may run across several parts of an entry. */
export function doubts(q: string): string[] {
  const out: string[] = []
  const walk = (n: Node) => {
    if (n.type === 'and' || n.type === 'or') n.parts.forEach(walk)
    else if (n.type === 'text' && n.place === 'any') {
      const name = /^([a-z_]\w*)(?:!?=|[<>])/i.exec(n.text)?.[1]
      if (name) out.push(`There is no field ${name}, so ${n.text} was looked for as text.`)
      else if (/\s/.test(n.text)) out.push('A text has to be in one part of an entry, such as its message, stack trace or logger. One that runs from one part into the next is not found, like a whole line copied from the file.')
    }
  }
  try {
    const node = parseQuery(q)
    if (node) walk(node)
  } catch {
    // The query bar says what is wrong with it.
  }
  return [...new Set(out)]
}

/** Whether a value of a field passes one of the values asked for. */
export const matcher = (field: FieldId, wanted: string[]) => language.matcher(wanted, FIELD[field].short)

/** Field names that fit the word at the cursor. */
export function suggestFields(q: string, cursor: number, piped: boolean): language.Suggestion[] {
  const sign = piped ? '' : '='
  const names: [string, string][] = [
    ...FIELDS.filter((f) => f.id !== 'group').map((f): [string, string] => [f.id, f.label]),
    ['message', 'First line of the entry'],
    ['stack', 'What is below it, such as a stack trace or the values of an alert'],
  ]
  return language.suggestNames(q, cursor, names.map(([id, label]) => [id + sign, label])) // prettier-ignore
}
