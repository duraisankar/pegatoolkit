<script lang="ts">
  import { flushSync, tick } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import ErrorBar from '#shared/ui/ErrorBar.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import Start from './Start.svelte'
  import { app } from './state.svelte.ts'

  let shell: Shell
  let chooser: HTMLButtonElement | undefined = $state()
  let confirmClose: ConfirmClose | undefined = $state()
  const opening = $derived(
    app.loading && {
      label: `Opening ${app.loading.name}`,
      title: 'Opening file',
      names: [app.loading.name],
      at: 0,
      loading: app.loading,
      unit: 'lines',
      cancel,
    },
  )

  function cancel() {
    app.cancelLoad()
    chooser?.focus() // on the start page; the button pressed is gone
  }
  async function close() {
    flushSync()
    app.close()
    await tick()
    chooser?.focus()
  }
</script>

<Shell bind:this={shell} tool="sample" file={app.open?.name ?? null} accept=".txt,.log" multiple={false} drop="Drop one file" open={([file]) => app.load(file)} {opening}>
  {#if app.open}
    <div class="flex min-w-0 flex-1 flex-col">
      <ConfirmClose bind:this={confirmClose} names={[app.open.name]} {close} />
      <header class="bg-chrome border-line flex items-center gap-1 border-b px-3 py-2">
        <h1 class="truncate font-semibold" title={app.open.name}>{app.open.name}</h1>
        <button class="text-soft hover:text-ink hover:bg-pick grid size-6 shrink-0 place-items-center rounded" type="button" aria-label="Close this file" title="Close this file" onclick={() => confirmClose?.show()}><Icon name="close" /></button>
      </header>
      <ErrorBar bind:message={app.error} />
      <main class="min-h-0 flex-1 overflow-y-auto p-4">
        <p>{app.open.summary.lines.toLocaleString('en')} {app.open.summary.lines === 1 ? 'line' : 'lines'}</p>
      </main>
    </div>
  {:else}
    <Start pick={() => shell.pick()} error={app.error} bind:chooser />
  {/if}
</Shell>
