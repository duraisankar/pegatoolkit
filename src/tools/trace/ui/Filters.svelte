<script lang="ts">
  import { untrack } from 'svelte'
  import type { Facet } from '#shared/core/facets.ts'
  import { matcher } from '#shared/core/query.ts'
  import FilterPanel from '#shared/ui/FilterPanel.svelte'
  import type { TextColumn } from '../core/trace.ts'
  import { COLUMNS } from './columns.ts'
  import { app } from './state.svelte.ts'

  const PAGE = 8
  const fields = COLUMNS.flatMap((c) => (c.text && (!c.dxOnly || app.trace!.hasDxApi) ? [{ id: c.text, label: c.label }] : []))
  let finds = $state<Partial<Record<TextColumn, string>>>({})
  let limits = $state<Partial<Record<TextColumn, number>>>({})
  const open = $derived(fields.filter((f) => app.isOpen(f.id)).map((f) => ({ id: f.id, find: finds[f.id] ?? '', limit: limits[f.id] ?? PAGE })))

  const count = () => new Map<TextColumn, Facet>(open.map((f) => [f.id, app.facet(f.id, f.find, f.limit)]))
  let facets = $state.raw(untrack(count))
  let reveal = $state<TextColumn | null>(null)
  // Counting reads the whole index, so it waits for a pause in typing, or in dragging the time of the waterfall.
  let first = true
  $effect(() => {
    void [app.basis, open]
    if (first) return void (first = false)
    const timer = setTimeout(() => {
      facets = count()
      reveal = app.revealed
      app.revealed = null
    }, 80)
    return () => clearTimeout(timer)
  })
</script>

<FilterPanel
  {fields}
  isOpen={app.isOpen}
  toggle={(id) => app.toggleFilter(id)}
  facet={(id) => facets.get(id)}
  {finds}
  search={(id, text) => (finds[id] = text)}
  more={(id) => (limits[id] = (limits[id] ?? PAGE) + 50)}
  picked={app.asked}
  isAsked={(id) => app.isAsked(id)}
  pick={(id, { only, not }) => app.setFilter(id, only, not)}
  matcher={() => matcher}
  bind:reveal
/>
