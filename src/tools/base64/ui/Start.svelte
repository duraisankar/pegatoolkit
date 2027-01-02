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
    ['storageOff', 'Your text and files are not stored.', 'They are gone when you close them or leave the page.'],
    ['computer', 'All processing is client-side.', 'Encoding and decoding happen in your browser.'],
  ]
  const PARTS: [IconName, string, string][] = [
    ['swap', 'Works both ways', 'Text or a file to Base64, and Base64 back to the text or file.'],
    ['open', 'Takes any file', 'Get the Base64 of an attachment for a REST request, or the attachment out of a response.'],
    ['copy', 'Paste and copy', 'Paste anywhere on the page, see the result as you type, and copy or save it.'],
    ['page', 'Knows common files', 'PDF, pictures, and Word and Excel files are saved with the right ending.'],
    ['problem', 'Says what is wrong', 'The place of a character that does not belong, and whether the text was cut off.'],
    ['syntax', 'Writes what you need', 'Standard, URL-safe, as a data URL, or in lines for mail and certificates.'],
  ]
</script>

<StartPage
  title="Encode and decode Base64"
  label="Choose a file"
  hint="or drop one here, or paste text or Base64 anywhere on this page"
  formats={[]}
  limit="Up to 500 MB"
  intro="For the attachments, credentials and certificates in REST requests, responses and logs. Any file can be encoded."
  promises={PROMISES}
  parts={{ title: 'Base64 that you can rely on', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  also={{ label: 'Paste or type text', icon: 'edit', run: write }}
  sampleLabel="Try with sample Base64"
  {sample}
  bind:chooser
  {pick}
  {error}
>
  <Questions title="Questions about the Base64 converter">
    <Question title="Is my text or file uploaded?" open>No. It is converted in your browser. The site has no server that could get it, keeps no copy, and the browser blocks this page from sending it anywhere.</Question>
    <Question title="How does it know whether to encode or decode?">You choose, with Encode and Decode at the top. Only what you paste or open on this start page is looked at first: if it seems to be Base64, it is decoded. The page then says so, and a button does the opposite.</Question>
    <Question title="Is Base64 encryption?">No. Anyone can decode it, without a key. A password in Base64, such as in a Basic authorization header, is as readable as plain text.</Question>
    <Question title="What is URL-safe Base64?">It has - and _ in place of + and /, which have a meaning in URLs, and no = at the end. JSON Web Tokens use it. Decoding takes both kinds.</Question>
    <Question title="Which encoding does text have?">Text is encoded as UTF-8. To encode it in another way, save it as a file with that encoding and open the file, as the bytes of a file are never changed. Decoded text can be shown as UTF-8, UTF-16 or Windows-1252.</Question>
    <Question title="Why do I get another result than elsewhere?">Most often because of line breaks: Windows ends a line with two characters, and other systems with one. When your text has line breaks, you can choose which ones are encoded. A space or line break at the end counts too.</Question>
    <Question title="How much can it convert?">Files of up to 500 MB. Of a long result, the first 200,000 characters or bytes are shown. Up to 10 MB can be copied, and all of it can be saved as a file.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
