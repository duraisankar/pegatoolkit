<!-- What is shown: a request, or the settings of a folder or collection. -->
<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { countBodies } from '../core/examples.ts'
  import { type Collection, countRequests, isFolder, nameOf, scriptsOf, textOf } from '../core/postman.ts'
  import { cutUrl, queryChanged, safeKey, safeValue, setRaw } from '../core/url.ts'
  import AuthEditor from './AuthEditor.svelte'
  import BodyEditor from './BodyEditor.svelte'
  import { onlyOnce } from './keys.ts'
  import Pairs from './Pairs.svelte'
  import { app } from './state.svelte.ts'

  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
  const shown = $derived(app.shown!)
  const node = $derived(shown.node)
  const request = $derived(node.request)
  const info = $derived((node as Partial<Collection>).info)
  const url = $derived(request?.url ?? {})
  const scripts = $derived(scriptsOf(app.chain))
  const examples = $derived(node.response?.length ?? 0)
  const bodies = $derived(examples ? countBodies(node) : { here: 0, gone: 0 })
  const count = (n: number | undefined) => (n ? ` (${n})` : '')

  const tabs = $derived([
    ...(request ? [['params', `Parameters${count((url.query?.length ?? 0) + (url.variable?.length ?? 0))}`]] : []),
    ['auth', 'Auth'],
    ...(request ? [['headers', `Headers${count(request.header?.length)}`], ['body', 'Body']] : info ? [['variables', `Variables${count(node.variable?.length)}`]] : []),
    ['notes', 'Notes'],
    ...(scripts.length ? [['scripts', `Scripts (${scripts.length})`]] : []),
  ]) // prettier-ignore
  let wanted = $state('params')
  const tab = $derived(tabs.some(([t]) => t === wanted) ? wanted : tabs[0][0])

  /** Notes of a collection are in its info, and can have a type beside their text. */
  const noted = $derived(info ?? request ?? node)
  function note(text: string) {
    if (typeof noted.description === 'object' && noted.description) noted.description.content = text
    else noted.description = text
  }
  const problems = $derived(app.tried === node ? (app.outlook?.problems ?? []) : [])
  const busy = $derived(app.sending !== null)
  const edit = (raw: string) => (request!.url = setRaw(url, raw))
  const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' })
</script>

