<script lang="ts">
  import { untrack } from 'svelte'
  import ColumnEdge from '#shared/ui/ColumnEdge.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { EVENT_TYPES } from '../../core/event-types.ts'
  import { rowFlags } from '../../core/filter.ts'
  import { spanOf, ticks } from '../../core/timeline.ts'
  import { Flag } from '../../core/trace.ts'
  import Arrow from '../Arrow.svelte'
  import { EDGE, FILL, flagNote, INK, MESSAGES, ROW_TINT, severity, STATUS, TIMELINE, TONE } from '../columns.ts'
  import { dock } from '../details/dock.svelte.ts'
  import { below, eventMenu, isMenuKey } from '../event-menu.svelte.ts'
  import FilterMenu from '../FilterMenu.svelte'
  import { bookmarks } from '../overview/bookmarks.svelte.ts'
  import { COLOURS, OTHER } from '../rulesets.ts'
  import { app } from '../state.svelte.ts'
  import Ruler from './Ruler.svelte'

  const t = $derived(app.trace!)
  const rows = $derived(app.rows)
  const list = new Scroller(() => rows.length)
  const empty = $derived.by(() => {
    if (app.searching !== null) return 'Searching'
    if (!app.match) return 'No events ran in this time.'
    if (app.hitRows.length > 0) return 'No events in this time match the search.'
    return app.focus < 0 ? 'No events match the search.' : 'No events in focus match the search.'
  })
  const slice = $derived(rows.subarray(list.first, list.last))
  const cols = $derived(app.columns)
  // Rows must share one width, or a long name would shift its own row's columns.
  const minWidth = $derived(cols.reduce((sum, c) => sum + (app.display.columns.widths[c.id] ?? c.width), 0))
  const template = $derived(cols.map((c) => {
    const set = app.display.columns.widths[c.id]
    // Names take the spare room until the user sizes that column.
    return c.id === TIMELINE || (c.id === 'name' && !set && app.view !== 'waterfall') ? `minmax(${c.width}px, 1fr)` : `${set ?? c.width}px`
  }).join(' '))

  /** In focus, the tree starts at the focused row. */
  const base = $derived(app.focus >= 0 ? t.depth[app.focus] : 0)

  // Waterfall geometry: grid lines are one CSS background shared by all cells.
  let barWidth = $state(1)
  let head: HTMLElement
  const lines = $derived.by(() => {
    const [from, to] = app.range
    const { step } = ticks(app.range, app.whole[0], barWidth / 110)
    const px = barWidth / (to - from)
    const offset = (((app.whole[0] - from) % step) + step) % step
    return { size: `${step * px}px 100%`, at: `${offset * px}px 0` }
  })
  function bar(row: number) {
    const s = spanOf(t, row)
    if (!s) return null
    const [from, to] = app.range
    if (s[1] < from || s[0] > to) return null
    const x = (ms: number) => ((Math.max(from, Math.min(to, ms)) - from) / (to - from)) * barWidth
    return { left: Math.min(x(s[0]), barWidth - 2), width: Math.max(2, x(s[1]) - x(s[0])), span: s }
  }
  const sec = (ms: number) => `${(ms / 1000).toFixed(3)} s`

  function timeWheel(e: WheelEvent): boolean {
    if (app.view !== 'waterfall') return false
    const x = e.clientX - list.box.getBoundingClientRect().left - (list.box.clientWidth - barWidth)
    return x >= 0 && app.timeWheel(e, x, barWidth)
  }
  function onwheel(e: WheelEvent) {
    if (!timeWheel(e)) list.onwheel(e)
  }
  function wheel(node: HTMLElement) {
    node.addEventListener('wheel', onwheel, { passive: false })
    return () => node.removeEventListener('wheel', onwheel)
  }

  // Bring a requested row into view once the list that contains it is in place.
  $effect(() => {
    const target = app.target
    if (!target) return
    const at = rows.indexOf(target.row)
    app.target = null
    if (at < 0) return
    list.jump(at)
  })
  // Choosing another time adds and drops rows, so hold on to the row at the top.
  let before: { rows: Int32Array; range: typeof app.range } | null = null
  $effect(() => {
    const now = { rows, range: app.range }
    untrack(() => {
      if (before && before.range !== now.range && before.rows !== rows) {
        const top = before.rows[Math.floor(list.top / ROW)] ?? 0
        const at = rows.findIndex((r) => r >= top)
        if (at >= 0) list.scrollTo(at * ROW + (list.top % ROW))
      }
      before = now
    })
  })
  $effect(() => list.settle())

  function select(at: number) {
    if (rows.length === 0) return
    at = Math.max(0, Math.min(rows.length - 1, at))
    app.selected = rows[at]
    list.show(at)
  }

  async function details(row: number) {
    app.panel = 'event'
    const opening = !dock.open
    await dock.focus()
    // The details may now cover the row, once the list has shrunk to make room.
    if (opening) requestAnimationFrame(() => requestAnimationFrame(() => (app.target = { row })))
  }

  /** Other events, such as queries, name a table here. */
  const hasPage = (row: number) => (t.flags[row] & Flag.primary) !== 0
  function openPage(row: number) {
    app.selected = row
    app.panel = 'primary'
    // The cell is orange when either the begin or the end has messages, so show the one that does.
    if (rowFlags(t, app.mode, row) & ~t.flags[app.partOf(t, row)] & Flag.messages) app.showEnd = !app.showEnd
    if (dock.open) return
    dock.toggle()
    // The details may now cover the row, once the list has shrunk to make room.
    requestAnimationFrame(() => requestAnimationFrame(() => (app.target = { row })))
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.target !== list.box || e.metaKey || e.ctrlKey || e.altKey) return
    const row = app.selected
    const at = rows.indexOf(row)
    const tree = app.mode === 'tree' && at >= 0
    const parent = tree && t.firstChild[row] >= 0
    if (isMenuKey(e)) {
      if (at < 0) return
      list.show(at)
      return eventMenu.openAt(e, t, row, () => below(`r${row}`, list.box))
    }
    switch (e.key) {
      case 'ArrowDown': select(at + 1); break
      case 'ArrowUp': select(at < 0 ? 0 : at - 1); break
      case 'PageDown': select(at + list.page); break
      case 'PageUp': select(at - list.page); break
      case 'Home': select(0); break
      case 'End': select(rows.length - 1); break
      case 'ArrowRight':
        if (!tree) return
        if (parent && !app.isExpanded(row)) app.toggle(row, true)
        else if (parent) select(at + 1)
        break
      case 'ArrowLeft':
        if (!tree) return
        if (parent && app.isExpanded(row)) app.toggle(row, false)
        else if (t.parent[row] >= 0) select(rows.indexOf(t.parent[row]))
        break
      case 'Enter': details(row); break
      default: return
    } // prettier-ignore
    e.preventDefault()
  }

  function setWidth(id: string, width: number) {
    // A name column that still takes the spare room would undo the change, and the edge would not move.
    if (id !== 'name' && app.view !== 'waterfall' && !app.display.columns.widths.name) {
      const name = head.children[cols.findIndex((c) => c.id === 'name')] as HTMLElement | undefined
      if (name) app.display.columns.widths.name = name.offsetWidth
    }
    app.display.columns.widths[id] = Math.max(48, Math.round(width))
  }
  function resetWidth(id: string) {
    delete app.display.columns.widths[id]
  }
