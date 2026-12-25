<!-- Saves what a tool lists as a file, or copies it as text, and shows how that goes. -->
<script lang="ts">
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'

  interface Way {
    name: string
    hint: string
  }
  interface Props {
    label: string
    /** What would be exported. */
    what: string
    /** Whether there is nothing to export. */
    empty: boolean
    disabled?: boolean
    /** These say themselves what went wrong. `copy` answers whether it worked. */
    file: Way & { save: () => Promise<void> }
    texts: (Way & { copy: () => Promise<boolean> })[]
  }
  let { label, what, empty, disabled = false, file, texts }: Props = $props()
  /** What the export is doing, or has just done. */
  let now = $state<'' | 'Saving' | 'Copying' | 'Copied'>('')
  const busy = $derived(now === 'Saving' || now === 'Copying')

  async function save() {
    now = 'Saving'
    try {
      await file.save()
    } finally {
      now = ''
    }
  }
  async function copy(text: (typeof texts)[number]) {
    now = 'Copying'
    try {
      now = (await text.copy()) ? 'Copied' : ''
    } catch (e) {
      now = ''
      throw e
    }
    if (now) setTimeout(() => now === 'Copied' && (now = ''), 1500)
  }
</script>

{#snippet item({ name, hint }: Way, run: () => void)}
  <button class="enabled:hover:bg-hover px-3 py-1.5 text-left disabled:cursor-default disabled:opacity-60" type="button" disabled={empty || busy} onclick={run}><span class="font-semibold">{name}</span><br /><span class="text-soft">{hint}</span></button>
{/snippet}

<Menu {label} {disabled}>
  {#snippet button()}<Icon name={now === 'Copied' ? 'check' : 'save'} />{now || 'Export'}{/snippet}
  {#snippet children(close)}
    <div class="flex w-80 flex-col py-1">
      <p class="text-soft px-3 py-1">{what}</p>
      {@render item(file, () => (close(), void save()))}
      {#each texts as text (text.name)}{@render item(text, () => (close(), void copy(text)))}{/each}
    </div>
  {/snippet}
</Menu>
<p class="sr-only" role="status">{now}</p>
