<!-- The text of a line: names stand out, and what was found is marked. The editor needs bold letters to be as wide as others. In a monospaced font they are, but only without the font-size-adjust of the site, which scales bold by itself. -->
<script lang="ts">
  import type { Piece } from '../core/find.ts'

  let { pieces }: { pieces: Piece[] } = $props()
</script>

{#each pieces as p, i (i)}{#if p.hit}<mark class={['text-ink', p.name && 'font-semibold', p.now && 'bg-message']} data-now={p.now ? '' : undefined}>{p.text}</mark>{:else if p.name}<span class="text-ink font-semibold">{p.text}</span>{:else}{p.text}{/if}{/each}