</script>

<div
  bind:this={list.box}
  bind:clientHeight={list.height}
  {@attach wheel}
  onscroll={list.onscroll}
  {onkeydown}
  class="relative min-h-0 flex-1 overflow-auto"
  role="treegrid"
  tabindex="0"
  aria-label="Trace events"
  aria-rowcount={rows.length + 1}
  aria-activedescendant={app.selected >= 0 ? `r${app.selected}` : undefined}
>
  <div bind:this={head} class="bg-chrome border-line text-soft sticky top-0 z-10 grid border-b font-semibold" role="row" aria-rowindex={1} style:min-width="{minWidth}px" style:grid-template-columns={template} style:height="{HEAD}px">
    {#each cols as c (c.id)}
      {const width = $derived(app.display.columns.widths[c.id] ?? c.width)}
      <div class="relative flex min-w-0 items-center gap-1 pr-2 pl-3 {c.numeric ? 'justify-end' : ''}" role="columnheader">
        {#if c.id === TIMELINE}
          <span class="sr-only">{c.label}</span>
          <div class="absolute inset-0" bind:clientWidth={barWidth}><Ruler width={barWidth} /></div>
        {:else}<span class="truncate">{c.label}</span>{/if}
        {#if c.text}
          {const on = $derived(app.isAsked(c.text))}
          <Menu label="Filter by {c.label.toLowerCase()}" class="hover:text-ink rounded p-1 {on ? 'text-accent' : 'opacity-60 hover:opacity-100'}">
            {#snippet button()}
              <svg width="12" height="12" viewBox="0 0 12 12" fill={on ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true"><path d="M1 2h10L7.2 6.6V10L4.8 11V6.6z" /></svg>
            {/snippet}
            <FilterMenu col={c.text!} label={c.label} />
          </Menu>
        {/if}
        {#if c.id !== TIMELINE}
          <ColumnEdge label={c.label} {width} last={c === cols.at(-1)} set={(to) => setWidth(c.id, to)} reset={() => resetWidth(c.id)} />
        {/if}
      </div>
    {/each}
  </div>

  <div class="relative" role="rowgroup" style:min-width="{minWidth}px" style:height="{list.spacer}px">
    <div style:transform="translateY({list.shift}px)">
      {#each slice as row, k (row)}
        {const flags = $derived(rowFlags(t, app.mode, row))}
        {const kids = $derived(app.mode === 'tree' && t.firstChild[row] >= 0)}
        {const open = $derived(kids && app.isExpanded(row))}
        {const note = $derived(flagNote(flags))}
        {const level = $derived(severity(flags, t.typeIndex[row]))}
        {const slot = $derived(app.slots ? app.slots[t.text.ruleset[row]] : -1)}
        {const hidden = $derived(kids && !open ? severity(app.inside[row]) : null)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          id="r{row}"
          class="border-ink/5 grid cursor-default items-center border-b {level ? EDGE[level] : ''} {row === app.selected ? 'bg-pick' : level ? ROW_TINT[level] : slot >= 0 ? 'ruleset-row' : 'hover:bg-hover'} {slot === OTHER ? 'ruleset-other' : COLOURS[slot]?.deep ? 'ruleset-deep' : ''} {app.isContext(row) ? 'text-soft' : ''}"
          role="row"
          tabindex="-1"
          aria-rowindex={list.first + k + 2}
          aria-level={app.mode === 'tree' ? t.depth[row] - base + 1 : undefined}
          aria-expanded={kids ? open : undefined}
          aria-selected={row === app.selected}
          style:grid-template-columns={template}
          style:height="{ROW}px"
          style:--hue={COLOURS[slot]?.hue}
          onclick={() => {
            app.selected = row
            list.box.focus({ preventScroll: true })
          }}
          ondblclick={() => details(row)}
          oncontextmenu={(e) => {
            app.selected = row
            list.box.focus({ preventScroll: true })
            eventMenu.open(e, t, row)
          }}
        >
          {#each cols as c (c.id)}
            {const v = $derived(c.value(t, app.mode, row))}
            {#if c.id === 'name'}
              <div class="flex h-full min-w-0 items-center pr-2 pl-1" role="gridcell" style:padding-left="{app.mode === 'tree' ? 4 + (t.depth[row] - base) * 14 : 12}px">
                {#if app.mode === 'tree'}
                  {#if kids}
                    <button class="{hidden ? INK[hidden] : 'text-soft hover:text-ink'} grid h-full w-5 shrink-0 place-items-center" tabindex="-1" aria-label={open ? 'Collapse' : hidden ? 'Expand, contains problems' : 'Expand'} title={hidden ? 'Contains problems' : undefined} onclick={(e) => (e.stopPropagation(), (app.selected = row), app.toggle(row))} ondblclick={(e) => e.stopPropagation()}>
                      <Arrow {open} />
                    </button>
                  {:else}
                    <span class="w-5 shrink-0"></span>
                  {/if}
                {/if}
                {#if t.strings[t.text.step[row]]}<span class="text-soft shrink-0 pr-2">{t.strings[t.text.step[row]]}</span>{/if}
                {#if bookmarks.at(row) >= 0}
                  {const about = $derived(['Bookmark', bookmarks.marks.get(bookmarks.at(row))].filter(Boolean).join(': '))}
                  <span class="text-accent shrink-0 pr-1" role="img" title={about} aria-label={about}><Icon name="bookmark" class="fill-current" /></span>
                {/if}
                <span class="truncate" title={v}>{v}</span>
                {#if note}<span class="text-warn shrink-0 pl-2" role="img" title={note} aria-label={note}>!</span>{/if}
              </div>
            {:else if c.id === 'type'}
              <div class="flex min-w-0 items-center gap-2 pr-2 pl-3" role="gridcell">
                <span class="h-3 w-1 shrink-0 rounded-full {TONE[EVENT_TYPES[t.typeIndex[row]].tone]}" aria-hidden="true"></span>
                <span class="truncate">{v}</span>
              </div>
            {:else if c.id === 'ruleset' && slot >= 0}
              <div class="flex min-w-0 items-center gap-2 pr-2 pl-3" role="gridcell" title={v}>
                <span class="ruleset-key h-3 w-1 shrink-0 rounded-full" aria-hidden="true"></span>
                <span class="truncate">{v}</span>
              </div>
            {:else if c.id === TIMELINE}
              {const b = $derived(bar(row))}
              <div class="timeline relative h-full overflow-hidden" role="gridcell" style:background-size={lines.size} style:background-position={lines.at}>
                {#if b}
                  <div
                    class="absolute top-1.5 bottom-1.5 rounded-xs {row === app.selected ? 'outline-ink outline-2 outline-offset-1' : ''} {level ? FILL[level] : TONE[EVENT_TYPES[t.typeIndex[row]].tone]}"
                    style:left="{b.left}px"
                    style:width="{b.width}px"
                    title="{t.strings[t.text.type[row]]}: starts at {sec(b.span[0] - app.whole[0])}, takes {sec(b.span[1] - b.span[0])}"
                  ></div>
                {/if}
              </div>
            {:else}
              {const messages = $derived(c.id === 'stepPage' && (flags & Flag.messages) !== 0)}
              <div class="h-full content-center truncate pr-2 pl-3 {c.numeric ? 'text-right' : ''} {c.id === 'status' && level ? STATUS[level] : messages ? MESSAGES : ''}" role="gridcell" title={messages ? [v, 'Page has messages'].filter(Boolean).join(': ') : v.length > 12 ? v : undefined}>
                <!-- The table lists only matches. The tree also lists what they are in. -->
                {#if c.id === 'line' && app.mode === 'tree' && app.isHit(row)}<mark class="rounded-sm px-1" title="Contains your search">{v}</mark>
                {:else if c.id === 'stepPage' && v && hasPage(row)}<button class="{messages ? '' : 'text-accent'} max-w-full truncate align-bottom underline" type="button" tabindex="-1" title="Show {v}{messages ? ', which has messages' : ''}" onclick={() => openPage(row)}>{v}</button>
                {:else}{v}{/if}
              </div>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
    <!-- The column edges, drawn once over all rows. -->
    <div class="pointer-events-none absolute inset-0 grid" aria-hidden="true" style:grid-template-columns={template}>
      {#each cols as c (c.id)}<div class={c.id === TIMELINE ? '' : 'border-line border-r'}></div>{/each}
    </div>
  </div>
  {#if rows.length === 0}
    <p class="text-soft absolute top-12 left-4">{empty}</p>
  {/if}
</div>
