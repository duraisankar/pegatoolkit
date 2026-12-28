<script lang="ts" module>
  import type { TextColumn } from '../../core/trace.ts'
  // Kept while other tabs are open.
  let by = $state<TextColumn>('name')
  let sort = $state<'own' | 'count' | 'max'>('own')
</script>

<script lang="ts">
  import { ownTime, totalsBy } from '../../core/totals.ts'
  import { seconds } from '../columns.ts'
  import { app } from '../state.svelte.ts'
  import ListTable from './ListTable.svelte'

  const GROUPS: [TextColumn, string][] = [
    ['name', 'Rule or query'], ['type', 'Type'], ['ruleset', 'Ruleset'], ['stepMethod', 'Step method'], ['stepPage', 'Step page or table'],
    ['interaction', 'Interaction'], ['requestor', 'Requestor'],
  ] // prettier-ignore
  const t = $derived(app.trace!)
  const all = $derived(totalsBy(t, by, app.scope))
  const whole = $derived(ownTime(t, app.scope))
  const time = $derived(whole.own)
  /** Whether some rows are in two groups. */
  const overlap = $derived(all.reduce((sum, g) => sum + g.count, 0) > whole.rows)
  const sorted = $derived(sort === 'own' ? all : [...all].sort((a, b) => b[sort] - a[sort]))
  const share = (v: number) => (time > 0 ? (v / time) * 100 : 0)

  const sortable = (id: typeof sort, label: string, title: string) => ({ label, right: true, sort: { on: sort === id, title, run: () => (sort = id) } })
  const heads = $derived([
    { label: GROUPS.find(([id]) => id === by)![1] },
    sortable('own', 'Own (s)', 'Own time of these events, added up'),
    { label: 'Share', class: 'w-40' },
    sortable('count', 'Events', 'How many events, a begin and its end as one'),
    { label: 'Average (s)', right: true },
    sortable('max', 'Slowest (s)', 'Longest own time of one event'),
  ])
</script>

<div class="flex flex-wrap items-center gap-3 px-3 py-1.5">
  <label class="flex items-center gap-2">Group by <select class="field" bind:value={by}>{#each GROUPS as [id, label] (id)}<option value={id}>{label}</option>{/each}</select></label>
  <span class="text-soft">{seconds(time)} s of own time {app.focus < 0 ? 'in the whole trace' : 'in focus'}. Select a name to list its events in the tree, where a begin and its end are one.{#if overlap}{' '}Some begins and ends differ here. Those events count for both, so shares can add up to more than 100%.{/if}</span>
</div>
{#key by}
  <ListTable {heads} items={sorted} key={(g) => g.id} page={100} more={500}>
    {#snippet row(g)}
      {const name = $derived(t.strings[g.id] || '(blank)')}
      <tr class="hover:bg-hover">
        <td class="max-w-md truncate px-3 py-1"><button class="max-w-full truncate text-left hover:underline" title={name} onclick={() => app.listTotal(by, t.strings[g.id])}>{name}</button></td>
        <td class="px-3 py-1 text-right">{seconds(g.own)}</td>
        <td class="px-3 py-1">
          <div class="flex items-center gap-2">
            <span class="bg-chrome h-2 flex-1 overflow-hidden rounded-xs"><span class="bg-accent block h-full" style:width="{share(g.own)}%"></span></span>
            <span class="w-11 text-right">{share(g.own).toFixed(1)}%</span>
          </div>
        </td>
        <td class="px-3 py-1 text-right">{g.count.toLocaleString()}</td>
        <td class="px-3 py-1 text-right">{seconds(g.own / g.count)}</td>
        <td class="px-3 py-1 text-right"><button class="text-accent hover:underline" title="Go to the slowest one" onclick={() => app.reveal(g.slowest)}>{seconds(g.max)}</button></td>
      </tr>
    {/snippet}
  </ListTable>
{/key}
