<!-- How to write a query. Each example can be run. -->
<script lang="ts">
  import { dismissOutside } from '#shared/ui/dismiss.ts'
  import { FIELDS } from '../core/fields.ts'

  let { use }: { use: (query: string) => void } = $props()
  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()

  const SEARCH: [string, string][] = [
    ['timeout refused', 'Both words, anywhere in the entry, in any letter case'],
    ['"access token"', 'Exactly this text'],
    ['level=ERROR user!=PegaRULES', 'A field with a value, or with another value'],
    ['level IN (ERROR, WARN)', 'One of several values'],
    ['exception=*NullPointer*', '* stands for any characters; user=* finds entries with any user'],
    ['(timeout OR refused) NOT level=DEBUG', 'OR, NOT and brackets'],
    ['message="failed" stack="invoke"', 'Only the first line, or only the lines below it'],
    ['/took \\d{4,} ms/', 'A regular expression'],
  ]
  const PIPE: [string, string][] = [
    ['level=ERROR | stats count by logger, node | sort -count', 'Counts for each logger and node'],
    ['| timechart span=1h count by level', 'A chart over time'],
    ['| top 10 exception', 'The most common values; rare gives the least common'],
    ['| rex "(?<ms>\\d+) ms" | stats avg(ms) p95(ms) max(ms) by logger', 'Numbers taken from the message'],
    ['level=ERROR | table _time node user message', 'Only these columns'],
    ['| stats dc(user) AS users, count by node | where users > 1', 'Only some lines of a table'],
    ['level=ERROR | dedup logger', 'The first entry for each logger'],
  ]
</script>

{#snippet examples(list: [string, string][])}
  <ul class="mt-1 space-y-0.5">
    {#each list as [query, does] (query)}
      <li>
        <button class="hover:bg-hover grid w-full gap-x-4 rounded px-2 py-1 text-left sm:grid-cols-[3fr_2fr]" type="button" title="Run this" onclick={() => (dialog.close(), use(query))}>
          <code class="text-accent font-mono text-xs wrap-anywhere">{query}</code><span class="text-soft">{does}</span>
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

<dialog bind:this={dialog} {@attach dismissOutside} closedby="any" aria-labelledby="syntax-title" class="bg-page text-ink border-line m-auto max-h-[85vh] w-[54rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg">
  <form method="dialog" class="flex items-center justify-between">
    <h1 id="syntax-title" class="text-lg font-semibold">Search syntax</h1>
    <button class="btn">Close</button>
  </form>
  <p class="text-soft mt-1">Like Splunk, with its most used commands. Select an example to run it.</p>
  <h2 class="mt-4 font-medium">Find entries</h2>
  {@render examples(SEARCH)}
  <h2 class="mt-4 font-medium">Work on what was found</h2>
  {@render examples(PIPE)}
  <p class="text-soft mt-2 px-2">Functions: count, dc, values, min, max, avg, sum, median, p1 to p99, earliest, latest. As in Splunk, stats leaves out entries that lack a field it counts by.</p>
  <h2 class="mt-4 font-medium">Fields</h2>
  <dl class="mt-1 grid gap-x-6 px-2 sm:grid-cols-3">
    {#each FIELDS.filter((f) => f.id !== 'group') as f (f.id)}
      <div class="flex gap-2 py-0.5"><dt class="font-mono text-xs leading-5">{f.id}</dt><dd class="text-soft">{f.label}</dd></div>
    {/each}
  </dl>
</dialog>
