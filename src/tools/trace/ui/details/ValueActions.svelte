<!-- What can be done with a value in the details. -->
<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import { askedFor } from '../../core/behind.ts'
  import { copy } from '../files.ts'
  import { app } from '../state.svelte.ts'
  import { dock } from './dock.svelte.ts'
  import { wayTo } from './xml.ts'

  let { el, message }: { el: Element; message: boolean } = $props()
  const text = $derived(el.textContent ?? '')
  const asked = $derived(askedFor(wayTo(el), text))

  function filter(not: boolean) {
    app.setValue(asked!, not)
    void dock.focus() // the button goes away with its value, and the keyboard would be nowhere
  }
</script>

<dd class="absolute top-0 right-1 flex gap-1 pl-1 {message ? '' : 'bg-hover'}">
  <!-- Two traces share the compare view, which lists no events to filter. -->
  {#if app.view !== 'compare'}
    <button class="btn h-6 px-1" type="button" aria-label="Only this {el.tagName}" title={asked ? 'Show only events with this value' : 'A search can’t ask for exactly this value'} disabled={!asked} onclick={() => filter(false)}><Icon name="filter" class="size-3.5" /></button>
    <button class="btn h-6 px-1" type="button" aria-label="Exclude this {el.tagName}" title={asked ? 'Exclude events with this value' : 'A search can’t ask for exactly this value'} disabled={!asked} onclick={() => filter(true)}><Icon name="exclude" class="size-3.5" /></button>
  {/if}
  {#if text.trim()}<CopyButton of={text} class="btn h-6 px-1" size="size-3.5" aria-label="Copy the {el.tagName}" title="Copy" copy={(win) => copy(`the value of ${el.tagName}`, () => text, win)} />{/if}
</dd>
