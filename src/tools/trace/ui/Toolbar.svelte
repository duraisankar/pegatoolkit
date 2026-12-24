<script lang="ts">
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import type { TextColumn } from '../core/trace.ts'
  import { bytes, COLUMNS } from './columns.ts'
  import GoToLine from './GoToLine.svelte'
  import { app, VIEWS } from './state.svelte.ts'
  import { compare } from './views/compare.svelte.ts'

  let { close, pick }: { close: () => void; pick: (forCompare: boolean) => void } = $props()
  const t = $derived(app.trace!)
  let draft = $state('')
  let input: HTMLInputElement | undefined = $state()
  let goTo: Menu | undefined = $state()
  let confirmClose: ConfirmClose | undefined = $state()
  const comparing = $derived(app.view === 'compare')
  const nested = $derived(app.view === 'tree' || app.view === 'waterfall')

  const chips = $derived(
    (Object.entries(app.filters) as [TextColumn, Set<number>][]).map(([col, ids]) => {
      const names = [...ids].map((id) => t.strings[id] || '(blank)')
      return { col, text: `${COLUMNS.find((c) => c.text === col)!.label}: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''}` }
    }),
  )
  const filtering = $derived(app.listing && app.matchCount !== null)
  const position = $derived(app.hitRows.indexOf(app.selected) + 1)

  function submit(e: Event) {
    e.preventDefault()
    if (draft === app.query && draft) app.nextHit(1)
    else app.search(draft)
  }
  function onkeydown(e: KeyboardEvent) {
    if (!input) return
    if (e.key === 'F3') {
      e.preventDefault()
      app.nextHit(e.shiftKey ? -1 : 1)
    } else if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea')) {
      e.preventDefault()
      input.focus()
      input.select()
    } else if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as HTMLElement).closest('input, textarea, select, dialog, [popover]')) {
      e.preventDefault()
      goTo?.show()
    }
  }
</script>

<svelte:window {onkeydown} />

<ConfirmClose bind:this={confirmClose} names={compare.right ? [t.fileName, compare.right.fileName] : [t.fileName]} {close} />

