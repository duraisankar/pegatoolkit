<script lang="ts">
  import { drag } from '#shared/ui/drag.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import { skyline } from '../../core/cover.ts'
  import { MIN_SPAN, ticks } from '../../core/timeline.ts'
  import { FILL, severity, titleOf, TONE, TONES } from '../columns.ts'
  import { app } from '../state.svelte.ts'

  const SLICES = 800
  const HEIGHT = 104
  /** Room above the graph for the times and the selected event's name. */
  const TOP = 20
  const line = $derived(skyline(app.trace!, app.cover!, app.scope, app.focus, app.extent, SLICES))
  const outline = $derived.by(() => {
    const top = Math.max(1, line.depth.reduce((a, b) => Math.max(a, b), 0))
    return `M0 ${HEIGHT}${[...line.depth].map((d, i) => `V${HEIGHT - (d / top) * (HEIGHT - TOP)}H${i + 1}`).join('')}V${HEIGHT}Z`
  })
  const marks = $derived([...line.flags].flatMap((f, i) => (f ? [{ i, level: severity(f)! }] : [])))
  const INKS = { bad: 'fill-bad', warn: 'fill-warn', alert: 'fill-alert' }

  let width = $state(1)
  const length = $derived(app.extent[1] - app.extent[0])
  const share = (ms: number) => (ms - app.extent[0]) / length
  const x = (ms: number) => Math.max(0, Math.min(1, share(ms))) * width
  const left = $derived(x(app.range[0]))
  const right = $derived(x(app.range[1]))
  const times = $derived(ticks(app.extent, app.whole[0], width / 110))
  const digits = $derived(Math.max(0, Math.min(3, -Math.floor(Math.log10(times.step / 1000)))))

  /** Where the selected event is. */
  const picked = $derived.by(() => {
    const { row } = app
    const { from, to } = app.cover!
    if (row < 0 || from[row] > to[row]) return null
    const wide = Math.max(3, x(to[row]) - x(from[row]))
    return { x: Math.min(x(from[row]), width - wide), width: wide, title: titleOf(app.trace!, row) }
  })

  // Drag an edge to move that edge, inside the window to move it, and anywhere else to choose a new one.
  const REACH = 8 // pixels around an edge that still grab it
  type Edge = 0 | 1
  /** What the pointer is doing, or null. */
  let doing = $state<{ is: 'choosing'; a: number; b: number } | { is: 'moving' } | { is: 'resizing' } | null>(null)
  const at = (e: PointerEvent) => Math.max(0, Math.min(1, (e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / width))
  function setEdge(edge: Edge, ms: number) {
    const [from, to] = app.range
    app.setRange(edge === 0 ? [Math.max(app.extent[0], Math.min(ms, to - MIN_SPAN)), to] : [from, Math.min(app.extent[1], Math.max(ms, from + MIN_SPAN))])
  }
  function edgeAt(px: number): Edge | null {
    const edge = Math.abs(px - left) < Math.abs(px - right) ? 0 : 1
    const off = edge === 0 ? px - left : right - px // above 0 inside the window
    return off > -REACH && off < Math.min(REACH, Math.max(2, (right - left) / 3)) ? edge : null
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || doing) return
    const from = at(e)
    const range = app.range
    const edge = edgeAt(from * width)
    if (edge !== null) {
      const off = from - share(range[edge])
      doing = { is: 'resizing' }
      drag(e, (m) => setEdge(edge, app.extent[0] + (at(m) - off) * length), stop)
    } else if (app.zoomed && from * width > left && from * width < right) {
      doing = { is: 'moving' }
      const move = (m: PointerEvent) => {
        const by = (at(m) - from) * length
        app.setRange([range[0] + by, range[1] + by])
      }
      drag(e, move, stop)
    } else {
      doing = { is: 'choosing', a: from, b: from }
      const choose = (m: PointerEvent) => (doing = { is: 'choosing', a: from, b: at(m) })
      drag(e, choose, (letGo) => {
        if (letGo && doing?.is === 'choosing') chosen(doing.a, doing.b)
        stop()
      })
    }
  }
  const stop = () => (doing = null)
  /** Shows the time between two places on the bar. */
  function chosen(...ends: [number, number]) {
    const [a, b] = ends.sort((x, y) => x - y).map((s) => app.extent[0] + s * length)
    const half = (app.range[1] - app.range[0]) / 2
    if ((b - a) / length > 4 / width) app.setRange([a, b])
    else if (app.zoomed) app.setRange([a - half, a + half]) // a click moves the window there
  }
  function nudge(e: KeyboardEvent, edge: Edge) {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (by === 0 || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    setEdge(edge, app.range[edge] + (by * length) / 100)
  }
  const clock = (ms: number) => seconds(ms - app.whole[0])
  const seconds = (ms: number) => `${(ms / 1000).toFixed(3)} s`
</script>

<div class="border-line border-b">
  <div
    class="bg-chrome relative touch-none overflow-hidden select-none {doing?.is === 'resizing' ? 'cursor-ew-resize' : doing?.is === 'moving' ? 'cursor-grabbing' : 'cursor-crosshair'}"
    style:height="{HEIGHT}px"
    bind:clientWidth={width}
    role="group"
    aria-label="Time range"
    title="Drag either edge, or drag across to choose a time range. Double-click to show all."
    onpointerdown={down}
    ondblclick={() => app.setRange(app.extent)}
  >
    {#each times.at as ms (ms)}
      <span class="border-line text-soft absolute inset-y-0 border-l pl-1 text-xs whitespace-nowrap" style:left="{x(app.whole[0] + ms)}px">{(ms / 1000).toFixed(digits)} s</span>
    {/each}
    <svg class="absolute inset-0 h-full w-full" viewBox="0 0 {SLICES} {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
      <path class="fill-plain opacity-50" d={outline} />
      {#each marks as m (m.i)}<rect class={INKS[m.level]} x={m.i} y={TOP} width="1" height={HEIGHT - TOP} />{/each}
    </svg>
    <span class="bg-page/70 absolute inset-y-0 left-0" style:width="{left}px"></span>
    <span class="bg-page/70 absolute inset-y-0 right-0" style:width="{width - right}px"></span>
    {#if app.zoomed}<span class="border-accent absolute inset-y-0 border-y-2 {doing ? '' : 'cursor-grab'}" style:left="{left}px" style:width="{right - left}px"></span>{/if}
    {#if picked}
      <span class="border-ink bg-ink/20 pointer-events-none absolute bottom-0 border-x" style:top="{TOP}px" style:left="{picked.x}px" style:width="{picked.width}px"></span>
      <span
        class="bg-ink text-page pointer-events-none absolute top-0 max-w-64 truncate rounded-xs px-1.5 text-xs leading-5"
        style:left={picked.x < width / 2 ? `${picked.x}px` : 'auto'}
        style:right={picked.x < width / 2 ? 'auto' : `${width - picked.x - picked.width}px`}>{picked.title}</span
      >
    {/if}
    {#if doing?.is === 'choosing'}<span class="bg-accent/25 absolute inset-y-0" style:left="{Math.min(doing.a, doing.b) * width}px" style:width="{Math.abs(doing.b - doing.a) * width}px"></span>{/if}
    {#each [left, right] as px, i (i)}
      {const edge = $derived(i as Edge)}
      <span
        class="group absolute inset-y-0 w-4 -translate-x-1/2 {doing ? '' : 'cursor-ew-resize'}"
        style:left="{px}px"
        role="slider"
        tabindex="0"
        aria-label={edge === 0 ? 'Start of the time range' : 'End of the time range'}
        aria-valuemin={0}
        aria-valuemax={Math.round(length)}
        aria-valuenow={Math.round(app.range[edge] - app.extent[0])}
        aria-valuetext={clock(app.range[edge])}
        onkeydown={(e) => nudge(e, edge)}
      >
        <span class="bg-accent absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2"></span>
        <span class="bg-accent absolute top-1/2 h-9 w-2.5 -translate-y-1/2 rounded-sm group-hover:h-11 {px < 5 ? 'left-1/2' : px > width - 5 ? 'right-1/2' : 'left-1/2 -translate-x-1/2'}">
          <span class="border-on-accent absolute inset-x-[3px] inset-y-2.5 border-x"></span>
        </span>
      </span>
    {/each}
  </div>
  <div class="border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-1">
    <div class="flex items-center gap-1">
      <button class="btn" aria-label="Zoom in" title="Zoom in (W or +)" onclick={() => app.zoom(0.5)}><Icon name="zoomIn" /></button>
      <button class="btn" aria-label="Zoom out" title="Zoom out (S or -)" disabled={!app.zoomed} onclick={() => app.zoom(2)}><Icon name="zoomOut" /></button>
      <button class="btn" disabled={app.selected < 0} title="Fit the selected event (Z)" aria-keyshortcuts="z" onclick={() => app.zoomToSelected()}><Icon name="fit" />Zoom to event</button>
      <button class="btn" disabled={!app.zoomed} title="Show all time (0)" aria-keyshortcuts="0" onclick={() => app.setRange(app.extent)}><Icon name="time" />Show all time</button>
    </div>
    <span class="text-soft">{app.zoomed ? `${clock(app.range[0])} to ${clock(app.range[1])} (${seconds(app.range[1] - app.range[0])} of ${seconds(length)})` : seconds(length)}</span>
    <ul class="text-soft ml-auto flex flex-wrap gap-x-3" aria-label="Colours">
      {#each [...TONES.map(([tone, label]) => [TONE[tone], label]), [FILL.warn, 'Warnings'], [FILL.bad, 'Failures']] as [fill, label] (label)}
        <li class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-xs {fill}" aria-hidden="true"></span>{label}</li>
      {/each}
    </ul>
  </div>
</div>
