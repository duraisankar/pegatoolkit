<script lang="ts">
  import { tick } from 'svelte'
  import { eventAtLine, lineRange } from '../core/extract.ts'
  import { app } from './state.svelte.ts'

  let { close }: { close: () => void } = $props()
  const t = app.trace!
  const [first, last] = lineRange(t)
  let value = $state('')
  let error = $state('')

  async function submit(e: Event) {
    e.preventDefault()
    const event = /^\d+$/.test(value.trim()) ? eventAtLine(t, Number(value)) : -1
    if (event < 0) {
      error = value.trim() ? `No event has line ${value.trim()}.` : 'Type a line number.'
      return
    }
    app.goTo(event)
    close()
    await tick()
    document.querySelector<HTMLElement>('main :is([role=treegrid], [role=application])')?.focus()
  }
</script>

<form class="w-64 p-3" onsubmit={submit} novalidate>
  <label class="font-medium" for="go-to-line">Go to line</label>
  <div class="mt-1 flex gap-2">
    <!-- svelte-ignore a11y_autofocus -->
    <input id="go-to-line" class="field min-w-0 flex-1" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" autofocus aria-describedby="go-to-line-help" aria-invalid={error ? true : undefined} bind:value oninput={() => (error = '')} />
    <button class="btn">Go</button>
  </div>
  <p id="go-to-line-help" class="mt-1 {error ? 'text-bad' : 'text-soft'}" role="status">{error} Lines {first.toLocaleString()} to {last.toLocaleString()}.</p>
</form>
