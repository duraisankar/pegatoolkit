<script lang="ts">
  import { flushSync, mount, tick, unmount, untrack } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import ErrorBar from '#shared/ui/ErrorBar.svelte'
  import { dock } from './details/dock.svelte.ts'
  import Panel from './details/Panel.svelte'
  import EventMenu from './EventMenu.svelte'
  import Filters from './Filters.svelte'
  import Overview from './overview/Overview.svelte'
  import PathBar from './PathBar.svelte'
  import Shortcuts from './Shortcuts.svelte'
  import Start from './Start.svelte'
  import { app } from './state.svelte.ts'
  import Toolbar from './Toolbar.svelte'
  import Compare from './views/Compare.svelte'
  import { compare } from './views/compare.svelte.ts'
  import Grid from './views/Grid.svelte'
  import TimeBar from './views/TimeBar.svelte'

  // A comparison is about the open trace.
  $effect(() => {
    const t = app.trace
    untrack(() => {
      if (compare.left && compare.left !== t) compare.close()
    })
  })

  $effect(() => {
    const body = dock.window?.document.body
    if (!body) return
    const panel = untrack(() => mount(Panel, { target: body }))
    return () => void unmount(panel)
  })
  $effect(() => {
    if (dock.window) dock.window.document.title = `${app.trace?.fileName} | Details`
  })

  let shell: Shell
  let chooser: HTMLButtonElement | undefined = $state()
  let shortcuts: Shortcuts | undefined = $state()
  /** Two files opened together, and which of them is being read. */
  let both = $state.raw<{ names: string[]; at: number } | null>(null)
  let adding = false // the file being read goes next to the open trace
  const opening = $derived(
    app.loading && {
      label: both ? 'Opening 2 files to compare' : `Opening ${app.loading.name}`,
      title: both ? `Opening ${both.names.length} files to compare` : app.loading.downloading ? 'Downloading demo trace' : 'Opening file',
      names: both?.names ?? [app.loading.name],
      at: both?.at ?? 0,
      loading: app.loading,
      unit: 'events',
      cancel: cancelLoad,
    },
  )
  function pick(forCompare = false) {
    shell.pick(!forCompare, (files) => open(files, forCompare))
  }
  function open(files: File[], forCompare = false) {
    // A file dialog has no way to limit how many are chosen.
    if (files.length > 2) {
      app.error = `You chose ${files.length} files. Open one trace, or two to compare them.`
      return
    }
    both = null
    adding = forCompare && app.trace !== null
    if (adding) return compare.open(files[0])
    const [first, other] = files
    const names = files.map((f) => f.name)
    if (other) both = { names, at: 0 }
    app.load(first, (t) => {
      app.show(t)
      if (!other) return
      both = { names, at: 1 }
      adding = true
      compare.open(other)
    })
  }

  function demo() {
    both = null
    adding = false
    app.loadDemo((t) => app.show(t))
  }

  async function close() {
    dock.leave()
    if (adding) app.cancelLoad() // nothing is left to compare it with
    flushSync() // a separate details window must be gone before its trace is
    app.close()
    await tick()
    chooser?.focus()
  }

  function cancelLoad() {
    app.cancelLoad()
    chooser?.focus() // on the start page; the button pressed is gone
  }
</script>

<svelte:window onpagehide={dock.leave} />

<Shell bind:this={shell} tool="trace" file={app.trace?.fileName ?? null} accept=".zip,.xml" drop="Drop one file, or two to compare" {open} help={() => shortcuts?.show()} {opening}>
  {#if app.trace}
    <div class="flex min-w-0 flex-1 flex-col">
      {#key app.trace}<Toolbar {close} {pick} />{/key}
      <Shortcuts bind:this={shortcuts} />
      <EventMenu />
      <ErrorBar bind:message={app.error} />
      <div class="flex min-h-0 flex-1">
        {#if app.listing && app.layout.showFilters}{#key app.trace}<Filters />{/key}{/if}
        <main class="flex min-w-0 flex-1 {dock.place === 'right' ? '' : 'flex-col'}">
          <div class="flex min-h-0 flex-1 flex-col {dock.place === 'right' ? 'min-w-48' : 'min-w-0'}">
            {#if app.view === 'compare'}<Compare />
            {:else}
              <PathBar />
              {#if app.view === 'waterfall'}<TimeBar />{/if}
              {#key app.trace}{#if app.view === 'overview'}<Overview />{:else}<Grid />{/if}{/key}
            {/if}
          </div>
          {#if dock.open && !dock.window}<Panel />{/if}
        </main>
      </div>
    </div>
  {:else}
    <Start {pick} {demo} error={app.error} bind:chooser />
  {/if}
</Shell>
