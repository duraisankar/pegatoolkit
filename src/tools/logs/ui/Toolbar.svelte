<script lang="ts">
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import { download } from '#shared/ui/download.ts'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { COLUMNS } from './columns.ts'
  import { bytes, count } from './format.ts'
  import { logs, type View } from './state.svelte.ts'

  let { close }: { close: () => void } = $props()
  const info = $derived(logs.info!)
  let confirmClose: ConfirmClose
  let saving = $state(false)

  const VIEWS: [View, IconName, string][] = [['list', 'logs', 'List'], ['groups', 'groups', 'Groups'], ['health', 'health', 'Node health']] // prettier-ignore
  const views = $derived<[View, IconName, string][]>(logs.result?.table ? [VIEWS[0], ['table', 'table', 'Table'], ...VIEWS.slice(1)] : VIEWS)
  const found = $derived(logs.result?.count ?? 0)

  async function save(as: 'csv' | 'logs', done: () => void) {
    done()
    saving = true
    const name = logs.name.replace(/\.(zip|gz|log|txt)$/i, '')
    try {
      if (as === 'csv') download(await logs.client!.ask('csv', { ...logs.prefs.zones }), `${name}-filtered.csv`)
      else {
        const { blob, zip } = await logs.client!.ask('logs')
        download(blob, `${name}-filtered.${zip ? 'zip' : 'log'}`)
      }
    } catch (e) {
      logs.error = `The entries could not be saved (${(e as Error).message}).`
    } finally {
      saving = false
    }
  }
</script>

<ConfirmClose bind:this={confirmClose} names={info.files.map((f) => f.name)} {close} />

<header class="bg-chrome border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2">
  <div class="mr-auto min-w-0">
    <div class="flex items-center gap-1">
      <h1 class="max-w-96 truncate font-semibold" title={logs.name}>{logs.name}</h1>
      <button class="text-soft hover:text-ink hover:bg-pick -my-0.5 grid size-6 shrink-0 place-items-center rounded" type="button" aria-label="Close these logs" title="Close these logs" onclick={() => confirmClose.show()}><Icon name="close" /></button>
    </div>
    <p class="text-soft text-xs">
      {count(info.count, 'entry', 'entries')}, {count(info.lines, 'line', 'lines')}, {bytes(info.size)} from {count(info.files.length, 'file', 'files')}{#if info.skipped.length},
        <Menu label="Files that were not opened" class="text-warn hover:underline">
          {#snippet button()}{count(info.skipped.length, 'file', 'files')} not opened{/snippet}
          <ul class="max-h-80 w-96 space-y-2 overflow-y-auto p-3">
            {#each info.skipped as s, i (i)}<li><p class="font-medium wrap-anywhere">{s.name}</p><p class="text-soft">{s.why}</p></li>{/each}
          </ul>
        </Menu>{/if}
    </p>
  </div>

  <div class="flex items-center gap-1" role="group" aria-label="View">
    {#each views as [id, icon, label], i (id)}
      <button class="btn" aria-pressed={logs.view === id} title="{label} ({i + 1})" aria-keyshortcuts={String(i + 1)} onclick={() => (logs.view = id)}><Icon name={icon} />{label}</button>
    {/each}
  </div>

  <div class="flex items-center gap-1">
    <button class="btn" aria-pressed={logs.prefs.showFacets} title="Show or hide the filters (F)" aria-keyshortcuts="f" onclick={() => logs.toggleFacets()}><Icon name="filter" />Filters</button>
    <Menu label="Columns of the list">
      {#snippet button()}<Icon name="columns" />Columns{/snippet}
      <div class="flex max-h-[70vh] flex-col overflow-y-auto py-1 pr-4" role="group" aria-label="Columns">
        {#each COLUMNS as c (c.id)}
          <label class="flex items-center gap-2 px-3 py-1">
            <input type="checkbox" checked={logs.prefs.columns[c.id] ?? c.initial ?? false} onchange={(e) => ((logs.prefs.columns[c.id] = e.currentTarget.checked), logs.savePrefs(), logs.reloadRows())} />
            {c.label}
          </label>
        {/each}
      </div>
    </Menu>
    <Menu label="Save the entries found">
      {#snippet button()}<Icon name="save" />{saving ? 'Saving' : 'Export'}{/snippet}
      {#snippet children(done)}
        <div class="flex w-80 flex-col py-1">
          <p class="text-soft px-3 py-1">{found === info.count ? 'All entries' : `The ${count(found, 'entry', 'entries')} found`}</p>
          <button class="hover:bg-hover px-3 py-1.5 text-left" disabled={found === 0 || saving} onclick={() => save('csv', done)}><span class="font-medium">Table (CSV)</span><br /><span class="text-soft">One line for each entry, with all fields</span></button>
          <button class="hover:bg-hover px-3 py-1.5 text-left" disabled={found === 0 || saving} onclick={() => save('logs', done)}><span class="font-medium">Log text</span><br /><span class="text-soft">As in the files, and opens here again</span></button>
        </div>
      {/snippet}
    </Menu>
  </div>
</header>
