<!-- Saves what a tool lists as a file, or copies it as text, and shows that it is busy. -->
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
    /** These say themselves how it went. */
    file: Way & { save: () => Promise<void> }
    texts: (Way & { copy: () => Promise<unknown> })[]
  }
  let { label, what, empty, disabled = false, file, texts }: Props = $props()
  /** What the export is doing. */
  let now = $state<'' | 'Saving' | 'Copying'>('')

  async function run(what: 'Saving' | 'Copying', job: () => Promise<unknown>) {
    now = what
    try {
      await job()
    } finally {
      now = ''
    }
  }
</script>

{#snippet item({ name, hint }: Way, pick: () => void)}
  <button class="enabled:hover:bg-hover px-3 py-1.5 text-left disabled:cursor-default disabled:opacity-60" type="button" disabled={empty || now !== ''} onclick={pick}><span class="font-semibold">{name}</span><br /><span class="text-soft">{hint}</span></button>
{/snippet}

<Menu {label} {disabled}>
  {#snippet button()}<Icon name="save" />{now || 'Export'}{/snippet}
  {#snippet children(close)}
    <div class="flex w-80 flex-col py-1">
      <p class="text-soft px-3 py-1">{what}</p>
      {@render item(file, () => (close(), void run('Saving', file.save)))}
      {#each texts as text (text.name)}{@render item(text, () => (close(), void run('Copying', text.copy)))}{/each}
    </div>
  {/snippet}
</Menu>
<p class="sr-only" role="status">{now}</p>
