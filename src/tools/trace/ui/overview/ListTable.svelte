<script lang="ts" module>
  export interface Head {
    label: string
    right?: boolean
    class?: string
    /** For a column that only holds buttons. */
    hidden?: boolean
    /** Makes the label a button that sorts by this column. */
    sort?: { on: boolean; title: string; run: () => void }
  }
</script>

<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import ShowMore from '#shared/ui/ShowMore.svelte'

  interface Props {
    heads: Head[]
    items: T[]
    key: (item: T) => unknown
    /** Draws one <tr>. */
    row: Snippet<[T]>
    /** Rows shown at first, and added by each "Show more". */
    page?: number
    more?: number
  }
  let { heads, items, key, row, page = 200, more = 1000 }: Props = $props()
  // svelte-ignore state_referenced_locally
  let limit = $state(page)
</script>

<!-- The table of every list in the overview. -->
<table class="w-full">
  <thead class="bg-page text-soft sticky top-0">
    <tr>
      {#each heads as h (h.label)}
        <th scope="col" class="px-3 py-1 font-normal {h.right ? 'text-right' : 'text-left'} {h.class ?? ''}" aria-sort={h.sort?.on ? 'descending' : undefined}>
          {#if h.sort}<button class="hover:text-ink {h.sort.on ? 'text-ink font-semibold' : ''}" title={h.sort.title} onclick={h.sort.run}>{h.label}{#if h.sort.on}<span aria-hidden="true"> &#8595;</span>{/if}</button>
          {:else}<span class={h.hidden ? 'sr-only' : ''}>{h.label}</span>{/if}
        </th>
      {/each}
    </tr>
  </thead>
  <tbody>
    {#each items.slice(0, limit) as item (key(item))}{@render row(item)}{/each}
  </tbody>
</table>
<ShowMore total={items.length} bind:limit by={more} />
