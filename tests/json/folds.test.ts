import { expect, it } from 'vitest'
import { Folds } from '#tools/json/core/folds.ts'
import { laid, random } from './helpers.ts'

it('shows the lines that no fold hides, whatever is folded and opened', () => {
  const { below, value } = random(3)
  for (let i = 0; i < 300; i++) {
    const { ends } = laid(JSON.stringify([value(), value(), value()]))
    const folds = new Folds(ends)
    const folded = new Set<number>()
    const openers = [...ends.keys()].filter((l) => ends[l])
    const hiddenBy = (line: number) => [...folded].filter((f) => f < line && line <= ends[f])
    for (let n = 0; n < 12; n++) {
      const what = below(10)
      if (what === 0) {
        folds.all(true) // what is outermost is open then, also when it was not
        folded.clear()
        for (const l of openers) if (l) folded.add(l)
      } else if (what === 1) {
        folds.all(false)
        folded.clear()
      } else if (what < 4) {
        const line = below(ends.length)
        folds.reveal(line)
        for (const f of hiddenBy(line)) folded.delete(f)
      } else {
        const line = openers[below(openers.length)]
        folds.toggle(line)
        if (!folded.delete(line)) folded.add(line)
      }
      const shown = [...ends.keys()].filter((l) => !hiddenBy(l).length)
      expect(folds.rows).toBe(shown.length)
      expect(shown.map((_, row) => folds.lineOf(row))).toEqual(shown)
      for (const line of ends.keys()) expect(shown[folds.rowOf(line)]).toBe(Math.min(line, ...hiddenBy(line)))
      for (const line of openers) expect(folds.isFolded(line)).toBe(folded.has(line))
    }
  }
})

it('counts what is right inside an object or a list', () => {
  const { value } = random(9)
  for (let i = 0; i < 500; i++) {
    const v = { inside: [value(), value()], more: value() }
    const folds = new Folds(laid(JSON.stringify(v)).ends)
    expect(folds.count(0)).toBe(2)
    expect(folds.count(1)).toBe(2)
  }
})
