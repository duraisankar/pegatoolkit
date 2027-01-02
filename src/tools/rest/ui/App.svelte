<script lang="ts">
  import { untrack } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import { drag } from '#shared/ui/drag.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import Confirm from './Confirm.svelte'
  import CurlDialog from './CurlDialog.svelte'
  import Editor from './Editor.svelte'
  import Environments from './Environments.svelte'
  import { isSendKey, sends } from './keys.ts'
  import Response from './Response.svelte'
  import Start from './Start.svelte'
  import { app } from './state.svelte.ts'
  import Tree from './Tree.svelte'

  let shell: Shell
  let confirm: Confirm | undefined = $state()
  let curl: CurlDialog
  let environments: Environments | undefined = $state()
  app.start()

  const empty = $derived(!app.collections.length && !app.environments.length && !app.history.length)
  const globals = $derived(app.environments.filter((e) => e.doc._postman_variable_scope === 'globals'))

  // Saves what is shown when anything in it changes. Going somewhere else is no change.
  let before: unknown
  $effect(() => {
    const { shown } = app
    if (shown?.is === 'node') {
      // A folder can be large, and what is in it is shown by itself.
      for (const [name, value] of Object.entries(shown.node)) if (name !== 'item') $state.snapshot(value)
      if (before === shown) untrack(() => app.edited(shown.of, shown.node))
    }
    before = shown
  })

  const clamp = (w: number) => Math.max(220, Math.min(innerWidth - 560, w))
  function pull(e: PointerEvent) {
    const from = app.layout.tree - e.clientX
    drag(e, (m) => (app.layout.tree = clamp(from + m.clientX)), () => app.settings.saveLayout()) // prettier-ignore
  }
  function resize(e: KeyboardEvent) {
    const by = e.key === 'ArrowRight' ? 24 : e.key === 'ArrowLeft' ? -24 : 0
    if (!by) return
    e.preventDefault()
    app.layout.tree = clamp(app.layout.tree + by)
    app.settings.saveLayout()
  }
  function onkeydown(e: KeyboardEvent) {
    if (!isSendKey(e) || document.querySelector('dialog[open]')) return
    e.preventDefault()
    if (sends(e)) app.send()
  }
</script>

<!-- What was just typed is stored when the page is left, too. -->
<svelte:window {onkeydown} />
<svelte:document onvisibilitychange={() => document.hidden && app.save()} />

<Shell bind:this={shell} tool="rest" file={null} unsaved={app.unsaved} accept=".json,.zip" drop="Drop Postman collections and environments" open={(files) => app.load(files)} opening={null} apart={{ some: !empty || app.keepSecrets, erase: app.erase }}>
  {#if !app.ready}
    <main class="flex-1"></main>
  {:else if app.blank}
    <Start pick={() => shell.pick()} sample={app.trySample} create={app.newRequest} error={app.error || app.unstored} />
  {:else}
    <aside class="bg-chrome shrink-0" style:width="{app.layout.tree}px" aria-label="Collections and history"><Tree pick={() => shell.pick()} curl={() => curl.show()} confirm={confirm!} /></aside>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="hover:bg-accent focus-visible:bg-accent bg-line w-1 shrink-0 cursor-col-resize touch-none" role="separator" aria-orientation="vertical" aria-label="Width of the collections" aria-valuenow={app.layout.tree} tabindex="0" onpointerdown={pull} onkeydown={resize}></div>
    <main class="flex min-w-0 flex-1 flex-col">
      <header class="bg-chrome border-line flex items-center justify-end gap-2 border-b px-4 py-1.5">
        <h1 class="sr-only">REST client</h1>
        <label class="text-soft" for="environment">Environment</label>
        <select id="environment" class="field max-w-64" value={app.environment} onchange={(e) => app.choose(e.currentTarget.value)}>
          <option value="">None</option>
          {#each app.environments.filter((e) => !globals.includes(e)) as e (e.id)}<option value={e.id}>{e.doc.name || '(no name)'}</option>{/each}
        </select>
        <button class="btn" type="button" aria-haspopup="dialog" onclick={() => environments?.show()}><Icon name="edit" />Edit environments</button>
      </header>
      {#if app.unstored}<p class="text-warn bg-warn-row border-line border-b px-4 py-1" role="status">{app.unstored}</p>{/if}
      {#if app.notes.length}
        <div class="text-warn bg-warn-row border-line flex items-start gap-3 border-b px-4 py-1" role="status">
          <ul class="min-w-0 flex-1">{#each app.notes as note (note)}<li class="wrap-anywhere">{note}</li>{/each}</ul>
          <button class="btn text-ink" type="button" onclick={() => (app.notes = [])}>Dismiss</button>
        </div>
      {/if}
      {#if app.shown}
        <Editor />
        {#if app.shown.node.request}<Response />{/if}
      {:else}
        <p class="text-soft m-auto p-8 text-center">Choose a request at the left, or press New to make one.</p>
      {/if}
    </main>
  {/if}
</Shell>
<Confirm bind:this={confirm} />
<CurlDialog bind:this={curl!} />
{#if confirm}<Environments bind:this={environments} {confirm} />{/if}
