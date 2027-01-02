<!-- Checks the signature with a secret or key that the user enters. -->
<script lang="ts">
  import { COLOURS } from './colours.ts'
  import { app } from './state.svelte.ts'

  $effect(() => void app.verify())
  const secret = $derived(app.needs?.is === 'secret')
</script>

{#if app.token && app.needs}
  <section aria-labelledby="signature-title">
    <h2 id="signature-title" class="font-semibold {app.needs.is === 'nothing' ? '' : COLOURS.signature}">Check the signature</h2>
    {#if app.needs.is === 'nothing'}<p class="text-soft mt-1">{app.needs.why}</p>
    {:else}
      <p id="key-hint" class="text-soft mt-1">
        {#if secret}{app.token.alg} uses a secret that the issuer and the receiver share.
        {:else}{app.token.alg} needs the public key of the issuer. Paste the key or certificate in PEM form, or a JWK or JWK set, as the issuer has at its <code class="font-mono text-xs">jwks_uri</code>. This page can't load it for you.{/if}
      </p>
      {#if secret}
        <div class="mt-2 flex items-start gap-2">
          <textarea class="field-text min-w-0 flex-1 font-mono text-xs wrap-anywhere {app.form === 'jwk' ? '' : 'masked'}" rows="1" spellcheck="false" autocomplete="off" placeholder="Secret" aria-label="Secret" aria-describedby="key-hint" bind:value={app.secret}></textarea>
          <select class="field shrink-0" aria-label="How the secret is written" title="How the secret is written" bind:value={app.form}>
            <option value="text">Text</option>
            <option value="base64">Base64</option>
            <option value="jwk">JWK</option>
          </select>
        </div>
      {:else}
        <textarea class="border-line bg-page mt-2 block h-32 w-full resize-y rounded border px-2 py-1 font-mono text-xs leading-5 wrap-anywhere" spellcheck="false" autocomplete="off" placeholder="-----BEGIN PUBLIC KEY-----" aria-label="Public key, certificate, JWK or JWK set" aria-describedby="key-hint" bind:value={app.key}></textarea>
      {/if}
      <div class="mt-2 space-y-1" role="status">
        {#if app.check?.is === 'unknown'}<p class="text-warn">{app.check.why}</p>
        {:else if app.check}
          <p class="font-semibold {app.check.is === 'right' ? 'text-diff' : 'text-bad'}">{app.check.is === 'right' ? `The signature fits this ${secret ? 'secret' : 'key'}.` : `The signature does not fit this ${secret ? 'secret' : 'key'}.`}</p>
          {#if app.check.is === 'wrong'}<p>The {secret ? 'secret' : 'key'} is another one, or the token was changed after it was signed.</p>{/if}
          {#each app.check.notes as note (note)}<p class="text-warn">{note}</p>{/each}
        {/if}
      </div>
    {/if}
  </section>
{/if}
