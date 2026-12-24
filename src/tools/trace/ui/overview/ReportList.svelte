<script lang="ts">
  import { rowFlags, rowOf } from '../../core/filter.ts'
  import { COLUMNS, INK, MISSING, severity } from '../columns.ts'
  import { dock } from '../details/dock.svelte.ts'
  import { app } from '../state.svelte.ts'
  import ListTable from './ListTable.svelte'
  import type { Report } from './reports.ts'

  let { report }: { report: Report & { list: number[] } } = $props()
  // svelte-ignore state_referenced_locally
  const cols = (report.cols ?? ['line', 'name', 'type', 'status', 'own', 'elapsed']).map((id) => [...COLUMNS, MISSING].find((c) => c.id === id)!)
  const current = $derived(report.events ? app.shown : app.selected < 0 ? -1 : rowOf(app.trace!, 'tree', app.selected))
</script>

{#if report.list.length === 0}
  <p class="text-soft p-4">{report.empty}</p>
{:else}
  <ListTable heads={cols.map((c) => ({ label: c.label, right: c.numeric }))} items={report.list} key={(i) => i}>
    {#snippet row(i)}
      {const level = $derived(severity(rowFlags(app.trace!, 'tree', i), app.trace!.typeIndex[i]))}
      <tr class="cursor-pointer {i === current ? 'bg-pick' : 'hover:bg-hover'}" onclick={() => app.goTo(i)} ondblclick={() => ((app.panel = 'event'), void dock.focus())}>
        {#each cols as c (c.id)}
          {const v = $derived(c.value(app.trace!, 'tree', i))}
          <td class="max-w-md truncate px-3 py-1 {c.numeric ? 'text-right' : ''} {c.id === 'status' && level ? `${INK[level]} font-semibold` : ''}">
            {#if c.id === 'name'}<button class="max-w-full truncate text-left hover:underline" title={v}>{v}</button>{:else}{v}{/if}
          </td>
        {/each}
      </tr>
    {/snippet}
  </ListTable>
{/if}
