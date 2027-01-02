<script lang="ts">
  import { flushSync, tick, untrack } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import { ONLY_TEXT, pastedText } from '#shared/core/pasting.ts'
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import NotStored from '#shared/ui/NotStored.svelte'
  import { linesOf } from '../core/text.ts'
  import Editor from './Editor.svelte'
  import { finder } from './finder.svelte.ts'
  import Lines from './Lines.svelte'
  import { app, PASTED } from './state.svelte.ts'
  import Start from './Start.svelte'
  import Toolbar from './Toolbar.svelte'
  import Wrong from './Wrong.svelte'

  let shell: Shell
  let toolbar: Toolbar | undefined = $state()
  let editor: Editor | undefined = $state()
  let confirm: ConfirmClose | undefined = $state()
  let chooser: HTMLButtonElement | undefined = $state()
  /** What is asked about. */
  let asked = $state<'Clear' | 'Close' | 'Replace'>('Close')
  /** What is opened once the user agreed to lose the text. */
  let waiting: File | undefined
  const name = $derived(app.open ? (app.name ?? PASTED) : null)
  const opening = $derived.by(() => {
    const loading = app.opening.now
    return loading && { label: `Opening ${loading.names[0]}`, title: 'Opening JSON', loading, unit: 'lines', cancel }
  })

  $effect(() => {
    const { text } = finder
    const lined = !text ? null : app.reading ? app.laid : linesOf(app.text!)
    untrack(() => finder.search(lined, text))
  })
  function cancel() {
    app.opening.cancel()
    chooser?.focus() // on the start page; the button pressed is gone
  }
  function ask(what: typeof asked) {
    flushSync(() => (asked = what))
    confirm?.show()
  }
  function open(file: File) {
    if (!app.only) return app.load(file)
    waiting = file
    ask('Replace')
  }
  function agreed() {
    if (asked === 'Replace') app.load(waiting!)
    else if (asked === 'Clear') app.clear()
    else close()
    waiting = undefined
  }
  async function clear() {
    // What is too large for the editor can't be brought back with undo.
    if (app.text === null) return ask('Clear')
    app.fold((f) => f.all(false))
    await tick()
    editor?.clear()
  }
  async function close() {
    flushSync()
    app.close()
    finder.text = ''
    await tick()
    chooser?.focus()
  }
  function onkeydown(e: KeyboardEvent) {
    if (!app.open || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || document.querySelector('dialog[open]')) return
    const key = e.key.toLowerCase()
    if (key === 's') editor?.format()
    // The browser would only find the lines that are drawn.
    else if (key === 'f') toolbar?.focusFind()
    else return
    e.preventDefault()
  }
  /** A text on the start page. The editor takes its own. */
  function onpaste(e: ClipboardEvent) {
    const text = pastedText(e.clipboardData)
    if (text === null) app.fail(ONLY_TEXT, 'open')
    else if (!app.open && text.trim()) app.paste(text)
    else return
    e.preventDefault()
  }
</script>

<svelte:window {onkeydown} {onpaste} />

<Shell bind:this={shell} tool="json" file={name} unsaved={app.open && !app.empty} accept=".json,.txt" multiple={false} drop="Drop one JSON file" open={([file]) => open(file)} {opening}>
  {#if app.open}
    <div class="flex min-w-0 flex-1 flex-col">
      <ConfirmClose
        bind:this={confirm}
        names={[name!]}
        close={agreed}
        verb={asked}
        lost={asked !== 'Close' || app.typed ? 'This site keeps no copy of it. Copy or save it first if you still need it.' : undefined}
      />
      <Toolbar bind:this={toolbar} pick={() => shell.pick()} sample={() => editor?.trySample()} format={() => editor?.format()} {clear} close={() => (app.empty ? close() : ask('Close'))} />
      {#if app.guessed}<p class="text-warn bg-warn-row border-line border-b px-3 py-1" role="status">This file is not UTF-8, as JSON should be. It is read as Windows-1252, so check letters such as é.</p>{/if}
      <main class="flex min-h-0 flex-1 flex-col">
        {#if !app.reading}<Editor bind:this={editor} />
        {:else if app.laid}<Lines laid={app.laid} />
        {:else if app.problem}<Wrong problem={app.problem} />{/if}
      </main>
      <footer class="bg-chrome border-line flex min-h-8 items-center gap-3 border-t px-3 py-1">
        {#if app.problem}
          <p class="text-bad min-w-0"><span class="font-semibold">Line {app.problem.line.toLocaleString('en')}, column {app.problem.column.toLocaleString('en')}:</span> {app.problem.why}</p>
          {#if !app.reading}<button class="btn h-6" type="button" onclick={() => editor?.goTo(app.problem!.line, app.problem!.column)}>Go to it</button>{/if}
        {:else if app.laid}
          <p class="flex items-center gap-1"><Icon name="check" class="text-diff" />Valid JSON</p>
          <p class="text-soft">{app.laid.ends.length.toLocaleString('en')} {app.laid.ends.length === 1 ? 'line' : 'lines'}{app.neat || app.reading ? '' : ' once it is formatted'}</p>
          {#if app.text === null}<p class="text-soft">Too large to edit here</p>
          {:else if app.reading}<button class="btn h-6" type="button" onclick={() => app.fold((f) => f.all(false))}>Open all to edit</button>{/if}
        {/if}
        {#if app.name}<p class="text-soft ml-auto truncate" title={app.name}>{app.name}</p>{/if}
        <p class="text-soft {app.name ? '' : 'ml-auto'}"><NotStored /></p>
      </footer>
      <!-- Said once it changes, not with every letter that is typed. -->
      <p class="sr-only" role="status">{app.problem ? 'This is not valid JSON' : app.laid ? 'Valid JSON' : ''}</p>
    </div>
  {:else}
    <Start pick={() => shell.pick()} write={app.start} sample={() => app.trySample()} error={app.error} bind:chooser />
  {/if}
</Shell>
