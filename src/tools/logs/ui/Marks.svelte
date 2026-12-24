<!-- Text with what the query looks for marked. -->
<script lang="ts">
  import { highlights } from '../core/query.ts'
  import { logs } from './state.svelte.ts'

  let { text }: { text: string } = $props()
  const LIMIT = 500

  const parts = $derived.by(() => {
    const wanted = highlights(logs.query).filter((h) => h.text)
    if (wanted.length === 0) return [text]
    const source = wanted.map((h) => (h.regex ? `(?:${h.text})` : h.text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))).join('|')
    const out: string[] = []
    let from = 0
    for (const m of text.matchAll(new RegExp(source, 'gi'))) {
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
