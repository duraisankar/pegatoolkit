/** The requests that were sent. */
import { authFor } from './auth.ts'
import type { Node } from './postman.ts'

export interface Past {
  /** When it was sent, ms since 1970. */
  at: number
  /** Null when there was no answer. */
  status: number | null
  ms: number
  /** The collection it was in, which its variables may come from, and the name of its environment. */
  collection: string | null
  environment: string
  /** The request as it was written, with the names of its variables. */
  node: Node
}
export const MOST = 100

/** A copy of a request that holds by itself: with what it had from the folders around it. Takes plain objects. */
export function copyAlone(chain: Node[]): Node {
  const node = structuredClone(chain.at(-1)!)
  delete node.id
  node.response = []
  // Scripts are not run, so of those around it only the collection's, which it is still shown with, are said.
  node.request = { ...node.request, auth: structuredClone(authFor(chain)?.auth ?? { type: 'noauth' }) }
  const behaviors = chain.map((n) => n.protocolProfileBehavior).filter(Boolean)
  if (behaviors.length) node.protocolProfileBehavior = Object.assign({}, ...behaviors)
  return node
}
