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

  const VIEWS: [IconName, string, string][] = [
    ['table', 'Table', 'Every event in file order, begin and end separately. Constellation requests are kept apart.'],
    ['tree', 'Tree', "Activities, steps, rules and queries nested as they ran, in the colours of Pega's own Tracer."],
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

<StartPage
  title="Open a Pega Tracer file in your browser"
  hint="or drop up to 2 here, zipped or unzipped"
  formats={['.zip', '.xml']}
  limit="Up to 2 GB each after unzipping"
  intro="Drop the zip you saved from Tracer anywhere on this page. An unzipped XML file works too. Open one trace, or two to compare them."
  parts={{ title: 'Four views of one trace, and a comparison of two', items: VIEWS }}
  zone={tool.zone}
  tint={tool.tint}
  sampleLabel="Try with sample trace"
  bind:chooser
  {pick}
  {sample}
  {error}
>
  <HowTo title="How to open a Pega trace and find the problem" steps={STEPS} image="/screenshot.webp" alt="A Pega trace open as a waterfall: activities, steps and database queries nested as they ran, each with a bar against time." zone={tool.zone} />

  <Questions title="Questions about the tracer viewer">
    <Question title="How do I open a Pega Tracer file?" open>Save the trace from the Tracer window in Pega, then drop the saved zip or XML file on this page. You don't need Java, an account or access to the Pega system it came from.</Question>
    <Question title="Is my trace uploaded anywhere?">No. The file is read and unzipped on your computer. This site also tells the browser to block every network connection the page could make, except downloading a sample file from this site when you ask for it.</Question>
    <Question title="Is it safe to open my client's trace here?">The trace is read on your computer, and this site does not send it anywhere or keep a copy. Bookmarks you add, with their notes, stay in this browser. Traces from production can hold real customer data, so before opening one, check that your client's or employer's policy allows using a tool like this.</Question>
    <Question title="How do I find what is slow?">Open the Overview and look at Slowest, which ranks events by their own time, or at Hotspots, which adds that time up by rule, ruleset or query. In the tree, press H to follow the slowest events down from the selected one.</Question>
    <Question title="How do I find why something failed?">Press E to step through warnings, failures and exceptions. They are coloured in every view, and an arrow marks a collapsed row that has a problem inside.</Question>
    <Question title="Can I open a trace of a Constellation app?">Yes. A Constellation page sends several requests at once, so their events are mixed in the file. The table and the tree put the events of each request together, below its resource, interaction ID and node. To see them in file order, turn off Group by request under Display.</Question>
    <Question title="Can I search for a value on a page?">Yes. Type a property and its value, such as <code>pyStatusWork=Open</code>, to find it on any page. Put <code>primary.</code>, <code>param.</code> or <code>local.</code> before it to look on one page only. Combine it with fields of the event, as in <code>type=Step elapsed&gt;0.5</code>. Syntax, beside the search, has examples to run.</Question>
    <Question title="Can I compare two traces?">Yes. Drop both files at once. The two runs show side by side, with gaps where only one of them has an event. This helps when a flow works in one environment and fails in another.</Question>
    <Question title="How large can a trace be?">Up to 2 GB of XML after unzipping. The page reads the file in pieces instead of loading it all into memory. What was in a zip is kept compressed.</Question>
    <Question title="What if the zip has several XML files?">The largest one opens. To see the others, unzip the file and open each XML by itself.</Question>
    <Question title="Is this the official Pega Tracer Viewer?">No. This is an unofficial web version of the offline viewer described in <a href="https://docs.pega.com/bundle/platform/page/platform/app-dev/offline-debugging-tracerviewer.html">Pega's documentation</a>. It is not affiliated with or endorsed by Pegasystems. Their desktop program, <a href="https://github.com/pegasystems/pega-tracerviewer">Pega-TracerViewer</a>, needs Java. This site runs in the browser, and its rules for reading traces are based on that program.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
