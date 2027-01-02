<script lang="ts">
  import { flushSync, mount, tick, unmount, untrack } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import { release } from '#shared/core/release.ts'
  import ContextMenu from '#shared/ui/ContextMenu.svelte'
  import ErrorBar from '#shared/ui/ErrorBar.svelte'
  import Notices from '#shared/ui/Notices.svelte'
  import { arraysOf, type Trace } from '../core/trace.ts'
  import { dock } from './details/dock.svelte.ts'
  import Panel from './details/Panel.svelte'
  import { actionsFor } from './event-actions.ts'
  import { eventMenu } from './event-menu.ts'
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
    const win = dock.window
    if (!win) return
    const target = win.document.body
    const parts = untrack(() => [mount(Panel, { target }), mount(Notices, { target, props: { win } })])
    return () => parts.forEach((p) => void unmount(p))
  })
  $effect(() => {
    if (dock.window) dock.window.document.title = `${app.trace?.fileName} | Details`
  })

  let shell: Shell
  let chooser: HTMLButtonElement | undefined = $state()
  let shortcuts: Shortcuts | undefined = $state()
  let beside = false // the file being read goes next to the open trace
  const opening = $derived.by(() => {
    const loading = app.opening.now
    if (!loading) return null
    const { names, downloading } = loading
    const several = names.length > 1
    return {
      label: several ? 'Opening 2 files to compare' : `Opening ${names[0]}`,
      title: several ? 'Opening 2 files to compare' : downloading ? 'Downloading sample trace' : 'Opening file',
      loading,
      unit: 'events',
      cancel: cancelLoad,
    }
  })
  // A trace that nothing shows any more gives back its memory at once. The browser alone would let several pile up.
  let held: Trace[] = []
  $effect(() => {
    const used = [app.trace, compare.left, compare.right].filter((t) => t !== null)
    for (const t of held) if (!used.includes(t)) arraysOf(t).forEach(release)
    held = used
  })

  function pick(forCompare = false) {
    shell.pick(!forCompare, (files) => open(files, forCompare))
  }
  function open(files: File[], forCompare = false) {
    // A file dialog has no way to limit how many are chosen.
    if (files.length > 2) {
      app.fail(`You chose ${files.length} files. Open one trace, or two to compare them.`, 'open')
      return
    }
    beside = forCompare && app.trace !== null
    app.open(files, (t) => {
      if (beside) return void compare.start(app.trace!, t)
      app.show(t)
      beside = true // where a second one goes
    })
  }

  function sample() {
    beside = false
    app.trySample((t) => app.show(t))
  }

  async function close() {
    dock.leave()
    if (beside) app.opening.cancel() // nothing is left to compare it with
    flushSync() // a separate details window must be gone before its trace is
    app.close()
    await tick()
    chooser?.focus()
  }

  function cancelLoad() {
    app.opening.cancel()
    chooser?.focus() // on the start page; the button pressed is gone
  }
</script>

<svelte:window onpagehide={dock.leave} />

<Shell bind:this={shell} tool="trace" file={app.trace?.fileName ?? null} accept=".zip,.xml" drop="Drop one file, or two to compare" {open} help={() => shortcuts?.show()} {opening}>
  {#if app.trace}
    <div class="flex min-w-0 flex-1 flex-col">
      {#key app.trace}<Toolbar {close} {pick} />{/key}
      <Shortcuts bind:this={shortcuts} />
      <ContextMenu menu={eventMenu} label="Event options" actions={([t, row]) => actionsFor(t, row)} />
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
    <Start {pick} {sample} error={app.error} bind:chooser />
  {/if}
</Shell>
