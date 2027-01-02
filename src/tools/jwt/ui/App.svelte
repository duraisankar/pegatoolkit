<script lang="ts">
  import { tick } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import { ONLY_TEXT, pastedText } from '#shared/core/pasting.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import NotStored from '#shared/ui/NotStored.svelte'
  import Section from './Section.svelte'
  import Signature from './Signature.svelte'
  import Start from './Start.svelte'
  import { app } from './state.svelte.ts'
  import Summary from './Summary.svelte'
  import TokenField from './TokenField.svelte'

  let chooser: HTMLButtonElement | undefined = $state()
  let field: TokenField | undefined = $state()

  $effect(() => {
    if (!app.open) return
    app.now = Date.now()
    const timer = setInterval(() => (app.now = Date.now()), 1000)
    return () => clearInterval(timer)
  })

  async function write() {
    app.open = true
    await tick()
    field?.focus()
  }
  function clear() {
    app.put('')
    field?.focus()
  }
  async function close() {
    app.close()
    await tick()
    chooser?.focus()
  }
  function view(to: typeof app.layout.view) {
    app.layout.view = to
    app.settings.saveLayout()
  }
  /** A token can be pasted anywhere, and takes the place of the last. Fields take their own text. */
  function onpaste(e: ClipboardEvent) {
    const text = pastedText(e.clipboardData)
    if (text === null) app.fail(ONLY_TEXT, 'open')
    else if (text.trim() && !(e.target as Element).closest?.('input, textarea')) {
      app.put(text)
      app.open = true
    } else return
    e.preventDefault()
  }
</script>

<svelte:window {onpaste} />

<Shell tool="jwt" file={app.open ? 'Token' : null} unsaved={false} accept=".jwt,.txt,.json" multiple={false} drop="Drop one file that has a token" open={([file]) => app.load(file)} opening={null}>
  {#if app.open}
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="bg-chrome border-line flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1.5">
        <h1 class="font-semibold">JWT decoder</h1>
        <span class="bg-line mx-1 h-5 w-px" aria-hidden="true"></span>
        <button class="btn" type="button" disabled={!app.text} title="Empty the field for the token" onclick={clear}><Icon name="trash" />Clear</button>
        <div class="bg-line/50 flex rounded p-0.5" role="group" aria-label="How the token is shown">
          <button class="view-tab h-6" type="button" aria-pressed={app.layout.view === 'table'} onclick={() => view('table')}><Icon name="table" />Explained</button>
          <button class="view-tab h-6" type="button" aria-pressed={app.layout.view === 'json'} onclick={() => view('json')}><Icon name="syntax" />JSON</button>
        </div>
        <button class="btn-close ml-auto" type="button" title="Close, and go back to the start page" onclick={close}><Icon name="close" />Close</button>
      </header>
      <main class="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[2fr_3fr] lg:overflow-hidden">
        <div class="lg:border-line flex flex-col gap-5 p-4 lg:overflow-y-auto lg:border-r">
          <section aria-labelledby="token-title">
            <div class="flex min-h-7 items-center gap-2">
              <h2 id="token-title" class="font-semibold"><label for="token">Token</label></h2>
              {#if app.found.tokens.length > 1}
                <select class="field ml-auto max-w-60" aria-label="Which token is shown" bind:value={app.at}>
                  {#each app.found.tokens as t, i (i)}<option value={i}>{i + 1} of {app.found.tokens.length}{t.name && `: ${t.name}`}</option>{/each}
                </select>
              {/if}
            </div>
            <TokenField bind:this={field} />
            {#each app.found.notes as note (note)}<p class="text-soft mt-1">{note}</p>{/each}
          </section>
          <Signature />
          <p class="text-soft mt-auto"><NotStored />. A token can be a password: whoever has it may be able to use it until it expires.</p>
        </div>
        <div class="flex flex-col gap-4 p-4 lg:overflow-y-auto">
          {#if app.token}
            <Summary />
            {#if app.token.problems.length}
              <ul class="text-warn bg-warn-row space-y-1 rounded-md px-3 py-2">{#each app.token.problems as problem (problem)}<li>{problem}</li>{/each}</ul>
            {/if}
            {#if app.token.payload}<Section part="payload" section={app.token.payload} />{/if}
            <Section part="header" section={app.token.header} />
          {:else if app.found.why}<p class="text-warn bg-warn-row rounded-md px-3 py-2" role="status">{app.found.why}</p>
          {:else}<p class="text-soft">What is in the token is shown here.</p>{/if}
        </div>
      </main>
    </div>
  {:else}
    <Start pick={write} sample={() => app.trySample()} error={app.error} bind:chooser />
  {/if}
</Shell>
