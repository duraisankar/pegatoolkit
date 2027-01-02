import { flushSync } from 'svelte'
import { forget, isKept } from '#shared/ui/settings.svelte.ts'

const KEY = 'color-scheme'
const DEFAULT = 'light'
const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!

/** Light or dark. Light until switched; the choice is then remembered. */
class Theme {
  #content = $state(meta.content) // public/theme.js has put the saved choice there
  dark = $derived(this.#content === 'dark')

  constructor() {
    // Another tab may change the theme.
    addEventListener('storage', (e) => e.key === KEY && this.#set(e.newValue ?? DEFAULT))
  }

  /** Switches, and lets the new look spread in a circle from the control that was used. */
  toggle(from: Element) {
    const next = this.dark ? 'light' : 'dark'
    spread(from, () => this.#set(next))
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage may be blocked; the choice then lasts until the page closes.
    }
  }

  /** Whether the browser has a choice. */
  isKept = () => isKept(KEY)
  /** Deletes the choice, and tells whether it is gone. */
  forget(): boolean {
    const gone = forget(KEY)
    if (gone) this.#set(DEFAULT)
    return gone
  }

  #set(content: string) {
    this.#content = meta.content = content
  }
}

/** Shows what `change` does to the page in a circle that grows from an element, or at once for people who want less motion. */
function spread(from: Element, change: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  const { left, top, width, height } = from.getBoundingClientRect()
  const x = left + width / 2
  const y = top + height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) // to the farthest corner
  // The browser takes its picture of the new look right after this, so the page has to be up to date.
  const { ready } = document.startViewTransition(() => flushSync(change))
  ready.then(
    () => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }),
    () => {}, // Skipped, as when it is pressed again at once. The change is made all the same.
  )
}

export const theme = new Theme()
