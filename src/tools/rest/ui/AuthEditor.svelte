<!-- The authorization of a request, folder or collection. -->
<script lang="ts">
  import { isSecretOfAuth, KINDS, labelOf, type Param, paramOf, setParam, TOKEN_PARAMS, valueIn, authFor } from '../core/auth.ts'
  import { type Auth, nameOf, type Node } from '../core/postman.ts'
  import Secret from './Secret.svelte'
  import { app } from './state.svelte.ts'

  let { node, chain }: { node: Node; chain: Node[] } = $props()
  const id = $props.id()
  /** Where a request has it, and where others do. */
  const holder = $derived(node.request ?? node)
  const auth = $derived(holder.auth ?? null)
  const around = $derived(authFor(chain.slice(0, -1)))
  const kind = $derived(KINDS.find((k) => k.type === auth?.type))
  const grant = $derived(auth?.type === 'oauth2' ? valueIn(auth, { key: 'grant_type', label: '' }) : '')

  let getting: AbortController | null = $state.raw(null)
  let said = $state.raw<{ for: Auth; failed: boolean; text: string } | null>(null)

  function choose(type: string) {
    if (type === '') delete holder.auth
    else holder.auth = { ...holder.auth, type, [type]: holder.auth?.[type] ?? [] }
  }
  async function getToken() {
    const on = auth!
    getting = new AbortController()
    said = null
    const out = await app.getToken(on, getting.signal)
    getting = null
    said = { for: on, ...out }
  }
</script>

{#snippet field(param: Param)}
  <div class="flex items-start gap-3">
    <label class="text-soft w-32 shrink-0 pt-1" for="{id}-{param.key}">{param.label}</label>
    {#if param.choices}
      <select id="{id}-{param.key}" class="field" value={valueIn(auth!, param)} onchange={(e) => setParam(auth!, param.key, e.currentTarget.value)}>
        {#each param.choices as [value, label] (value)}<option {value}>{label}</option>{/each}
      </select>
    {:else}
      <Secret label={param.label} value={valueIn(auth!, param)} secret={isSecretOfAuth(param.key)} removed={paramOf(auth!, param.key)?.secretRemoved} oninput={(text) => setParam(auth!, param.key, text)} />
    {/if}
  </div>
{/snippet}

<div class="max-w-3xl space-y-3">
  <div class="flex items-center gap-3">
    <label class="text-soft w-32 shrink-0" for="{id}-type">Type</label>
    <select id="{id}-type" class="field" value={auth?.type ?? ''} onchange={(e) => choose(e.currentTarget.value)}>
      {#if chain.length > 1}<option value="">As in the folder or collection</option>{:else if !auth}<option value="">No auth</option>{/if}
      {#each KINDS.filter((k) => auth || chain.length > 1 || k.type !== 'noauth') as k (k.type)}<option value={k.type}>{k.label}</option>{/each}
      {#if auth && !kind}<option value={auth.type}>{labelOf(auth.type)} (not supported)</option>{/if}
    </select>
  </div>
  {#if !auth && chain.length > 1}
    <p>{around && around.auth.type !== 'noauth' ? `Uses ${labelOf(around.auth.type)} of ${nameOf(around.from)}. Change it there.` : 'Nothing around it has auth, so none is sent.'}</p>
  {:else if auth && !kind}
    <p class="text-warn">This type can't be used here. It is kept as it is, and exported again.</p>
  {:else if auth}
    {#each kind!.params as param (param.key)}{@render field(param)}{/each}
    {#if auth.type === 'oauth2'}
      <fieldset class="border-line space-y-3 rounded border p-3">
        <legend class="px-1 font-semibold">Get a token with client credentials</legend>
        {#if grant && grant !== 'client_credentials'}<p class="text-warn">This was set up for another way to get a token ({grant}), which can't be used here. Get the token elsewhere and paste it above, or use client credentials.</p>{/if}
        {#each TOKEN_PARAMS as param (param.key)}{@render field(param)}{/each}
        {#if getting}<button class="btn" type="button" onclick={() => getting?.abort()}>Cancel</button>
        {:else}<button class="btn" type="button" onclick={getToken}>Get token</button>{/if}
        <p class="wrap-anywhere {said?.failed ? 'text-bad' : ''}" role="status">{said?.for === auth ? said.text : ''}</p>
      </fieldset>
    {/if}
  {/if}
</div>
