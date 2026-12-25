<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { Side } from '../../core/compare.ts'
  import { EVENT_TYPES } from '../../core/event-types.ts'
  import { rowFlags, sourceOf } from '../../core/filter.ts'
  import type { Trace } from '../../core/trace.ts'
  import { bytes, type Column, COLUMNS, day, EDGE, flagNote, ROW_TINT, severity, STATUS, TONE } from '../columns.ts'
  import { dock } from '../details/dock.svelte.ts'
  import { below, eventMenu, isMenuKey } from '../event-menu.svelte.ts'
  import { app } from '../state.svelte.ts'
  import { compare } from './compare.svelte.ts'

  const find = (id: string) => COLUMNS.find((c) => c.id === id)!
  const [line, name, type, method, status, total] = ['line', 'name', 'type', 'stepMethod', 'status', 'elapsed'].map(find)
  /** Steps are told apart by their method, everything else by its type. */
  const what: Column = { ...type, id: 'what', label: 'Type or method', value: (t, m, i) => (type.value(t, m, i) === 'Step' && method.value(t, m, i)) || type.value(t, m, i) }
  const COLS = [line, name, what, status, total]
  const HALF = '64px minmax(150px, 1fr) 124px 80px 76px'
  const TEMPLATE = `${HALF} 96px ${HALF}`
  const MIN = 1084
  const MARKS = 240

  const left = $derived(compare.left!)
  const right = $derived(compare.right!)
  const result = $derived(compare.result)
  const rows = $derived(compare.rows)
  const list = new Scroller(() => rows.length)
  const slice = $derived(rows.subarray(list.first, list.last))
  const [same, ended, onlyLeft, onlyRight] = $derived(compare.counts)
  /** Under one in twenty of the shorter trace's events were found in the other. */
  const unrelated = $derived((same + ended) * 19 < Math.min(onlyLeft, onlyRight))

  const elapsed = (t: Trace, row: number) => t.elapsed[sourceOf(t, 'tree', row, true)]
  /** How much longer the right side took, in seconds, when both are known. */
  function change(i: number): string {
    const [a, b] = [result!.left[i], result!.right[i]]
    if (a < 0 || b < 0) return ''
    const [from, to] = [elapsed(left, a), elapsed(right, b)]
    const by = from < 0 || to < 0 ? 0 : Math.round((to - from) * 1000)
    return by === 0 ? '' : `${by > 0 ? '+' : '−'}${(Math.abs(by) / 1000).toFixed(3)}`
  }
  const SIGN = [null, ['≠', 'Ended differently'], ['←', 'Only in the left trace'], ['→', 'Only in the right trace']] as const
  /** Rows hidden behind the fold at this place in the list. */
  const hidden = (at: number) => {
    const next = rows[at + 1]
    return (next === undefined ? result!.kind.length : next < 0 ? ~next : next) - ~rows[at]
  }

  /** Where the differences are along the scrollbar. */
  const marks = $derived.by(() => {
    const on = new Uint8Array(MARKS)
    rows.forEach((i, at) => {
      if (i >= 0 && result!.kind[i] !== Side.same) on[Math.floor((at / rows.length) * MARKS)] = 1
    })
    return [...on.keys()].filter((k) => on[k])
  })

  $effect(() => {
    const target = app.target
    if (!target || !result) return
    app.target = null
    compare.follow(target.row)
    list.jump(compare.position)
  })
  $effect(() => list.settle())
  onMount(() => list.jump(compare.position)) // back from another view

  const started = (t: Trace) => day(t.time.find((ms) => !Number.isNaN(ms)) ?? NaN)

  function select(at: number) {
    if (rows.length === 0) return
    at = Math.max(0, Math.min(rows.length - 1, at))
    compare.select(rows[at] < 0 ? ~rows[at] : rows[at])
    app.target = null
    list.show(at)
  }
  /** The event on one side of a row, or on the other side when it is missing there. */
  function eventAt(i: number, onRight: boolean): [Trace, number] {
    const [a, b] = [result!.left[i], result!.right[i]]
    return b >= 0 && (onRight || a < 0) ? [right, b] : [left, a]
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.target !== list.box || e.metaKey || e.ctrlKey || e.altKey) return
    const at = compare.position
    if (isMenuKey(e)) {
      if (!(rows[at] >= 0)) return
      list.show(at)
      const i = rows[at]
      return eventMenu.openAt(e, ...eventAt(i, false), () => below(`c${i}`, list.box))
    }
    switch (e.key) {
      case 'ArrowDown': select(at + 1); break
      case 'ArrowUp': select(at < 0 ? 0 : at - 1); break
      case 'PageDown': select(at + list.page); break
      case 'PageUp': select(at - list.page); break
      case 'Home': select(0); break
      case 'End': select(rows.length - 1); break
      case 'Enter':
        if (rows[at] < 0) compare.unfold(~rows[at])
        else dock.focus()
        break
      default: return
    } // prettier-ignore
    e.preventDefault()
  }
  function shortcut(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select')) return
    if (e.key === 'n') compare.step(1)
    else if (e.key === 'p') compare.step(-1)
  }
  function wheel(node: HTMLElement) {
    node.addEventListener('wheel', list.onwheel, { passive: false })
    return () => node.removeEventListener('wheel', list.onwheel)
  }
