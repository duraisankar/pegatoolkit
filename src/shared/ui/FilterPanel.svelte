<!-- Filters beside a list: the values of each field with their counts, to pick or to exclude. -->
<script lang="ts" generics="F extends string">
  import type { Snippet } from 'svelte'
  import { excluded, type Facet, listed, type Matcher, type Picked, toggled } from '../core/facets.ts'
  import { short } from '../core/number.ts'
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
  }
  let { fields, isOpen, toggle, facet, finds, search, more, picked, isAsked, pick, matcher, sort = (_, values) => values, brief = (_, value) => value, mark }: Props = $props()

  let find = $state('')
  const shown = $derived.by(() => {
    const q = find.trim().toLowerCase()
    return fields.filter((f) => f.label.toLowerCase().includes(q) || f.id.toLowerCase().includes(q))
  })
  function list(id: F, { values }: Facet) {
    const all = sort(id, listed(values, picked(id), matcher(id)))
    // Different values can have the same short name. Those are shown whole.
    const names = all.map((v) => brief(id, v.value))
    return all.map((v, i) => ({ ...v, name: names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : v.value }))
  }
</script>

<aside class="border-line flex w-64 shrink-0 flex-col border-r" aria-label="Filters">
  <div class="border-line border-b p-2">
    <input class="field w-full" type="search" placeholder="Find a filter" aria-label="Find a filter" bind:value={find} />
  </div>
  <div class="min-h-0 flex-1 overflow-y-auto pb-4">
    {#each shown as { id, label } (id)}
      {const open = $derived(isOpen(id))}
      {const found = $derived(open ? facet(id) : undefined)}
      <section class="border-line border-b" aria-label={label}>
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
            <ul class="pb-2">
              {#each list(id, found) as v (v.value)}
                <li class="group hover:bg-hover relative flex items-center">
                  <label class="flex min-w-0 flex-1 items-center gap-2 py-0.5 pr-2 pl-3" title={v.value}>
                    <input type="checkbox" checked={v.on} indeterminate={v.off} onchange={() => pick(id, toggled(picked(id), v.value, matcher(id)))} />
                    {@render mark?.(id, v.value)}
                    <span class="min-w-0 flex-1 truncate {v.off ? 'text-soft line-through' : ''}">{v.name || '(blank)'}</span>
                    {#if v.count !== null}<span class="text-soft text-xs">{short(v.count)}</span>{/if}
                  </label>
                  <span class="bg-hover absolute right-1 hidden gap-1 pl-1 group-focus-within:flex group-hover:flex">
                    <button class="btn h-5 px-1 text-xs" aria-label="Only {v.value || '(blank)'}" onclick={() => pick(id, { only: [v.value], not: [] })}>Only</button>
                    <button class="btn h-5 px-1 text-xs" aria-label="Exclude {v.value || '(blank)'}" onclick={() => pick(id, excluded(picked(id), v.value))}>Exclude</button>
                  </span>
                </li>
              {:else}
                <li class="text-soft px-3 py-0.5">{finds[id] ? 'No values match.' : 'None in this list.'}</li>
              {/each}
            </ul>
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
