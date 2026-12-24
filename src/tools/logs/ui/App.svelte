<script lang="ts">
  import { flushSync, tick } from 'svelte'
  import Shell from '#app/Shell.svelte'
  import ErrorBar from '#shared/ui/ErrorBar.svelte'
  import Details from './Details.svelte'
  import Facets from './Facets.svelte'
  import Groups from './Groups.svelte'
  import Health from './Health.svelte'
  import Histogram from './Histogram.svelte'
  import LogList from './LogList.svelte'
  import QueryBar from './QueryBar.svelte'
  import ResultTable from './ResultTable.svelte'
  import Shortcuts from './Shortcuts.svelte'
  import Start from './Start.svelte'
  import { logs } from './state.svelte.ts'
  import Toolbar from './Toolbar.svelte'

  let shell: Shell
  let chooser: HTMLButtonElement | undefined = $state()
  let bar: QueryBar | undefined = $state()
  let shortcuts: Shortcuts | undefined = $state()
  const opening = $derived.by(() => {
    if (!logs.loading) return null
    const { names, downloading } = logs.loading
    const all = names.join(', ')
    return { label: `Opening ${all}`, title: downloading ? 'Downloading demo log' : names.length > 1 ? `Opening ${names.length} files` : 'Opening logs', names: [all], at: 0, loading: logs.loading, unit: 'entries', cancel }
  })

  function cancel() {
    logs.cancelLoad()
    chooser?.focus()
  }
  async function close() {
    flushSync()
    logs.close()
    await tick()
    chooser?.focus()
  }
</script>

<Shell bind:this={shell} tool="logs" file={logs.info && logs.name} accept=".zip,.log,.txt,.gz,.1,.2,.3,.4,.5" drop="Drop a zip, or log files" open={(files) => logs.open(files)} help={() => shortcuts?.show()} {opening}>
  {#if logs.info}
    {#key logs.info}
      <div class="flex min-w-0 flex-1 flex-col">
        <Toolbar {close} />
        <Shortcuts bind:this={shortcuts} search={() => bar?.focus()} />
        <ErrorBar bind:message={logs.error} />
        <QueryBar bind:this={bar} />
        <Histogram />
        <div class="flex min-h-0 flex-1">
          {#if logs.prefs.showFacets}<Facets />{/if}
          <main class="flex min-w-0 flex-1 flex-col">
            <p class="border-line border-b px-3 py-1" role="status">
              {#if logs.busy}Searching{:else if logs.result}<strong class="font-semibold">{logs.result.count.toLocaleString('en')}</strong> of {logs.info.count.toLocaleString('en')} entries{logs.range ? ' in the chosen time' : ''}{/if}
            </p>
            {#if logs.view === 'groups'}<Groups />
            {:else if logs.view === 'health'}<Health />
            {:else if logs.view === 'table' && logs.result?.table}{#key logs.result}<ResultTable table={logs.result.table} />{/key}
            {:else}<LogList />{/if}
          </main>
          {#if logs.view === 'list'}<Details />{/if}
        </div>
      </div>
    {/key}
  {:else}
    <Start pick={() => shell.pick()} demo={() => logs.openDemo()} error={logs.error} bind:chooser />
  {/if}
</Shell>
