<script lang="ts">
  import { tick } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import { ONLY_TEXT, pastedText } from '#shared/core/pasting.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import Input from './Input.svelte'
  import Output from './Output.svelte'
  import Start from './Start.svelte'
  import { app, EDITABLE, type Mode, PASTED } from './state.svelte.ts'

  let shell: Shell
  let input: Input | undefined = $state()
  let chooser: HTMLButtonElement | undefined = $state()
  const opening = $derived.by(() => {
    const loading = app.opening.now
    const title = app.layout.mode === 'encode' ? 'Encoding' : 'Decoding'
    return loading && { label: `${title} ${loading.names[0]}`, title, loading, cancel }
  })

  async function cancel() {
    app.clear()
    await tick()
    if (app.open) input?.focus()
    else chooser?.focus()
  }
  async function write() {
    app.start()
    await tick()
    input?.focus()
  }
  async function close() {
    app.close()
    await tick()
    chooser?.focus()
  }
  /** Text can be pasted anywhere, and takes the place of the last. The field takes its own, but for so much that it would get slow. */
  function onpaste(e: ClipboardEvent) {
    const text = pastedText(e.clipboardData)
    const field = e.target instanceof HTMLTextAreaElement && !e.target.readOnly ? e.target : null
    const all = !field || field.selectionEnd - field.selectionStart === field.value.length
    if (text === null) app.fail(ONLY_TEXT, 'open')
    else if (text && (field ? all && text.length > EDITABLE : app.open || text.trim())) app.paste(text)
    else return
    e.preventDefault()
  }
</script>

{#snippet tab(mode: Mode, name: string)}
  <button class="view-tab h-6" type="button" aria-pressed={app.layout.mode === mode} onclick={() => app.turn(mode)}>{name}</button>
{/snippet}

<svelte:window {onpaste} />

<Shell bind:this={shell} tool="base64" file={app.open ? (app.name ?? 'Text') : null} unsaved={false} accept="" multiple={false} drop={app.open && app.layout.mode === 'decode' ? 'Drop one file with Base64' : 'Drop one file'} open={([file]) => app.load(file)} {opening}>
  {#if app.open}
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="bg-chrome border-line flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1.5">
        <h1 class="font-semibold">Base64 converter</h1>
        <span class="bg-line mx-1 h-5 w-px" aria-hidden="true"></span>
        <div class="bg-line/50 flex rounded p-0.5" role="group" aria-label="What to do">
          {@render tab('encode', 'Encode')}
          {@render tab('decode', 'Decode')}
        </div>
        <button class="btn" type="button" title="Open a file from your computer. It is not sent anywhere." onclick={() => shell.pick()}><Icon name="open" />{app.layout.mode === 'encode' ? 'Open any file' : 'Open a file with Base64'}</button>
        <button class="btn" type="button" disabled={app.empty} title="Take away the text or file" onclick={cancel}><Icon name="trash" />Clear</button>
        <button class="btn-close ml-auto" type="button" title="Close, and go back to the start page" onclick={close}><Icon name="close" />Close</button>
      </header>
      <main class="grid min-h-0 flex-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
        <Input bind:this={input} pasted={PASTED} />
        <Output goTo={(problem) => input?.goTo(problem)} />
      </main>
    </div>
  {:else}
    <Start pick={() => shell.pick()} {write} sample={() => app.trySample()} error={app.error} bind:chooser />
  {/if}
</Shell>
