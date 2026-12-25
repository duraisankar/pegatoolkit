<!-- The values of one field with their counts, to pick or to exclude. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { excluded, type Facet, listed, type Matcher, type Picked, toggled } from '../core/facets.ts'
  import { short } from '../core/number.ts'

  type Values = ReturnType<typeof listed>
  interface Props {
    facet: Facet
    /** The text that the values were looked for with. */
    find: string
    /** What the query asks of the field now. */
    picked: Picked
    pick: (picked: Picked) => void
    matcher: Matcher
    /** Puts the values in another order. */
    sort?: (values: Values) => Values
    /** A shorter name for a value. */
    brief?: (value: string) => string
    /** Drawn before a value. */
    mark?: Snippet<[string]>
  }
  let { facet, find, picked, pick, matcher, sort = (values) => values, brief = (value) => value, mark }: Props = $props()

  const list = $derived.by(() => {
    // A picked value that is not among these may still have rows, unless these are all there are.
    const all = sort(listed(facet.values, picked, matcher, find || facet.total > facet.values.length ? null : 0))
    // Different values can have the same short name. Those are shown whole.
    const names = all.map((v) => brief(v.value))
    return all.map((v, i) => ({ ...v, name: names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : v.value }))
  })
</script>

<ul class="pb-2">
  {#each list as v (v.value)}
    <li class="group hover:bg-hover relative flex items-center">
      <label class="flex min-w-0 flex-1 items-center gap-2 py-0.5 pr-2 pl-3" title={v.value}>
        <input type="checkbox" checked={v.on} indeterminate={v.off} onchange={() => pick(toggled(picked, v.value, matcher))} />
        {@render mark?.(v.value)}
        <span class="min-w-0 flex-1 truncate {v.off ? 'text-soft line-through' : ''}">{v.name || '(blank)'}</span>
        {#if v.count !== null}<span class="text-soft text-xs">{short(v.count)}</span>{/if}
      </label>
      <span class="bg-hover absolute right-1 hidden gap-1 pl-1 group-focus-within:flex group-hover:flex">
        <button class="btn h-5 px-1 text-xs" aria-label="Only {v.value || '(blank)'}" onclick={() => pick({ only: [v.value], not: [] })}>Only</button>
        <button class="btn h-5 px-1 text-xs" aria-label="Exclude {v.value || '(blank)'}" onclick={() => pick(excluded(picked, v.value))}>Exclude</button>
      </span>
    </li>
  {:else}
    <li class="text-soft px-3 py-0.5">{find ? 'No values match.' : 'None in this list.'}</li>
  {/each}
</ul>
