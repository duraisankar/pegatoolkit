/**
 * The examples that Postman saves with a request. Each has the body of a
 * response, which can hold tokens and customer data that no name tells. So
 * bodies are never stored, and are not in an export without secrets.
 */
import { isFolder, type Node } from './postman.ts'

interface Example {
  body?: string | null
  /** It had a body that was left out. Only in this tool, never exported. */
  bodyRemoved?: boolean
}
const isExample = (v: unknown): v is Example => typeof v === 'object' && v !== null && !Array.isArray(v)
const examplesOf = (node: Node): Example[] => (isFolder(node) ? node.item!.flatMap(examplesOf) : Array.isArray(node.response) ? node.response.filter(isExample) : [])

/** How many examples have a body, and how many had one that is gone. */
export function countBodies(node: Node): { here: number; gone: number } {
  const all = examplesOf(node)
  return { here: all.filter((e) => e.body).length, gone: all.filter((e) => e.bodyRemoved).length }
}

/** A copy of a request, folder or collection without them. */
export function withoutBodies<T extends Node>(node: T): T {
  if (isFolder(node)) return { ...node, item: node.item!.map(withoutBodies) }
  if (!Array.isArray(node.response)) return node
  return { ...node, response: node.response.map((e) => (isExample(e) && e.body ? { ...e, body: '', bodyRemoved: true } : e)) }
}
