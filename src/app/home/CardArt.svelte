<script lang="ts" module>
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

<!-- What fills a tool's card on the home page, behind the text: its colour, and in the corner a window with its word and what the tool shows. -->
<script lang="ts">
  import type { Tool } from '../tool.ts'

  let { tool }: { tool: Tool } = $props()
  const id = $derived(`glow-${tool.id}`)
</script>

<div class="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
  <div class="absolute inset-0 bg-current opacity-8"></div>
  <!-- The circle runs over the edge of the card. -->
  <svg class="absolute right-0 bottom-0 w-26 overflow-visible" viewBox="0 0 170 160" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <linearGradient {id} x1="0.3" y1="0" x2="0.7" y2="1">
        <stop offset="0" stop-color="var(--color-page)" stop-opacity="0" />
        <stop offset="0.6" stop-color="var(--color-page)" stop-opacity="0.9" />
        <stop offset="1" stop-color="currentColor" stop-opacity="0.35" />
      </linearGradient>
    </defs>
    <circle cx="112" cy="70" r="80" fill="url(#{id})" />
    <g transform="translate(6 26)">
      <rect class={STROKES.shape} x="10" y="6" width="112" height="98" rx="5" />
      <path class={STROKES.line} d="M10 25h112" />
      <path class={STROKES.bar} d="M20 15.5v.01" />
      <path class={STROKES.faint} d="M30 15.5v.01" />
      <!-- The word of the side bar icon, enlarged. -->
      <path class="fill-none stroke-current stroke-[1.5]" transform="translate(19.75 4.75) scale(2.5)" d={tool.word} />
      {#each tool.card.picture as [stroke, d] (d)}<path class={STROKES[stroke]} {d} />{/each}
    </g>
  </svg>
</div>
