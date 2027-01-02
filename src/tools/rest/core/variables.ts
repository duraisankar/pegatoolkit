/** Variables: `{{name}}` in any text of a request. */
import { type Environment, isOn, type Node, type Pair, valueOf } from './postman.ts'

/** What a name stands for. */
export type Lookup = (name: string) => Pair | undefined

const NAME = /\{\{([^{}]*)\}\}/g

/** Postman's own variables that have a new value each time. Others of its list are not known here, and are said to be missing. */
const MADE: Record<string, () => string> = {
  $guid: () => crypto.randomUUID(),
  $randomUUID: () => crypto.randomUUID(),
  $timestamp: () => String(Math.floor(Date.now() / 1000)),
  $isoTimestamp: () => new Date().toISOString(),
  $randomInt: () => String(Math.floor(Math.random() * 1001)),
}
export const isMade = (name: string) => Object.hasOwn(MADE, name)

/** The environment goes before the collection, and that before the globals. Of two with the same name in one list the last counts, as in Postman. */
export function lookupIn(environment: Environment | null | undefined, collection: Node | null | undefined, globals: Environment | null | undefined): Lookup {
  const lists = [environment?.values, collection?.variable, globals?.values].map((list) => new Map((list ?? []).filter((v) => isOn(v) && v.key).map((v) => [v.key!.trim(), v])))
  return (name) => lists.find((list) => list.has(name))?.get(name)
}

/** Puts values in the place of names, and collects what can't be. */
export class Resolver {
  missing = new Set<string>()
  /** Those whose value leads back to themselves. */
  loops = new Set<string>()
  /** Those with a secret that was not stored. */
  removed = new Set<string>()
  #lookup: Lookup
  /** Whether `{{$guid}}` and the like stay as they are, to show what will be sent. */
  #showing: boolean

  constructor(lookup: Lookup, showing = false) {
    this.#lookup = lookup
    this.#showing = showing
  }
  get failed() {
    return this.missing.size + this.loops.size + this.removed.size > 0
  }

  fill(text: string, inside: string[] = []): string {
    return text.replace(NAME, (whole, inner: string) => {
      const name = inner.trim()
      const pair = this.#lookup(name)
      if (!pair) {
        if (isMade(name)) return this.#showing ? whole : MADE[name]()
        this.missing.add(name)
        return whole
      }
      if (inside.includes(name)) {
        this.loops.add(name)
        return whole
      }
      if (pair.secretRemoved) {
        this.removed.add(name)
        return whole
      }
      return this.fill(valueOf(pair), [...inside, name])
    })
  }
}
