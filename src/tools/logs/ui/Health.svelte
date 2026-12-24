<!-- Memory, requestors and threads of each node, from the status that Pega logs every few minutes. -->
<script lang="ts">
  import type { NodeHealth } from '../core/health.ts'
  import { quote, setField } from '../core/query.ts'
  import { bytes, clock, count, day, roundUp, short, tickLabel, timeTicks, when } from './format.ts'
  import { logs } from './state.svelte.ts'

  let nodes = $state.raw<NodeHealth[] | null>(null)
  $effect(() => {
    logs.client?.ask('health').then((n) => (nodes = n))
  })

  const HEIGHT = 56
  let width = $state(280)
  /** The moment pointed at, the same in every chart. */
  let over = $state<number | null>(null)
  const [from, to] = $derived(logs.window)
  const x = (ms: number) => ((ms - from) / (to - from)) * width
  const METRICS = [
    { label: 'Memory used', of: (n: NodeHealth) => n.used, show: bytes },
    { label: 'Requestors', of: (n: NodeHealth) => n.requestors, show: short },
    { label: 'Threads', of: (n: NodeHealth) => n.threads, show: short },
  ]
  /** One scale for all nodes, so that they can be compared. Memory goes up to all there is. */
  const tops = $derived(METRICS.map((m, i) => (i === 0 ? (nodes ?? []).reduce((a, n) => n.total.reduce((b, v) => Math.max(b, v), a), 1) : roundUp((nodes ?? []).reduce((a, n) => m.of(n).reduce((b, v) => Math.max(b, v), a), 1)))))
  const ticks = $derived(timeTicks(from, to, width / 90))
  const GAP = 20 * 60_000 // Longer than this without a status is a gap in the line.

  function line(n: NodeHealth, values: number[], top: number): string {
    let pen = 'M'
    let last = -Infinity
    return n.time.map((t, i) => {
      if (t < from || t > to || Number.isNaN(values[i])) return ''
      if (t - last > GAP) pen = 'M'
      last = t
      const p = `${pen}${x(t).toFixed(1)} ${(HEIGHT - (values[i] / top) * HEIGHT).toFixed(1)}`
      pen = 'L'
      return p
    }).join('') // prettier-ignore
  }
  /** The status nearest to a time, or -1. */
  function near(n: NodeHealth, ms: number): number {
    let best = -1
    n.time.forEach((t, i) => {
      if (Math.abs(t - ms) < Math.abs((n.time[best] ?? Infinity) - ms)) best = i
    })
    return best >= 0 && Math.abs(n.time[best] - ms) < GAP ? best : -1
  }
  const show = (n: NodeHealth, at: number) => logs.drill(`node=${quote(n.node)}`, [at - 5 * 60_000, at + 5 * 60_000])
  const inWindow = (list: number[]) => list.filter((t) => t >= from && t <= to)
</script>

