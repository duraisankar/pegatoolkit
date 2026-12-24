<script lang="ts">
  import { dismissOutside } from '#shared/ui/dismiss.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import { version } from '../../package.json'
  import GitHubLogo from './GitHubLogo.svelte'
  import { CONTACT, NAME, SOURCE } from './project.ts'

  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()
</script>

<dialog
  bind:this={dialog}
  {@attach dismissOutside}
  closedby="any"
  aria-labelledby="about-title"
  class="bg-page text-ink border-line m-auto max-h-[85vh] w-[26rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg"
>
  <form method="dialog" class="flex items-start gap-3">
    <img src="/icon.svg" alt="" width="40" height="40" />
    <div class="min-w-0 flex-1">
      <h1 id="about-title" class="text-lg font-semibold">{NAME}</h1>
      <p class="text-soft">Version {version}</p>
    </div>
    <button class="text-soft hover:text-ink hover:bg-pick -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded" aria-label="Close"><Icon name="close" /></button>
  </form>
  <p class="mt-4">Opens Pega Tracer files and PegaRULES logs in your browser, with advanced filtering, multiple views and full search. Your files never leave your computer.</p>
  <p class="mt-3">Open source under the Apache 2.0 licence.</p>
  <div class="mt-4 flex flex-wrap gap-2">
    <a class="btn" href={SOURCE} target="_blank" rel="noopener noreferrer"><GitHubLogo class="size-4" />Source on GitHub<span class="sr-only"> (opens in a new tab)</span></a>
    <a class="btn" href={CONTACT} target="_blank" rel="noopener noreferrer"><Icon name="contact" />Contact author on LinkedIn<span class="sr-only"> (opens in a new tab)</span></a>
  </div>
  <p class="text-soft border-line mt-4 border-t pt-3 text-xs">Not affiliated with or endorsed by Pegasystems.</p>
</dialog>
