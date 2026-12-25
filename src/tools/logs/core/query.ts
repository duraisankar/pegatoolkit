/** The query language of src/shared/core/query.ts with the names of log entries. pipe.ts reads what follows a `|`. */
import * as language from '#shared/core/query.ts'
import { FIELD, type FieldId, FIELDS, fieldNamed } from './fields.ts'

export { clauses, fieldOf, QueryError, quote, splitPipe, unquote } from '#shared/core/query.ts'

/** Where plain text is looked for: everywhere, or in one part of the entry. */
export type Place = 'any' | 'message' | 'stack'
export type Node = language.Node<FieldId, Place>

export const { parseQuery, picked, setField, addText, highlights, valueAt } = language.queryLanguage<FieldId, Place>({
  fieldNamed,
  places: { message: 'message', msg: 'message', stack: 'stack', trace: 'stack', _raw: 'any' },
  anywhere: 'any',
  wild: '\\S*',
  pipes: true,
})

/** Whether a value of a field passes one of the values asked for. */
export const matcher = (field: FieldId, wanted: string[]) => language.matcher(wanted, FIELD[field].short)

/** Field names that fit the word at the cursor. */
export function suggestFields(q: string, cursor: number, piped: boolean): language.Suggestion[] {
  const sign = piped ? '' : '='
  const names: [string, string][] = [
    ...FIELDS.filter((f) => f.id !== 'group').map((f): [string, string] => [f.id, f.label]),
    ['message', 'First line of the entry'],
    ['stack', 'Lines below it, such as a stack trace'],
  ]
  return language.suggestNames(q, cursor, names.map(([id, label]) => [id + sign, label])) // prettier-ignore
}