<div class="min-h-0 flex-1 overflow-auto px-4 py-3">
  {#if nodes}
    <p class="text-soft">{nodes.some((n) => n.time.length) ? 'Select a point in a chart to see what its node logged around that time.' : 'These logs have no status lines, so there is nothing to draw. Pega writes them with the AgentConfiguration logger.'}</p>
    <ul class="text-soft mt-1 flex gap-4 text-xs">
      <li class="flex items-center gap-1.5"><span class="bg-diff h-3 w-0.5" aria-hidden="true"></span>Started</li>
      <li class="flex items-center gap-1.5"><span class="bg-level-error h-3 w-0.5" aria-hidden="true"></span>Shut down</li>
    </ul>
    {#each nodes as n (n.node)}
      <section class="border-line mt-4 rounded border p-3" aria-label={n.node}>
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 class="font-semibold">{n.node}</h2>
          <span class="text-soft">{when(n.from, 1000)} to {when(n.to, 1000)}</span>
          <span>{count(n.entries, 'entry', 'entries')}</span>
          <button class="hover:underline {n.errors ? 'text-bad' : 'text-soft'}" onclick={() => logs.drill(setField(`node=${quote(n.node)}`, 'level', ['ERROR']))}>{count(n.errors, 'error', 'errors')}</button>
          {#each n.starts as t (t)}<button class="text-diff hover:underline" onclick={() => show(n, t)}>Started {when(t, 1000)}</button>{/each}
          {#each n.stops as t (t)}<button class="text-bad hover:underline" onclick={() => show(n, t)}>Shut down {when(t, 1000)}</button>{/each}
        </div>
        {#if n.time.length}
          <div class="mt-2 grid gap-x-6 gap-y-3 lg:grid-cols-3">
            {#each METRICS as m, i (m.label)}
              {const values = $derived(m.of(n))}
              {const at = $derived(over === null ? n.time.length - 1 : near(n, over))}
              <div>
                <p class="flex justify-between"><span class="text-soft">{m.label}</span><span>{#if at >= 0}{m.show(values[at])}{#if i === 0}<span class="text-soft">{` of ${bytes(n.total[at])}`}</span>{/if}<span class="text-soft">, {clock(n.time[at], 60_000)}</span>{:else}<span class="text-soft">no status</span>{/if}</span></p>
                <div
                  class="relative mt-1 cursor-pointer"
                  bind:clientWidth={width}
                  role="presentation"
                  onpointermove={(e) => (over = from + ((e.clientX - e.currentTarget.getBoundingClientRect().left) / width) * (to - from))}
                  onpointerleave={() => (over = null)}
                  onclick={() => over !== null && show(n, over)}
                >
                  <svg class="block w-full overflow-visible" height={HEIGHT + 16} aria-hidden="true">
                    <path class="stroke-line" d="M0 .5H{width}M0 {HEIGHT + 0.5}H{width}" />
                    {#each inWindow(n.starts) as t (t)}<path class="stroke-diff" stroke-width="2" d="M{x(t)} 0V{HEIGHT}" />{/each}
                    {#each inWindow(n.stops) as t (t)}<path class="stroke-level-error" stroke-width="2" d="M{x(t)} 0V{HEIGHT}" />{/each}
                    <path class="stroke-series-1" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d={line(n, values, tops[i])} />
                    {#if over !== null && at >= 0}
                      <path class="stroke-soft" d="M{x(n.time[at])} 0V{HEIGHT}" />
                      <circle class="fill-series-1 stroke-page" stroke-width="2" r="5" cx={x(n.time[at])} cy={HEIGHT - (values[at] / tops[i]) * HEIGHT} />
                    {/if}
                    {#each ticks.at as t (t)}<text class="text-soft" fill="currentColor" font-size="10" x={x(t)} y={HEIGHT + 13} text-anchor="middle">{tickLabel(t, ticks.step)}</text>{/each}
                  </svg>
                  <span class="text-soft pointer-events-none absolute top-0.5 right-0 text-[10px] leading-3">{i === 0 ? bytes(tops[i]) : short(tops[i])}</span>
                </div>
              </div>
            {/each}
          </div>
          <details class="mt-2">
            <summary class="text-accent text-xs">Show as a table</summary>
            <div class="mt-1 max-h-60 overflow-auto">
              <table>
                <thead class="text-soft bg-page sticky top-0"><tr><th class="pr-6 text-left font-normal">Time</th><th class="px-4 text-right font-normal">Memory used</th><th class="px-4 text-right font-normal">Of</th><th class="px-4 text-right font-normal">Requestors</th><th class="px-4 text-right font-normal">Threads</th></tr></thead>
                <tbody>
                  {#each n.time as t, i (i)}<tr><td class="pr-6">{day(t)} {clock(t, 1000)}</td><td class="px-4 text-right">{bytes(n.used[i])}</td><td class="px-4 text-right">{bytes(n.total[i])}</td><td class="px-4 text-right">{n.requestors[i]}</td><td class="px-4 text-right">{n.threads[i]}</td></tr>{/each}
                </tbody>
              </table>
            </div>
          </details>
        {/if}
      </section>
    {/each}
  {/if}
</div>
