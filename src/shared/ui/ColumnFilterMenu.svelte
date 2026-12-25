<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import type { Facet } from '../core/facets.ts'
  import FilterValues from './FilterValues.svelte'

  interface Props extends Omit<ComponentProps<typeof FilterValues>, 'facet' | 'find'> {
    label: string
    /** Whether the query asks anything of the column, such as a range too. */
    asked: boolean
    /** Looks up the first values that hold a text, counted as if the column had no filter. */
    load: (find: string, limit: number) => Facet | Promise<Facet>
  }
  let { label, asked, load, ...rest }: Props = $props()

  const LIMIT = 200
  let find = $state('')
  /** With the text it was looked up for. Not looked up again when values are picked, so that they keep their place. */
  let found = $state.raw<{ find: string; facet: Facet } | null>(null)
  $effect(() => {
    const text = find.trim()
    let newest = true
    const timer = setTimeout(async () => {
      const facet = await load(text, LIMIT)
      if (newest) found = { find: text, facet }
    }, text ? 80 : 0) // prettier-ignore
    return () => {
      newest = false
      clearTimeout(timer)
    }
  })
  const left = $derived(found ? found.facet.total - found.facet.values.length : 0)
</script>

<div class="flex w-80 flex-col text-[13px] leading-5">
  <div class="border-line flex gap-2 border-b p-2">
    <!-- svelte-ignore a11y_autofocus -->
    <input class="field min-w-0 flex-1" type="search" placeholder="Find a value" aria-label="Find a value of {label}" autofocus bind:value={find} />
    <button class="btn" disabled={!asked} aria-label="Clear the filter on {label}" onclick={() => rest.pick({ only: [], not: [] })}>Clear</button>
  </div>
  <div class="max-h-80 overflow-y-auto pt-1" role="group" aria-label={label}>
    {#if found}
      <FilterValues {...rest} {...found} />
      {#if left > 0}<p class="text-soft px-3 pb-2">{left.toLocaleString('en')} more. Type above to narrow the list.</p>{/if}
    {/if}
  </div>
</div>
