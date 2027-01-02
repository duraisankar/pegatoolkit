<!-- The start page. The build also renders it into the HTML, so it must not touch the browser while rendering. -->
<script lang="ts">
  import { SOURCE } from '#app/project.ts'
  import type { Claim } from '#app/Promises.svelte'
  import Question from '#app/Question.svelte'
  import Questions from '#app/Questions.svelte'
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, sample, create, error }: { pick?: () => void; sample?: () => void; create?: () => void; error?: string } = $props()

  const PROMISES: Claim[] = [
    ['send', 'Requests go straight to your server.', 'From your browser to the address you enter, and only when you press Send.'],
    ['cloudOff', 'We never see them.', 'This app has no backend that requests could pass through.'],
    ['computer', 'Your work stays in this browser.', 'Passwords and tokens are only kept if you choose so.'],
  ]
  const PARTS: [IconName, string, string][] = [
    ['open', 'Postman files', 'Collections, environments and globals, also in one zip. Export them again at any time.'],
    ['syntax', 'Variables', 'Switch between Dev, Test and Production. A variable without a value stops the request.'],
    ['lock', 'Auth', 'Basic, bearer token, API key and OAuth 2.0 with client credentials, for one request or a whole folder.'],
    ['details', 'All kinds of bodies', 'JSON, XML and other text, forms, files, or one file as it is.'],
    ['search', 'Responses to read', 'JSON laid out with its values untouched, text search, headers, time and size.'],
    ['copy', 'cURL, both ways', "Paste a command from your browser's developer tools, or copy any request as one."],
  ]
</script>

<StartPage
  title="Call REST APIs from your browser"
  hint="or drop Postman collections and environments here"
  formats={['.json', '.zip']}
  limit="Up to 100 MB each"
  intro="Import what you exported from Postman, or start with an empty request. The server you call has to allow this site (CORS), as a browser asks it first."
  promises={PROMISES}
  parts={{ title: 'Your Postman collections, without Postman', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  sampleLabel="Try with sample requests"
  {sample}
  also={{ label: 'Start with a new request', icon: 'plus', run: create }}
  {pick}
  {error}
>
  <Questions title="Questions about the REST client">
    <Question title="How do I get my collections out of Postman?" open>In Postman, open the options of a collection, choose Export, and then Collection v2.1. Environments have an Export of their own. Drop the files on this page.</Question>
    <Question title="What are the sample requests?">A small collection to try this page with: parameters, JSON, a form, XML and auth. Loading it sends nothing. When you press Send, the request goes to httpbin.org, a public test service that others run and that answers with what it was sent. Do not put real data in them.</Question>
    <Question title="Why does a request fail here that works in Postman?">A browser asks the server whether this site may read its answer. That is called CORS. If the server does not allow it, the browser hides the answer and does not say why. Postman is not a web page, so it does not have to ask. In Pega, a CORS policy can allow this site for your endpoint. Otherwise, copy the request as a cURL command and run it in a terminal.</Question>
    <Question title="Can I call a Pega system on my computer or network?">Yes, if it allows this site with CORS. The browser asks you first whether this site may connect to your local network. An address on the internet has to start with https://.</Question>
    <Question title="Who can see my requests?">The server you send them to, and no one else. They go straight from your browser to it. This site has no server that they pass through, and it counts and logs nothing.</Question>
    <Question title="What is kept in my browser?">Collections, environments and the last 100 requests, without their responses and without the bodies of saved examples. Passwords, tokens and variables marked as secret are left out, unless you choose to keep them. A secret that is written in a path, a text body, a script or a note can't be told apart, so put it in a variable.</Question>
    <Question title="Does it run the scripts of a collection?">No. Scripts and tests are kept, shown and exported again, but not run. If a script gets your token, use OAuth 2.0 in Auth instead, or paste the token.</Question>
    <Question title="What else of Postman is missing?">GraphQL, web sockets, gRPC, cookies, the collection runner, mock servers and sharing with a team. Auth such as Digest, NTLM and AWS can't be used either. What a collection has of these is kept and exported again.</Question>
    <Question title="Is this an official Pega or Postman tool?">No. It is not affiliated with or endorsed by Pegasystems or Postman.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
