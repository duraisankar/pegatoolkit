<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { finder } from './finder.svelte.ts'
  import { app } from './state.svelte.ts'

  let { pick, sample, format, clear, close }: { pick: () => void; sample: () => void; format: () => void; clear: () => void; close: () => void } = $props()
  const count = $derived(finder.found?.lines.length ?? 0)
  const mac = navigator.platform.startsWith('Mac')

  let field: HTMLInputElement
  export function focusFind() {
    field.focus()
    field.select()
  }
</script>

{#snippet item(icon: IconName, name: string, run: () => void, off: boolean)}
  <button class="enabled:hover:bg-hover flex items-center gap-2 px-3 py-1.5 text-left disabled:cursor-default disabled:opacity-60" type="button" disabled={off} onclick={run}><Icon name={icon} />{name}</button>
{/snippet}

<header class="bg-chrome border-line flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1.5">
  <h1 class="sr-only">JSON formatter</h1>
  <button class="btn" type="button" title="Open a file from your computer. It is not sent anywhere." onclick={pick}><Icon name="open" />Open .json file</button>
  <button class="btn" type="button" disabled={!app.empty} title={app.empty ? 'Fill the editor with made-up JSON, to see how this works' : 'Clear the editor first. The sample would take the place of your JSON.'} onclick={sample}><Icon name="syntax" />Try with sample JSON</button>
  <span class="bg-line mx-1 h-5 w-px" aria-hidden="true"></span>
  <button class="btn" type="button" aria-keyshortcuts={mac ? 'Meta+S' : 'Control+S'} disabled={!app.laid || app.text === null || app.neat} title={app.problem ? 'Correct the mistake first' : 'Lay out the text'} onclick={format}><Icon name="play" />Format <kbd class="text-soft font-sans text-xs">{mac ? '⌘S' : 'Ctrl+S'}</kbd></button>
  <CopyButton of={[app.text, app.laid, app.indent]} disabled={app.empty} title="Copy all of it" copy={() => app.copy()}>Copy</CopyButton>
  <button class="btn" type="button" disabled={app.empty && app.text === ''} title="Empty the editor" onclick={clear}><Icon name="trash" />Clear</button>
  <Menu label="More" disabled={app.empty}>
    {#snippet button()}More<Icon name="caret" />{/snippet}
    {#snippet children(close)}
      <div class="flex w-52 flex-col py-1">
        {@render item('save', 'Save as a file', () => (close(), app.save()), false)}
        {@render item('copy', 'Copy minified', () => (close(), app.copy(true)), !app.laid)}
        {@render item('save', 'Save minified', () => (close(), app.save(true)), !app.laid)}
        <span class="bg-line my-1 h-px"></span>
        {@render item('collapse', 'Fold all', () => (close(), format(), app.fold((f) => f.all(true))), !app.laid)}
        {@render item('expand', 'Open all', () => (close(), app.fold((f) => f.all(false))), !app.folding)}
      </div>
    {/snippet}
  </Menu>
  <div class="ml-auto flex flex-wrap items-center gap-1">
    <input bind:this={field} class="field w-44" type="search" placeholder="Find" aria-label="Find in the JSON" title="Find ({mac ? '⌘F' : 'Ctrl+F'})" autocomplete="off" bind:value={finder.text} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), finder.step(e.shiftKey ? -1 : 1))} />
    {#if finder.text}
      <span class="text-soft min-w-16 text-center" role="status">{!finder.found ? (app.empty ? 'Not found' : 'Looking…') : count ? `${(finder.at + 1).toLocaleString('en')} of ${finder.found.more ? 'more than ' : ''}${count.toLocaleString('en')}` : 'Not found'}</span>
      <button class="btn px-1" type="button" aria-label="Previous match" title="Previous (Shift+Enter)" disabled={!count} onclick={() => finder.step(-1)}><Icon name="up" /></button>
      <button class="btn px-1" type="button" aria-label="Next match" title="Next (Enter)" disabled={!count} onclick={() => finder.step(1)}><Icon name="down" /></button>
    {/if}
    {#if app.layout.auto}<span class="bg-diff-row text-diff ml-1 inline-flex h-6 items-center gap-1 rounded-full px-2.5 whitespace-nowrap" title="What you paste or open is laid out at once, and what you type when you leave the editor"><Icon name="check" />Auto-formatting</span>{/if}
    <Menu label="View settings" class="btn-quiet">
      {#snippet button()}<Icon name="settings" />View settings{/snippet}
      <div class="flex w-64 flex-col gap-3 p-3">
        <label class="flex items-center gap-2"><input type="checkbox" bind:checked={app.layout.auto} onchange={() => (app.settings.saveLayout(), app.layout.auto && format())} />Format automatically</label>
        <label class="flex items-center justify-between gap-2">
          Indent
          <select class="field" value={app.layout.indent} onchange={(e) => app.indentBy(e.currentTarget.value as typeof app.layout.indent)}>
            <option value="two">2 spaces</option>
            <option value="four">4 spaces</option>
            <option value="tab">Tab</option>
          </select>
        </label>
      </div>
    </Menu>
    <button class="btn-close" type="button" title="Close, and go back to the start page" onclick={close}><Icon name="close" />Close</button>
  </div>
</header>
