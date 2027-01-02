<!-- Makes a request from a pasted cURL command. -->
<script lang="ts">
  import { app } from './state.svelte.ts'

  let dialog: HTMLDialogElement
  let text = $state('')
  let error = $state('')
  export function show() {
    text = error = ''
    dialog.showModal()
  }
  function add(e: SubmitEvent) {
    e.preventDefault()
    try {
      app.loadCurl(text)
      dialog.close()
    } catch (e) {
      error = (e as Error).message
    }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="curl-title" class="bg-page text-ink border-line m-auto w-[44rem] max-w-[92vw] rounded-md border p-5 shadow-lg">
  <form onsubmit={add}>
    <h1 id="curl-title" class="text-lg font-semibold">Import a cURL command</h1>
    <p class="text-soft mt-1" id="curl-hint">For bash or zsh. In the network list of your browser's developer tools, it is Copy as cURL (bash).</p>
    <!-- svelte-ignore a11y_autofocus -->
    <textarea class="field mt-3 h-56 w-full resize-none py-1.5 font-mono text-xs leading-5" aria-label="cURL command" aria-describedby="curl-hint" spellcheck="false" placeholder="curl 'https://example.com/api' -H 'Accept: application/json'" autofocus bind:value={text}></textarea>
    {#if error}<p class="text-bad mt-2 wrap-anywhere" role="alert">{error}</p>{/if}
    <div class="mt-4 flex justify-end gap-2">
      <button class="btn h-8 px-3" type="button" onclick={() => dialog.close()}>Cancel</button>
      <button class="bg-accent text-on-accent h-8 rounded px-3 font-semibold hover:opacity-90 focus-visible:outline-offset-2">Import</button>
    </div>
  </form>
</dialog>
