<script lang="ts">
  import ColumnList from '#shared/ui/ColumnList.svelte'
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import DisplayMenu from '#shared/ui/DisplayMenu.svelte'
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

  const VIEWS: [View, IconName, string][] = [['list', 'logs', 'List'], ['groups', 'groups', 'Groups']]
  const views = $derived<[View, IconName, string][]>(logs.result?.table ? [VIEWS[0], ['table', 'table', 'Table'], ...VIEWS.slice(1)] : VIEWS)
  const found = $derived(logs.result?.count ?? 0)

  async function save(as: 'csv' | 'logs', done: () => void) {
    done()
    saving = true
    const name = logs.name.replace(/\.(zip|gz|log|txt)$/i, '')
    try {
      if (as === 'csv') download(await logs.client!.ask('csv', { ...logs.display.zones }), `${name}-filtered.csv`)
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
  <!-- Its smallest width is fixed, so that a long name does not push the buttons to a next row. -->
  <div class="flex min-w-[min(100%,26rem)] grow basis-0 items-center gap-3">
    <div class="min-w-0">
      <h1 class="truncate font-semibold" title={logs.name}>{logs.name}</h1>
      <p class="text-soft text-xs">
        {count(info.count, 'entry', 'entries')}, {count(info.lines, 'line', 'lines')}, {bytes(info.size)} from {count(info.files.length, 'file', 'files')}{#if info.skipped.length},
          <Menu label="Files that were not opened" class="text-warn hover:underline">
            {#snippet button()}{count(info.skipped.length, 'file', 'files')} not opened{/snippet}
            <ul class="max-h-80 w-96 space-y-2 overflow-y-auto p-3">
              {#each info.skipped as s, i (i)}<li><p class="font-semibold wrap-anywhere">{s.name}</p><p class="text-soft">{s.why}</p></li>{/each}
            </ul>
          </Menu>{/if}
      </p>
    </div>
    <button class="btn shrink-0" type="button" title="Close these logs" onclick={() => confirmClose.show()}><Icon name="close" />Close</button>
  </div>

  <div class="bg-line/60 flex h-7 rounded-md p-0.5" role="group" aria-label="View">
    {#each views as [id, icon, label], i (id)}
      <button class="view-tab" aria-pressed={logs.view === id} title="{label} ({i + 1})" aria-keyshortcuts={String(i + 1)} onclick={() => (logs.view = id)}><Icon name={icon} />{label}</button>
    {/each}
  </div>

  <div class="flex items-center gap-1">
    <button class="btn" aria-pressed={logs.layout.showFacets} title="Show or hide the filters (F)" aria-keyshortcuts="f" onclick={() => logs.toggleFacets()}><Icon name="filter" />Filters</button>
    <Menu label="Save the entries found">
      {#snippet button()}<Icon name="save" />{saving ? 'Saving' : 'Export'}{/snippet}
      {#snippet children(done)}
        <div class="flex w-80 flex-col py-1">
          <p class="text-soft px-3 py-1">{found === info.count ? 'All entries' : `The ${count(found, 'entry', 'entries')} found`}</p>
          <button class="hover:bg-hover px-3 py-1.5 text-left" disabled={found === 0 || saving} onclick={() => save('csv', done)}><span class="font-semibold">Table (CSV)</span><br /><span class="text-soft">One line for each entry, with all fields</span></button>
          <button class="hover:bg-hover px-3 py-1.5 text-left" disabled={found === 0 || saving} onclick={() => save('logs', done)}><span class="font-semibold">Log text</span><br /><span class="text-soft">As in the files, and opens here again</span></button>
        </div>
      {/snippet}
    </Menu>
    <DisplayMenu settings={logs.settings} saves="the columns with their order and widths, whether messages are cut to fit, the time zone, and whether the newest come first">
      <ColumnList all={COLUMNS} choices={logs.display.columns} toggled={() => logs.reloadRows()} />
    </DisplayMenu>
  </div>
</header>
