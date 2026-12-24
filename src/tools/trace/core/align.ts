/**
 * Lines up two sequences of small integers so that as many equal items as
 * possible sit side by side (longest common subsequence).
 *
 * Traces can differ almost completely, where the usual diff (Myers) takes
 * minutes. This one keeps a row of the length table as bits, 32 cells to a
 * word (Hyyrö 2004), and only touches the words where an item occurs. Hirschberg's
 * halving then finds the pairs without storing the table.
 *
 * Returns a function that aligns a[a0, a1) with b[b0, b1) and writes each pair
 * it finds to `match`, as match[index in a] = index in b.
 */
export function aligner(a: Int32Array, b: Int32Array, keys: number, match: Int32Array) {
  // For each key, a linked list of the words it occurs in, first word first.
  const head = new Int32Array(keys).fill(-1)
  const next = new Int32Array(a.length)
  const word = new Int32Array(a.length)
  const mask = new Int32Array(a.length)
  const bits = new Int32Array((a.length >>> 5) + 1)
  const score = new Int32Array(a.length + 1)

  /**
   * Leaves in `bits` a 0 for every item of a's range where the common length
   * with all of b's range goes up by one. Reads both backwards on request.
   */
  function sweep(a0: number, a1: number, b0: number, b1: number, back: boolean) {
    const n = a1 - a0
    let used = 0
    for (let p = n - 1; p >= 0; p--) {
      const key = a[back ? a1 - 1 - p : a0 + p]
      const e = head[key]
      if (e >= 0 && word[e] === p >>> 5) mask[e] |= 1 << (p & 31)
      else {
        word[used] = p >>> 5
        mask[used] = 1 << (p & 31)
        next[used] = e
        head[key] = used++
      }
    }
    bits.fill(-1, 0, (n >>> 5) + 1)
    let top = 0 // words from here on are still all ones, which a carry leaves as they are
    for (let i = 0; i < b1 - b0; i++) {
      let carry = 0
      let w = 0
      for (let e = head[b[back ? b1 - 1 - i : b0 + i]]; e >= 0; e = next[e]) {
        const to = word[e]
        for (; carry && w < to && w < top; w++) {
          if (bits[w] !== -1) {
            bits[w] |= bits[w] + 1
            carry = 0
          }
        }
        w = to
        const v = bits[w]
        const m = mask[e]
        const sum = (v >>> 0) + ((v & m) >>> 0) + carry
        bits[w] = sum | (v & ~m)
        carry = sum > 0xffffffff ? 1 : 0
        if (++w > top) top = w
      }
      for (; carry && w < top; w++) {
        if (bits[w] !== -1) {
          bits[w] |= bits[w] + 1
          carry = 0
        }
      }
    }
    for (let i = a0; i < a1; i++) head[a[i]] = -1
  }

  return function align(a0: number, a1: number, b0: number, b1: number) {
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) match[a0++] = b0++
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) match[--a1] = --b1
    if (a0 === a1 || b0 === b1) return
    if (b1 - b0 === 1) {
      const i = a.subarray(a0, a1).indexOf(b[b0])
      if (i >= 0) match[a0 + i] = b0
      return
    }
    // Halve b, and split a where the two halves have most in common.
    const mid = (b0 + b1) >>> 1
    const n = a1 - a0
    sweep(a0, a1, b0, mid, false)
    score[0] = 0
    for (let p = 0; p < n; p++) score[p + 1] = score[p] + (~(bits[p >>> 5] >>> (p & 31)) & 1)
    sweep(a0, a1, mid, b1, true)
    let split = n
    let best = score[n]
    for (let p = 0, after = 0; p < n; p++) {
      after += ~(bits[p >>> 5] >>> (p & 31)) & 1
      if (score[n - 1 - p] + after > best) {
        best = score[n - 1 - p] + after
        split = n - 1 - p
      }
    }
    if (best === 0) return
    align(a0, a0 + split, b0, mid)
    align(a0 + split, a1, mid, b1)
  }
}
