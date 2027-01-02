<!-- The start page. -->
<script lang="ts">
  import HowTo from '#app/HowTo.svelte'
  import { SOURCE } from '#app/project.ts'
  import Question from '#app/Question.svelte'
  import Questions from '#app/Questions.svelte'
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, sample, error, chooser = $bindable() }: { pick?: () => void; sample?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PARTS: [IconName, string, string][] = [
    ['logs', 'One list for all nodes', 'The logs of every pod in time order, with each stack trace folded into its entry.'],
    ['search', 'Search like Splunk', 'Fields, wildcards, OR and NOT, then stats, top, timechart and more after a |.'],
    ['filter', 'Filters with counts', 'Level, log, node, exception, alert ID, security event, data flow run, user, service and more.'],
    ['time', 'Alerts and events, too', 'Performance and security alerts, security events and data flow logs, with each value named.'],
    ['groups', 'Error groups', 'The same error as one line, with its count, root cause, nodes and users.'],
    ['path', 'Follow a requestor', 'Everything one requestor, user or thread did, on every node.'],
  ]
  const STEPS = [
    'Get the logs of your nodes, as one zip or as separate files.',
    'Drop them anywhere on this page.',
    'Open Groups to see which errors repeat, and their root cause.',
    'Select an entry to read its stack trace, or to follow its requestor.',
  ]
</script>

<StartPage
  title="Open Pega logs in your browser"
  hint="or drop any number here, zipped or unzipped"
  formats={['.zip', '.gz', '.log', '.txt']}
  limit="Up to 1 GB in all after unzipping"
  intro="Drop the zip of logs you downloaded from Pega Cloud or Pega Studio anywhere on this page. It can hold PegaRULES, alert, security event and data flow logs, of one node or of many. Single files work too, also when they are gzipped."
  parts={{ title: 'From thousands of lines to the one that matters', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  sampleLabel="Try with sample log"
  bind:chooser
  {pick}
  {sample}
  {error}
>
  <HowTo title="How to open PegaRULES logs and find the error" steps={STEPS} image="/screenshot-logs.webp" alt="PegaRULES logs open in the log viewer: a chart of errors and warnings over time, filters, the list of entries, and the details of one error." zone={tool.zone} />

  <Questions title="Questions about the log viewer">
    <Question title="How do I open PegaRULES logs?" open>Drop a zip with the logs, or the log files themselves, on this page. You don't need Java, an account or access to the Pega system they came from.</Question>
    <Question title="Which logs can it open?">PegaRULES, PegaRULES-ALERT, PegaRULES-ALERTSECURITY, PegaRULES-SECURITYEVENT, PegaDATAFLOW, PegaCLUSTER and PegaBIX, from Pega Cloud or your own servers. PegaMOBILE and PegaMOBILEBUILD open when their lines start as those of PegaRULES do, as in Pega Cloud. All of them are in one list, and Log in the filters shows only one kind.</Question>
    <Question title="How do I find slow queries and other alerts?">Search for alert=PEGA0005, or pick an alert ID in the filters. The details name every value of the alert. To see which activities are slowest, run alert=PEGA0005 | stats count, max(kpi) by activity.</Question>
    <Question title="Are my logs uploaded anywhere?">No. The files are read and unzipped on your computer. This site also tells the browser to block every network connection the page could make, except downloading a sample file from this site when you ask for it.</Question>
    <Question title="Is it safe to open my client's logs here?">The logs are read on your computer, and this site does not send them anywhere or keep a copy. Logs from production can hold real customer data, so before opening them, check that your client's or employer's policy allows using a tool like this.</Question>
    <Question title="Can I open the logs of several nodes at once?">Yes. Drop one zip with all of them, or all the files together. The entries are merged into one list in time order, and you can filter it by node.</Question>
    <Question title="How do I find why something failed?">Press E to step through the errors, or open Groups to see each error once, with its count, root cause, nodes and users. The details of an entry name the Pega rules that were running.</Question>
    <Question title="How do I see everything one user did?">Select an entry of that user and follow the user, or only its requestor. The list then shows what they did on every node, and Back returns to your search.</Question>
    <Question title="How do I search the logs?">Type words, or fields such as level=ERROR. All words have to be in an entry. Much of Splunk's search language works too, such as stats, timechart and top after a |. Syntax, beside the search, has examples to run.</Question>
    <Question title="Which time zone are the times in?">They are shown as they are in the file, until you choose a time zone above the chart. Logs do not name the zone they were written in, so check that too: it is UTC until you change it. Alerts are always in UTC, so on a server in another zone they are some hours apart from the PegaRULES log.</Question>
    <Question title="How large can the logs be?">Up to 1 GB in all after unzipping. If yours are larger, open fewer files at a time. The page keeps each different message and stack trace only once and compressed, so it needs far less memory than the logs are large.</Question>
    <Question title="Is this an official Pega tool?">No. It is not affiliated with or endorsed by Pegasystems.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
