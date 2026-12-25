<!-- Text with what a pattern finds in it marked. The pattern has the flag `g`. -->
<script lang="ts">
  let { text, pattern }: { text: string; pattern: RegExp | null } = $props()
  const LIMIT = 1000

  const parts = $derived.by(() => {
    if (!pattern) return [text]
    const out: string[] = []
    let from = 0
    for (const m of text.matchAll(pattern)) {
      if (m[0] === '') continue
      out.push(text.slice(from, m.index), m[0])
      from = m.index + m[0].length
      if (out.length > LIMIT) break
    }
    out.push(text.slice(from))
    return out
  })
</script>

{#each parts as p, i}{#if i % 2}<mark>{p}</mark>{:else}{p}{/if}{/each}
