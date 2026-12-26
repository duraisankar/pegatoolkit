<!-- The row above the events of one request. A click opens or closes it. -->
<script lang="ts">
  import { ROW } from '#shared/ui/scroller.svelte.ts'
  import Arrow from '../Arrow.svelte'
  import { INK, severity } from '../columns.ts'
  import { app } from '../state.svelte.ts'

  let { request, index, current, onclick }: { request: number; index?: number; current: boolean; onclick: () => void } = $props()

  const t = $derived(app.trace!)
  const about = $derived(app.grouped!.list[request])
  const total = $derived(app.totals[request])
  const open = $derived(app.isOpenRequest(request))
  /** Without an index it is the copy that stays at the top, which is only for the mouse. */
  const row = $derived(index === undefined ? {} : { id: `q${request}`, role: 'row', tabindex: -1, 'aria-rowindex': index, 'aria-level': 1, 'aria-expanded': open, 'aria-selected': current })
  const hidden = $derived(open ? null : severity(total.flags))
  const title = $derived(about.dxId ? `Resource: ${t.strings[about.dxPath] || 'unknown'}` : about.interaction ? `Interaction ${t.strings[about.interaction]}` : 'Other events')
  const more = $derived([
    ['Interaction ID', about.dxId],
    // The id of a DX API call ends with its requestor.
    ['Requestor', about.dxId ? 0 : about.requestor],
    ['Node', about.node],
  ].filter((x): x is [string, number] => x[1] !== 0)) // prettier-ignore
</script>

<!-- The keyboard acts on it from the list, which keeps the focus. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  {...row}
  class="request-row relative z-1 cursor-pointer border-y {current ? 'outline-accent outline-2 -outline-offset-2' : ''}"
  style:height="{ROW}px"
  {onclick}
>
  <!-- Stays in view when the columns scroll sideways. -->
  <div class="sticky left-0 flex h-full w-max items-center gap-4 pr-3 pl-1 whitespace-nowrap" role={index === undefined ? undefined : 'gridcell'}>
    <span class="flex items-center font-semibold">
      <span class="{hidden ? INK[hidden] : 'text-soft'} grid w-5 shrink-0 place-items-center" title={hidden ? 'Contains problems' : undefined}><Arrow {open} /></span>{title}
      {#if hidden}<span class="sr-only">Contains problems</span>{/if}
    </span>
    <span>{total.events.toLocaleString()} {total.events === 1 ? 'event' : 'events'}</span>
    {#each more as [label, id] (label)}<span><span class="text-soft">{label}:</span> {t.strings[id]}</span>{/each}
  </div>
</div>
