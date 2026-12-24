<!-- The start page. -->
<script lang="ts">
  import { SOURCE } from '#app/project.ts'
  import StartPage from '#app/StartPage.svelte'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'

  let { pick, demo, error, chooser = $bindable() }: { pick?: () => void; demo?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const VIEWS: [IconName, string, string][] = [
    ['tree', 'Tree', 'Activities, steps, rules and queries nested as they ran, coloured by ruleset.'],
    ['table', 'Table', 'Every event in file order, begin and end separately.'],
    ['waterfall', 'Waterfall', 'The tree against time, so gaps and slow steps stand out.'],
    ['flame', 'Flame graph', 'The whole trace at once, with a lane for each requestor.'],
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
    <path class="stroke-drop" d="M33 51.5h5l-5 6h5M42 51.5v6M46 57.5v-6h2.5a1.7 1.7 0 0 1 0 3.5H46" />
  </svg>
{/snippet}
{#snippet extra()}
  <button type="button" class="relative z-10 mt-1 flex min-h-9 items-center gap-2 rounded border border-white px-4 py-1 font-semibold hover:bg-white/15" onclick={() => demo?.()}><Icon name="demo" />Try with a demo trace file</button>
{/snippet}

<StartPage
  title="Open a Pega Tracer file in your browser"
  hint="or drop them here, 2 at most"
  intro="Drop the zip you saved from Tracer anywhere on this page. An unzipped XML file works too, up to 2 GB. Open one trace, or two to compare them."
  parts={{ title: 'Five views of one trace, and a comparison of two', items: VIEWS }}
  bind:chooser
  {pick}
  {error}
  {picture}
  {extra}
>
  <section class="border-panel-edge bg-panel mx-auto mt-16 grid max-w-5xl overflow-hidden rounded-lg border-l-4 shadow-md lg:grid-cols-[1.2fr_1fr]" aria-labelledby="how-title">
    <div class="p-6 sm:p-8">
      <h2 id="how-title" class="text-xl font-semibold text-balance">How to open a Pega trace and find the problem</h2>
      <ol class="mt-4 space-y-3">
        {#each STEPS as step, i (step)}
          <li class="flex gap-3"><span class="bg-pick grid size-6 shrink-0 place-items-center rounded-full font-semibold" aria-hidden="true">{i + 1}</span><span>{step}</span></li>
        {/each}
      </ol>
    </div>
    <!-- Cropped to the top left, where the text is still readable. -->
    <div class="bg-panel-deep relative min-h-72 overflow-hidden">
      <img class="absolute top-8 left-8 h-[calc(100%-2rem)] w-[calc(100%-2rem)] rounded-tl-md object-cover object-left-top shadow-lg" src="/screenshot.webp" width="1440" height="810" alt="A Pega trace open as a flame graph: activities, steps and database queries drawn against time, with one query selected." />
    </div>
  </section>

  <section class="mx-auto mt-16 max-w-3xl pb-16" aria-labelledby="questions-title">
    <h2 id="questions-title" class="text-center text-xl font-semibold text-balance">Questions about the tracer viewer</h2>
    <div class="mt-4 [&_a]:text-accent [&_a]:underline [&_p]:pb-4 [&_summary]:flex [&_summary]:list-none [&_summary]:items-center [&_summary]:justify-between [&_summary]:gap-4 [&_summary]:py-3 [&_summary]:text-base [&_summary]:font-semibold [&_summary::-webkit-details-marker]:hidden [&_[open]>summary]:pb-1">
      <details open class="border-line group border-b">
        <summary>How do I open a Pega Tracer file?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Save the trace from the Tracer window in Pega, then drop the saved zip or XML file on this page. You don't need Java, an account or access to the Pega system it came from.</p>
      </details>
      <details class="border-line group border-b">
        <summary>Is my trace uploaded anywhere?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>No. The file is read and unzipped on your computer. This site also tells the browser to block every network connection the page could make, except downloading the demo trace from this site when you ask for it.</p>
      </details>
      <details class="border-line group border-b">
        <summary>Is it safe to open my client's trace here?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>The trace is read on your computer, and this site does not send it anywhere or keep a copy. Bookmarks you add, with their notes, stay in this browser. Traces from production can hold real customer data, so before opening one, check that your client's or employer's policy allows using a tool like this.</p>
      </details>
      <details class="border-line group border-b">
        <summary>How do I find what is slow?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Open the Overview and look at Slowest, which ranks events by their own time, or at Hotspots, which adds that time up by rule, ruleset or query. In the tree, press H to follow the slowest events down from the selected one.</p>
      </details>
      <details class="border-line group border-b">
        <summary>How do I find why something failed?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Press E to step through warnings, failures and exceptions. They are coloured in every view, and an arrow marks a collapsed row that has a problem inside.</p>
      </details>
      <details class="border-line group border-b">
        <summary>Can I compare two traces?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Yes. Drop both files at once. The two runs show side by side, with gaps where only one of them has an event. This helps when a flow works in one environment and fails in another.</p>
      </details>
      <details class="border-line group border-b">
        <summary>How large can a trace be?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Up to 2 GB of XML after unzipping. The page reads the file in pieces instead of loading it all into memory. A large zip needs free disk space for its unzipped contents.</p>
      </details>
      <details class="border-line group border-b">
        <summary>What if the zip has several XML files?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>The largest one opens. To see the others, unzip the file and open each XML by itself.</p>
      </details>
      <details class="border-line group border-b">
        <summary>Is this the official Pega Tracer Viewer?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>No. This is an unofficial web version of the offline viewer described in <a href="https://docs.pega.com/bundle/platform/page/platform/app-dev/offline-debugging-tracerviewer.html">Pega's documentation</a>. It is not affiliated with or endorsed by Pegasystems. Their desktop program, <a href="https://github.com/pegasystems/pega-tracerviewer">Pega-TracerViewer</a>, needs Java. This site runs in the browser, and its rules for reading traces are based on that program.</p>
      </details>
      <details class="border-line group border-b">
        <summary>Is it open source?<Icon name="chevron" class="group-open:rotate-180" /></summary>
        <p>Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</p>
      </details>
    </div>
  </section>
</StartPage>
