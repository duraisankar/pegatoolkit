<script lang="ts">
  import { MANY } from '../../core/totals.ts'
  import { seconds, titleOf } from '../columns.ts'
  import { app } from '../state.svelte.ts'
  import ListTable from './ListTable.svelte'

  const t = $derived(app.trace!)
  const HEADS = [{ label: 'Times', right: true }, { label: 'Total (s)', right: true }, { label: 'Query' }, { label: 'Table' }, { label: 'Inside' }]
  /** A step's method says little without the activity it is in. */
  const place = (row: number) => {
    const [name, title] = [t.strings[t.text.name[row]], titleOf(t, row)]
    return !name || name === title ? title : `${name}, ${title}`
  }
</script>

{#if app.repeats.length === 0}
  <p class="text-soft p-4">No event runs the same query {MANY} times or more.</p>
{:else}
  <p class="text-soft px-3 py-1.5">The same query ran {MANY} times or more directly inside one event. One query that loads everything at once may replace them.</p>
  <ListTable heads={HEADS} items={app.repeats} key={(r) => r.first}>
    {#snippet row(r)}
      {const name = $derived(t.strings[t.text.name[r.first]])}
      <tr class={app.row === r.first ? 'bg-pick' : 'hover:bg-hover'}>
        <td class="px-3 py-1 text-right">{r.count.toLocaleString()}</td>
        <td class="px-3 py-1 text-right">{seconds(r.total)}</td>
        <td class="max-w-md truncate px-3 py-1"><button class="max-w-full truncate text-left hover:underline" title="{name} (go to the first one)" onclick={() => app.reveal(r.first)}>{name}</button></td>
        <td class="max-w-xs truncate px-3 py-1">{t.strings[t.text.stepPage[r.first]]}</td>
        <td class="max-w-xs truncate px-3 py-1">
          {#if r.parent >= 0}<button class="text-accent max-w-full truncate text-left hover:underline" title={place(r.parent)} onclick={() => app.reveal(r.parent)}>{place(r.parent)}</button>{:else}Top level{/if}
        </td>
      </tr>
    {/snippet}
  </ListTable>
{/if}
