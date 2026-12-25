<!-- Entries over time, stacked by level. Drag across it to choose a time, or press a level to search for it. -->
<script lang="ts">
  import { drag } from '#shared/ui/drag.ts'
  import { KINDS } from '../core/fields.ts'
  import { BARS, duration, FILLS, KIND_LABELS, roundUp, short, tickLabel, timeTicks, when } from './format.ts'
  import { logs } from './state.svelte.ts'
  import TimeMenu from './TimeMenu.svelte'
  import ZoneMenu from './ZoneMenu.svelte'

  const HEIGHT = 72
  const LEFT = 48 // room for the numbers
  let width = $state(800)
  const plot = $derived(Math.max(1, width - LEFT - 8))

  const h = $derived(logs.result?.histogram ?? { from: 0, step: 1, counts: new Uint32Array(KINDS.length) })
  const bars = $derived(h.counts.length / KINDS.length)
  const [from, to] = $derived([h.from, h.from + bars * h.step])
  const totals = $derived(Array.from({ length: bars }, (_, i) => KINDS.reduce((n, _, k) => n + h.counts[i * KINDS.length + k], 0)))
  const top = $derived(roundUp(totals.reduce((a, b) => Math.max(a, b), 0)))
  const sums = $derived(KINDS.map((_, k) => totals.reduce((n, _, i) => n + h.counts[i * KINDS.length + k], 0)))
  const x = (ms: number) => ((ms - from) / (to - from)) * plot
  const ticks = $derived(timeTicks(from, to, plot / 90))

  /** One path for each level, so that hundreds of bars are four elements. Errors stand on the baseline, where they are easiest to compare. */
  const paths = $derived.by(() => {
    const out = KINDS.map(() => '')
    const slot = plot / bars
    const wide = Math.max(0.5, Math.min(24, slot - (slot > 4 ? 2 : slot > 2 ? 1 : 0)))
    for (let i = 0; i < bars; i++) {
      let y = HEIGHT
      for (let k = 0; k < KINDS.length; k++) {
        const n = h.counts[i * KINDS.length + k]
        if (n === 0) continue
        const tall = Math.max(1, (n / top) * HEIGHT) // one error among thousands still shows
        y -= tall
        out[k] += `M${(i * slot).toFixed(2)} ${y.toFixed(2)}h${wide.toFixed(2)}v${tall.toFixed(2)}h-${wide.toFixed(2)}z`
      }
    }
    return out
  })

  let chosen = $state<{ a: number; b: number } | null>(null)
  let over = $state(-1)
  const at = (e: PointerEvent) => Math.max(0, Math.min(1, (e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / plot))
  function down(e: PointerEvent) {
    const a = at(e)
    drag(e, (m) => (chosen = { a, b: at(m) }), choose)
  }
  const hover = (e: PointerEvent) => (over = Math.min(bars - 1, Math.floor(at(e) * bars)))
  function choose(letGo: boolean) {
    const [a, b] = chosen ? [Math.min(chosen.a, chosen.b), Math.max(chosen.a, chosen.b)] : [0, 0]
    chosen = null
    if (!letGo || (b - a) * plot < 4) return
    // Whole bars, so what is chosen is what was seen.
    logs.setRange([from + Math.floor(a * bars) * h.step, from + Math.ceil(b * bars) * h.step - 1])
  }
  const tipped = $derived(over >= 0 && over < bars ? over : -1)
</script>

<section class="border-line border-b px-3 pt-2 pb-1" aria-label="Entries over time">
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
    <TimeMenu />
    <ZoneMenu />
    <span class="text-soft text-xs">{duration(logs.window[1] - logs.window[0])}, {duration(h.step)} for each bar</span>
    <ul class="ml-auto flex flex-wrap gap-x-1 text-xs" aria-label="Filter by level">
      {#each KINDS as kind, k (kind)}
        {const none = $derived(logs.levelsOf(kind).length === 0)}
        {const on = $derived(logs.isKindPicked(kind))}
        <li>
          <button
            class="enabled:hover:border-soft flex h-6 items-center gap-1.5 rounded border px-1.5 disabled:cursor-default {on ? 'bg-pick border-accent' : 'border-transparent'}"
            disabled={none}
            aria-pressed={on}
            title={none ? 'None in this log' : on ? 'Remove from the search' : 'Add to the search'}
            onclick={() => logs.toggleKind(kind)}
          >
            <span class="size-2.5 rounded-xs {BARS[kind]}" aria-hidden="true"></span>{KIND_LABELS[kind]} <span class="text-soft">{short(sums[k])}</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
  <div class="relative mt-1" bind:clientWidth={width}>
    <svg class="block w-full" height={HEIGHT + 18} aria-hidden="true">
      <g class="text-soft" fill="currentColor" font-size="11">
        <text x={LEFT - 6} y="9" text-anchor="end">{short(top)}</text>
        <text x={LEFT - 6} y={HEIGHT} text-anchor="end">0</text>
        {#each ticks.at as t (t)}<text x={LEFT + x(t)} y={HEIGHT + 14} text-anchor="middle">{tickLabel(t, ticks.step)}</text>{/each}
      </g>
      <g transform="translate({LEFT} 0)">
        <path class="stroke-line" d="M0 .5H{plot}M0 {HEIGHT + 0.5}H{plot}" />
        {#each KINDS as kind, k (kind)}<path class={FILLS[kind]} d={paths[k]} />{/each}
      </g>
    </svg>
    <!-- For the pointer. The same times can be chosen in the menu. -->
    <div
      class="absolute top-0 cursor-crosshair touch-none select-none"
      style:left="{LEFT}px"
      style:width="{plot}px"
      style:height="{HEIGHT}px"
      role="presentation"
      onpointerdown={down}
      onpointermove={hover}
      onpointerleave={() => (over = -1)}
      ondblclick={() => logs.setRange(null)}
    >
      {#if chosen}<span class="bg-accent/25 absolute inset-y-0" style:left="{Math.min(chosen.a, chosen.b) * plot}px" style:width="{Math.abs(chosen.b - chosen.a) * plot}px"></span>
      {:else if tipped >= 0}<span class="bg-ink/10 absolute inset-y-0" style:left="{(tipped * plot) / bars}px" style:width="{plot / bars}px"></span>{/if}
    </div>
    {#if tipped >= 0}
      {const px = $derived(LEFT + ((tipped + 0.5) * plot) / bars)}
      <div class="bg-page border-line pointer-events-none absolute z-20 rounded border px-2 py-1 text-xs whitespace-nowrap shadow-lg" style:top="{HEIGHT + 20}px" style:left={px < width / 2 ? `${px}px` : 'auto'} style:right={px < width / 2 ? 'auto' : `${width - px}px`}>
        <p class="font-semibold">{when(from + tipped * h.step, h.step)}</p>
        {#each KINDS as kind, k (kind)}
          {const n = $derived(h.counts[tipped * KINDS.length + k])}
          {#if n}<p class="flex items-center gap-1.5"><span class="size-2 rounded-xs {BARS[kind]}"></span>{KIND_LABELS[kind]}<span class="ml-auto pl-4">{n.toLocaleString('en')}</span></p>{/if}
        {/each}
        {#if totals[tipped] === 0}<p class="text-soft">No entries</p>{/if}
      </div>
    {/if}
  </div>
</section>
