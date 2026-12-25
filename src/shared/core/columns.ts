import { each, group, isFlag, isSize, names } from './settings.ts'

/** What a list of columns to choose from needs to know of each. */
export interface ColumnInfo {
  id: string
  label: string
  /** Shown before the user changes anything. */
  initial?: boolean
}
/** What the user chose for the columns of a grid, by their ids. Only what differs from the start. */
export interface ColumnChoices {
  shown: Record<string, boolean>
  order: string[]
  /** Of the columns that were sized by hand. */
  widths: Record<string, number>
}
export const columnChoices = group<ColumnChoices>({ shown: each(isFlag), order: names, widths: each(isSize) })

export const isShown = ({ shown }: ColumnChoices, c: ColumnInfo) => shown[c.id] ?? c.initial ?? false
export function setShown({ shown }: ColumnChoices, c: ColumnInfo, on: boolean) {
  if (on === (c.initial ?? false)) delete shown[c.id]
  else shown[c.id] = on
}

/** The columns in the order the user gave them. One that the order does not know yet follows the column it follows in `all`. */
export function inOrder<C extends ColumnInfo>(all: C[], order: string[]): C[] {
  const ids = order.filter((id) => all.some((c) => c.id === id))
  all.forEach((c, i) => {
    if (!ids.includes(c.id)) ids.splice(i ? ids.indexOf(all[i - 1].id) + 1 : 0, 0, c.id)
  })
  return ids.map((id) => all.find((c) => c.id === id)!)
}
/** Puts a column in the place of another, which makes room towards where it came from. */
export function move(choices: ColumnChoices, all: ColumnInfo[], id: string, place: string) {
  const ids = inOrder(all, choices.order).map((c) => c.id)
  const to = ids.indexOf(place)
  ids.splice(ids.indexOf(id), 1)
  ids.splice(to, 0, id)
  choices.order = ids.every((x, i) => x === all[i].id) ? [] : ids
}
export const resetOrder = (choices: ColumnChoices) => (choices.order = [])
