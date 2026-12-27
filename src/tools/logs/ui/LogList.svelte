<script lang="ts">
  import { untrack } from 'svelte'
  import ColumnEdge from '#shared/ui/ColumnEdge.svelte'
  import ColumnFilter from '#shared/ui/ColumnFilter.svelte'
  import { below, ContextMenu, isMenuKey } from '#shared/ui/context-menu.svelte.ts'
  import Options from '#shared/ui/ContextMenu.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { wordAt } from '../core/entry.ts'
  import { KINDS, kindOf } from '../core/fields.ts'
  import { doubts, matcher, picked } from '../core/query.ts'
  import { brief, type LogColumn, sorted, TIME_WIDTH } from './columns.ts'
  import { actionsFor, fieldsFor, type Target } from './entry-actions.ts'
  import { BARS, INKS, ROW_TINTS, UNDATED, when } from './format.ts'
  import Marks from './Marks.svelte'
  import { logs } from './state.svelte.ts'

  const total = $derived(logs.result?.count ?? 0)
  const list = new Scroller(() => total)
  /** Lines of the list count from the top; places count from the oldest entry. */
  const placeAt = (line: number) => (logs.display.newestFirst ? total - 1 - line : line)
  const lines = $derived(Array.from({ length: Math.max(0, Math.min(total, list.last) - list.first) }, (_, i) => list.first + i))
  /** Messages are shown in full, and the list scrolls sideways when they need more room than there is. */
  const full = $derived(!logs.display.fitMessages && logs.columns.some((c) => c.id === 'message'))
  /** Room for the longest message drawn since the rows were last replaced. It only grows, so that scrolling does not make columns jump. */
  let longest = $state(0)
  /** With the details open there is less room. Columns then give way before the message does. */
  const least = (c: LogColumn) => (c.id === 'message' ? Math.max(c.width, full ? longest : 0) : c.id === 'node' ? 148 : Math.min(c.width, 80)) // a node's name ends in what tells it apart
  const isLast = (c: LogColumn) => c === logs.columns.at(-1)
  /** The column that takes the spare room: the message until it is sized or shown in full, or else the last one. */
  const filler = $derived(logs.columns.find((c) => c.id === 'message' && !full && !logs.display.columns.widths.message) ?? logs.columns.at(-1))
  /** While one column is sized the others keep the width they have, or its edge would not follow the pointer. */
  let held = $state.raw<number[] | null>(null)
  let head: HTMLElement
  const sizes = $derived([
    { least: logs.display.columns.widths.time ?? TIME_WIDTH, most: filler ? `${logs.display.columns.widths.time ?? TIME_WIDTH}px` : '1fr' },
    ...logs.columns.map((c, i) => {
      // Next to full messages nothing has to give way, as the list scrolls.
      if (c === filler) return { least: full ? Math.max(least(c), c.width) : least(c), most: '1fr' }
      const fixed = full && c.id === 'message' ? least(c) : (logs.display.columns.widths[c.id] ?? held?.[i + 1] ?? (full ? c.width : undefined))
      return { least: fixed ?? least(c), most: `${fixed ?? c.width}px` }
    }),
  ])
  const template = $derived(sizes.map((s) => `minmax(${s.least}px, ${s.most})`).join(' '))
  const minWidth = $derived(sizes.reduce((n, s) => n + s.least, 0))

  const hold = () => (held = Array.from(head.children, (c) => (c as HTMLElement).offsetWidth))
  function setWidth(id: LogColumn['id'] | 'time', width: number) {
    const { widths } = logs.display.columns
    // A message before other columns that still takes the spare room would undo the change, and the edge would not move.
    const message = logs.columns.findIndex((c) => c.id === 'message' && !isLast(c))
    if (id !== 'message' && message >= 0 && !full && !widths.message) widths.message = (head.children[message + 1] as HTMLElement).offsetWidth
    if (id === 'message') logs.display.fitMessages = true
    widths[id] = Math.max(48, Math.round(width))
  }
  const sized = () => (held = null)
  const resetWidth = (id: LogColumn['id'] | 'time') => delete logs.display.columns.widths[id]

  function toggleFit() {
    logs.display.fitMessages = !logs.display.fitMessages
    list.box.scrollLeft = 0
    logs.reloadRows()
  }
  let measured = -1
  $effect(() => {
    void [logs.rows, lines]
    if (!full) return
    const widths = Array.from(list.box.querySelectorAll<HTMLElement>('[data-message]'), (m) => m.offsetWidth + 16) // with the padding of its cell
    longest = Math.max(measured === logs.version ? untrack(() => longest) : 0, ...widths)
    measured = logs.version
  })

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

  async function go(line: number) {
    line = Math.max(0, Math.min(total - 1, line))
    await logs.selectPlace(placeAt(line))
    list.show(line)
  }
  const menu = new ContextMenu<Target>()
  /** Looks up what the menu needs to know of an entry. Null when another search is shown by then. */
  async function target(place: number, column: Target['column'], text = ''): Promise<Target | null> {
    const { version } = logs
    let row
    await logs.doing(async () => ([row] = await logs.client!.ask('rows', [place], fieldsFor(column), false)))
    return row && version === logs.version ? { row, place, column, text } : null
  }
  /** What is selected in a message, or else the word at the pointer. */
  function textAt(e: MouseEvent, message: Element): string {
    const selection = getSelection()
    const range = selection && !selection.isCollapsed ? selection.getRangeAt(0) : null
    // The range has the text as it is in the log. The selection would join its spaces.
    if (range && message.contains(range.commonAncestorContainer)) return range.toString().trim()
    const caret = document.caretPositionFromPoint(e.clientX, e.clientY)
    const node = caret?.offsetNode
    return node instanceof Text && message.contains(node) ? wordAt(node.data, caret!.offset) : ''
  }
  function options(e: MouseEvent & { currentTarget: HTMLElement }, place: number) {
    const cell = (e.target as Element).closest('[role=gridcell]')
    const at = cell ? [...e.currentTarget.children].indexOf(cell) : -1
    const column = at === 0 ? 'time' : (logs.columns[at - 1]?.id ?? null)
    const text = column === 'message' ? textAt(e, cell!.querySelector('[data-message] > span')!) : ''
    list.box.focus({ preventScroll: true }) // where the keyboard goes when the menu closes
    menu.open(e, target(place, column, text))
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('[popover]')) return
    if (isMenuKey(e)) {
      if (logs.place < 0) return
      const { place } = logs
      list.show(placeAt(place))
      return menu.openAt(e, target(place, null), () => below(`entry-${place}`, list.box))
    }
    const to = list.goal(e.key, logs.place >= 0 ? placeAt(logs.place) : list.first - 1)
    if (to === undefined || total === 0) return
    e.preventDefault()
    go(to)
  }
