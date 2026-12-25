<script lang="ts">
  import type { TextColumn } from '../core/trace.ts'
  import { app } from './state.svelte.ts'

  let { col, label }: { col: TextColumn; label: string } = $props()
  const LIMIT = 200
  let find = $state('')
  const strings = app.trace!.strings
  // svelte-ignore state_referenced_locally
  const { values: all, exact } = app.valuesOf(col) // once, so that values keep their place while they are picked
  const shown = $derived.by(() => {
    const q = find.toLowerCase()
    return q ? all.filter((v) => strings[v.id].toLowerCase().includes(q)) : all
  })
  const picked = $derived(app.picked(col))

  function toggle(id: number) {
    const same = (v: string) => v.toLowerCase() === strings[id].toLowerCase() // to a query
    const values = picked.map((p) => strings[p])
    app.setFilter(col, values.some(same) ? values.filter((v) => !same(v)) : [...values, strings[id]])
  }
</script>

<div class="flex w-80 flex-col">
  <div class="border-line flex gap-2 border-b p-2">
    <!-- svelte-ignore a11y_autofocus -->
    <input class="field min-w-0 flex-1" type="search" placeholder="Find a value" aria-label="Find a value in {label}" autofocus bind:value={find} />
    <button class="btn" disabled={!app.isAsked(col)} onclick={() => app.setFilter(col, [])}>Clear</button>
  </div>
  <div class="max-h-80 overflow-y-auto py-1" role="group" aria-label={label}>
    {#each shown.slice(0, LIMIT) as v (v.id)}
      <label class="hover:bg-hover flex items-center gap-2 px-3 py-1">
        <input type="checkbox" checked={picked.includes(v.id)} onchange={() => toggle(v.id)} />
        <span class="min-w-0 flex-1 truncate" title={strings[v.id]}>{strings[v.id] || '(blank)'}</span>
        {#if exact}<span class="text-soft">{v.count.toLocaleString()}</span>{/if}
      </label>
    {:else}
      <p class="text-soft px-3 py-2">No values match.</p>
    {/each}
    {#if shown.length > LIMIT}
      <p class="text-soft px-3 py-2">{(shown.length - LIMIT).toLocaleString()} more. Type above to narrow the list.</p>
    {/if}
  </div>
</div>
