<!-- The start page. The build also renders it into the HTML, so it must not touch the browser while rendering. -->
<script lang="ts">
  import { SOURCE } from '#app/project.ts'
  import type { Claim } from '#app/Promises.svelte'
  import Question from '#app/Question.svelte'
  import Questions from '#app/Questions.svelte'
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, sample, error, chooser = $bindable() }: { pick?: () => void; sample?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PROMISES: Claim[] = [
    ['cloudOff', 'Nothing is sent to a server.', 'This app has no backend. Its code runs only on your computer.'],
    ['storageOff', 'Tokens and keys are not stored.', 'They are gone when you close them or leave the page.'],
    ['computer', 'All processing is client-side.', 'Decoding and checking signatures happen in your browser.'],
  ]
  const PARTS: [IconName, string, string][] = [
    ['table', 'Explains the claims', 'What iss, aud, azp and others mean, beside their values.'],
    ['time', 'Reads the times', 'When the token was issued and when it expires, in your time zone and in UTC.'],
    ['lock', 'Checks the signature', 'With a shared secret, a public key, a certificate, or the JWK set of the issuer.'],
    ['search', 'Finds the token', 'Paste a whole header, the response of a token endpoint or a log line.'],
    ['problem', 'Says what is wrong', 'A part that is missing, a time in milliseconds, a claim that is there twice.'],
    ['check', 'Changes no value', 'Values are shown exactly as they are written in the token.'],
  ]
</script>

<StartPage
  title="Decode and check a JWT"
  hint="Paste one anywhere on this page, or drop a text file that has one"
  formats={[]}
  intro="For access tokens, ID tokens and the assertions of OAuth 2.0 and OpenID Connect, such as those that Pega gets or makes."
  promises={PROMISES}
  parts={{ title: 'See why a token is refused', items: PARTS }}
  zone={tool.zone}
  tint={tool.tint}
  label="Paste or type a token"
  icon="edit"
  sampleLabel="Try with sample token"
  {sample}
  bind:chooser
  {pick}
  {error}
>
  <Questions title="Questions about the JWT decoder">
    <Question title="Is my token uploaded?" open>No. It is decoded in your browser. The site has no server that could get it, keeps no copy, and the browser blocks this page from sending it anywhere.</Question>
    <Question title="Does decoding a token mean that it is genuine?">No. Anyone can read a token, and anyone can make one that looks right. Only the signature shows who made it, so enter the key of the issuer to check it. Until you do, the page says that the signature is not checked.</Question>
    <Question title="Where do I find the key?">For algorithms that start with HS, it is the secret that both sides share. For the others, it is the public key of the issuer. Most identity providers list theirs at the jwks_uri in their OpenID Connect configuration. Open that address, and paste what it shows.</Question>
    <Question title="Which algorithms can it check?">HS256, RS256, PS256 and ES256, each also with 384 and 512, and EdDSA with Ed25519.</Question>
    <Question title="If the signature fits, will a server accept the token?">Not always. A server also looks at the issuer, the audience, the times and often the scopes. Compare those with what it is set up to expect. Its clock can also differ from that of your computer, which this page goes by.</Question>
    <Question title="Why does it say that my access token is not a JWT?">Many servers give out access tokens that are only a reference. There is nothing in them to read: only the server that issued one knows what it stands for.</Question>
    <Question title="Can it decrypt tokens?">No. Of an encrypted token, which has five parts, it shows the header.</Question>
    <Question title="Is it open source?">Yes, under the Apache 2.0 licence. The <a href={SOURCE}>source is on GitHub</a>.</Question>
  </Questions>
</StartPage>
