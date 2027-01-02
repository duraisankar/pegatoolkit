<!-- The start page. The build also renders it into the HTML, so it must not touch the browser while rendering. -->
<script lang="ts">
  import { SOURCE } from '#app/project.ts'
  import type { Claim } from '#app/Promises.svelte'
  import Question from '#app/Question.svelte'
  import Questions from '#app/Questions.svelte'
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, write, sample, error, chooser = $bindable() }: { pick?: () => void; write?: () => void; sample?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PROMISES: Claim[] = [
    ['cloudOff', 'Nothing is sent to a server.', 'This app has no backend. Its code runs only on your computer.'],
    ['storageOff', 'Your JSON is not stored.', 'It is gone when you close it or leave the page.'],
    ['computer', 'All processing is client-side.', 'Checking, laying out and searching happen in your browser.'],
  ]
  const PARTS: [IconName, string, string][] = [
    ['edit', 'Formats by itself', 'What you paste or open is laid out at once, in an editor where you can change it.'],
    ['problem', 'Finds mistakes', 'The line and column of a missing comma or quote, and what is wrong there.'],
    ['check', 'Changes no value', 'Only the space between values changes. Long numbers and repeated names stay as they are.'],
    ['tree', 'Folds', 'Fold objects and lists, one by one or all at once, and see how much is in them.'],
    ['search', 'Search', 'Find any text, also in what is folded, and step through the matches.'],
    ['copy', 'Copy or save', 'With 2 or 4 spaces, with tabs, or minified on a single line.'],
  ]
</script>

<StartPage
  title="Format and check JSON"
  hint="or drop one here, or paste JSON anywhere on this page"
  formats={['.json', '.txt']}
  limit="Up to 100 MB"
  intro="Paste the JSON of a REST response, a log message or a data page, or open a file that has it."
  promises={PROMISES}
  parts={{ title: 'JSON that you can read and trust', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  also={{ label: 'Paste or type JSON', icon: 'edit', run: write }}
  sampleLabel="Try with sample JSON"
  {sample}
  bind:chooser
  {pick}
  {error}
>
  <Questions title="Questions about the JSON formatter">
    <Question title="Is my JSON uploaded?" open>No. It is read and laid out in your browser. The site has no server that could get it, keeps no copy, and the browser blocks this page from sending it anywhere.</Question>
    <Question title="Does formatting change my data?">No. Many formatters read the values and write them again, which rounds numbers of more than about 16 digits, turns 1.0 into 1 and drops a name that is there twice. This one only changes the space between values.</Question>
    <Question title="When is it formatted?">At once when you paste or open it, and when you leave the editor after typing. You can switch that off in View settings, and press Format instead.</Question>
    <Question title="What counts as valid?">What the JSON standard allows, and nothing else. Comments, single quotes, a comma after the last value and words such as NaN are mistakes here, as most programs refuse them too.</Question>
    <Question title="How large can it be?">Up to 100 MB. Up to 1 MB and 50,000 lines, counted once it is formatted, can also be edited here. Up to 10 MB can be copied, and more can be saved as a file.</Question>
    <Question title="Can it open several JSON values in one file?">No. A file with a value on each line, also called JSON Lines, is shown as a mistake after the first value.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
