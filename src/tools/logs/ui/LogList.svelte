<script lang="ts">
  import { untrack } from 'svelte'
  import ColumnEdge from '#shared/ui/ColumnEdge.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { type FieldId, KINDS } from '../core/fields.ts'
  import { brief, type LogColumn, TIME_WIDTH } from './columns.ts'
  import { BARS, INKS, ROW_TINTS, when } from './format.ts'
  import Marks from './Marks.svelte'
  import { logs } from './state.svelte.ts'

  const total = $derived(logs.result?.count ?? 0)
  const list = new Scroller(() => total)
  /** Lines of the list count from the top; places count from the oldest entry. */
  const placeAt = (line: number) => (logs.prefs.newestFirst ? total - 1 - line : line)
  const lines = $derived(Array.from({ length: Math.max(0, Math.min(total, list.last) - list.first) }, (_, i) => list.first + i))
  /** With the details open there is less room. Columns then give way before the message does. */
  const MESSAGE = 200
  const least = (c: LogColumn) => (c.id === 'node' ? 148 : Math.min(c.width, 80)) // a node's name ends in what tells it apart
  /** While one column is sized the others keep the width they have, or its edge would not follow the pointer. */
  let held = $state.raw<number[] | null>(null)
  let head: HTMLElement
  const sizes = $derived([
    { least: logs.prefs.widths.time ?? TIME_WIDTH, most: logs.prefs.widths.time ?? TIME_WIDTH },
    ...logs.columns.map((c, i) => {
      const fixed = logs.prefs.widths[c.id] ?? held?.[i + 1]
      return { least: fixed ?? least(c), most: fixed ?? c.width }
    }),
  ])
  const template = $derived([...sizes.map((s) => `minmax(${s.least}px, ${s.most}px)`), `minmax(${MESSAGE}px, 1fr)`].join(' '))
  const minWidth = $derived(MESSAGE + sizes.reduce((n, s) => n + s.least, 0))

  const hold = () => (held = Array.from(head.children, (c) => (c as HTMLElement).offsetWidth))
  const setWidth = (id: FieldId | 'time', width: number) => (logs.prefs.widths[id] = Math.max(48, Math.round(width)))
  function sized() {
    held = null
    logs.savePrefs()
  }
  function resetWidth(id: FieldId | 'time') {
    delete logs.prefs.widths[id]
    logs.savePrefs()
  }

  // Ask for what is in view, and a little around it.
  $effect(() => {
    const [a, b] = [placeAt(list.first), placeAt(list.last)]
    void logs.version
    untrack(() => logs.need(Math.max(0, Math.min(a, b) - 20), Math.max(a, b) + 20))
  })
  $effect(() => {
    const target = logs.target
    if (!target) return
    logs.target = null
    const line = untrack(() => placeAt(target.place))
    list.settle()
    if (target.place === 0 && line === 0) list.scrollTo(0)
    else list.jump(line)
  })
  const wheel = (node: HTMLElement) => {
    node.addEventListener('wheel', list.onwheel, { passive: false })
    return () => node.removeEventListener('wheel', list.onwheel)
  }

  async function go(line: number) {
    line = Math.max(0, Math.min(total - 1, line))
    await logs.selectPlace(placeAt(line))
    list.show(line)
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const now = logs.place >= 0 ? placeAt(logs.place) : list.first - 1
    const to = { ArrowDown: now + 1, ArrowUp: now - 1, PageDown: now + list.page, PageUp: now - list.page, Home: 0, End: total - 1 }[e.key]
    if (to === undefined || total === 0) return
    e.preventDefault()
    go(to)
  }
</script>

<div
  bind:this={list.box}
  bind:clientHeight={list.height}
  {@attach wheel}
  class="min-h-0 flex-1 overflow-auto"
  role="grid"
  aria-label="Log entries"
  aria-rowcount={total + 1}
  aria-colcount={logs.columns.length + 2}
  aria-activedescendant={logs.place >= 0 ? `entry-${logs.place}` : undefined}
  tabindex="0"
  onscroll={list.onscroll}
  {onkeydown}
