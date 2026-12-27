<!-- What timechart makes: columns stacked over time for counts, lines for other numbers. -->
<script lang="ts">
  import { behindRow } from '../core/behind.ts'
  import { KINDS, kindOf } from '../core/fields.ts'
  import type { Table } from '../core/pipe.ts'
  import { duration, roundUp, short, tickLabel, timeTicks, when } from './format.ts'
  import { logs } from './state.svelte.ts'

  let { table, stacked }: { table: Table; stacked: boolean } = $props()
  const HEIGHT = 220
  const LEFT = 56
  let width = $state(800)
  let over = $state(-1)
  const plot = $derived(Math.max(1, width - LEFT - 12))

  // Written out, since the styles are made from the names found in the source.
  const SERIES = ['fill-series-1 stroke-series-1 bg-series-1', 'fill-series-2 stroke-series-2 bg-series-2', 'fill-series-3 stroke-series-3 bg-series-3', 'fill-series-4 stroke-series-4 bg-series-4', 'fill-series-5 stroke-series-5 bg-series-5', 'fill-series-6 stroke-series-6 bg-series-6', 'fill-series-7 stroke-series-7 bg-series-7'] // prettier-ignore
  const LEVELS = { error: 'fill-level-error stroke-level-error bg-level-error', warn: 'fill-level-warn stroke-level-warn bg-level-warn', info: 'fill-level-info stroke-level-info bg-level-info', debug: 'fill-level-debug stroke-level-debug bg-level-debug' }
  const OTHER = 'fill-level-debug stroke-level-debug bg-level-debug'
  const names = $derived(table.columns.slice(1).map((c) => c.name))
  const levels = $derived(names.length > 0 && names.every((n) => /^(FATAL|ERROR|WARN|INFO|DEBUG|TRACE)$/.test(n)) && new Set(names.map(kindOf)).size === names.length)
  const series = $derived(
    names
      .map((name, i) => ({ name, at: i + 1, colour: levels ? LEVELS[kindOf(name)] : name === 'OTHER' ? OTHER : (SERIES[i] ?? OTHER) }))
      .sort((a, b) => (levels ? KINDS.indexOf(kindOf(a.name)) - KINDS.indexOf(kindOf(b.name)) : 0)),
  )

  const value = (r: Table['rows'][number], at: number) => (typeof r[at] === 'number' ? r[at] : 0)
  const span = $derived(table.span!)
  const from = $derived((table.rows[0]?.[0] as number) ?? 0)
  const to = $derived(from + table.rows.length * span)
  const top = $derived(roundUp(table.rows.reduce((n, r) => Math.max(n, stacked ? series.reduce((s, x) => s + value(r, x.at), 0) : Math.max(...series.map((x) => value(r, x.at)))), 0)))
  const slot = $derived(plot / Math.max(1, table.rows.length))
  const y = (v: number) => HEIGHT - (v / top) * HEIGHT
  const ticks = $derived(timeTicks(from, to, plot / 100))

  const paths = $derived.by(() => {
    if (!stacked) {
      return series.map((s) => {
        let pen = 'M' // lifted where there is no value
        return table.rows.map((r, i) => {
          if (typeof r[s.at] !== 'number') return ((pen = 'M'), '')
          const p = `${pen}${((i + 0.5) * slot).toFixed(1)} ${y(r[s.at] as number).toFixed(1)}`
          pen = 'L'
          return p + (table.rows[i + 1]?.[s.at] === null && table.rows[i - 1]?.[s.at] === null ? 'h.1' : '')
        }).join('') // prettier-ignore
      })
    }
    const out = series.map(() => '')
    const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0
    const wide = Math.min(24, slot - gap)
    table.rows.forEach((r, i) => {
      let base = HEIGHT
      series.forEach((s, k) => {
        const v = value(r, s.at)
        if (v <= 0) return
        const tall = (v / top) * HEIGHT
        // A gap between parts of a stack, where there is room for one.
        out[k] += `M${(i * slot + (slot - wide) / 2).toFixed(1)} ${(base - tall).toFixed(1)}h${wide.toFixed(1)}v${Math.max(0.5, tall - (tall > 4 && k > 0 ? 1.5 : 0)).toFixed(1)}h-${wide.toFixed(1)}z`
        base -= tall
      })
    })
    return out
  })
  function open() {
    const behind = table.rows[over] && behindRow(logs.query, table, table.rows[over], logs.range)
    if (behind) logs.drill(behind.query, behind.range)
  }
  const swatch = (colour: string) => colour.split(' ')[2]
</script>

<div class="px-4 pt-3">
  {#if series.length > 1}
    <ul class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {#each series as s (s.at)}<li class="flex min-w-0 items-center gap-1.5"><span class="size-2.5 shrink-0 rounded-xs {swatch(s.colour)}" aria-hidden="true"></span><span class="max-w-80 truncate" title={s.name}>{s.name}</span></li>{/each}
    </ul>
  {:else if series[0]}<p class="mb-2 font-semibold">{series[0].name}</p>{/if}
  <div class="relative" bind:clientWidth={width}>
    <svg class="block w-full" height={HEIGHT + 24} aria-hidden="true">
      <g transform="translate({LEFT} 4)">
        {#each [0, 0.5, 1] as part (part)}
          <path class="stroke-line" d="M0 {Math.round(HEIGHT * part) + 0.5}H{plot}" />
          <text class="text-soft" fill="currentColor" font-size="11" x="-6" y={HEIGHT * part + 4} text-anchor="end">{short(top * (1 - part))}</text>
        {/each}
        {#each ticks.at as t (t)}<text class="text-soft" fill="currentColor" font-size="11" x={((t - from) / (to - from)) * plot} y={HEIGHT + 16} text-anchor="middle">{tickLabel(t, ticks.step)}</text>{/each}
        {#each series as s, k (s.at)}
          <path class={s.colour.split(' ')[stacked ? 0 : 1]} d={paths[k]} fill={stacked ? undefined : 'none'} stroke-width={stacked ? undefined : 2} stroke-linejoin="round" stroke-linecap="round" />
        {/each}
      </g>
    </svg>
    <div
      class="absolute top-1 cursor-pointer"
      style:left="{LEFT}px"
      style:width="{plot}px"
      style:height="{HEIGHT}px"
      role="presentation"
      title="Show the entries of this time"
      onpointermove={(e) => (over = Math.min(table.rows.length - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / slot)))}
      onpointerleave={() => (over = -1)}
      onclick={open}
    >
      {#if over >= 0}<span class="bg-ink/10 absolute inset-y-0" style:left="{over * slot}px" style:width="{slot}px"></span>{/if}
    </div>
    {#if over >= 0 && table.rows[over]}
      {const px = $derived(LEFT + (over + 0.5) * slot)}
      <div class="bg-page border-line pointer-events-none absolute top-2 z-20 max-w-96 rounded border px-2 py-1 text-xs shadow-lg" style:left={px < width / 2 ? `${px + 12}px` : 'auto'} style:right={px < width / 2 ? 'auto' : `${width - px + 12}px`}>
        <p class="font-semibold whitespace-nowrap">{when(table.rows[over][0] as number, span)}, {duration(span)}</p>
        {#each series as s (s.at)}
          <p class="flex items-center gap-1.5"><span class="size-2 shrink-0 rounded-xs {swatch(s.colour)}"></span><span class="truncate">{s.name}</span><span class="ml-auto pl-4">{table.rows[over][s.at] === null ? 'none' : short(table.rows[over][s.at] as number)}</span></p>
        {/each}
      </div>
    {/if}
  </div>
</div>
