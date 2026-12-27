<script lang="ts">
  import ColumnList from '#shared/ui/ColumnList.svelte'
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import DisplayMenu from '#shared/ui/DisplayMenu.svelte'
  import ExportMenu from '#shared/ui/ExportMenu.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { bytes, COLUMNS } from './columns.ts'
  import { copyForAi, copyListed, saveForAi } from './files.ts'
  import GoToLine from './GoToLine.svelte'
  import SearchBar from './SearchBar.svelte'
  import { app, VIEWS } from './state.svelte.ts'
  import { compare } from './views/compare.svelte.ts'

  let { close, pick }: { close: () => void; pick: (forCompare: boolean) => void } = $props()
  const t = $derived(app.trace!)
  let goTo: Menu | undefined = $state()
  let confirmClose: ConfirmClose | undefined = $state()
  const comparing = $derived(app.view === 'compare')
  const nested = $derived(app.view === 'tree' || app.view === 'waterfall')

  /** What an export would hold. */
  const listed = $derived.by(() => {
    if (app.match) {
      const found = app.match.reduce((n, is) => n + is, 0)
      return `The ${found.toLocaleString()} ${found === 1 ? 'event' : 'events'} found${nested ? ', and what contains them' : ''}`
    }
    if (app.inTime) return 'The events in the chosen time'
    return app.scope ? 'The event in focus and its contents' : 'All events'
  })

  function onkeydown(e: KeyboardEvent) {
    if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as HTMLElement).closest('input, textarea, select, dialog, [popover]')) {
      e.preventDefault()
      goTo?.show()
    }
  }
</script>

<svelte:window {onkeydown} />

<ConfirmClose bind:this={confirmClose} names={compare.right ? [t.fileName, compare.right.fileName] : [t.fileName]} {close} />

<!-- Two halves that share a row, or fill one each when there is no room. The first takes nearly all the space left over.
     A long file name must not push the buttons to a next row. So the halves wrap by their smallest width, and the name can break anywhere, which makes its own next to nothing. -->
<header class="bg-chrome border-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
  <div class="flex min-w-min grow-999 basis-0 items-center gap-x-3 gap-y-2 max-md:flex-wrap">
    <div class="mr-auto flex items-center gap-3">
      <div>
        <h1 class="line-clamp-1 font-semibold break-all" title={t.fileName}>{t.fileName}</h1>
        <p class="text-soft mt-0.5 text-xs whitespace-nowrap">{t.count.toLocaleString()} events, {bytes(t.store.size)}</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <!-- Named apart from the Compare view, which is listed while two traces are open. -->
        <button class="btn" type="button" title="Compare with another trace" onclick={() => pick(true)}><Icon name="compare" />{compare.left ? 'Compare another' : 'Compare'}</button>
        <button class="btn-close" type="button" title={compare.right ? 'Close both files' : 'Close this file'} onclick={() => confirmClose?.show()}><Icon name="close" />Close</button>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <div class="bg-line/60 flex h-7 rounded-md p-0.5" role="group" aria-label="View">
        {#each VIEWS as [id, label], i (id)}
          {#if id !== 'overview'}<button class="view-tab" aria-pressed={app.view === id} title="{label} ({i + 1})" aria-keyshortcuts={String(i + 1)} onclick={() => app.setView(id)}><Icon name={id} />{label}</button>{/if}
        {/each}
        {#if compare.left}
          <button class="view-tab" aria-pressed={comparing} onclick={() => app.setView('compare')}><Icon name="compare" />Compare</button>
        {/if}
      </div>
      {#if !comparing}
        <button class="btn ml-2" aria-label="Expand all" title="Expand all" disabled={!nested && !app.grouped} onclick={() => app.expandAll(true)}><Icon name="expand" /></button>
        <button class="btn" aria-label="Collapse all" title="Collapse all" disabled={!nested && !app.grouped} onclick={() => app.expandAll(false)}><Icon name="collapse" /></button>
      {/if}
    </div>
  </div>

  <div class="flex grow flex-wrap items-center gap-x-3 gap-y-2">
    {#if !comparing}
      <Menu bind:this={goTo} label="Go to line (G)">
        {#snippet button()}<Icon name="line" />Line{/snippet}
        {#snippet children(close)}<GoToLine {close} />{/snippet}
      </Menu>
    {/if}

    <div class="ml-auto flex items-center gap-1">
      {#if !comparing}<button class="btn" disabled={!app.listing} aria-pressed={app.listing && app.layout.showFilters} title="Show or hide the filters (L)" aria-keyshortcuts="l" onclick={() => app.toggleFilters()}><Icon name="filter" />Filters</button>{/if}
      {#if !comparing}<button class="btn" disabled={!app.listing} aria-pressed={app.listing && app.problems} title="Show only warnings, failures and exceptions" onclick={() => app.toggleProblems()}><Icon name="problem" />Problems</button>{/if}
      <button class="btn" aria-pressed={app.view === 'overview'} title="Overview ({VIEWS.length})" aria-keyshortcuts={String(VIEWS.length)} onclick={() => app.toggleOverview()}><Icon name="overview" />Overview</button>
      {#if !comparing}
        <ExportMenu
          label="Export the events listed"
          what={listed}
          empty={!app.listed.includes(1)}
          disabled={!app.listing || app.searching !== null}
          file={{ name: 'Text file (TXT)', hint: 'All data, for AI: shorter than XML (TOON)', save: () => saveForAi(t) }}
          texts={[
            { name: 'Copy for AI', hint: 'The same text, to paste', copy: () => copyForAi(t) },
            { name: 'Copy XML', hint: 'All data, as in the file', copy: () => copyListed(t) },
          ]}
        />
      {/if}
      <DisplayMenu settings={app.settings} saves="the columns with their order and widths, the colours, and whether requests are grouped">
        <label class="border-line flex items-center gap-2 border-b px-3 py-2" title="In the table and the tree. When off, rows have the colours of Pega's own Tracer: grey for activities, orange for flows, decisions and declarative rules, light blue for the database.">
          <input type="checkbox" bind:checked={app.display.types} />
          <Icon name="colour" />Colour rows by type
        </label>
        {#if t.hasDxApi}
          <label class="border-line flex items-center gap-2 border-b px-3 py-2" title="In the table and the tree. The calls of a Constellation page run side by side, and so are mixed in the file.">
            <input type="checkbox" checked={app.display.requests} onchange={(e) => app.groupByRequest(e.currentTarget.checked)} />
            <Icon name="tree" />Group by request
          </label>
        {/if}
        {#if app.view === 'tree' || app.view === 'table'}
          <ColumnList all={COLUMNS} choices={app.display.columns} without={t.hasDxApi ? [] : COLUMNS.filter((c) => c.dxOnly).map((c) => c.id)} />
        {/if}
      </DisplayMenu>
    </div>
  </div>
</header>

{#if !comparing}<SearchBar />{/if}
