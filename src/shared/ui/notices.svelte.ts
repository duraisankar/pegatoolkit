/**
 * Something that just happened, because of what the user did. What stays true of the open file, such as that it is
 * incomplete, belongs in the page instead, and what is wrong with a field belongs beside that field.
 */
export interface Notice {
  id: number
  /** It worked, it worked but there is something to know, or it did not. Only the first goes away by itself. */
  is: 'done' | 'note' | 'failed'
  text: string
  /** What it is about, such as 'copy'. A later one about the same takes its place, so that no old failure stays beside a success. */
  about: string
  /** The window that shows it, when that is not the page. */
  window: Window | null
}

declare global {
  interface Document {
    /** Has screen readers say something. Current browsers have it, and TypeScript does not know it yet. */
    ariaNotify(text: string, options?: { priority?: 'high' | 'normal' }): void
  }
}

/** Long enough to look up, find it in the corner and read it. */
const lasting = (text: string) => Math.max(3000, text.length * 50)

/** What is shown at the bottom right, by `Notices.svelte`. */
class Notices {
  /** Oldest first. */
  list = $state.raw<Notice[]>([])
  #last = 0
  #timer: ReturnType<typeof setTimeout> | undefined

  done = (text: string, about = '', window: Window | null = null) => this.#add({ is: 'done', text, about, window })
  note = (text: string, about = '', window: Window | null = null) => this.#add({ is: 'note', text, about, window })
  failed = (text: string, about = '', window: Window | null = null) => this.#add({ is: 'failed', text, about, window })

  #add(made: Omit<Notice, 'id'>) {
    // Only the last success matters, and the same words twice say nothing new.
    this.#keep((n) => !(made.about && n.about === made.about) && n.text !== made.text && !(made.is === 'done' && n.is === 'done'))
    this.list = [...this.list, { ...made, id: ++this.#last }]
    if (made.is === 'done') this.release()
    return this.#last
  }
  #keep(which: (n: Notice) => boolean) {
    if (!this.list.every(which)) this.list = this.list.filter(which)
  }

  /** Whether it is still shown. */
  has = (id: number) => this.list.some((n) => n.id === id)
  close = (id: number) => this.#keep((n) => n.id !== id)
  /** Takes away what was said about something that is tried again. */
  drop = (about: string) => this.#keep((n) => n.about !== about)
  /** The window that showed them is gone. */
  leave = (window: Window | null) => this.#keep((n) => n.window !== window)
  clear = () => this.#keep(() => false)

  /** Nothing goes away while someone points at it, or is in it with the keyboard. */
  hold = () => clearTimeout(this.#timer)
  release = () => {
    this.hold()
    const done = this.list.find((n) => n.is === 'done')
    if (done) this.#timer = setTimeout(() => this.close(done.id), lasting(done.text))
  }
}

export const notices = new Notices()
