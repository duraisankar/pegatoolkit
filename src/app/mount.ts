import { type Component, mount } from 'svelte'
import './app.css'

/** Starts a page, in place of the static copy of its start page that the build put there. */
export function start(App: Component) {
  const target = document.getElementById('app')!
  target.replaceChildren()
  mount(App, { target })
}
