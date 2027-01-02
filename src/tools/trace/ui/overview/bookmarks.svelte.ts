import { notices } from '#shared/ui/notices.svelte.ts'
import { onForget } from '#shared/ui/settings.svelte.ts'
import { KEY, loadMarks, type Marks, saveMarks } from '../../core/bookmarks.ts'
import type { Trace } from '../../core/trace.ts'
import { app } from '../state.svelte.ts'

/** The bookmarks of the open trace. */
class Bookmarks {
  /** Loaded again for each trace; edits replace it. */
  marks: Marks = $derived(app.trace ? stored(app.trace) : new Map())
  /** Notes of removed bookmarks, so that adding one again brings its note back. */
  #removed = $derived(app.trace ? new Map<number, string>() : null)

  /** The bookmarked event that a row stands for, or -1. */
  at(row: number): number {
    if (this.marks.size === 0 || row < 0) return -1
    if (this.marks.has(row)) return row
    const p = app.trace!.partner[row]
    return app.mode === 'tree' && p > row && this.marks.has(p) ? p : -1
  }
  toggle(row: number) {
    const event = this.at(row)
    if (event >= 0) this.remove(event)
    else this.setNote(row, this.#removed?.get(row) ?? '')
  }
  remove(event: number) {
    const next = new Map(this.marks)
    this.#removed?.set(event, next.get(event) ?? '')
    next.delete(event)
    this.#save(next)
  }
  setNote(event: number, note: string) {
    this.#save(new Map(this.marks).set(event, note))
  }

  /** Drops those of the open trace too, or the next change would store them again. */
  forget() {
    this.marks = new Map()
    this.#removed?.clear()
  }

  #save(marks: Marks) {
    this.marks = marks
    try {
      saveMarks(localStorage, app.trace!, marks)
      notices.drop('bookmarks')
    } catch {
      notices.failed('The browser did not save your bookmarks. They last until you close this trace.', 'bookmarks')
    }
  }
}

function stored(t: Trace): Marks {
  try {
    return loadMarks(localStorage, t)
  } catch {
    return new Map() // the browser may refuse storage altogether
  }
}

export const bookmarks = new Bookmarks()
onForget(KEY, () => bookmarks.forget())
