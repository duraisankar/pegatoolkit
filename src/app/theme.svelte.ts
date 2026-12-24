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

  toggle() {
    const next = this.dark ? 'light' : 'dark'
    this.#set(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage may be blocked; the choice then lasts until the page closes.
    }
  }

  #set(content: string) {
    this.#content = meta.content = content
  }
}

export const theme = new Theme()
