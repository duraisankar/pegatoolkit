<!-- How to write a query. -->
<script lang="ts">
  import SyntaxDialog from '#shared/ui/SyntaxDialog.svelte'
  import { FIELDS } from '../core/fields.ts'

  let { use }: { use: (query: string) => void } = $props()
  let dialog: SyntaxDialog
  export const show = () => dialog.show()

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
  const EXAMPLES = [
    { title: 'Find entries', list: SEARCH },
    { title: 'Work on what was found', list: PIPE, note: 'Functions: count, dc, values, min, max, avg, sum, median, p1 to p99, earliest, latest. As in Splunk, stats leaves out entries that lack a field it counts by.' },
  ]
</script>

<SyntaxDialog
  bind:this={dialog}
  intro="Like Splunk, with its most used commands. Select an example to run it."
  examples={EXAMPLES}
  fields={FIELDS.filter((f) => f.id !== 'group').map((f) => [f.id, f.label])}
  {use}
/>
