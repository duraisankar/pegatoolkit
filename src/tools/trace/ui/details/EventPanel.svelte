<script lang="ts">
  import { readEvent, type Trace } from '../../core/trace.ts'
  import { bytes, placeOf } from '../columns.ts'
  import { wantedProperties } from '../../core/query.ts'
  import Marked from '../Marked.svelte'
  import { app, unreadable } from '../state.svelte.ts'
  import CopyXml from './CopyXml.svelte'
  import { foundIn, NOTHING, shareFound } from './found.ts'
  import { PAGES } from './pages.ts'
  import PageValues from './PageValues.svelte'
  import { parseXml } from './xml.ts'
  import XmlNode from './XmlNode.svelte'

  let { t, row, tab }: { t: Trace; row: number; tab: string } = $props()
  const page = $derived(PAGES.find((p) => p.id === tab))
  const LIMIT = 1_000_000

  const event = $derived(app.partOf(t, row))

  let xml = $state.raw<{ event: number; text: string } | null>(null)
  let failed = $state(false)
  let whole = $state(false)

  $effect(() => {
    const i = event
    whole = false
    if (i < 0) return
    let stale = false
    readEvent(t, i).then(
      (text) => !stale && ((failed = false), (xml = { event: i, text })),
      () => !stale && (failed = true),
    )
    return () => (stale = true)
  })

  let body: HTMLDivElement | undefined = $state()
  // Another tab starts at its top.
  $effect(() => {
    tab
    if (body) body.parentElement!.scrollTop = 0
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
</script>

{#if failed}
  <p class="text-bad p-4" role="alert">{unreadable(t)}</p>
{:else if event < 0}
  <p class="text-soft p-4">Select an event to see its details.</p>
{:else if xml}
  {#if app.view === 'compare'}
    <div class="bg-page border-line sticky top-0 flex items-center justify-between gap-2 border-b px-3 py-1">
      <span class="text-soft">{placeOf(t, event)}</span>
      <CopyXml {t} {event} />
    </div>
  {/if}
  <div bind:this={body}>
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
        <dl class="py-2">
          {#each kids as kid}<XmlNode el={kid} open={false} />{/each}
        </dl>
      {/if}
    {/key}
  {/if}
  </div>
{/if}
