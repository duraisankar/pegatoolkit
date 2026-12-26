<script lang="ts">
  import { untrack } from 'svelte'
  import { PROBLEM } from '../../core/filter.ts'
  import { Flag, readEvent, type Trace } from '../../core/trace.ts'
  import { bytes, placeOf } from '../columns.ts'
  import { wantedProperties } from '../../core/query.ts'
  import Marked from '../Marked.svelte'
  import { app, UNREADABLE } from '../state.svelte.ts'
  import CopyXml from './CopyXml.svelte'
  import { foundIn, NOTHING, shareFound } from './found.ts'
  import MessageBox from './MessageBox.svelte'
  import { errorFields, errorTexts } from './messages.ts'
  import { PAGES } from './pages.ts'
  import PageValues from './PageValues.svelte'
  import { parseXml } from './xml.ts'
  import XmlNode from './XmlNode.svelte'

  let { t, row, tab }: { t: Trace; row: number; tab: string } = $props()
  const page = $derived(PAGES.find((p) => p.id === tab))
  const LIMIT = 1_000_000

  const event = $derived(app.partOf(t, row))

  /** The event read last, which stays until the next one is here. Its text is null when it can't be read. */
  let read = $state.raw<{ event: number; text: string | null } | null>(null)
  const xml = $derived(read && read.text !== null ? { event: read.event, text: read.text } : null)
  let whole = $state(false)

  $effect(() => {
    const i = event
    whole = false
    if (i < 0) return
    let stale = false
    readEvent(t, i).then(
      (text) => !stale && (read = { event: i, text }),
      () => !stale && (read = { event: i, text: null }),
    )
    return () => (stale = true)
  })

  let body: HTMLDivElement | undefined = $state()
  // Another tab starts at its top. Not tracking `body`, as this would then also run when the panel appears, and undo the scrolling to a match.
  $effect(() => {
    tab
    untrack(() => body)?.parentElement!.scrollTo(0, 0)
  })
  // Bring the first match inside a found event into view.
  $effect(() => {
    if (xml && app.query) body?.querySelector('mark')?.scrollIntoView({ block: 'center' })
  })

  const root = $derived(!xml ? null : parseXml(xml.text))
  const wanted = $derived(wantedProperties(app.query))
  const found = $derived(root ? foundIn(root, wanted) : NOTHING)
  shareFound(() => found)
  const kids = $derived(root ? [...root.children] : [])
  const flags = $derived(xml ? t.flags[xml.event] : 0)
  const errors = $derived(errorFields(kids, (flags & PROBLEM) !== 0))
</script>

{#if event < 0}
  <p class="text-soft p-4">Select an event to see its details.</p>
{:else if read?.text === null}
  <p class="text-bad p-4" role="alert">{UNREADABLE}</p>
{:else if xml}
  {#if app.view === 'compare'}
    <div class="bg-page border-line sticky top-0 flex items-center justify-between gap-2 border-b px-3 py-1">
      <span class="text-soft">{placeOf(t, event)}</span>
      <CopyXml {t} {event} />
    </div>
  {/if}
  <div bind:this={body} class="text-xs">
  {#if !root}
    <p class="text-warn px-4 pt-3">This event isn't valid XML, so here is its raw text.</p>
    <pre class="p-4 font-mono text-xs break-words whitespace-pre-wrap"><Marked text={whole ? xml.text : xml.text.slice(0, LIMIT)} /></pre>
    {#if !whole && xml.text.length > LIMIT}
      <button class="btn mx-4 mb-4" onclick={() => (whole = true)}>Show all {bytes(xml.text.length)}</button>
    {/if}
  {:else}
    {#key xml.event}
      {#if page}
        {#key page}<PageValues {root} {page} />{/key}
      {:else}
        {#if errors.length}
          <MessageBox title={(flags & PROBLEM) === Flag.warn ? 'Warning' : 'Error'} messages={errors.map((el) => ({ property: el.tagName, texts: errorTexts(el) }))} />
        {/if}
        <dl class="mb-3 {errors.length ? 'border-line mt-3 border-t' : ''}">
          {#each kids as kid}<XmlNode el={kid} open={false} marked={errors} />{/each}
        </dl>
      {/if}
    {/key}
  {/if}
  </div>
{/if}
