<!-- The start page. -->
<script lang="ts">
  import HowTo from '#app/HowTo.svelte'
  import { SOURCE } from '#app/project.ts'
  import Question from '#app/Question.svelte'
  import Questions from '#app/Questions.svelte'
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, demo, error, chooser = $bindable() }: { pick?: () => void; demo?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PARTS: [IconName, string, string][] = [
    ['logs', 'One list for all nodes', 'The logs of every pod in time order, with each stack trace folded into its entry.'],
    ['search', 'Search like Splunk', 'Fields, wildcards, OR and NOT, then stats, top, timechart and more after a |.'],
    ['filter', 'Filters with counts', 'Level, node, exception, application, logger, user, REST service, connector and the rules in a stack trace.'],
    ['groups', 'Error groups', 'The same error as one line, with its count, root cause, nodes and users.'],
    ['path', 'Follow a requestor', 'Everything one requestor, user or thread did, on every node.'],
  ]
  const STEPS = [
    'Get the PegaRULES logs of your nodes, as one zip or as separate files.',
    'Drop them anywhere on this page.',
    'Open Groups to see which errors repeat, and their root cause.',
    'Select an entry to read its stack trace, or to follow its requestor.',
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
  formats={['.zip', '.gz', '.log', '.txt']}
  limit="Up to 1 GB in all, unzipped"
  intro="Drop the zip of PegaRULES logs you downloaded from Pega Cloud or Pega Studio anywhere on this page. It can hold the log of one node or of many. Single files work too, also when they are gzipped."
  parts={{ title: 'From thousands of lines to the one that matters', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  demoLabel="Try with a demo log file"
  bind:chooser
  {pick}
  {demo}
  {error}
  {picture}
>
  <HowTo title="How to open PegaRULES logs and find the error" steps={STEPS} image="/screenshot-logs.webp" alt="PegaRULES logs open in the log viewer: a chart of errors and warnings over time, filters, the list of entries, and the details of one error." zone={tool.zone} />

  <Questions title="Questions about the log viewer">
    <Question title="How do I open PegaRULES logs?" open>Drop a zip with the logs, or the log files themselves, on this page. You don't need Java, an account or access to the Pega system they came from.</Question>
    <Question title="Are my logs uploaded anywhere?">No. The files are read and unzipped on your computer. This site also tells the browser to block every network connection the page could make, except downloading a demo file from this site when you ask for it.</Question>
    <Question title="Is it safe to open my client's logs here?">The logs are read on your computer, and this site does not send them anywhere or keep a copy. Logs from production can hold real customer data, so before opening them, check that your client's or employer's policy allows using a tool like this.</Question>
    <Question title="Can I open the logs of several nodes at once?">Yes. Drop one zip with all of them, or all the files together. The entries are merged into one list in time order, and you can filter it by node.</Question>
    <Question title="How do I find why something failed?">Press E to step through the errors, or open Groups to see each error once, with its count, root cause, nodes and users. The details of an entry name the Pega rules that were running.</Question>
    <Question title="How do I see everything one user did?">Select an entry of that user and follow the user, or only its requestor. The list then shows what they did on every node, and Back returns to your search.</Question>
    <Question title="How do I search the logs?">Type words, or fields such as level=ERROR. All words have to be in an entry. Much of Splunk's search language works too, such as stats, timechart and top after a |. Syntax, beside the search, has examples to run.</Question>
    <Question title="Which time zone are the times in?">They are shown as they are in the file, until you choose a time zone above the chart. Logs do not name the zone they were written in, so check that too: it is UTC until you change it.</Question>
    <Question title="How large can the logs be?">Up to 1 GB in all after unzipping. They are held in memory so that searches are quick. If yours are larger, open fewer files at a time.</Question>
    <Question title="Is this an official Pega tool?">No. It is not affiliated with or endorsed by Pegasystems.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
