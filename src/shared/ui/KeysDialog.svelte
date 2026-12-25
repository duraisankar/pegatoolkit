<!-- The list of keyboard shortcuts. -->
<script lang="ts" module>
  export type KeyGroup = [title: string, keys: [names: string[], does: string][]]
</script>

<script lang="ts">
  import { dismissOutside } from './dismiss.ts'

  let { groups }: { groups: KeyGroup[] } = $props()
  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()
</script>

<dialog
  bind:this={dialog}
  {@attach dismissOutside}
  closedby="any"
  aria-labelledby="shortcuts-title"
  class="bg-page text-ink border-line m-auto max-h-[85vh] w-[44rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg"
>
  <form method="dialog" class="flex items-center justify-between">
    <h1 id="shortcuts-title" class="text-lg font-semibold">Keyboard shortcuts</h1>
    <button class="btn">Close</button>
  </form>
  <div class="mt-3 gap-8 sm:columns-2">
    {#each groups as [title, keys] (title)}
      <section class="mb-4 break-inside-avoid">
        <h2 class="mb-1 font-semibold">{title}</h2>
        <dl>
          {#each keys as [names, does] (does)}
            <div class="flex items-baseline justify-between gap-4 py-0.5">
              <dd class="text-soft order-1 text-right">{does}</dd>
              <dt class="flex shrink-0 gap-1">{#each names as k (k)}<kbd class="bg-chrome border-line rounded border px-1.5 font-sans text-xs">{k}</kbd>{/each}</dt>
            </div>
          {/each}
        </dl>
      </section>
    {/each}
  </div>
</dialog>
