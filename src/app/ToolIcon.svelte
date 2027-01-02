<!-- A tool in the side bar: a word in a window, and the badge of its card's picture from the home page. -->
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
<svg class="{tool.tint} pointer-events-none h-9 w-10 shrink-0 bg-transparent!" viewBox="0 0 40 36" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect class={STROKES.shape} x="1.25" y="2.75" width="34.5" height="26" rx="2.5" />
  <path class={STROKES.line} d="M1.25 7.75h34.5" />
  <!-- Thin enough for the six letters of TRACER. -->
  <path class="fill-none stroke-current stroke-[1.25]" d={tool.word} />
  {#each tool.icon as [stroke, d] (d)}<path class={STROKES[stroke]} {d} />{/each}
</svg>
