<script lang="ts">
  import { app } from './state.svelte.ts'
  let { text }: { text: string } = $props()
  const parts = $derived.by(() => {
    const q = app.query.toLowerCase()
    if (!q) return [text]
    const low = text.toLowerCase()
    const out: string[] = []
    let from = 0
    for (let at; (at = low.indexOf(q, from)) >= 0 && out.length < 2000; from = at + q.length) {
      out.push(text.slice(from, at), text.slice(at, at + q.length))
    }
    out.push(text.slice(from))
    return out
  })
</script>

{#each parts as p, i}{#if i % 2}<mark>{p}</mark>{:else}{p}{/if}{/each}
