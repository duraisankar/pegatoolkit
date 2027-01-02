<script lang="ts">
  import ColumnList from '#shared/ui/ColumnList.svelte'
  import ConfirmClose from '#shared/ui/ConfirmClose.svelte'
  import DisplayMenu from '#shared/ui/DisplayMenu.svelte'
  import { download } from '#shared/ui/download.ts'
  import ExportMenu from '#shared/ui/ExportMenu.svelte'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { notices } from '#shared/ui/notices.svelte.ts'
  import { bytes, count } from './format.ts'
  import { logs, type View } from './state.svelte.ts'

  let { close }: { close: () => void } = $props()
  const info = $derived(logs.info!)
  let confirmClose: ConfirmClose

  const VIEWS: [View, IconName, string][] = [['list', 'logs', 'List'], ['groups', 'groups', 'Groups']]
  const views = $derived<[View, IconName, string][]>(logs.result?.table ? [VIEWS[0], ['table', 'table', 'Table'], ...VIEWS.slice(1)] : VIEWS)
  const leftOut = $derived(info.shared.reduce((n, s) => n + (s.unsure ? 0 : s.entries), 0))
  const undated = $derived(info.files.filter((f) => !f.dated))
  const found = $derived(logs.result?.count ?? 0)

  async function save() {
    notices.drop('save')
    try {
      const { blob, zip } = await logs.client!.ask('logs')
      download(blob, `${logs.name.replace(/\.(zip|gz|log|txt)$/i, '')}-filtered.${zip ? 'zip' : 'txt'}`)
    } catch (e) {
      notices.failed(`The entries could not be saved (${(e as Error).message}).`, 'save')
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
          </Menu>{/if}{#if info.shared.length},
          <Menu label="Entries that several files have" class="text-warn hover:underline">
            {#snippet button()}{#if leftOut}{count(leftOut, 'repeated entry', 'repeated entries')} left out{:else}Some entries may be repeated{/if}{/snippet}
            <div class="w-96 space-y-2 p-3">
              <p>These files have some of the same entries.</p>
              <ul class="max-h-80 space-y-2 overflow-y-auto">
                {#each info.shared as s, i (i)}<li><p class="font-semibold wrap-anywhere">{s.kept}</p><p class="font-semibold wrap-anywhere">{s.other}</p><p class="text-soft">{count(s.entries, 'entry', 'entries')} in both, {#if s.unsure}but they may really have been logged twice, so they are listed for each file.{:else}listed and counted once.{/if}</p></li>{/each}
              </ul>
            </div>
          </Menu>{/if}{#if undated.length},
          <Menu label="Files without times" class="text-warn hover:underline">
            {#snippet button()}{count(undated.length, 'file', 'files')} without times{/snippet}
            <div class="w-96 space-y-2 p-3">
              <p>No time could be read in these files, so their entries are listed at the start of the log.</p>
              <ul class="max-h-80 overflow-y-auto">{#each undated as f, i (i)}<li class="font-semibold wrap-anywhere">{f.name}</li>{/each}</ul>
            </div>
          </Menu>{/if}
      </p>
    </div>
    <button class="btn-close shrink-0" type="button" title="Close these logs" onclick={() => confirmClose.show()}><Icon name="close" />Close</button>
  </div>

  <div class="bg-line/60 flex h-7 rounded-md p-0.5" role="group" aria-label="View">
    {#each views as [id, icon, label], i (id)}
      <button class="view-tab" aria-pressed={logs.view === id} title="{label} ({i + 1})" aria-keyshortcuts={String(i + 1)} onclick={() => (logs.view = id)}><Icon name={icon} />{label}</button>
    {/each}
  </div>

  <div class="flex items-center gap-1">
    <button class="btn" aria-pressed={logs.layout.showFacets} title="Show or hide the filters (F)" aria-keyshortcuts="f" onclick={() => logs.toggleFacets()}><Icon name="filter" />Filters</button>
    <ExportMenu
      label="Export the entries found"
      what={found === info.count ? 'All entries' : `The ${count(found, 'entry', 'entries')} found`}
      empty={found === 0}
      file={{ name: 'Text file (TXT)', hint: `As in the files, ${info.files.length > 1 ? 'in a zip if from several' : 'and opens here again'}`, save }}
      texts={[{ name: 'Copy text', hint: 'To paste in an AI assistant or elsewhere', copy: () => logs.copy('the entries found', () => logs.client!.ask('text')) }]}
    />
    <DisplayMenu settings={logs.settings} saves="the columns with their order and widths, whether messages are cut to fit, the time zone, and whether the newest come first">
      <ColumnList all={logs.allColumns} choices={logs.display.columns} toggled={() => logs.reloadRows()} />
    </DisplayMenu>
  </div>
</header>
