<!-- How to write a query. Each example can be run. -->
<script lang="ts" module>
  export interface Examples {
    title: string
    list: [query: string, does: string][]
    note?: string
  }
</script>

<script lang="ts">
  import { dismissOutside } from './dismiss.ts'

  let { intro, examples, fields, use }: { intro: string; examples: Examples[]; fields: [name: string, label: string][]; use: (query: string) => void } = $props()
  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()
</script>

<dialog bind:this={dialog} {@attach dismissOutside} closedby="any" aria-labelledby="syntax-title" class="bg-page text-ink border-line m-auto max-h-[85vh] w-[54rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg">
  <form method="dialog" class="flex items-center justify-between">
    <h1 id="syntax-title" class="text-lg font-semibold">Search syntax</h1>
    <button class="btn">Close</button>
  </form>
  <p class="text-soft mt-1">{intro}</p>
  {#each examples as { title, list, note } (title)}
    <h2 class="mt-4 font-semibold">{title}</h2>
    <ul class="mt-1 space-y-0.5">
      {#each list as [query, does] (query)}
        <li>
          <button class="hover:bg-hover grid w-full gap-x-4 rounded px-2 py-1 text-left sm:grid-cols-[3fr_2fr]" type="button" title="Run this" onclick={() => (dialog.close(), use(query))}>
            <code class="text-accent font-mono text-xs wrap-anywhere">{query}</code><span class="text-soft">{does}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if note}<p class="text-soft mt-2 px-2">{note}</p>{/if}
  {/each}
  <h2 class="mt-4 font-semibold">Fields</h2>
  <dl class="mt-1 grid gap-x-6 px-2 sm:grid-cols-3">
    {#each fields as [name, label] (name)}
      <div class="flex gap-2 py-0.5"><dt class="font-mono text-xs leading-5">{name}</dt><dd class="text-soft">{label}</dd></div>
    {/each}
  </dl>
</dialog>
