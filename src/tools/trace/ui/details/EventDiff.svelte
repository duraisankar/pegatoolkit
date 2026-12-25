<script lang="ts">
  import { diffProps, type PropDiff } from '../../core/event-diff.ts'
  import { END } from '../../core/event-types.ts'
  import { lineOf } from '../../core/extract.ts'
  import { readEvent } from '../../core/trace.ts'
  import { titleOf } from '../columns.ts'
  import { app, unreadable } from '../state.svelte.ts'
  import DiffNode from './DiffNode.svelte'
  import { pair } from './pair.svelte.ts'
  import PartSwitch from './PartSwitch.svelte'
  import { parseXml, toProp } from './xml.ts'

  const t = $derived(app.trace!)
  const chosen = $derived(pair.events!)
  /** Two whole begin and end pairs can be compared by their begins or their ends. */
  const both = $derived(chosen.every((i) => t.partner[i] > i))
  const events = $derived(both && app.showEnd ? chosen.map((i) => t.partner[i]) : [...chosen])
  let onlyChanges = $state(true)
  let diff = $state.raw<PropDiff | null>(null)
  let failed = $state('')

  /** Null when one of them isn't valid XML. */
  function compare(xml: string[]): PropDiff | null {
    const [l, r] = xml.map(parseXml)
    return l && r && diffProps(toProp(l), toProp(r))
  }

  $effect(() => {
    const [a, b] = events
    let stale = false
    failed = ''
    Promise.all([readEvent(t, a), readEvent(t, b)]).then(
      (xml) => {
        if (stale) return
        diff = compare(xml)
        if (!diff) failed = 'One of these events is not valid XML, so they can’t be compared.'
      },
      () => !stale && ((diff = null), (failed = unreadable(t))),
    )
    return () => (stale = true)
  })

  const label = (i: number) => `Line ${lineOf(t, i)}${t.partner[i] >= 0 ? (t.kind[i] === END ? ', end' : ', begin') : ''}`
  const shown = $derived(diff ? diff.kids.filter((k) => !onlyChanges || k.changed > 0) : [])
</script>

<div class="bg-page border-line sticky top-0 z-10 border-b">
  <div class="flex flex-wrap items-center gap-2 px-3 py-1">
    {#if both}
      <PartSwitch />
    {/if}
    <button class="btn" aria-pressed={onlyChanges} onclick={() => (onlyChanges = !onlyChanges)}>Only differences</button>
    {#if diff}<span class="text-soft" role="status">{diff.changed === 0 ? 'These events are the same.' : `${diff.changed.toLocaleString()} ${diff.changed === 1 ? 'value differs' : 'values differ'}`}</span>{/if}
    <button class="btn ml-auto" onclick={() => pair.close()}>Close</button>
  </div>
  <div class="diff-row py-1">
    <span class="text-soft pl-5">Property</span>
    {#each events as i, k (k)}
      <button class="min-w-0 truncate text-left font-semibold hover:underline" title="{label(i)}: {titleOf(t, i)}" onclick={() => app.goTo(i)}>{label(i)}: {titleOf(t, i)}</button>
    {/each}
  </div>
</div>
{#if failed}
  <p class="text-bad p-4" role="alert">{failed}</p>
{:else if diff}
  {#key diff}
    <div class="py-1">
      {#each shown as node}<DiffNode {node} {onlyChanges} />{/each}
    </div>
  {/key}
{/if}
