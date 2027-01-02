<!-- Asks before something is deleted. -->
<script lang="ts">
  let asked = $state.raw<{ title: string; text: string; run: () => void } | null>(null)
  let dialog: HTMLDialogElement
  export function ask(title: string, text: string, run: () => void) {
    asked = { title, text, run }
    dialog.showModal()
  }
  function onclose() {
    const confirmed = dialog.returnValue === 'delete'
    dialog.returnValue = '' // Escape may leave the last answer in place
    if (confirmed) asked?.run()
  }
</script>

<dialog bind:this={dialog} aria-labelledby="confirm-title" aria-describedby="confirm-text" class="bg-page text-ink border-line m-auto w-[26rem] max-w-[92vw] rounded-md border p-5 shadow-lg" {onclose}>
  <h1 id="confirm-title" class="text-lg font-semibold wrap-anywhere">{asked?.title}</h1>
  <p id="confirm-text" class="text-soft mt-2">{asked?.text}</p>
  <form method="dialog" class="mt-5 flex justify-end gap-2">
    <!-- svelte-ignore a11y_autofocus -->
    <button class="btn h-8 px-3" value="" autofocus>Cancel</button>
    <button class="bg-bad text-on-accent h-8 rounded px-3 font-semibold hover:opacity-90 focus-visible:outline-offset-2" value="delete">Delete</button>
  </form>
</dialog>
