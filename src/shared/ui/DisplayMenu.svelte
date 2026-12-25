<!-- The button and menu with the display settings of a tool, which are kept once saved. Stands last in a toolbar. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'
  import type { Settings } from './settings.svelte.ts'

  interface Props {
    settings: Settings<object, object>
    /** Everything that is saved, also what is set elsewhere on the page. */
    saves: string
    children: Snippet
  }
  let { settings, saves, children }: Props = $props()
  let saved = $state(false)

  function save() {
    if (!settings.changed) return
    settings.save()
    saved = !settings.failed
  }
</script>

<!-- Set apart, as it holds settings and the buttons before it change what is shown. -->
<span class="bg-line mx-1 h-5 w-px" aria-hidden="true"></span>
<Menu label={settings.changed ? 'Display settings, not saved' : 'Display settings'} class="text-soft hover:text-ink hover:bg-pick inline-flex h-7 items-center gap-1 rounded px-2 whitespace-nowrap">
  {#snippet button()}
    <span class="relative"><Icon name="settings" />{#if settings.changed}<span class="bg-accent border-chrome absolute -top-1 -right-1 size-2.5 rounded-full border-2"></span>{/if}</span>Display
  {/snippet}
  <div class="flex max-h-[calc(100dvh-4rem)] flex-col">
    <div class="min-h-0 overflow-y-auto">{@render children()}</div>
    <div class="border-line flex items-center justify-between gap-3 border-t px-3 py-2">
      <p class="max-w-40 text-xs {settings.failed ? 'text-bad' : 'text-soft'}" role="status">{settings.failed ? 'Not saved: the browser’s storage is full or blocked.' : settings.changed ? 'Not saved yet' : saved ? 'Saved' : ''}</p>
      <!-- Not `disabled`, which would drop the keyboard's place in the menu right after saving. -->
      <button class="bg-accent text-on-accent h-7 rounded px-3 font-medium {settings.changed ? 'hover:opacity-90' : 'cursor-default opacity-40'}" type="button" aria-disabled={!settings.changed} title="Keep in this browser: {saves}" onclick={save}>Save</button>
    </div>
  </div>
</Menu>
