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

  const VIEWS: [IconName, string, string][] = [
    ['table', 'Table', 'Every event in file order, begin and end separately.'],
    ['tree', 'Tree', 'Activities, steps, rules and queries nested as they ran, coloured by ruleset.'],
    ['waterfall', 'Waterfall', 'The tree against time, so gaps and slow steps stand out.'],
    ['overview', 'Overview', 'Failures, exceptions, alerts, the slowest and largest events, hotspots and repeated queries.'],
    ['compare', 'Compare', 'Two traces side by side, with gaps where only one of them has an event.'],
  ]
  const STEPS = [
    'Save the trace from the Tracer window in Pega.',
    'Drop the saved zip or XML file anywhere on this page.',
    'Open the Overview to see what failed and what was slowest.',
    'Select an event to read its details.',
  ]
</script>

{#snippet picture()}
  <svg width="88" height="55" viewBox="0 0 112 70" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M34 61L5 62.5 2 5l31-1.5 8 7M10 24h16M14 32h14M18 40h10M10 48h18" />
    <path d="M78 61l29 1.5L110 12l-8-8-31-1.5-1 8M102 4l-.5 7.5 8.5.5M84 48V34M91 48V24M98 48V38" />
    <path d="M34 10.5h34l10 10V68H34zM68 10.5v10h10M42 28h18M48 35h20M54 42h10" />
    <path d="M28 48h26v13H28z" fill="currentColor" />
    <path class="stroke-drop-teal" d="M33 51.5h5l-5 6h5M42 51.5v6M46 57.5v-6h2.5a1.7 1.7 0 0 1 0 3.5H46" />
  </svg>
{/snippet}

<StartPage
  title="Open a Pega Tracer file in your browser"
  hint="or drop them here, 2 at most"
  formats={['.zip', '.xml']}
  limit="Up to 2 GB each, unzipped"
  intro="Drop the zip you saved from Tracer anywhere on this page. An unzipped XML file works too. Open one trace, or two to compare them."
  parts={{ title: 'Four views of one trace, and a comparison of two', items: VIEWS }}
  zone={tool.zone}
  tint={tool.tint}
  demoLabel="Try with a demo trace file"
  bind:chooser
  {pick}
  {demo}
  {error}
  {picture}
>
  <HowTo title="How to open a Pega trace and find the problem" steps={STEPS} image="/screenshot.webp" alt="A Pega trace open as a waterfall: activities, steps and database queries nested as they ran, each with a bar against time." zone={tool.zone} />

  <Questions title="Questions about the tracer viewer">
    <Question title="How do I open a Pega Tracer file?" open>Save the trace from the Tracer window in Pega, then drop the saved zip or XML file on this page. You don't need Java, an account or access to the Pega system it came from.</Question>
    <Question title="Is my trace uploaded anywhere?">No. The file is read and unzipped on your computer. This site also tells the browser to block every network connection the page could make, except downloading a demo file from this site when you ask for it.</Question>
    <Question title="Is it safe to open my client's trace here?">The trace is read on your computer, and this site does not send it anywhere or keep a copy. Bookmarks you add, with their notes, stay in this browser. Traces from production can hold real customer data, so before opening one, check that your client's or employer's policy allows using a tool like this.</Question>
    <Question title="How do I find what is slow?">Open the Overview and look at Slowest, which ranks events by their own time, or at Hotspots, which adds that time up by rule, ruleset or query. In the tree, press H to follow the slowest events down from the selected one.</Question>
    <Question title="How do I find why something failed?">Press E to step through warnings, failures and exceptions. They are coloured in every view, and an arrow marks a collapsed row that has a problem inside.</Question>
    <Question title="Can I search for a value on a page?">Yes. Type a property and its value, such as <code>pyStatusWork=Open</code>, to find it on any page. Put <code>primary.</code>, <code>param.</code> or <code>local.</code> before it to look on one page only. Combine it with fields of the event, as in <code>type=Step elapsed&gt;0.5</code>. Syntax, beside the search, has examples to run.</Question>
    <Question title="Can I compare two traces?">Yes. Drop both files at once. The two runs show side by side, with gaps where only one of them has an event. This helps when a flow works in one environment and fails in another.</Question>
    <Question title="How large can a trace be?">Up to 2 GB of XML after unzipping. The page reads the file in pieces instead of loading it all into memory. A large zip needs free disk space for its unzipped contents.</Question>
    <Question title="What if the zip has several XML files?">The largest one opens. To see the others, unzip the file and open each XML by itself.</Question>
    <Question title="Is this the official Pega Tracer Viewer?">No. This is an unofficial web version of the offline viewer described in <a href="https://docs.pega.com/bundle/platform/page/platform/app-dev/offline-debugging-tracerviewer.html">Pega's documentation</a>. It is not affiliated with or endorsed by Pegasystems. Their desktop program, <a href="https://github.com/pegasystems/pega-tracerviewer">Pega-TracerViewer</a>, needs Java. This site runs in the browser, and its rules for reading traces are based on that program.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
