<script lang="ts">
  import { ticks } from '../../core/timeline.ts'
  import { app } from '../state.svelte.ts'

  let { width }: { width: number } = $props()
  const origin = $derived(app.whole[0])
  const range = $derived(app.range)
  const marks = $derived(ticks(range, origin, width / 110))
  const digits = $derived(Math.max(0, Math.min(3, -Math.floor(Math.log10(marks.step / 1000)))))
  const x = (ms: number) => ((ms - range[0]) / (range[1] - range[0])) * width

  let drag = $state<{ a: number; b: number } | null>(null)
  const at = (e: PointerEvent) => Math.max(0, Math.min(width, e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left))

  function down(e: PointerEvent) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag = { a: at(e), b: at(e) }
  }
  function up() {
    if (drag && Math.abs(drag.b - drag.a) > 4) {
      const ms = (px: number) => range[0] + (px / width) * (range[1] - range[0])
      app.setRange([ms(Math.min(drag.a, drag.b)), ms(Math.max(drag.a, drag.b))])
    }
    drag = null
  }
</script>

<!-- Pointer shortcut only: the buttons above and the zoom keys do the same. -->
<div
  class="absolute inset-0 cursor-crosshair touch-none overflow-hidden select-none"
  role="presentation"
  title="Drag to zoom into a time range"
  onpointerdown={down}
  onpointermove={(e) => drag && (drag.b = at(e))}
  onpointerup={up}
  onpointercancel={() => (drag = null)}
  ondblclick={() => app.setRange(app.extent)}
>
  {#each marks.at as ms (ms)}
    <span class="border-line absolute inset-y-0 flex items-center border-l pl-1 whitespace-nowrap" style:left="{x(origin + ms)}px">{(ms / 1000).toFixed(digits)} s</span>
  {/each}
  {#if drag}
    <span class="bg-accent/25 absolute inset-y-0" style:left="{Math.min(drag.a, drag.b)}px" style:width="{Math.abs(drag.b - drag.a)}px"></span>
  {/if}
</div>
