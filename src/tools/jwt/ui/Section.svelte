<!-- The header or payload: its names and values with what they mean, or its JSON. -->
<script lang="ts">
  import { layOut } from '#shared/core/json.ts'
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import { ago, dateOf, meaningOf, timeOf } from '../core/claims.ts'
  import type { Section } from '../core/token.ts'
  import { COLOURS } from './colours.ts'
  import { app } from './state.svelte.ts'

  let { part, section }: { part: 'header' | 'payload'; section: Section } = $props()
  const title = $derived(part === 'header' ? 'Header' : 'Payload')
  const laid = $derived(section.members && layOut(section.text))
  const text = $derived(laid?.parts.map((p) => p.text).join('') ?? section.text)
  /** Lists and objects are laid out, and other values are as they are. */
  const shown = (raw: string) => layOut(/^[{[]/.test(raw) ? raw : '')?.parts.map((p) => p.text).join('') ?? raw // prettier-ignore
</script>

<section class="border-line rounded-md border" aria-labelledby="{part}-title">
  <header class="bg-chrome border-line flex min-h-9 items-center gap-2 rounded-t-md border-b px-3 py-1">
    <h2 id="{part}-title" class="font-semibold {COLOURS[part]}">{title}</h2>
    <CopyButton of={text} class="btn-quiet ml-auto" disabled={!text} title="Copy the {part} as JSON" copy={() => app.copy(`the ${part} as JSON`, text)}>Copy<span class="sr-only"> the {part}</span></CopyButton>
  </header>
  {#each section.problems as problem (problem)}<p class="text-warn bg-warn-row border-line border-b px-3 py-1.5">{problem}</p>{/each}
  {#if section.members && app.layout.view === 'table'}
    <table class="w-full table-fixed">
      <colgroup><col class="w-44" /><col /></colgroup>
      <thead class="sr-only"><tr><th>Name</th><th>Value and meaning</th></tr></thead>
      <tbody>
        {#each section.members as m, i (i)}
          {const time = $derived(part === 'payload' ? timeOf(m) : null)}
          {const meaning = $derived(meaningOf(m.name, part))}
          <tr class="border-line align-top not-last:border-b">
            <th scope="row" class="{COLOURS[part]} px-3 py-1.5 text-left font-mono text-xs leading-5 font-semibold wrap-anywhere">{m.name}</th>
            <td class="py-1.5 pr-3">
              <pre class="font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{shown(m.raw)}</pre>
              {#if time?.problem}<p class="text-warn">{time.problem}</p>
              {:else if time}<p>{dateOf(time.ms!)}, <span class="whitespace-nowrap">{ago(time.ms!, app.now)}</span> <span class="text-soft whitespace-nowrap">({dateOf(time.ms!, 'UTC')})</span></p>{/if}
              {#if meaning}<p class="text-soft">{meaning}</p>{/if}
            </td>
          </tr>
        {:else}<tr><td class="text-soft px-3 py-1.5" colspan="2">Nothing is in it.</td></tr>{/each}
      </tbody>
    </table>
  {:else if section.text}
    <pre class="px-3 py-2 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{#each laid?.parts ?? [{ kind: 'rest', text }] as p, i (i)}{#if p.kind === 'name'}<span class="font-semibold {COLOURS[part]}">{p.text}</span>{:else}{p.text}{/if}{/each}</pre>
  {/if}
</section>
