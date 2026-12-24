/** One element of an event: a value, or a page or list of more elements. */
export interface Prop {
  name: string
  /** Position in a page list, when it has one. */
  index: string | null
  /** Empty when it has kids. */
  text: string
  kids: Prop[]
}

/** The same element in two events. A side is null where that event lacks it. */
export interface PropDiff {
  name: string
  index: string | null
  left: string | null
  right: string | null
  kids: PropDiff[]
  /** Values in here that differ, itself included. */
  changed: number
}

/** Elements are the same when their name and list position are; repeated names pair up in order. */
export function diffProps(left: Prop | null, right: Prop | null): PropDiff {
  const { name, index } = (left ?? right)!
  const kids = pairs(left?.kids ?? [], right?.kids ?? []).map(([l, r]) => diffProps(l, r))
  const [a, b] = [left && left.text, right && right.text]
  // A page missing on one side counts through its values, unless it has none.
  const self = a !== b && (kids.length === 0 || (left !== null && right !== null)) ? 1 : 0
  return { name, index, left: a, right: b, kids, changed: kids.reduce((n, k) => n + k.changed, self) }
}

/** Lines two lists up by key, keeping the order of both as far as possible. */
function pairs(left: Prop[], right: Prop[]): [Prop | null, Prop | null][] {
  const keys = keysOf(right)
  const at = new Map(keys.map((k, i) => [k, i]))
  const leftKeys = keysOf(left)
  const shared = new Set(leftKeys)
  const out: [Prop | null, Prop | null][] = []
  let next = 0
  const rightUpTo = (to: number) => {
    for (; next < to; next++) if (!shared.has(keys[next])) out.push([null, right[next]])
  }
  left.forEach((l, i) => {
    const j = at.get(leftKeys[i])
    if (j !== undefined) rightUpTo(j)
    out.push([l, j === undefined ? null : right[j]])
  })
  rightUpTo(right.length)
  return out
}

function keysOf(props: Prop[]): string[] {
  const seen = new Map<string, number>()
  return props.map((p) => {
    const key = `${p.name} ${p.index ?? ''}`
    const nth = seen.get(key) ?? 0
    seen.set(key, nth + 1)
    return `${key} ${nth}`
  })
}
