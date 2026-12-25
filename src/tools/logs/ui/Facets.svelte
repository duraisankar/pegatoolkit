<script lang="ts">
  import FilterPanel from '#shared/ui/FilterPanel.svelte'
  import { type FieldId, KINDS, kindOf } from '../core/fields.ts'
  import { matcher, picked } from '../core/query.ts'
  import { brief } from './columns.ts'
  import { BARS } from './format.ts'
  import { logs } from './state.svelte.ts'

  const rank = (level: string) => KINDS.indexOf(kindOf(level))
  let timer: ReturnType<typeof setTimeout>
  function search(id: FieldId, text: string) {
    logs.finds[id] = text
    clearTimeout(timer)
    timer = setTimeout(() => logs.search(), 80)
  }
</script>

<FilterPanel
  fields={logs.facetFields}
  isOpen={logs.isOpen}
  toggle={(id) => logs.toggleFacet(id)}
  facet={(id) => logs.facets.get(id)}
  finds={logs.finds}
  {search}
  more={(id) => ((logs.limits[id] = (logs.limits[id] ?? 8) + 50), logs.search())}
  picked={(id) => picked(logs.query, id)}
  isAsked={logs.isPicked}
  pick={(id, { only, not }) => logs.pick(id, only, not)}
  matcher={(id) => (wanted) => matcher(id, wanted)}
  sort={(id, values) => (id === 'level' ? values.sort((a, b) => rank(a.value) - rank(b.value)) : values)}
  {brief}
>
  {#snippet mark(id, value)}
    {#if id === 'level'}<span class="h-3.5 w-1 shrink-0 rounded-xs {BARS[kindOf(value)]}" aria-hidden="true"></span>{/if}
  {/snippet}
</FilterPanel>
