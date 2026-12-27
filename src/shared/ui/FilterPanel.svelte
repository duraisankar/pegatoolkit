<!-- Filters beside a list: the values of each field with their counts, to pick or to exclude. -->
<script lang="ts" generics="F extends string">
  import type { Snippet } from 'svelte'
  import type { Facet, listed, Matcher, Picked } from '../core/facets.ts'
  import FilterValues from './FilterValues.svelte'
  import Icon from './Icon.svelte'

  type Values = ReturnType<typeof listed>
  interface Props {
    fields: { id: F; label: string }[]
    isOpen: (field: F) => boolean
    toggle: (field: F) => void
    /** The values found for an open field. None while they are looked up. */
    facet: (field: F) => Facet | undefined
    /** The text that values of a field are looked for with. */
    finds: Partial<Record<F, string>>
    search: (field: F, text: string) => void
    more: (field: F) => void
    /** What the query asks of a field now. */
    picked: (field: F) => Picked
    /** Whether the query asks anything of a field, such as a range too. */
    isAsked: (field: F) => boolean
    pick: (field: F, picked: Picked) => void
    matcher: (field: F) => Matcher
    /** Puts the values of a field in another order. */
    sort?: (field: F, values: Values) => Values
    /** A shorter name for a value. */
    brief?: (field: F, value: string) => string
    /** Drawn before a value. */
    mark?: Snippet<[F, string]>
    /** Set to bring a filter into view. Set it once its values are there, as they change its height. */
    reveal?: F | null
  }
  let { fields, isOpen, toggle, facet, finds, search, more, picked, isAsked, pick, matcher, sort = (_, values) => values, brief = (_, value) => value, mark: marked, reveal = $bindable(null) }: Props = $props()

  let find = $state('')
  const shown = $derived.by(() => {
    const q = find.trim().toLowerCase()
    return fields.filter((f) => f.label.toLowerCase().includes(q) || f.id.toLowerCase().includes(q))
  })

  const sections: Partial<Record<F, HTMLElement>> = $state({})
  $effect(() => {
    if (!reveal) return
    sections[reveal]?.scrollIntoView({ block: 'nearest' })
    reveal = null
  })
</script>

<aside class="border-line flex w-64 shrink-0 flex-col border-r" aria-label="Filters">
  <div class="border-line border-b p-2">
    <input class="field w-full" type="search" placeholder="Find a filter" aria-label="Find a filter" bind:value={find} />
  </div>
  <div class="min-h-0 flex-1 overflow-y-auto pb-4">
    {#each shown as { id, label } (id)}
      {const open = $derived(isOpen(id))}
      {const found = $derived(open ? facet(id) : undefined)}
      <section bind:this={sections[id]} class="border-line border-b" aria-label={label}>
        <h2 class="flex items-center">
          <button class="hover:bg-hover flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-left font-semibold" aria-expanded={open} onclick={() => toggle(id)}>
            <Icon name="chevron" class="text-soft size-3 {open ? '' : '-rotate-90'}" /><span class="truncate">{label}</span>
            {#if found}<span class="text-soft ml-auto text-xs font-normal">{found.total.toLocaleString('en')}</span>{/if}
          </button>
          {#if isAsked(id)}<button class="text-accent mr-2 text-xs hover:underline" aria-label="Clear the filter on {label}" onclick={() => pick(id, { only: [], not: [] })}>Clear</button>{/if}
        </h2>
        {#if open}
          {#if (found?.total ?? 0) > 8 || finds[id]}
            <div class="px-2 pb-1"><input class="field h-6 w-full text-xs" type="search" placeholder="Find a value" aria-label="Find a value of {label}" value={finds[id] ?? ''} oninput={(e) => search(id, e.currentTarget.value)} /></div>
          {/if}
          {#if found}
            <FilterValues facet={found} find={finds[id] ?? ''} picked={picked(id)} pick={(p) => pick(id, p)} matcher={matcher(id)} sort={(values) => sort(id, values)} brief={(value) => brief(id, value)}>
              {#snippet mark(value)}{@render marked?.(id, value)}{/snippet}
            </FilterValues>
            {#if found.total > found.values.length}
              <button class="text-accent mb-2 ml-3 text-xs hover:underline" onclick={() => more(id)}>Show more ({(found.total - found.values.length).toLocaleString('en')} left)</button>
            {/if}
          {/if}
        {/if}
      </section>
    {:else}
      <p class="text-soft p-3">No filter has that name.</p>
    {/each}
  </div>
</aside>
