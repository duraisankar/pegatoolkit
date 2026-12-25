<script lang="ts">
  import { drag } from '#shared/ui/drag.ts'
  import { ticks } from '../../core/timeline.ts'
  import { app } from '../state.svelte.ts'

  let { width }: { width: number } = $props()
  const origin = $derived(app.whole[0])
  const range = $derived(app.range)
  const marks = $derived(ticks(range, origin, width / 110))
  const digits = $derived(Math.max(0, Math.min(3, -Math.floor(Math.log10(marks.step / 1000)))))
  const x = (ms: number) => ((ms - range[0]) / (range[1] - range[0])) * width

  let chosen = $state<{ a: number; b: number } | null>(null)
  const at = (e: PointerEvent) => Math.max(0, Math.min(width, e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left))

  function down(e: PointerEvent) {
    const a = at(e)
    drag(e, (m) => (chosen = { a, b: at(m) }), choose)
  }
  function choose(letGo: boolean) {
    if (letGo && chosen && Math.abs(chosen.b - chosen.a) > 4) {
      const ms = (px: number) => range[0] + (px / width) * (range[1] - range[0])
      app.setRange([ms(Math.min(chosen.a, chosen.b)), ms(Math.max(chosen.a, chosen.b))])
    }
    chosen = null
  }
</script>

<!-- Pointer shortcut only: the buttons above and the zoom keys do the same. -->
<div
  class="absolute inset-0 cursor-crosshair touch-none overflow-hidden select-none"
  role="presentation"
  title="Drag to zoom into a time range"
  onpointerdown={down}
  ondblclick={() => app.setRange(app.extent)}
>
  {#each marks.at as ms (ms)}
    <span class="border-line absolute inset-y-0 flex items-center border-l pl-1 whitespace-nowrap" style:left="{x(origin + ms)}px">{(ms / 1000).toFixed(digits)} s</span>
  {/each}
  {#if chosen}
    <span class="bg-accent/25 absolute inset-y-0" style:left="{Math.min(chosen.a, chosen.b)}px" style:width="{Math.abs(chosen.b - chosen.a)}px"></span>
  {/if}
</div>
