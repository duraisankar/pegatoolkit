<!-- A tool in the side bar: its card's picture from the home page, redrawn with only what can be seen at this size. -->
<script lang="ts">
  import type { Stroke } from './home/CardArt.svelte'
  import type { Tool } from './tool.ts'

  let { tool }: { tool: Tool } = $props()

  const STROKES: Record<Stroke, string> = {
    bar: 'fill-none stroke-current stroke-2',
    faint: 'fill-none stroke-current stroke-2 opacity-45',
    problem: 'fill-none stroke-level-error stroke-2',
    line: 'fill-none stroke-current stroke-[1.5]',
    shape: 'fill-page stroke-current stroke-[1.5]',
  }
</script>

<!-- Decoration only: the link it sits in carries the name. Only the colour of the tint is wanted here, as the link has its own background. -->
<svg class="{tool.tint} pointer-events-none size-7 shrink-0 bg-transparent!" viewBox="0 0 28 28" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect class={STROKES.shape} x="2.75" y="3.75" width="20" height="18.5" rx="2" />
  <path class={STROKES.line} d="M2.75 8.25h20" />
  {#each tool.icon as [stroke, d] (d)}<path class={STROKES[stroke]} {d} />{/each}
</svg>
