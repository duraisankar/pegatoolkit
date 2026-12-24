<!-- The start page. -->
<script lang="ts">
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'

  let { pick, demo, error, chooser = $bindable() }: { pick?: () => void; demo?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PARTS: [IconName, string, string][] = [
    ['logs', 'One list for all nodes', 'The logs of every pod in time order, with each stack trace folded into its entry.'],
    ['search', 'Search like Splunk', 'Fields, wildcards, OR and NOT, then stats, top, timechart and more after a |.'],
    ['filter', 'Filters with counts', 'Level, node, exception, application, logger, user, REST service, connector and the rules in a stack trace.'],
    ['groups', 'Error groups', 'The same error as one line, with its count, root cause, nodes and users.'],
    ['path', 'Follow a requestor', 'Everything one requestor, user or thread did, on every node.'],
    ['health', 'Node health', 'Memory, requestors and threads of each node over time, with starts and shutdowns.'],
  ]
</script>

{#snippet picture()}
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 8h30l10 10v38H12zM42 8v10h10M19 26h4M27 26h18M19 33h4M27 33h12M19 40h4M27 40h18M19 47h4M27 47h9" />
  </svg>
{/snippet}

<StartPage
  title="Open PegaRULES logs in your browser"
  hint="or drop them here: a zip, or any number of log files"
  intro="Drop the zip with your PegaRULES logs anywhere on this page. It can hold the log of one node or of many. Single files work too, also when they are gzipped, up to 1 GB in all."
  parts={{ title: 'From thousands of lines to the one that matters', items: PARTS }}
  zone="bg-drop-purple"
  demoLabel="Try with a demo log file"
  bind:chooser
  {pick}
  {demo}
  {error}
  {picture}
/>
