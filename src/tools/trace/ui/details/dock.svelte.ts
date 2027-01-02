import { tick } from 'svelte'
import { notices } from '#shared/ui/notices.svelte.ts'
import { app } from '../state.svelte.ts'

export type Side = 'bottom' | 'right'

/** Where the details are: at a side of the page, in a window of their own, or closed. */
class Dock {
  /** The separate window, or null. */
  window = $state.raw<Window | null>(null)
  place: Side | 'window' = $derived(this.window ? 'window' : app.layout.dock)
  /** In the page they wait until there is an event to show. A comparison always has one. */
  open = $derived(this.window !== null || (app.layout.open && (app.selected >= 0 || app.view === 'compare')))

  /** Docks the details at a side of the page. */
  async to(side: Side) {
    const from = this.window
    app.layout.dock = side
    this.#setOpen(true)
    this.#drop()
    if (!from) return
    window.focus()
    await tick()
    document.getElementById(`dock-${side}`)?.focus()
  }

  /** Moves the details to a window. Browsers allow this only right after a click or key. */
  async detach() {
    if (this.window) return this.window.focus()
    const win = await openWindow(760, 800)
    if (!win) {
      notices.failed('The browser blocked the new window. Allow pop-ups for this page and try again.', 'window')
      return
    }
    notices.drop('window')
    prepare(win)
    win.addEventListener('pagehide', this.#returned)
    this.window = win
    await tick()
    win.document.getElementById('dock-window')?.focus()
  }

  async close() {
    this.#setOpen(false)
    this.#drop()
    window.focus()
    await tick()
    document.querySelector<HTMLElement>('main :is([role=treegrid], [role=grid])')?.focus()
  }

  toggle() {
    if (this.open) this.close()
    else this.#setOpen(true)
  }

  /** Puts the keyboard in the details, opening them if needed. */
  async focus() {
    if (!this.open) this.#setOpen(true)
    await tick()
    this.window?.focus()
    const doc = this.window?.document ?? document
    doc.getElementById('panel')?.focus()
  }

  /** The page or its trace is going away; the window can't work without them. */
  leave = () => this.#drop()

  /** The user closed the window itself, which puts the details back in the page. */
  #returned = () => (this.window = null)
  #setOpen(open: boolean) {
    app.layout.open = open
    app.settings.saveLayout()
  }
  #drop() {
    const win = this.window
    this.window = null
    win?.removeEventListener('pagehide', this.#returned)
    win?.close()
  }
}

/** An empty window, or null when the browser blocks it. */
async function openWindow(width: number, height: number): Promise<Window | null> {
  // Browsers may turn a pop-up into a tab, as Chrome does in full screen on a Mac. This kind is always a window.
  try {
    if ('documentPictureInPicture' in window) return await window.documentPictureInPicture.requestWindow({ width, height })
  } catch {
    // Refused; a pop-up may still work.
  }
  return window.open('', '_blank', `popup,width=${width},height=${height}`)
}

/** Gives an empty window the page's styles, theme and shortcuts. */
function prepare(win: Window) {
  const doc = win.document
  if (doc.compatMode === 'BackCompat') {
    // An empty pop-up is in quirks mode; only a written doctype changes that.
    doc.open()
    doc.write('<!doctype html><html><head></head><body></body></html>')
    doc.close()
  }
  doc.documentElement.lang = 'en'

  for (const node of document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], link[rel="icon"], style')) {
    const copy = doc.importNode(node, true)
    if (node instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = node.href // made absolute
    doc.head.append(copy)
  }

  const theme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!
  const copy = doc.importNode(theme)
  doc.head.append(copy)
  const watch = new MutationObserver(() => (copy.content = theme.content))
  watch.observe(theme, { attributes: true })
  win.addEventListener('pagehide', () => watch.disconnect())

  // Shortcuts are handled by the page, so pass on keys the details don't use.
  win.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest?.('input, textarea, select')) return
    if (e.key === '/' || e.key === '?' || e.key.toLowerCase() === 'g') window.focus() // these open something there
    if (!document.body.dispatchEvent(new KeyboardEvent('keydown', e))) e.preventDefault()
  })
  // A file dropped here would replace the details.
  win.addEventListener('dragover', (e) => {
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
  })
}

export const dock = new Dock()
