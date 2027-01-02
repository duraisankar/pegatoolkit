/**
 * How a collection is stored: each request in a record of its own, and the
 * rest with only the names of those records. So a change to a request writes
 * that request, however large the collection around it is.
 */
import { type Collection, isFolder, type Node } from './postman.ts'

/** Stands for a request in the record of its collection. */
interface Part {
  part: string
}

/** All requests in a folder or collection, from top to bottom. */
export const requestsOf = (folder: Node): Node[] => folder.item!.flatMap((n) => (isFolder(n) ? requestsOf(n) : [n]))

/** A plain copy without the requests. `plain` copies a value, and `nameOf` gives the record of a request. */
export function cut(folder: Node, nameOf: (request: Node) => string, plain: (value: unknown) => unknown): Node {
  const item = () => folder.item!.map((n) => (isFolder(n) ? cut(n, nameOf, plain) : { part: nameOf(n) }))
  // Each name stays in its place, as an export has them in the same order.
  return Object.fromEntries(Object.entries(folder).map(([name, value]) => [name, name === 'item' ? item() : plain(value)]))
}

/** Puts the requests back, and gives the names of their records in the order of `requestsOf`. */
export function join(cut: Node, records: Map<string, unknown>): { doc: Collection; names: (string | null)[] } {
  const names: (string | null)[] = []
  const whole = (folder: Node): Node => ({
    ...folder,
    item: folder.item!.map((n) => {
      if (isFolder(n)) return whole(n)
      const { part } = n as Partial<Part>
      const request = part === undefined ? n : (records.get(part) as Node | undefined)
      names.push(part !== undefined && request ? part : null)
      // All records are written at once or not at all, so this only happens when something else deleted one.
      return request ?? { name: 'This request could not be read from the browser', request: {} }
    }),
  })
  return { doc: whole(cut) as Collection, names }
}
