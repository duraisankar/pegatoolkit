/** Writes TOON (toonformat.dev): the data of JSON with fewer characters, for AI assistants. Lists of like things are tables, with the names once. */

export type Value = string | Fields | Value[]
export type Fields = Map<string, Value>

/** A text as TOON writes it, in quotes only where they are needed. */
export function toonText(s: string): string {
  // Reads as a number or a yes or no, which is shorter than one in quotes and says the same.
  if (s === 'true' || s === 'false' || (/^-?\d[\d.]*$/.test(s) && String(Number(s)) === s)) return s
  const plain = s !== '' && !/^[ #-]| $|[:"\\[\]{},\x00-\x1f]|^null$|^\+?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)
  return plain ? s : `"${s.replace(/["\\\x00-\x1f]/g, escape)}"`
}
const SHORT: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '"': '\\"', '\\': '\\\\' }
const escape = (c: string) => SHORT[c] ?? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
const keyText = (s: string) => (/^[A-Za-z_][\w.]*$/.test(s) ? s : `"${s.replace(/["\\\x00-\x1f]/g, escape)}"`)

const isText = (v: Value) => typeof v === 'string'
const indent = (depth: number) => '  '.repeat(depth)

/** A column of a table: a text in each row, or the same columns in each. */
interface Column {
  key: string
  inside: Column[] | null
}
/** The columns of a table of these, or null when they are too different for one. */
function columnsOf(items: Value[]): Column[] | null {
  const [first] = items
  if (!(first instanceof Map) || first.size === 0) return null
  if (!items.every((v) => v instanceof Map && v.size === first.size)) return null
  const out: Column[] = []
  for (const key of first.keys()) {
    const cells = (items as Fields[]).map((v) => v.get(key))
    if (cells.includes(undefined)) return null
    const inside = cells.every((c) => isText(c!)) ? null : columnsOf(cells as Value[])
    if (!inside && !cells.every((c) => isText(c!))) return null
    out.push({ key, inside })
  }
  return out
}
const headOf = (columns: Column[]): string => `{${columns.map((c) => keyText(c.key) + (c.inside ? headOf(c.inside) : '')).join()}}`
const rowOf = (columns: Column[], v: Fields): string => columns.map((c) => (c.inside ? rowOf(c.inside, v.get(c.key) as Fields) : toonText(v.get(c.key) as string))).join()

/** Adds the lines of an object's fields. */
export function writeFields(out: string[], depth: number, fields: Fields) {
  for (const [key, value] of fields) writeField(out, depth, keyText(key), value)
}

function writeField(out: string[], depth: number, key: string, value: Value) {
  const start = indent(depth) + key
  if (typeof value === 'string') out.push(`${start}: ${toonText(value)}`)
  else if (Array.isArray(value)) {
    const columns = columnsOf(value)
    if (value.length === 0) out.push(`${start}: []`)
    else if (columns) {
      out.push(`${start}[${value.length}]${headOf(columns)}:`)
      for (const v of value) out.push(indent(depth + 1) + rowOf(columns, v as Fields))
    } else writeList(out, depth, start, value)
  } else {
    const columns = value.size > 1 ? columnsOf([...value.values()]) : null
    out.push(columns ? `${start}[${value.size}:]${headOf(columns)}:` : `${start}:`)
    if (columns) for (const [k, v] of value) out.push(`${indent(depth + 1)}${keyText(k)}: ${rowOf(columns, v as Fields)}`)
    else writeFields(out, depth + 1, value)
  }
}

function writeList(out: string[], depth: number, start: string, values: Value[]) {
  if (values.every(isText)) return void out.push(`${start}[${values.length}]:${values.length > 0 ? ' ' : ''}${(values as string[]).map(toonText).join()}`)
  out.push(`${start}[${values.length}]:`)
  for (const v of values) writeItem(out, depth + 1, v)
}

/** Adds the lines of one item of a list. */
export function writeItem(out: string[], depth: number, value: Value) {
  const start = `${indent(depth)}- `
  if (typeof value === 'string') out.push(start + toonText(value))
  else if (Array.isArray(value)) writeList(out, depth, start, value)
  else if (value.size === 0) out.push(start.trimEnd())
  else {
    const at = out.length
    writeFields(out, depth + 1, value)
    out[at] = start + out[at].slice(start.length) // the first field shares its line with the dash
  }
}