>
  <div bind:this={head} class="bg-chrome border-line text-soft sticky top-0 z-10 grid border-b text-xs font-medium" style:grid-template-columns={template} style:min-width="{minWidth}px" style:height="{HEAD}px" role="row" aria-rowindex={1}>
    <div class="relative flex min-w-0 items-center pl-4" role="columnheader" aria-sort={logs.prefs.newestFirst ? 'descending' : 'ascending'}>
      <button class="hover:text-ink flex items-center gap-1" title={logs.prefs.newestFirst ? 'Newest first. Show the oldest first.' : 'Oldest first. Show the newest first.'} onclick={() => ((logs.prefs.newestFirst = !logs.prefs.newestFirst), logs.savePrefs(), (logs.target = { place: logs.place >= 0 ? logs.place : logs.prefs.newestFirst ? total - 1 : 0 }))}>Time<Icon name={logs.prefs.newestFirst ? 'down' : 'up'} class="size-3" /></button>
      <ColumnEdge label="Time" width={logs.prefs.widths.time ?? TIME_WIDTH} start={hold} set={(to) => setWidth('time', to)} done={sized} reset={() => resetWidth('time')} />
    </div>
    {#each logs.columns as c (c.id)}
      <div class="relative flex min-w-0 items-center px-2" role="columnheader">
        <span class="truncate">{c.label}</span>
        <ColumnEdge label={c.label} width={logs.prefs.widths[c.id] ?? c.width} start={hold} set={(to) => setWidth(c.id, to)} done={sized} reset={() => resetWidth(c.id)} />
      </div>
    {/each}
    <div class="flex min-w-0 items-center px-2" role="columnheader">Message</div>
  </div>
  <div class="relative" style:height="{list.spacer}px" style:min-width="{minWidth}px" role="presentation">
    <div class="absolute inset-x-0 top-0" style:transform="translateY({list.shift}px)" role="presentation">
      {#each lines as line (line)}
        {const place = $derived(placeAt(line))}
        {const row = $derived(logs.rows.get(place))}
        <!-- The list handles the keys. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div
          id="entry-{place}"
          class="border-line/60 grid cursor-pointer items-center border-b font-mono text-xs whitespace-nowrap {place === logs.place ? 'bg-pick' : `${row ? ROW_TINTS[row.kind] : ''} hover:bg-hover`}"
          style:grid-template-columns={template}
          style:height="{ROW}px"
          role="row"
          aria-rowindex={line + 2}
          aria-selected={place === logs.place}
          onclick={() => logs.select(place)}
        >
          {#if row}
            <div class="flex h-full min-w-0 items-center gap-2 pl-1.5" role="gridcell"><span class="h-4.5 w-1 shrink-0 rounded-xs {BARS[KINDS[row.kind]]}" aria-hidden="true"></span><span class="truncate">{when(row.time)}</span></div>
            {#each logs.columns as c (c.id)}
              <div class="truncate px-2 {c.id === 'level' ? INKS[row.kind] : ''}" role="gridcell" title={row.fields[c.id]}>{brief(c.id, row.fields[c.id] ?? '')}</div>
            {/each}
            <div class="flex min-w-0 items-center gap-2 px-2" role="gridcell">
              <span class="min-w-0 truncate"><Marks text={row.message} /></span>
              {#if row.below}<span class="border-line text-soft shrink-0 rounded border px-1 font-sans text-[11px] leading-4" title="{row.below.toLocaleString('en')} more {row.below === 1 ? 'line' : 'lines'}">+{row.below.toLocaleString('en')}</span>{/if}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
  {#if total === 0 && logs.result}
    <div class="text-soft p-6 text-center">
      <p>No entries match this search{logs.range ? ' in the chosen time' : ''}.</p>
      <p class="mt-3 flex justify-center gap-2">
        {#if logs.range}<button class="btn" onclick={() => logs.setRange(null)}>Look in all time</button>{/if}
        {#if logs.query}<button class="btn" onclick={() => logs.setQuery('')}>Clear the search</button>{/if}
      </p>
    </div>
  {/if}
</div>
