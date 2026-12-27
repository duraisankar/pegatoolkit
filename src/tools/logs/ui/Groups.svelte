<!-- Entries that say the same, as one line each. -->
<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import { behindGroup } from '../core/behind.ts'
  import { KINDS } from '../core/fields.ts'
  import { type Group, SPARK } from '../core/groups.ts'
  import { brief } from './columns.ts'
  import { BARS, FILLS, when } from './format.ts'
  import { logs } from './state.svelte.ts'

  /** Off at first when the search found none, as in an alert log. */
  let errorsOnly = $state(logs.result?.histogram.counts.some((n, i) => n > 0 && KINDS[i % KINDS.length] === 'error') ?? true)
  let limit = $state(100)
  let found = $state.raw<{ groups: Group[]; total: number; entries: number } | null>(null)

  $effect(() => {
    void logs.version
    const { client } = logs
    client?.ask('groups', errorsOnly, limit).then((g) => client === logs.client && (found = g))
  })

  function spark(g: Group): string {
    const top = g.spark.reduce((a, b) => Math.max(a, b), 1)
    return Array.from(g.spark, (n, i) => (n ? `M${i * 3} ${20 - Math.max(2, (n / top) * 20)}h2v${Math.max(2, (n / top) * 20)}h-2z` : '')).join('')
  }
  const open = (g: Group) => logs.drill(behindGroup(logs.query, g.id, errorsOnly ? logs.levelsOf('error') : null))
</script>

<div class="min-h-0 flex-1 overflow-auto">
  <div class="flex flex-wrap items-center gap-4 px-4 py-2">
    <label class="flex items-center gap-2"><input type="checkbox" bind:checked={errorsOnly} />Errors only</label>
    {#if found}<span class="text-soft" role="status">{found.entries.toLocaleString('en')} {errorsOnly ? 'errors' : 'entries'} in {found.total.toLocaleString('en')} {found.total === 1 ? 'group' : 'groups'}{found.total > found.groups.length ? `, the largest ${found.groups.length} shown` : ''}</span>{/if}
    <span class="text-soft">Numbers and IDs are left out when messages are compared.</span>
  </div>
  <table class="w-full border-collapse">
    <thead class="bg-chrome text-soft sticky top-0 z-10">
      <tr>
        {#each ['Count', 'Over time', 'Message', 'First', 'Last', 'Nodes', 'Users'] as head (head)}<th scope="col" class="border-line border-b px-3 py-1 font-semibold {['Count', 'Users'].includes(head) ? 'text-right' : 'text-left'}">{head}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each found?.groups ?? [] as g (g.id)}
        <!-- The button's ::after covers the line, so a click anywhere in it opens the group. -->
        <tr class="hover:bg-hover border-line relative border-b align-top">
          <td class="px-3 py-2 text-right font-semibold">{g.count.toLocaleString('en')}</td>
          <td class="px-3 py-2"><svg width={SPARK * 3} height="21" aria-hidden="true"><path class="stroke-line" d="M0 20.5H{SPARK * 3}" /><path class={FILLS[KINDS[g.kind]]} d={spark(g)} /></svg></td>
          <td class="w-full px-3 py-2">
            <div class="flex gap-2">
              <span class="w-1 shrink-0 rounded-xs {BARS[KINDS[g.kind]]}" aria-hidden="true"></span>
              <div class="min-w-0">
                <button class="line-clamp-2 text-left font-mono text-xs wrap-anywhere after:absolute after:inset-0 hover:underline" title="Show these entries" onclick={() => open(g)}>{g.title || '(no message)'}</button>
                {#if g.exception}<p class="text-bad mt-0.5 wrap-anywhere"><span title={g.exception}>{brief('exception', g.exception)}</span>{#if g.cause}, caused by {g.cause}{/if}</p>{/if}
                <p class="text-soft mt-0.5 text-xs wrap-anywhere">{brief('logger', g.logger)}{#if g.rules.length}, in {g.rules.join(', ')}{/if}</p>
              </div>
            </div>
          </td>
          <td class="px-3 py-2 whitespace-nowrap">{when(g.first, 1000)}</td>
          <td class="px-3 py-2 whitespace-nowrap">{when(g.last, 1000)}</td>
          <td class="px-3 py-2 text-xs whitespace-nowrap">{#each g.nodes.slice(0, 3) as n (n)}<div>{n}</div>{/each}{#if g.nodes.length > 3}<div class="text-soft">and {g.nodes.length - 3} more</div>{/if}</td>
          <td class="px-3 py-2 text-right">{g.users || ''}</td>
        </tr>
      {:else}
        {#if found}<tr><td class="text-soft px-4 py-6 text-center" colspan="7">{errorsOnly ? 'No errors in this search.' : 'No entries match this search.'}{#if errorsOnly && logs.result?.count}<button class="btn mx-auto mt-3" onclick={() => (errorsOnly = false)}>Show all entries</button>{/if}</td></tr>{/if}
      {/each}
    </tbody>
  </table>
  {#if found}<ShowMore total={found.total} bind:limit by={400} />{/if}
</div>
