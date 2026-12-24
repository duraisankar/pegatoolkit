import { start } from '#app/mount.ts'
import App from './ui/App.svelte'

// Earlier versions had an AI chat that kept the user's API key here.
try {
  localStorage.removeItem('gemini-key')
} catch {
  // Storage may be blocked; then there is no key either.
}

start(App)