<!-- Two halves that share a row, or fill one each when there is no room. The first takes nearly all the space left over. -->
<header class="bg-chrome border-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
  <div class="flex min-w-0 grow-999 items-center gap-3">
    <div class="mr-auto min-w-0">
      <div class="flex items-center gap-1">
        <h1 class="max-w-96 truncate font-semibold" title={t.fileName}>{t.fileName}</h1>
        <button class="text-soft hover:text-ink hover:bg-pick -my-0.5 grid size-6 shrink-0 place-items-center rounded" type="button" aria-label="Close file" title="Close file" onclick={() => confirmClose?.show()}><Icon name="close" /></button>
        <!-- Named apart from the Compare view, which is listed while two traces are open. -->
        <button class="btn ml-1 h-6 shrink-0" type="button" title="Compare with another trace" onclick={() => pick(true)}><Icon name="compare" />{compare.left ? 'Compare another' : 'Compare'}</button>
      </div>
      <p class="text-soft text-xs">{t.count.toLocaleString()} events, {bytes(t.blob.size)}{#if app.openEnded > 0}, <button class="text-warn hover:underline" title="{app.openEnded.toLocaleString()} {app.openEnded === 1 ? 'event has' : 'events have'} no end in this file. Show them." onclick={() => ((app.list = 'unmatched'), app.setView('overview'))}>incomplete trace</button>{/if}</p>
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
        <button class="btn ml-2" aria-label="Expand all" title="Expand all" disabled={!nested} onclick={() => app.expandAll(true)}><Icon name="expand" /></button>
        <button class="btn" aria-label="Collapse all" title="Collapse all" disabled={!nested} onclick={() => app.expandAll(false)}><Icon name="collapse" /></button>
      {/if}
    </div>
  </div>

  <div class="flex grow flex-wrap items-center gap-x-3 gap-y-2">
    {#if !comparing}
      <div class="flex grow items-center gap-1">
        <form class="flex grow items-center gap-1" role="search" onsubmit={submit}>
          <span class="relative max-w-md grow"><Icon name="search" class="text-soft absolute top-1.5 left-2" />
          <input bind:this={input} bind:value={draft} class="field w-full min-w-56 pl-7" type="search" placeholder="Search all event data" aria-label="Search all event data" aria-keyshortcuts="/" oninput={() => draft === '' && app.clearSearch()} /></span>
          {#if app.query}
            <span class="text-soft min-w-20 px-1 whitespace-nowrap" role="status">
              {#if app.searching !== null}{Math.round(app.searching * 100)}%, {app.hitRows.length.toLocaleString()} found
              {:else if app.hitRows.length === 0}{app.focus < 0 ? 'Not found' : 'Not found in focus'}
              {:else}{position ? `${position.toLocaleString()} of ` : ''}{app.hitRows.length.toLocaleString()}{/if}
            </span>
            <button class="btn" type="button" aria-label="Previous match" title="Previous match (Shift+F3)" disabled={app.hitRows.length === 0} onclick={() => app.nextHit(-1)}><Icon name="up" /></button>
            <button class="btn" type="button" aria-label="Next match" title="Next match (F3)" disabled={app.hitRows.length === 0} onclick={() => app.nextHit(1)}><Icon name="down" /></button>
            {#if app.listing}<button class="btn" type="button" aria-pressed={app.hitsOnly} disabled={app.hitRows.length === 0} onclick={() => app.toggleHitsOnly()}><Icon name="filter" />Only matches</button>{/if}
          {/if}
        </form>
        <Menu bind:this={goTo} label="Go to line (G)">
          {#snippet button()}<Icon name="line" />Line{/snippet}
          {#snippet children(close)}<GoToLine {close} />{/snippet}
        </Menu>
      </div>
    {/if}

    <div class="ml-auto flex items-center gap-1">
      {#if !comparing}<button class="btn" disabled={!app.listing} aria-pressed={app.listing && app.problems} title="Show only warnings, failures and exceptions" onclick={() => app.toggleProblems()}><Icon name="problem" />Problems</button>{/if}
      <button class="btn" aria-pressed={app.view === 'overview'} title="Overview ({VIEWS.length})" aria-keyshortcuts={String(VIEWS.length)} onclick={() => app.toggleOverview()}><Icon name="overview" />Overview</button>
      <Menu label="Display options">
        {#snippet button()}<Icon name="display" />Display{/snippet}
        <label class="border-line flex items-center gap-2 border-b px-3 py-2">
          <input type="checkbox" checked={app.prefs.rulesets} onchange={(e) => ((app.prefs.rulesets = e.currentTarget.checked), app.savePrefs())} />
          <Icon name="colour" />Colour tree by ruleset
        </label>
        {#if app.view === 'tree' || app.view === 'table'}
        <div class="flex max-h-[70vh] flex-col overflow-y-auto py-1 pr-4" role="group" aria-label="Columns">
          <p class="text-soft flex items-center gap-2 px-3 py-1" aria-hidden="true"><Icon name="columns" />Columns</p>
          {#each COLUMNS.filter((c) => !c.dxOnly || t.hasDxApi) as c (c.id)}
            <label class="flex items-center gap-2 px-3 py-1">
              <input type="checkbox" checked={app.prefs.shown[c.id] ?? c.initial ?? false} onchange={(e) => ((app.prefs.shown[c.id] = e.currentTarget.checked), app.savePrefs())} />
              {c.label}
            </label>
          {/each}
        </div>
        {/if}
      </Menu>
    </div>
  </div>
</header>

{#if filtering}
  <div class="border-line flex flex-wrap items-center gap-2 border-b px-3 py-1">
    <span role="status">{app.matchCount!.toLocaleString()} matching</span>
    {#each chips as c (c.col)}
      <button class="btn max-w-md" aria-label="Remove filter {c.text}" onclick={() => app.setFilter(c.col, new Set())}><span class="truncate">{c.text}</span><Icon name="close" /></button>
    {/each}
    <button class="text-accent hover:underline" onclick={() => app.clearFilters()}>Clear filters</button>
  </div>
{/if}