<section class="flex min-h-0 flex-1 flex-col" aria-label={nameOf(node)}>
  <div class="flex flex-wrap items-center gap-2 px-4 pt-3">
    {#if shown.is === 'past'}
      <p class="min-w-0 flex-1 truncate"><strong class="text-sm font-semibold">{nameOf(node)}</strong> <span class="text-soft">as sent {when.format(shown.past.at)}{shown.past.environment ? `, with ${shown.past.environment}` : ''}</span></p>
      <Menu label="Save a copy to a collection">
        {#snippet button()}<Icon name="save" />Save to a collection<Icon name="caret" class="fill-current" />{/snippet}
        {#snippet children(close)}
          <ul class="max-w-80 min-w-48 py-1">
            {#each app.collections as c (c.id)}<li><button class="hover:bg-hover w-full truncate px-3 py-1 text-left" onclick={() => (close(), app.keep(c))}>{c.doc.info.name}</button></li>{/each}
            <li><button class="hover:bg-hover w-full px-3 py-1 text-left" onclick={() => (close(), app.keep())}>A new collection</button></li>
          </ul>
        {/snippet}
      </Menu>
    {:else}
      <input id="node-name" class="field hover:border-line -ml-2 min-w-0 flex-1 border-transparent bg-transparent text-sm font-semibold" aria-label="Name" autocomplete="off" value={nameOf(node)} oninput={(e) => (info ? (info.name = e.currentTarget.value) : (node.name = e.currentTarget.value))} />
      {#if isFolder(node)}<span class="text-soft">{countRequests(node).toLocaleString('en')} {countRequests(node) === 1 ? 'request' : 'requests'}</span>{/if}
    {/if}
  </div>

  {#if request}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <form class="flex items-start gap-2 px-4 pt-2" onkeydown={onlyOnce} onsubmit={(e) => (e.preventDefault(), app.send())}>
      <select class="field h-8 font-semibold" aria-label="Method" value={request.method ?? 'GET'} onchange={(e) => (request.method = e.currentTarget.value)}>
        {#each METHODS as m (m)}<option>{m}</option>{/each}
        {#if !METHODS.includes(request.method ?? 'GET')}<option>{request.method}</option>{/if}
      </select>
      <input class="field h-8 min-w-0 flex-1 font-mono text-xs" aria-label="URL" placeholder="https://example.com/prweb/api/application/v2/cases" spellcheck="false" autocomplete="off" value={url.raw ?? ''} oninput={(e) => edit(e.currentTarget.value)} />
      <button class="bg-accent text-on-accent inline-flex h-8 items-center gap-1.5 rounded px-4 font-semibold hover:opacity-90 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-60" disabled={busy} title={busy ? 'Another request is being sent' : 'Send (Ctrl+Enter)'}><Icon name="send" />Send</button>
      <CopyButton of={app.outlook} class="btn h-8" title="Copy as a cURL command, for a terminal with bash or zsh. Has your passwords and tokens." copy={() => app.copyCurl()}>cURL</CopyButton>
    </form>
    <div class="space-y-1 px-4 pt-1.5 text-xs">
      {#if problems.length}
        <ul class="text-bad bg-bad-row space-y-0.5 rounded px-3 py-1.5" role="alert">{#each problems as p (p)}<li class="wrap-anywhere">{p}</li>{/each}</ul>
      {:else if app.outlook?.ready && app.outlook.ready.url !== url.raw}
        <p class="text-soft truncate" title={app.outlook.ready.url}>Opens <span class="font-mono">{app.outlook.ready.url}</span></p>
      {/if}
      {#if app.outlook?.notes.length}<ul class="text-warn space-y-0.5">{#each app.outlook.notes as n (n)}<li class="wrap-anywhere">{n}</li>{/each}</ul>{/if}
    </div>
  {/if}

  <div class="border-line mt-2 flex gap-1 overflow-x-auto border-b px-4" role="group" aria-label="Parts">
    {#each tabs as [t, label] (t)}
      <button class="-mb-px h-8 border-b-2 px-2 whitespace-nowrap {t === tab ? 'border-accent text-accent font-semibold' : 'text-soft hover:text-ink border-transparent'}" type="button" aria-pressed={t === tab} onclick={() => (wanted = t)}>{label}</button>
    {/each}
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto p-4">
    {#key node}
      {#if tab === 'params' && request}
        <div class="max-w-4xl space-y-5">
          {#if url.variable?.length}
            <section><h2 class="mb-2 font-semibold">In the path</h2><Pairs what="path parameter" fixed rows={url.variable} change={() => {}} /></section>
          {/if}
          <section>
            {#if url.variable?.length}<h2 class="mb-2 font-semibold">After the ?</h2>{/if}
            <Pairs what="parameter" rows={url.query ?? []} key={safeKey} value={safeValue} change={(query) => (request.url = queryChanged({ ...url, query }))} edited={() => (request.url = queryChanged(url))} />
          </section>
          {#if cutUrl(url.raw ?? '').hash !== undefined}<p class="text-soft">What is after the # stays in the browser, as in any link.</p>{/if}
        </div>
      {:else if tab === 'auth'}
        <AuthEditor {node} chain={app.chain} />
      {:else if tab === 'headers' && request}
        <div class="max-w-4xl"><Pairs what="header" rows={request.header ?? []} change={(rows) => (request.header = rows)} /></div>
      {:else if tab === 'body' && request}
        <BodyEditor {request} />
      {:else if tab === 'variables'}
        <div class="max-w-4xl">
          <p class="text-soft mb-3">Write {'{{name}}'} to use one in any request of this collection. An environment with the same name goes before it.</p>
          <Pairs what="variable" variables rows={node.variable ?? []} change={(rows) => (node.variable = rows)} />
        </div>
      {:else if tab === 'notes'}
        <textarea class="field h-full min-h-24 w-full max-w-4xl resize-none py-1.5 leading-5" aria-label="Notes" value={textOf(noted.description)} oninput={(e) => note(e.currentTarget.value)}></textarea>
      {:else if tab === 'scripts'}
        <div class="max-w-4xl space-y-4">
          <p class="text-warn">Scripts are not run here. They are kept as they are, and exported again.</p>
          {#each scripts as s, i (i)}
            <section>
              <h2 class="font-semibold">{s.where} <span class="text-soft font-normal">{s.when}</span></h2>
              <pre class="border-line mt-1 rounded border px-3 py-2 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{s.code}</pre>
            </section>
          {/each}
        </div>
      {/if}
    {/key}
    {#if examples && tab === tabs[0][0]}<p class="text-soft mt-5">{examples} saved {examples === 1 ? 'example is' : 'examples are'} kept and exported again, but not shown.{#if bodies.gone}{' '}The browser does not store responses, so {bodies.gone === 1 ? 'the body of 1 is' : `the bodies of ${bodies.gone} are`} missing.{:else if bodies.here}{' '}Bodies are not stored, so exports have them only until you close the page.{/if}</p>{/if}
  </div>
</section>
