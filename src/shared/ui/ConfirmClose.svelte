<!-- Asks before open files are closed, since large ones take a while to read again. -->
<script lang="ts">
  interface Props {
    names: string[]
    close: () => void
    /** What would be lost, when it is not only the file that is open. */
    lost?: string
    /** What it asks to do then. */
    verb?: string
  }
  let { names, close, lost, verb = 'Close' }: Props = $props()
  const several = $derived(names.length > 1)
  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()

  function onclose() {
    const confirmed = dialog.returnValue === 'close'
    dialog.returnValue = '' // Escape may leave the last answer in place
    if (confirmed) close()
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="close-title"
  aria-describedby="close-text"
  class="bg-page text-ink border-line m-auto w-[26rem] max-w-[92vw] rounded-md border p-5 shadow-lg"
  {onclose}
>
  <h1 id="close-title" class="text-lg font-semibold">{several ? `Close ${names.length === 2 ? 'both' : `these ${names.length}`} files?` : lost ? `${verb} this text?` : 'Close this file?'}</h1>
  <div id="close-text" class="mt-2 space-y-2">
    {#each names.slice(0, 5) as name, i (i)}<p class="font-semibold wrap-anywhere">{name}</p>{/each}
    {#if names.length > 5}<p>and {names.length - 5} more</p>{/if}
    <p class="text-soft">{lost ?? `You will have to open ${several ? 'them' : 'it'} again to continue. Nothing on your computer is changed or deleted.`}</p>
  </div>
  <form method="dialog" class="mt-5 flex justify-end gap-2">
    <!-- svelte-ignore a11y_autofocus -->
    <button class="btn h-8 px-3" value="" autofocus>Cancel</button>
    <button class="bg-accent text-on-accent h-8 rounded px-3 font-semibold hover:opacity-90 focus-visible:outline-offset-2" value="close">{several ? 'Close files' : lost ? `${verb} text` : 'Close file'}</button>
  </form>
</dialog>
