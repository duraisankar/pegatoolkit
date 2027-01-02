/** A message that is JSON, laid out to read. */

/** `name` is the name of a value, and `message` what a value of that name says in words. */
export interface Part {
  kind: 'name' | 'message' | 'rest'
  text: string
}
export interface Laid {
  /** What the message has before the JSON. */
  before: string
  parts: Part[]
}

/** Parts to tell apart. More would slow the page, so what follows them is one part. */
const LIMIT = 5000
/** What JSON is made of. The space between is left out. */
export const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g

/** Null when the message is not JSON. Only the space between values changes: they stay as they are written, since a parser rounds long numbers and drops repeated names. */
export function layOut(message: string): Laid | null {
  const text = message.trim()
  const at = text.search(/[{[]/)
  if (at < 0 || !/[}\]]$/.test(text)) return null
  try {
    JSON.parse(text.slice(at))
  } catch {
    return null
  }
  const parts: Part[] = []
  let rest = ''
  const add = (kind: Part['kind'], token: string) => {
    if (kind === 'rest' || parts.length >= LIMIT) return void (rest += token)
    if (rest) parts.push({ kind: 'rest', text: rest })
    parts.push({ kind, text: token })
    rest = ''
  }
  const tokens = text.slice(at).match(TOKEN)!
  let depth = 0
  const line = () => `\n${'  '.repeat(depth)}`
  tokens.forEach((token, i) => {
    const next = tokens[i + 1]
    if (token === '{' || token === '[') {
      depth++
      rest += token
      if (next !== '}' && next !== ']') rest += line()
    } else if (token === '}' || token === ']') {
      depth--
      rest += tokens[i - 1] === '{' || tokens[i - 1] === '[' ? token : line() + token
    } else if (token === ',') rest += token + line()
    else if (token === ':') rest += ': '
    else if (next === ':') add('name', token)
    else add(depth === 1 && tokens[i - 1] === ':' && tokens[i - 2] === '"message"' ? 'message' : 'rest', token)
  })
  if (rest) parts.push({ kind: 'rest', text: rest })
  return { before: text.slice(0, at), parts }
}

/** The parts, cut where a match of the pattern starts or ends, as a match can run over several. The pattern has the flag `g`. */
export function withHits(parts: Part[], pattern: RegExp | null): (Part & { hit: boolean })[] {
  const edges: number[] = []
  if (pattern) {
    for (const m of parts.map((p) => p.text).join('').matchAll(pattern)) {
      if (m[0]) edges.push(m.index, m.index + m[0].length)
      if (edges.length > 2 * LIMIT) break
    }
  }
  const out: (Part & { hit: boolean })[] = []
  let [start, edge] = [0, 0]
  for (const { kind, text } of parts) {
    const end = start + text.length
    for (let from = start; from < end; ) {
      while (edges[edge] <= from) edge++
      const to = Math.min(end, edges[edge] ?? end)
      out.push({ kind, text: text.slice(from - start, to - start), hit: edge % 2 === 1 })
      from = to
    }
    start = end
  }
  return out
}