</script>

<svelte:window onkeydown={shortcut} />

{#snippet trace(t: Trace, where: string)}
  <div class="min-w-0 flex-1">
    <h2 class="truncate font-semibold" title={t.fileName}>{where}: {t.fileName}</h2>
    <p class="text-soft truncate text-xs">{[started(t), `${t.count.toLocaleString()} events`, bytes(t.blob.size)].filter(Boolean).join(', ')}</p>
  </div>
{/snippet}

{#snippet side(t: Trace, row: number, i: number, picked: boolean)}
  {#if row < 0}
    <div class="missing col-span-5 h-full" role="gridcell" aria-colspan={5}><span class="sr-only">Not in this trace</span></div>
  {:else}
    {const flags = $derived(rowFlags(t, 'tree', row))}
    {const level = $derived(severity(flags, t.typeIndex[row]))}
    {const note = $derived(flagNote(flags))}
    <div class="col-span-5 grid h-full grid-cols-subgrid items-center {level ? EDGE[level] : ''} {picked ? '' : level ? ROW_TINT[level] : result!.kind[i] === Side.same ? '' : 'bg-diff-row'}" role="presentation">
      {#each COLS as c (c.id)}
        {const v = $derived(c.value(t, 'tree', row))}
        {#if c === name}
          <div class="flex min-w-0 items-center pr-2" role="gridcell" style:padding-left="{8 + Math.min(t.depth[row], 16) * 6}px">
            {#if t.strings[t.text.step[row]]}<span class="text-soft shrink-0 pr-2">{t.strings[t.text.step[row]]}</span>{/if}
            <span class="truncate" title={v}>{v}</span>
            {#if note}<span class="text-warn shrink-0 pl-2" role="img" title={note} aria-label={note}>!</span>{/if}
          </div>
        {:else if c === what}
          <div class="flex min-w-0 items-center gap-2 pr-2 pl-3" role="gridcell" title={v}>
            <span class="h-3 w-1 shrink-0 rounded-full {TONE[EVENT_TYPES[t.typeIndex[row]].tone]}" aria-hidden="true"></span>
            <span class="truncate">{v}</span>
          </div>
        {:else}
          <div class="h-full content-center truncate pr-2 pl-3 {c.numeric ? 'text-right' : ''} {c !== status ? '' : level ? STATUS[level] : result!.kind[i] === Side.status ? 'font-semibold' : ''}" role="gridcell" title={v.length > 10 ? v : undefined}>
            {v || (c === status && result!.kind[i] === Side.status ? '(none)' : '')}
          </div>
        {/if}
      {/each}
    </div>
  {/if}
{/snippet}

<div class="border-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-1.5">
  <p class="mr-auto" role="status">
    {#if !result}
      Comparing...
    {:else if compare.differences === 0}
      Both traces have the same {same.toLocaleString()} events, with the same outcomes.
    {:else}
      Events: {[
        onlyLeft && `${onlyLeft.toLocaleString()} only on the left`,
        onlyRight && `${onlyRight.toLocaleString()} only on the right`,
        ended && `${ended.toLocaleString()} ended differently`,
        `${same.toLocaleString()} the same`,
      ].filter(Boolean).join(', ')}
      {#if unrelated}<br /><span class="text-soft">These traces have almost nothing in common. Compare two runs of the same action, such as one that works and one that fails.</span>{/if}
    {/if}
  </p>
  {#if compare.differences > 0}
    <div class="flex items-center gap-1">
      <span class="text-soft px-1 whitespace-nowrap">{compare.current ? `${compare.current.toLocaleString()} of ` : ''}{compare.differences.toLocaleString()} {compare.differences === 1 ? 'difference' : 'differences'}</span>
      <button class="btn" aria-label="Previous difference" title="Previous difference (P)" aria-keyshortcuts="p" onclick={() => compare.step(-1)}><Icon name="up" /></button>
      <button class="btn" aria-label="Next difference" title="Next difference (N)" aria-keyshortcuts="n" onclick={() => compare.step(1)}><Icon name="down" /></button>
      <button class="btn" aria-pressed={compare.folded} onclick={() => compare.toggleFolded()}><Icon name="filter" />Only differences</button>
    </div>
  {/if}
  <button class="btn" disabled={!result} onclick={() => compare.swap()}><Icon name="swap" />Swap sides</button>
  <button class="btn" onclick={() => compare.close()}><Icon name="close" />Close compare</button>
</div>
<div class="border-line flex gap-28 border-b px-3 py-1.5">
  {@render trace(left, 'Left')}
  {@render trace(right, 'Right')}
</div>

<div class="relative flex min-h-0 flex-1">
  <div
    bind:this={list.box}
    bind:clientHeight={list.height}
    {@attach wheel}
    onscroll={list.onscroll}
    {onkeydown}
    class="relative min-w-0 flex-1 overflow-auto"
    role="grid"
    tabindex="0"
    aria-label="Compared events"
    aria-rowcount={rows.length + 1}
    aria-activedescendant={compare.at >= 0 ? `c${compare.at}` : undefined}
  >
    <div class="bg-chrome border-line text-soft sticky top-0 z-10 grid items-center border-b" role="row" aria-rowindex={1} style:min-width="{MIN}px" style:grid-template-columns={TEMPLATE} style:height="{HEAD}px">
      {#each [0, 1] as half (half)}
        {#if half}<div class="px-2 text-right" role="columnheader" title="How much longer the right side took">Change (s)</div>{/if}
        {#each COLS as c (c.id)}
          <div class="truncate pr-2 {c === name ? 'pl-2' : 'pl-3'} {c.numeric ? 'text-right' : ''}" role="columnheader">{c.label}</div>
        {/each}
      {/each}
    </div>
    <div role="rowgroup" style:min-width="{MIN}px" style:height="{list.spacer}px">
      <div style:transform="translateY({list.shift}px)">
        {#each slice as entry, k (entry)}
          {const i = $derived(entry < 0 ? ~entry : entry)}
          {const at = $derived(list.first + k)}
          {const picked = $derived(at === compare.position)}
          {#if entry < 0}
            <div id="c{i}" role="row" aria-rowindex={at + 2} aria-selected={picked} style:height="{ROW}px" class={picked ? 'bg-pick' : 'bg-chrome'}>
              <div role="gridcell" aria-colspan={11} class="h-full">
                <button class="text-soft hover:text-ink h-full w-full text-center" tabindex="-1" onclick={() => (compare.unfold(i), list.box.focus({ preventScroll: true }))}>Show {hidden(at).toLocaleString()} events that are the same</button>
              </div>
            </div>
          {:else}
            {const sign = $derived(SIGN[result!.kind[i]])}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div
              id="c{i}"
              class="grid cursor-default items-center {picked ? 'bg-pick' : 'hover:bg-hover'}"
              role="row"
              tabindex="-1"
              aria-rowindex={at + 2}
              aria-selected={picked}
              style:grid-template-columns={TEMPLATE}
              style:height="{ROW}px"
              onclick={() => {
                select(at)
                list.box.focus({ preventScroll: true })
              }}
              oncontextmenu={(e) => {
                select(at)
                list.box.focus({ preventScroll: true })
                eventMenu.open(e, ...eventAt(i, e.currentTarget.lastElementChild!.contains(e.target as Node)))
              }}
            >
              {@render side(left, result!.left[i], i, picked)}
              <div class="border-line flex h-full items-center justify-between border-x px-2" role="gridcell">
                <span class="font-semibold">{#if sign}<span role="img" title={sign[1]} aria-label={sign[1]}>{sign[0]}</span>{/if}</span>
                <span>{change(i)}</span>
              </div>
              {@render side(right, result!.right[i], i, picked)}
            </div>
          {/if}
        {/each}
      </div>
    </div>
  </div>
  <!-- A pointer shortcut only: the buttons and N and P keys do the same. -->
  <svg class="border-line w-3 shrink-0 cursor-pointer border-l" viewBox="0 0 1 {MARKS}" preserveAspectRatio="none" role="presentation" onclick={(e) => list.scrollTo((e.offsetY / e.currentTarget.clientHeight) * list.full - list.view / 2)}>
    <rect class="fill-transparent" width="1" height={MARKS} />
    {#each marks as y (y)}<rect class="fill-diff" {y} width="1" height="1" />{/each}
  </svg>
</div>
