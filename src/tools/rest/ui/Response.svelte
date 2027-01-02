<!-- What came back. Always shown as text, never as a page. -->
<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import { drag } from '#shared/ui/drag.ts'
  import { download } from '#shared/ui/download.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import { fileName, show, SHOWN } from '../core/answer.ts'
  import { nameOf } from '../core/postman.ts'
  import { app } from './state.svelte.ts'

  const MARKED = 5000
  const result = $derived(app.result?.of === app.shown?.node ? app.result : null)
  const answer = $derived(result?.is === 'answer' ? result.answer : null)
  const body = $derived(result?.is === 'answer' ? show(result.text, app.layout.laidOut) : null)
  const size = (n: number) => (n < 1000 ? `${n} bytes` : n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`)

  let part = $state<'body' | 'headers'>('body')
  let box: HTMLElement | undefined = $state()
  let pre: HTMLElement | undefined = $state()
  let finding = $state('')
  /** Where the text was found, in what is shown. */
  const found = $derived.by(() => {
    if (!finding || !body?.parts) return []
    const pattern = new RegExp(finding.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    return [...body.parts.map((p) => p.text).join('').matchAll(pattern)].map((m) => [m.index, m.index + m[0].length]) // prettier-ignore
  })
  let at = $derived(found.length ? 0 : -1)

  // Marked without changing the page's elements, as a match can run over several.
  $effect(() => {
    CSS.highlights.delete('found')
    CSS.highlights.delete('found-now')
    if (!pre || at < 0) return
    const nodes: [Text, number][] = []
    let length = 0
    for (const walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT); walk.nextNode(); ) {
      nodes.push([walk.currentNode as Text, length])
      length += (walk.currentNode as Text).length
    }
    const place = (offset: number, end: boolean): [Text, number] => {
      let [low, high] = [0, nodes.length - 1]
      while (low < high) {
        const middle = (low + high + 1) >> 1
        if (end ? nodes[middle][1] < offset : nodes[middle][1] <= offset) low = middle
        else high = middle - 1
      }
      return [nodes[low][0], offset - nodes[low][1]]
    }
    const range = ([start, end]: number[]) => {
      const r = new Range()
      r.setStart(...place(start, false))
      r.setEnd(...place(end, true))
      return r
    }
    CSS.highlights.set('found', new Highlight(...found.slice(0, MARKED).map(range)))
    const now = range(found[at])
    const mark = new Highlight(now)
    mark.priority = 1
    CSS.highlights.set('found-now', mark)
    const [r, b] = [now.getBoundingClientRect(), box!.getBoundingClientRect()]
    if (r.top < b.top || r.bottom > b.bottom) box!.scrollTop += r.top - b.top - b.height / 3
  })
  const step = (by: number) => found.length && (at = (at + by + found.length) % found.length)

  const clamp = (h: number) => Math.max(100, Math.min(innerHeight - 320, h))
  function pull(e: PointerEvent) {
    const from = app.layout.response + e.clientY
    drag(e, (m) => (app.layout.response = clamp(from - m.clientY)), () => app.settings.saveLayout()) // prettier-ignore
  }
  function resize(e: KeyboardEvent) {
    const by = e.key === 'ArrowUp' ? 24 : e.key === 'ArrowDown' ? -24 : 0
    if (!by) return
    e.preventDefault()
    app.layout.response = clamp(app.layout.response + by)
    app.settings.saveLayout()
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="hover:bg-accent focus-visible:bg-accent bg-line h-1 shrink-0 cursor-row-resize touch-none" role="separator" aria-orientation="horizontal" aria-label="Height of the response" aria-valuenow={app.layout.response} tabindex="0" onpointerdown={pull} onkeydown={resize}></div>
<section class="flex max-h-[calc(100%-16rem)] min-h-24 shrink-0 flex-col" style:height="{app.layout.response}px" aria-label="Response">
  <header class="bg-chrome border-line flex min-h-10 flex-wrap items-center gap-2 border-b px-4 py-1">
    <h2 class="font-semibold">Response</h2>
    <p class="flex items-center gap-3" role="status">
      {#if app.sending}<span class="text-soft">{app.sending.of === app.shown?.node ? 'Sending' : `Sending ${nameOf(app.sending.of)}`}…</span>
      {:else if answer}
        <span class="font-semibold {answer.status >= 400 ? 'text-bad' : answer.status >= 300 ? 'text-warn' : 'text-diff'}">{answer.status} {answer.statusText}</span>
        <span class="text-soft" title="From sending to the last byte">{Math.round(answer.ms).toLocaleString('en')} ms</span>
        <span class="text-soft" title="The body, after the browser unpacked it">{size(answer.body.size)}</span>
      {/if}
    </p>
    {#if app.sending}<button class="btn" type="button" onclick={app.cancel}>Cancel</button>{/if}
    {#if answer && !app.sending}
      <div class="bg-line/50 flex rounded p-0.5" role="group" aria-label="Part of the response">
        <button class="view-tab h-6" type="button" aria-pressed={part === 'body'} onclick={() => (part = 'body')}>Body</button>
        <button class="view-tab h-6" type="button" aria-pressed={part === 'headers'} onclick={() => (part = 'headers')}>Headers ({answer.headers.length})</button>
      </div>
      <div class="ml-auto flex items-center gap-1">
        {#if part === 'body' && body?.parts && body.text}
          <input class="field w-44" type="search" placeholder="Find in what is shown" aria-label="Find in what is shown" autocomplete="off" bind:value={finding} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), step(e.shiftKey ? -1 : 1))} />
          {#if finding}
            <span class="text-soft min-w-16 text-center" role="status" title={found.length > MARKED ? `The first ${MARKED.toLocaleString('en')} are marked` : undefined}>{found.length ? `${(at + 1).toLocaleString('en')} of ${found.length.toLocaleString('en')}` : 'Not found'}</span>
            <button class="btn px-1" type="button" aria-label="Previous match" title="Previous (Shift+Enter)" disabled={!found.length} onclick={() => step(-1)}><Icon name="up" /></button>
            <button class="btn px-1" type="button" aria-label="Next match" title="Next (Enter)" disabled={!found.length} onclick={() => step(1)}><Icon name="down" /></button>
          {/if}
          {#if body.json}<button class="btn" type="button" aria-pressed={app.layout.laidOut} title="Only the space between values changes" onclick={() => ((app.layout.laidOut = !app.layout.laidOut), app.settings.saveLayout())}>Laid out</button>{/if}
          <CopyButton of={body.text} title="Copy the body as it was received" copy={() => app.copy('the response body', body!.text, 'Save it as a file instead.')}>Copy</CopyButton>
        {/if}
        {#if answer.body.size}<button class="btn" type="button" title="Save the body as it was received" onclick={() => download(answer.body, fileName(answer))}><Icon name="save" />Save</button>{/if}
      </div>
    {/if}
  </header>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div bind:this={box} class="min-h-0 flex-1 overflow-y-auto px-4 py-3" tabindex="0" role="region" aria-label="Contents of the response">
    {#if result?.is === 'failed'}
      <p class="text-bad max-w-3xl" role="alert">{result.why}</p>
      {#if !result.why.startsWith('Cancelled')}
        <p class="mt-2 max-w-3xl">To see what the server says, press cURL above and run the command in a terminal. For this page to read it, the server has to send the header <code class="font-mono text-xs">Access-Control-Allow-Origin: {location.origin}</code>. In Pega, a CORS policy does that.</p>
      {/if}
    {:else if answer}
      {#if answer.redirected}<p class="text-warn mb-2 text-xs wrap-anywhere">Redirected. This is the answer of {answer.url}</p>{/if}
      {#if part === 'headers'}
        <p class="text-soft mb-2">A browser shows only the headers that the server lets this site read, so there may be more.</p>
        <dl>{#each answer.headers as [name, value], i (i)}<div class="flex gap-3 py-0.5 font-mono text-xs"><dt class="text-soft w-56 shrink-0 wrap-anywhere">{name}</dt><dd class="min-w-0 wrap-anywhere">{value}</dd></div>{/each}</dl>
      {:else if !answer.body.size}<p class="text-soft">The response has no body.</p>
      {:else if !body!.parts}<p>This is a file and not text{answer.headers.find(([n]) => n === 'content-type') ? ` (${answer.headers.find(([n]) => n === 'content-type')![1]})` : ''}. Save it to open it.</p>
      {:else}
        {#if body!.cutFrom}<p class="text-warn mb-2">Only the first {SHOWN.toLocaleString('en')} of {body!.cutFrom.toLocaleString('en')} characters are shown. Save has all of it.</p>{/if}
        <pre bind:this={pre} class="font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{#each body!.parts as p, i (i)}{#if p.kind === 'name'}<span class="text-accent">{p.text}</span>{:else}{p.text}{/if}{/each}</pre>
      {/if}
    {:else if !app.sending}<p class="text-soft">Press Send to see the response here. It is not stored.</p>{/if}
  </div>
</section>
