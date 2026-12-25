<!-- Which columns a grid shows, and their order. -->
<script lang="ts">
  import { tick } from 'svelte'
  import { type ColumnChoices, type ColumnInfo, inOrder, isShown, move, resetOrder, setShown } from '../core/columns.ts'
  import Icon from './Icon.svelte'

  interface Props {
    /** All columns, in their first order. */
    all: ColumnInfo[]
    choices: ColumnChoices
    /** Ids of those that have nothing to show now, which are left out. */
    without?: string[]
    /** Called after a column is shown or hidden. */
    toggled?: () => void
  }
  let { all, choices, without = [], toggled }: Props = $props()

  const columns = $derived(inOrder(all, choices.order).filter((c) => !without.includes(c.id)))
  let list: HTMLElement
  let dragging = $state<string | null>(null)
  /** Tells screen readers where a column went. */
  let said = $state('')

  async function put(id: string, to: number) {
    const from = columns.findIndex((c) => c.id === id)
    if (!columns[to] || to === from) return
    const { label } = columns[from]
    move(choices, all, id, columns[to].id)
    said = `${label}, ${to + 1} of ${columns.length}`
    await tick()
    // Its row may have been taken out and put back, which drops the focus.
    const row = list.children[to]
    row.querySelector('button')!.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'nearest' })
  }
  // On the window, as a row that is moved loses the pointer.
  function onpointermove(e: PointerEvent) {
    if (!dragging) return
    const below = [...list.children].findIndex((row) => row.getBoundingClientRect().bottom > e.clientY)
    put(dragging, below < 0 ? columns.length - 1 : below)
  }
  const drop = () => (dragging = null)
  function onkeydown(e: KeyboardEvent, at: number) {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by === 0) return
    e.preventDefault()
    put(columns[at].id, at + by)
  }
</script>

<svelte:window {onpointermove} onpointerup={drop} onpointercancel={drop} />

<div class="py-1">
  <div class="flex items-center gap-2 px-3 py-1">
    <span class="text-soft flex items-center gap-2" aria-hidden="true"><Icon name="columns" />Columns</span>
    <!-- Hidden, not removed, so that the menu keeps its size. -->
    <button class="text-accent ml-auto hover:underline {choices.order.length ? '' : 'invisible'}" type="button" onclick={() => (resetOrder(choices), (said = 'Columns are in their first order'))}>Reset order</button>
  </div>
  <div bind:this={list} class={dragging ? 'cursor-grabbing select-none' : ''} role="group" aria-label="Columns">
    {#each columns as c, i (c.id)}
      <div class="flex items-center {dragging === c.id ? 'bg-pick' : ''}">
        <label class="flex flex-1 items-center gap-2 py-1 pl-3">
          <input type="checkbox" checked={isShown(choices, c)} onchange={(e) => (setShown(choices, c, e.currentTarget.checked), toggled?.())} />
          {c.label}
        </label>
        <button class="text-soft hover:text-ink mr-2 ml-4 grid size-6 shrink-0 touch-none place-items-center rounded {dragging ? 'cursor-grabbing' : 'cursor-grab'}" type="button" aria-label="Move {c.label}" title="Drag to reorder, or press the up and down arrow keys" onpointerdown={(e) => e.button === 0 && (dragging = c.id)} onkeydown={(e) => onkeydown(e, i)}><Icon name="grip" /></button>
      </div>
    {/each}
  </div>
  <p class="sr-only" role="status">{said}</p>
</div>
