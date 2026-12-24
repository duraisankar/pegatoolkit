import type { Log } from './log.ts'

/** What Pega logged about one node every few minutes. */
export interface NodeHealth {
  node: string
  time: number[]
  /** Memory in use, bytes, and all the memory Java has. */
  used: number[]
  total: number[]
  requestors: number[]
  threads: number[]
  /** When the node started and shut down. */
  starts: number[]
  stops: number[]
  entries: number
  errors: number
  /** First and last entry. */
  from: number
  to: number
}

const START = /^System Start Date:/
const STOP = /^PegaRULES shutdown complete/

export function nodeHealth(log: Log): NodeHealth[] {
  const nodes = new Map<string, NodeHealth>()
  const start = new Set<number>()
  const stop = new Set<number>()
  for (let id = 1; id < log.messages.count; id++) {
    const text = log.messages.get(id, 40).trimStart()
    if (START.test(text)) start.add(id)
    else if (STOP.test(text)) stop.add(id)
  }
  const byFile = log.files.map(({ node }) => {
    let n = nodes.get(node)
    if (!n) nodes.set(node, (n = { node, time: [], used: [], total: [], requestors: [], threads: [], starts: [], stops: [], entries: 0, errors: 0, from: Infinity, to: -Infinity }))
    return n
  })
  for (let i = 0; i < log.count; i++) {
    const n = byFile[log.file[i]]
    const at = log.time[i]
    if (n.entries++ === 0) n.from = at
    n.to = at
    if (log.kind[i] === 0) n.errors++
    if (start.has(log.message[i])) n.starts.push(at)
    else if (stop.has(log.message[i])) n.stops.push(at)
    const h = log.body[i] ? log.health.get(log.body[i]) : undefined
    if (!h) continue
    n.time.push(at)
    n.total.push(h.total)
    n.used.push(h.total - h.free)
    n.requestors.push(h.requestors)
    n.threads.push(h.threads)
  }
  return [...nodes.values()].sort((a, b) => (a.node < b.node ? -1 : 1))
}