</script>

<Options {menu} label="Entry options" actions={actionsFor} />

<div
  bind:this={list.box}
  bind:clientHeight={list.height}
  {@attach list.wheel()}
  class="min-h-0 flex-1 overflow-auto"
  role="grid"
  aria-label="Log entries"
  aria-rowcount={total + 1}
  aria-colcount={logs.columns.length + 1}
  aria-activedescendant={logs.place >= 0 ? `entry-${logs.place}` : undefined}
  tabindex="0"
  onscroll={list.onscroll}
  {onkeydown}
>
  <div bind:this={head} class="bg-chrome border-line text-soft sticky top-0 z-10 grid border-b text-xs font-semibold" style:grid-template-columns={template} style:min-width="{minWidth}px" style:height="{HEAD}px" role="row" aria-rowindex={1}>
    <div class="relative flex min-w-0 items-center pl-4" role="columnheader" aria-sort={logs.display.newestFirst ? 'descending' : 'ascending'}>
      <button class="hover:text-ink flex items-center gap-1" title={logs.display.newestFirst ? 'Newest first. Show the oldest first.' : 'Oldest first. Show the newest first.'} onclick={() => ((logs.display.newestFirst = !logs.display.newestFirst), (logs.target = { place: logs.place >= 0 ? logs.place : logs.display.newestFirst ? total - 1 : 0 }))}>Time<Icon name={logs.display.newestFirst ? 'down' : 'up'} class="size-3" /></button>
      {#if filler}<ColumnEdge label="Time" width={logs.display.columns.widths.time ?? TIME_WIDTH} start={hold} set={(to) => setWidth('time', to)} done={sized} reset={() => resetWidth('time')} />{/if}
    </div>
    {#each logs.columns as c (c.id)}
      <div class="relative flex min-w-0 items-center gap-1 px-2" role="columnheader">
        <span class="truncate">{c.label}</span>
        {#if c.id === 'message'}
          <button class="grid size-5 shrink-0 place-items-center rounded {full ? 'hover:text-ink' : 'text-accent bg-pick'}" type="button" aria-label="Cut messages to fit" aria-pressed={!full} title={full ? 'Messages are shown in full. Cut them to fit.' : 'Messages are cut to fit. Show them in full.'} onclick={toggleFit}><Icon name="wrap" class="size-3.5" /></button>
        {:else}
          {const id = $derived(c.id)}
          <ColumnFilter label={c.label} asked={logs.isPicked(id)} picked={picked(logs.query, id)} pick={({ only, not }) => logs.pickInColumn(id, only, not)} matcher={(wanted) => matcher(id, wanted)} load={(find, limit) => logs.choices(id, find, limit)} sort={(values) => sorted(id, values)} brief={(value) => brief(id, value)}>
            {#snippet mark(value)}
              {#if id === 'level'}<span class="h-3.5 w-1 shrink-0 rounded-xs {BARS[kindOf(value)]}" aria-hidden="true"></span>{/if}
            {/snippet}
          </ColumnFilter>
        {/if}
        <!-- The last column ends where the list does. The edge before it sizes it. -->
        {#if !isLast(c)}
          <ColumnEdge label={c.label} width={logs.display.columns.widths[c.id] ?? c.width} start={hold} set={(to) => setWidth(c.id, to)} done={sized} reset={() => resetWidth(c.id)} />
        {/if}
      </div>
    {/each}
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
          class="border-line/60 grid cursor-pointer items-center border-b font-mono text-xs whitespace-nowrap {place === logs.place ? 'bg-pick' : `${row ? ROW_TINTS[row.kind] : ''} hover:bg-hover`} {place === menu.at?.on.place ? 'outline-accent -outline-offset-1 outline' : ''}"
          style:grid-template-columns={template}
          style:height="{ROW}px"
          role="row"
          aria-rowindex={line + 2}
          aria-selected={place === logs.place}
          onclick={() => logs.select(place)}
          oncontextmenu={(e) => options(e, place)}
        >
          {#if row}
            <div class="flex h-full min-w-0 items-center gap-2 pl-1.5" role="gridcell"><span class="h-4.5 w-1 shrink-0 rounded-xs {BARS[KINDS[row.kind]]}" aria-hidden="true"></span><span class="truncate {row.undated ? 'text-soft italic' : ''}" title={row.undated ? UNDATED : undefined}>{when(row.time)}</span></div>
            {#each logs.columns as c (c.id)}
              {#if c.id === 'message'}
                <div class="min-w-0 px-2" role="gridcell">
                  <div class="flex items-center gap-2 {full ? 'w-max' : ''}" data-message>
                    <span class="min-w-0 truncate"><Marks text={row.message} /></span>
                    {#if row.below}<span class="border-line text-soft shrink-0 rounded border px-1 font-sans text-[11px] leading-4" title="{row.below.toLocaleString('en')} more {row.below === 1 ? 'line' : 'lines'}">+{row.below.toLocaleString('en')}</span>{/if}
                  </div>
                </div>
              {:else}
                <div class="truncate px-2 {c.id === 'level' ? INKS[row.kind] : place === logs.place ? '' : 'text-soft'}" role="gridcell" title={row.fields[c.id]}>{brief(c.id, row.fields[c.id] ?? '')}</div>
              {/if}
            {/each}
          {/if}
        </div>
      {/each}
    </div>
  </div>
  {#if total === 0 && logs.result}
    <div class="text-soft p-6 text-center">
      <p>No entries match this search{logs.range ? ' in the chosen time' : ''}.</p>
      {#each doubts(logs.query) as doubt (doubt)}<p class="text-ink mx-auto mt-2 max-w-xl wrap-anywhere">{doubt}</p>{/each}
      <p class="mt-3 flex justify-center gap-2">
        {#if logs.range}<button class="btn" onclick={() => logs.setRange(null)}>Look in all time</button>{/if}
        {#if logs.query}<button class="btn" onclick={() => logs.setQuery('')}>Clear the search</button>{/if}
      </p>
    </div>
  {/if}
</div>
