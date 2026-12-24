<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { type Field, type FieldId, KINDS, kindOf } from '../core/fields.ts'
  import { matcher, picked, quote } from '../core/query.ts'
  import { brief } from './columns.ts'
  import { BARS, short } from './format.ts'
  import { logs } from './state.svelte.ts'

  let find = $state('')
  const fields = $derived(logs.facetFields.filter((f: Field) => f.label.toLowerCase().includes(find.trim().toLowerCase()) || f.id.toLowerCase().includes(find.trim().toLowerCase())))

  const raw = (v: string) => (v.includes('*') ? v : quote(v))
  /** The values to list, with those in the query even when nothing has them now. */
  function list(id: FieldId) {
    const p = picked(logs.query, id)
    const on = matcher(id, p.only.map(raw))
    const off = matcher(id, p.not.map(raw))
    const values = (logs.facets.get(id)?.values ?? []).map((v) => ({ ...v, on: on(v.value), off: off(v.value) }))
    const missing = [...p.only.map((v) => [v, true] as const), ...p.not.map((v) => [v, false] as const)]
      .filter(([v]) => !values.some((x) => matcher(id, [raw(v)])(x.value)))
      .map(([value, only]) => ({ value, count: 0, on: only, off: !only }))
    if (id === 'level') values.sort((a, b) => KINDS.indexOf(kindOf(a.value)) - KINDS.indexOf(kindOf(b.value)))
    const all = [...missing, ...values]
    // Different loggers can end in the same class name. Those are shown whole.
    const names = all.map((v) => brief(id, v.value))
    return all.map((v, i) => ({ ...v, name: names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : v.value }))
  }
  function toggle(id: FieldId, value: string) {
    const p = picked(logs.query, id)
    const without = (list: string[]) => list.filter((v) => !matcher(id, [raw(v)])(value) && v !== value)
    const only = without(p.only)
    const not = without(p.not)
    if (only.length === p.only.length && not.length === p.not.length) only.push(value)
    logs.pick(id, only, not)
  }
  let timer: ReturnType<typeof setTimeout>
  function search(id: FieldId, text: string) {
    logs.finds[id] = text
    clearTimeout(timer)
    timer = setTimeout(() => logs.search(), 80)
  }
</script>

<aside class="border-line flex w-64 shrink-0 flex-col border-r" aria-label="Filters">
  <div class="border-line border-b p-2">
    <input class="field w-full" type="search" placeholder="Find a filter" aria-label="Find a filter" bind:value={find} />
  </div>
  <div class="min-h-0 flex-1 overflow-y-auto pb-4">
    {#each fields as f (f.id)}
      {const id = $derived(f.id as FieldId)}
      {const open = $derived(logs.isOpen(id))}
      {const facet = $derived(logs.facets.get(id))}
      <section class="border-line border-b" aria-label={f.label}>
        <h2 class="flex items-center">
          <button class="hover:bg-hover flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-left font-medium" aria-expanded={open} onclick={() => logs.toggleFacet(id)}>
            <Icon name="chevron" class="text-soft size-3 {open ? '' : '-rotate-90'}" /><span class="truncate">{f.label}</span>
            {#if open && facet}<span class="text-soft ml-auto text-xs font-normal">{facet.total.toLocaleString('en')}</span>{/if}
          </button>
          {#if logs.isPicked(id)}<button class="text-accent mr-2 text-xs hover:underline" aria-label="Clear the filter on {f.label}" onclick={() => logs.pick(id, [])}>Clear</button>{/if}
        </h2>
        {#if open}
          {#if (facet?.total ?? 0) > 8 || logs.finds[id]}
            <div class="px-2 pb-1"><input class="field h-6 w-full text-xs" type="search" placeholder="Find a value" aria-label="Find a value of {f.label}" value={logs.finds[id] ?? ''} oninput={(e) => search(id, e.currentTarget.value)} /></div>
          {/if}
          <ul class="pb-2">
            {#each list(id) as v (v.value)}
              <li class="group hover:bg-hover relative flex items-center">
                <label class="flex min-w-0 flex-1 items-center gap-2 py-0.5 pr-2 pl-3" title={v.value}>
                  <input type="checkbox" checked={v.on} indeterminate={v.off} onchange={() => toggle(id, v.value)} />
                  {#if id === 'level'}<span class="h-3.5 w-1 shrink-0 rounded-xs {BARS[kindOf(v.value)]}" aria-hidden="true"></span>{/if}
                  <span class="min-w-0 flex-1 truncate {v.off ? 'text-soft line-through' : ''}">{v.name || '(blank)'}</span>
                  <span class="text-soft text-xs">{short(v.count)}</span>
                </label>
                <span class="bg-hover absolute right-1 hidden gap-1 pl-1 group-focus-within:flex group-hover:flex">
                  <button class="btn h-5 px-1 text-xs" aria-label="Only {v.value}" onclick={() => logs.pick(id, [v.value])}>Only</button>
                  <button class="btn h-5 px-1 text-xs" aria-label="Exclude {v.value}" onclick={() => logs.exclude(id, v.value)}>Exclude</button>
                </span>
              </li>
            {:else}
              <li class="text-soft px-3 py-0.5">{logs.finds[id] ? 'No values match.' : 'None in these entries.'}</li>
            {/each}
          </ul>
          {#if facet && facet.total > facet.values.length}
            <button class="text-accent mb-2 ml-3 text-xs hover:underline" onclick={() => ((logs.limits[id] = (logs.limits[id] ?? 8) + 50), logs.search())}>Show more ({(facet.total - facet.values.length).toLocaleString('en')} left)</button>
          {/if}
        {/if}
      </section>
    {:else}
      <p class="text-soft p-3">No filter has that name.</p>
    {/each}
  </div>
</aside>
