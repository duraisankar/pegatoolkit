<!-- The table that commands after a | make. -->
<script lang="ts">
  import { download } from '#shared/ui/download.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import { fieldNamed } from '../core/fields.ts'
  import type { Cell, Table } from '../core/pipe.ts'
  import { quote, setField } from '../core/query.ts'
  import { when } from './format.ts'
  import { logs } from './state.svelte.ts'
  import { tableCsv } from './table-csv.ts'
  import TimeChart from './TimeChart.svelte'

  let { table }: { table: Table } = $props()
  let sort = $state<{ at: number; down: boolean } | null>(null)
  let limit = $state(200)

  const rows = $derived.by(() => {
    if (!sort) return table.rows
    const { at, down } = sort
    const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
    return [...table.rows].sort((x, y) => {
      const [a, b] = [x[at], y[at]]
      if (a === null || b === null) return Number(a === null) - Number(b === null)
      const d = typeof a === 'number' && typeof b === 'number' ? a - b : order.compare(String(a), String(b))
      return down ? -d : d
    })
  })
  /** The longest bar, for counts. */
  const most = $derived(table.columns.map((c, i) => (c.name === 'count' ? table.rows.reduce((n, r) => Math.max(n, Number(r[i])), 0) : 0)))
  const stacked = $derived(/\|\s*timechart\s+(?:span\s*=\s*\w+\s+)?(?:c|count|dc|sum|distinct_count)\b(?!\s*\([^)]*\)\s*,)/i.test(logs.query) || table.columns.length === 2)

  function show(v: Cell, type: string): string {
    if (v === null || v === '') return ''
    if (type === 'time') return when(v as number, table.span ?? 1)
    if (type === 'percent') return `${(v as number).toFixed(1)}%`
    return typeof v === 'number' ? v.toLocaleString('en', { maximumFractionDigits: 2 }) : v
  }
  /** Fields whose values can be searched for. Columns made by a command are not among them. */
  const fields = $derived(table.columns.map((c) => (c.type === 'text' ? fieldNamed(c.name) : undefined)))
  const canDrill = $derived(table.span !== null || fields.some(Boolean))
  function drill(row: Cell[]) {
    let query = logs.searchPart
    fields.forEach((f, i) => {
      if (f && row[i]) query = f === 'rule' ? `${query} rule=${quote(String(row[i]))}` : setField(query, f, [String(row[i])])
    })
    const at = row[0] as number
    logs.drill(query, table.span !== null ? [at, at + table.span - 1] : logs.range)
  }
</script>

<div class="min-h-0 flex-1 overflow-auto">
  {#if table.span !== null && table.rows.length > 0}<TimeChart {table} {stacked} />{/if}
  <div class="flex items-center gap-3 px-4 py-2">
    <span class="text-soft">{table.total.toLocaleString('en')} {table.total === 1 ? 'row' : 'rows'}{table.total > table.rows.length ? `, the first ${table.rows.length.toLocaleString('en')} are here` : ''}</span>
    <button class="btn" disabled={table.rows.length === 0} onclick={() => download(tableCsv({ ...table, rows }), 'log-table.csv')}><Icon name="save" />Save as CSV</button>
  </div>
  <table class="min-w-1/2 border-collapse">
    <thead class="bg-chrome text-soft sticky top-0">
      <tr>
        {#each table.columns as c, i (i)}
          <th scope="col" class="border-line border-b px-4 py-1 font-semibold {c.type === 'text' || c.type === 'time' ? 'text-left' : 'text-right'}" aria-sort={sort?.at === i ? (sort.down ? 'descending' : 'ascending') : undefined}>
            <button class="hover:text-ink inline-flex items-center gap-1" onclick={() => (sort = sort?.at === i ? { at: i, down: !sort.down } : { at: i, down: c.type !== 'text' })}>{c.name}{#if sort?.at === i}<Icon name={sort.down ? 'down' : 'up'} class="size-3" />{/if}</button>
          </th>
        {/each}
        {#if canDrill}<th class="border-line border-b"><span class="sr-only">Entries</span></th>{/if}
      </tr>
    </thead>
    <tbody>
      {#each rows.slice(0, limit) as r, n (n)}
        <tr class="hover:bg-hover border-line border-b align-top">
          {#each table.columns as c, i (i)}
            <td class="px-4 py-1 {c.type === 'text' ? 'max-w-xl wrap-anywhere' : c.type === 'time' ? 'whitespace-nowrap' : 'text-right whitespace-nowrap'}">
              {#if most[i] > 0}<span class="flex items-center justify-end gap-2"><span class="flex w-24 justify-end"><span class="bg-accent/40 h-2 rounded-l-xs" style:width="{(Number(r[i]) / most[i]) * 100}%"></span></span><span class="min-w-12">{show(r[i], c.type)}</span></span>
              {:else}{show(r[i], c.type)}{/if}
            </td>
          {/each}
          {#if canDrill}<td class="px-2 py-1"><button class="text-accent whitespace-nowrap hover:underline" onclick={() => drill(r)}>Show entries</button></td>{/if}
        </tr>
      {:else}
        <tr><td class="text-soft px-4 py-3" colspan={table.columns.length + 1}>Nothing to show.</td></tr>
      {/each}
    </tbody>
  </table>
  <ShowMore total={rows.length} bind:limit by={1000} />
</div>
