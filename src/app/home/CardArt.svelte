<script lang="ts" module>
  /** Lines that repeat behind the picture: the size of one tile, and what is drawn in it. */
  const PATTERNS = {
    cubes: [42, 72, 'M0 12L21 0l21 12M0 0v36l21 12 21-12V0M0 12l21 12 21-12M21 24v48M0 72V60l21-12 21 12v12'],
    arches: [40, 56, 'M0 28v-8L20 0l20 20v8M0 28l20 20 20-20M20 48v8M0 30l20-20 20 20M0 38v-8M40 38v-8M0 38l20 20 20-20M0-18L20 2l20-20'],
    diamonds: [40, 40, 'M0 20L20 0l20 20-20 20z'],
  } as const
  export type PatternName = keyof typeof PATTERNS

  /** How a path of the picture is drawn. The colour is the tool's, except for the problem that it finds. */
  const STROKES = {
    bar: 'fill-none stroke-current stroke-6',
    faint: 'fill-none stroke-current stroke-6 opacity-35',
    problem: 'fill-none stroke-level-error stroke-6',
    line: 'fill-none stroke-current stroke-2',
    shape: 'fill-page stroke-current stroke-2',
  }
  export type Stroke = keyof typeof STROKES
</script>

<!-- The top of a tool's card on the home page: a window with what the tool shows, on a pattern. -->
<script lang="ts">
  import type { Tool } from '../tool.ts'

  let { tool }: { tool: Tool } = $props()
  const id = $derived(`pattern-${tool.id}`)
  const [width, height, tile] = $derived(PATTERNS[tool.card.pattern])
</script>

<div class="{tool.tint} relative grid h-48 place-items-center overflow-hidden rounded-t-[11px]" aria-hidden="true">
  <svg class="absolute inset-0 size-full">
    <defs><pattern {id} {width} {height} patternUnits="userSpaceOnUse"><path d={tile} fill="none" stroke="currentColor" /></pattern></defs>
    <rect class="opacity-10" width="100%" height="100%" fill="currentColor" />
    <rect class="opacity-20" width="100%" height="100%" fill="url(#{id})" />
  </svg>
  <svg class="relative h-36" viewBox="0 0 150 116" stroke-linecap="round" stroke-linejoin="round">
    <rect class={STROKES.shape} x="10" y="6" width="112" height="98" rx="5" />
    <path class={STROKES.line} d="M10 25h112" />
    <path class={STROKES.bar} d="M20 15.5v.01" />
    <path class={STROKES.faint} d="M30 15.5v.01" />
    {#each tool.card.picture as [stroke, d] (d)}<path class={STROKES[stroke]} {d} />{/each}
  </svg>
</div>
