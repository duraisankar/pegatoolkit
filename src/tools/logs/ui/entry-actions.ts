import type { Action } from '#shared/ui/context-menu.svelte.ts'
import type { Row } from '../core/engine.ts'
import { entryJson, entryText } from '../core/entry.ts'
import { FIELD, type FieldId } from '../core/fields.ts'
import { stamp, toShown } from '../core/zone.ts'
import { brief, type LogColumn } from './columns.ts'
import { logs } from './state.svelte.ts'

/** What was right-clicked. */
export interface Target {
  row: Row
  place: number
  /** The column, or null when the menu was opened with the keyboard. */
  column: LogColumn['id'] | 'time' | null
  /** The selected part of the message, or the word at the pointer. */
  text: string
}

const FOLLOW: [FieldId, string][] = [['requestor', 'Follow requestor'], ['user', 'Follow user'], ['request', 'Follow request'], ['thread', 'Follow thread'], ['run', 'Follow data flow run']] // prettier-ignore
/** The fields to look up for the menu, as the list has only those of its columns. */
export const fieldsFor = (column: Target['column']): FieldId[] => [...new Set([...FOLLOW.map(([f]) => f), 'file' as const, ...(column && column !== 'time' && column !== 'message' ? [column] : [])])]

const NEAR = 10 // seconds
const cut = (s: string) => (s.length > 40 ? `${s.slice(0, 39)}…` : s)
const when = (test: boolean, action: () => Action): Action[] => (test ? [action()] : [])
const details = (row: number) => logs.client!.ask('details', row)
const groupOf = async (row: number) => (await details(row)).fields.group

function view({ row, place }: Target): Action[] {
  return when(logs.selected !== row.row, () => ({ label: 'Show details', icon: 'details', run: () => logs.select(place) }))
}

/** For the cell: what its value can do to the search. */
function cell({ row, column, text }: Target): Action[] {
  if (column === null) return []
  if (column === 'time') {
    return [
      { label: 'Show from this time on', icon: 'next', run: () => void logs.setRange([row.time, logs.window[1]]) },
      { label: 'Show up to this time', icon: 'prev', run: () => void logs.setRange([logs.window[0], row.time]) },
    ]
  }
  if (column === 'message') {
    return [
      ...when(text !== '', () => ({ label: `Search for “${cut(text)}”`, icon: 'search', run: () => void logs.addText(text) })),
      ...when(text !== '', () => ({ label: `Exclude “${cut(text)}”`, icon: 'exclude', run: () => void logs.addText(text, true) })),
    ]
  }
  const { label, follow } = FIELD[column]
  const value = valueIn(row, column)
  const name = cut(brief(column, value))
  return [
    ...when(!isBlank(value), () => ({ label: `Show only ${name}`, icon: 'filter', run: () => void logs.pick(column, [value]) })),
    ...when(!isBlank(value), () => ({ label: `Exclude ${name}`, icon: 'exclude', run: () => void logs.exclude(column, value) })),
    ...when(!isBlank(value) && !follow, () => ({ label: `New search for ${name}`, icon: 'search', run: () => void logs.follow(column, value) })),
    { label: `Count by ${label}`, icon: 'table', run: () => void logs.countBy(column) },
  ]
}
/** Pega writes a space for no user. */
const isBlank = (value: string) => value.trim() === ''
/** An entry can have several rules, of which the innermost is meant. */
const valueIn = (row: Row, f: FieldId) => (f === 'rule' ? row.fields[f].split(', ')[0] : row.fields[f])

function similar({ row }: Target): Action[] {
  return [
    { label: 'Show entries with this message', icon: 'groups', run: () => logs.doing(async () => logs.drill(`group=${await groupOf(row.row)}`)) },
    { label: 'Exclude this message', icon: 'exclude', run: () => logs.doing(async () => logs.exclude('group', await groupOf(row.row))) },
  ]
}

function around({ row }: Target): Action[] {
  return [
    { label: 'Surrounding lines in the file', icon: 'lines', run: () => void logs.surroundings(row.row, row.fields.file) },
    { label: `All entries within ${NEAR} seconds`, icon: 'time', run: () => void logs.nearby(row.row, row.time, NEAR * 1000) },
  ]
}

function follow({ row }: Target): Action[] {
  return FOLLOW.flatMap(([f, label]) => when(!isBlank(row.fields[f]), () => ({ label, icon: 'path', run: () => void logs.follow(f, row.fields[f]) })))
}

function share({ row, column }: Target): Action[] {
  const value = column === null || column === 'message' ? '' : column === 'time' ? stamp(toShown(row.time, logs.display.zones)) : row.fields[column]
  return [
    ...when(!isBlank(value), () => ({ label: `Copy ${column === 'time' ? 'time' : 'value'}`, icon: 'copy', run: () => void logs.copy(column === 'time' ? 'the time' : `the value of ${FIELD[column as FieldId].label}`, () => value) })),
    { label: 'Copy message', icon: 'copy', run: () => void logs.copy('the message', () => details(row.row).then(entryText)) },
    { label: 'Copy as JSON', icon: 'copy', run: () => void logs.copy('the entry as JSON', () => details(row.row).then((d) => entryJson(d, logs.display.zones))) },
  ]
}

/** What the right-click menu offers for an entry, in groups. Add an entry to a group, or a group here. */
export const actionsFor = (on: Target): Action[][] => [view, cell, similar, around, follow, share].map((g) => g(on)).filter((g) => g.length > 0)
