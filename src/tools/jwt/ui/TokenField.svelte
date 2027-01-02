<!-- The field for the token, with its parts in the colours of their sections. A field can't colour its text, so that is see-through and drawn again above it. Both are as high as the text and the box around them scrolls, so they always break at the same places. -->
<script lang="ts">
  import { marksOf } from '../core/marks.ts'
  import { app } from './state.svelte.ts'
  import { COLOURS } from './colours.ts'

  let field: HTMLTextAreaElement
  export const focus = () => field.focus()
  const marks = $derived(marksOf(app.text, app.found.tokens[app.at]))
</script>

<div class="border-line bg-page has-focus-visible:outline-accent mt-1 h-56 resize-y overflow-auto rounded border has-focus-visible:outline-2 has-focus-visible:-outline-offset-2">
  <div class="grid min-h-full font-mono text-xs leading-5 *:col-start-1 *:row-start-1 *:min-w-0 *:px-2 *:py-1 *:break-all *:whitespace-pre-wrap">
    <textarea
      bind:this={field}
      id="token"
      class="caret-ink placeholder:text-soft selection:bg-accent/25 block w-full resize-none overflow-hidden bg-transparent text-transparent outline-none [field-sizing:content] selection:text-transparent"
      spellcheck="false"
      autocomplete="off"
      autocapitalize="off"
      placeholder="Paste a token, or a text that has one"
      value={app.text}
      oninput={(e) => app.put(e.currentTarget.value)}
    ></textarea>
    <!-- Clicks go through it to the field. -->
    <div class="text-soft pointer-events-none" aria-hidden="true">{#each marks as m, i (i)}{#if m.part}<span class={COLOURS[m.part]} data-part={m.part}>{m.text}</span>{:else}{m.text}{/if}{/each}</div>
  </div>
</div>
