<!-- The lines below an entry. In a stack trace, frames of Java and Pega's engine are folded, so the rules stand out. -->
<script lang="ts">
  import { readFrame } from '../core/meaning.ts'
  import Marks from './Marks.svelte'

  let { text }: { text: string } = $props()
  const LIMIT = 3000

  type Part = { lines: string[]; at: number; fold: boolean }
  const isFrame = (l: string) => /^\s+at /.test(l)
  const isRule = (l: string) => l.includes('com.pegarules.generated.')
  const parts = $derived.by(() => {
    const out: Part[] = []
    let inside = false // below the first frame of an exception, which says where it was thrown
    text.split('\n').forEach((l, i) => {
      const fold = isFrame(l) && !isRule(l) && inside
      inside = isFrame(l)
      const last = out[out.length - 1]
      if (last?.fold === fold) last.lines.push(l)
      else out.push({ lines: [l], at: i, fold })
    })
    // Folding one or two lines saves nothing.
    return out.map((p) => (p.lines.length < 3 ? { ...p, fold: false } : p))
  })
  const folded = $derived(parts.some((p) => p.fold))
  let all = $state(false)
  let opened = $state<Record<number, boolean>>({})
  let limit = $state(LIMIT)
  const total = $derived(parts.reduce((n, p) => n + p.lines.length, 0))
</script>

{#if folded}
  <button class="text-accent mb-1 text-xs hover:underline" aria-pressed={all} onclick={() => ((all = !all), (opened = {}))}>{all ? 'Fold engine frames' : 'Show all frames'}</button>
{/if}
<div class="font-mono text-xs leading-5">
  {#each parts as p (p.at)}
    {#if p.at < limit}
      {#if p.fold && !all && !opened[p.at]}
        <button class="text-soft hover:text-ink hover:bg-hover block w-full pl-8 text-left" onclick={() => (opened[p.at] = true)}>… {p.lines.length} engine frames</button>
      {:else}
        {#each p.lines.slice(0, limit - p.at) as l, i (i)}
          {const rule = $derived(isRule(l) ? readFrame(l) : null)}
          <div class="pl-8 -indent-8 wrap-anywhere whitespace-pre-wrap {rule ? 'bg-pick/50' : /^Caused by|^\S/.test(l) ? 'text-bad' : 'text-soft'}">{#if rule}<span class="text-ink font-semibold">    {rule.type} {rule.name}{rule.step ? `, step ${rule.step}` : ''}</span>  {/if}<span class={rule ? 'text-soft' : ''}><Marks text={l.replace(/^\t/, '    ')} /></span></div>
        {/each}
      {/if}
    {/if}
  {/each}
</div>
{#if total > limit}<button class="btn mt-2" onclick={() => (limit += LIMIT * 5)}>Show more ({(total - limit).toLocaleString('en')} lines left)</button>{/if}
