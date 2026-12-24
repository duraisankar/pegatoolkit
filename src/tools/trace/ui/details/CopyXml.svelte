<script lang="ts">
  import { readEvent, type Trace } from '../../core/trace.ts'
  import { app, unreadable } from '../state.svelte.ts'

  let { t, event }: { t: Trace; event: number } = $props()
  let copied = $state(-1)

  async function copy(e: MouseEvent) {
    // Only the window in use may write to the clipboard, and the details can have their own.
    const win = (e.currentTarget as HTMLElement).ownerDocument.defaultView! as Window & typeof globalThis
    const from = event
    let read = true
    const blob = readEvent(t, from).then((s) => new Blob([s], { type: 'text/plain' }), (e) => ((read = false), Promise.reject(e))) // prettier-ignore
    try {
      // Given as a promise, since Safari allows a copy only in the click itself.
      await win.navigator.clipboard.write([new win.ClipboardItem({ 'text/plain': blob })])
      copied = from
    } catch {
      app.error = read ? 'The browser did not allow copying.' : unreadable(t)
    }
  }
</script>

<button class="btn" type="button" onclick={copy}>{copied === event ? 'Copied' : 'Copy XML'}</button>
