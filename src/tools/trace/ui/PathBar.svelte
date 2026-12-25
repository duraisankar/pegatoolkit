<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { lineOf, pathText } from '../core/extract.ts'
  import { titleOf } from './columns.ts'
  import { pair } from './details/pair.svelte.ts'
  import { copy } from './files.ts'
  import { app } from './state.svelte.ts'

  const t = $derived(app.trace!)
  const path = $derived.by(() => {
    const out: number[] = []
    for (let p = app.row; p >= 0; p = t.parent[p]) out.unshift(p)
    return out
  })
  const at = $derived(app.problemRows.indexOf(app.selected) + 1)

  let copied = $state(false)
  $effect(() => {
    if (path) copied = false
  })

  // The selected event is at the end, so keep that in view.
  let crumbs: HTMLOListElement
  $effect(() => {
    if (path) crumbs.scrollLeft = crumbs.scrollWidth
  })
</script>

<!-- Wraps when the details at the right leave little room. -->
<div class="border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1">
  {#if app.focus >= 0}<button class="btn shrink-0" title="Leave focus (Shift+F)" aria-keyshortcuts="Shift+F" onclick={() => app.setFocus(-1)}><Icon name="back" />Show whole trace</button>{/if}
  <nav class="min-w-40 flex-1" aria-label="Path to the selected event">
    <ol bind:this={crumbs} class="flex overflow-x-auto [scrollbar-width:none]">
      {#each path as row, k (row)}
        {const last = $derived(k === path.length - 1)}
        <li class="flex shrink-0 items-center">
          {#if k > 0}<span class="text-soft px-1" aria-hidden="true">&rsaquo;</span>{/if}
          <button
            class="hover:bg-hover max-w-52 truncate rounded px-1 {last ? 'font-semibold' : app.scope && !app.scope[row] ? 'text-soft' : ''} {row === app.focus ? 'bg-pick' : ''}"
            aria-current={last ? 'true' : undefined}
            title={titleOf(t, row)}
            onclick={() => app.reveal(row)}>{titleOf(t, row)}</button
          >
        </li>
      {/each}
    </ol>
  </nav>
  <div class="flex flex-wrap items-center gap-1">
    {#if pair.marked >= 0}
      <button class="btn text-accent" title="Right-click another event to compare it with this one. Click to cancel." aria-label="Cancel comparing line {lineOf(t, pair.marked)}" onclick={() => (pair.marked = -1)}>Compare line {lineOf(t, pair.marked)} with…<Icon name="close" /></button>
    {/if}
    <button class="btn" disabled={app.row < 0} aria-label={copied ? 'Path copied' : 'Copy path'} title={copied ? 'Path copied' : 'Copy path'} onclick={async () => (copied = await copy(t, pathText(t, app.row)))}><Icon name={copied ? 'check' : 'copy'} /></button>
    <button class="btn" disabled={!app.canFocus} title="Show only this event and what it contains (F)" aria-keyshortcuts="f" onclick={() => app.setFocus(app.row)}><Icon name="focus" />Focus</button>
    <button class="btn" disabled={app.hot === app.row} title="Follow the slowest events down to where the time goes (H)" aria-keyshortcuts="h" onclick={() => app.goHot()}><Icon name="path" />Hot path</button>
    <span class="text-soft pr-1 pl-2 whitespace-nowrap">{at ? `${at.toLocaleString()} of ` : ''}{app.problemRows.length.toLocaleString()} {app.problemRows.length === 1 ? 'problem' : 'problems'}</span>
    <button class="btn" disabled={app.problemRows.length === 0} aria-label="Previous problem" title="Previous problem (Shift+E)" aria-keyshortcuts="Shift+E" onclick={() => app.nextProblem(-1)}><Icon name="up" /></button>
    <button class="btn" disabled={app.problemRows.length === 0} aria-label="Next problem" title="Next problem (E)" aria-keyshortcuts="e" onclick={() => app.nextProblem(1)}><Icon name="down" /></button>
  </div>
</div>
