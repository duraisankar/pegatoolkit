<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { COLUMNS, titleOf } from '../columns.ts'
  import { app } from '../state.svelte.ts'
  import { bookmarks } from './bookmarks.svelte.ts'
  import ListTable from './ListTable.svelte'

  const t = $derived(app.trace!)
  const list = $derived([...bookmarks.marks.keys()].sort((a, b) => a - b))
  const [line, type] = ['line', 'type'].map((id) => COLUMNS.find((c) => c.id === id)!)
  const HEADS = [{ label: line.label, right: true }, { label: 'Event' }, { label: type.label }, { label: 'Note', class: 'w-1/2' }, { label: 'Remove', hidden: true }]
</script>

{#if list.length === 0}
  <p class="text-soft p-4">No bookmarks. Select an event and press B, or right-click it, to add one.</p>
{:else}
  <p class="text-soft px-3 py-1.5">Bookmarks are kept in this browser for the next time you open this trace.</p>
  <ListTable heads={HEADS} items={list} key={(i) => i}>
    {#snippet row(event)}
      {const title = $derived(titleOf(t, event))}
      {const at = $derived(line.value(t, 'table', event))}
      <tr class={event === app.shown ? 'bg-pick' : 'hover:bg-hover'}>
        <td class="px-3 py-1 text-right">{at}</td>
        <td class="max-w-md truncate px-3 py-1"><button class="max-w-full truncate text-left hover:underline" {title} onclick={() => app.goTo(event)}>{title}</button></td>
        <td class="max-w-xs truncate px-3 py-1">{type.value(t, 'table', event)}</td>
        <td class="px-3 py-1"><input class="field w-full" type="text" aria-label="Note for line {at}" value={bookmarks.marks.get(event)} onchange={(e) => bookmarks.setNote(event, e.currentTarget.value)} /></td>
        <td class="py-1 pr-3"><button class="btn" aria-label="Remove bookmark on line {at}" title="Remove bookmark" onclick={() => bookmarks.remove(event)}><Icon name="close" /></button></td>
      </tr>
    {/snippet}
  </ListTable>
{/if}
