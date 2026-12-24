<!-- The time that is shown: presets counted from the end of the log, exact times, and steps. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { when } from './format.ts'
  import { logs } from './state.svelte.ts'

  const PRESETS: [string, number][] = [['Last 15 minutes of the log', 15], ['Last hour', 60], ['Last 4 hours', 240], ['Last 12 hours', 720], ['Last day', 1440], ['Last 7 days', 10080]] // prettier-ignore
  const extent = $derived(logs.info!.extent)
  const length = $derived(extent[1] - extent[0])

  /** For a date field, which has no zone, like the log. */
  const field = (ms: number) => new Date(ms).toISOString().slice(0, 23)
  let from = $state('')
  let to = $state('')
  const ms = (text: string) => Date.parse(`${text}Z`)
  const valid = $derived(ms(from) <= ms(to))
  function apply(e: Event, close: () => void) {
    e.preventDefault()
    close()
    logs.setRange([ms(from), ms(to)])
  }
  $effect(() => {
    ;[from, to] = [field(logs.window[0]), field(logs.window[1])]
  })
</script>

<div class="flex items-center gap-1">
  <Menu label="Choose a time">
    {#snippet button()}<Icon name="time" />{logs.range ? `${when(logs.window[0], 1000)} to ${when(logs.window[1], 1000)}` : `All time: ${when(extent[0], 1000)} to ${when(extent[1], 1000)}`}<Icon name="chevron" class="size-3" />{/snippet}
    {#snippet children(close)}
      <div class="flex w-72 flex-col py-1">
        <button class="hover:bg-hover px-3 py-1 text-left" onclick={() => (close(), logs.setRange(null))}>All time</button>
        {#each PRESETS.filter(([, minutes]) => minutes * 60_000 < length) as [label, minutes] (label)}
          <button class="hover:bg-hover px-3 py-1 text-left" onclick={() => (close(), logs.setRange([extent[1] - minutes * 60_000, extent[1]]))}>{label}</button>
        {/each}
        <form class="border-line mt-1 flex flex-col gap-2 border-t p-3" onsubmit={(e) => apply(e, close)}>
          <label class="flex items-center justify-between gap-2">From<input class="field" type="datetime-local" step="0.001" required bind:value={from} /></label>
          <label class="flex items-center justify-between gap-2">To<input class="field" type="datetime-local" step="0.001" required bind:value={to} /></label>
          <p class="text-soft text-xs">Times are as the log has them.</p>
          <button class="btn justify-center" disabled={!valid}>Show this time</button>
        </form>
      </div>
    {/snippet}
  </Menu>
  {#if logs.range}
    <button class="btn" aria-label="Earlier" title="Earlier" onclick={() => logs.shift(-0.5)}><Icon name="prev" /></button>
    <button class="btn" aria-label="Later" title="Later" onclick={() => logs.shift(0.5)}><Icon name="next" /></button>
    <button class="btn" aria-label="Show more time" title="Show more time" onclick={() => logs.shift(0, 3)}><Icon name="zoomOut" /></button>
    <button class="btn" title="Show all time" onclick={() => logs.setRange(null)}>All time</button>
  {/if}
</div>
