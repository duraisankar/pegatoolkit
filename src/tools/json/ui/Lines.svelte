<!-- The JSON laid out. Only the lines in view are drawn, as there can be millions. -->
<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { MAX_COPY } from '#shared/core/copying.ts'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { show } from '../core/find.ts'
  import { type Laid, lineOf, nameIn, textBetween } from '../core/lay.ts'
  import { finder } from './finder.svelte.ts'
  import Fold from './Fold.svelte'
  import LineNumber from './LineNumber.svelte'
  import Pieces from './Pieces.svelte'
  import { app } from './state.svelte.ts'

  let { laid }: { laid: Laid } = $props()

  /** Characters of a line that are drawn. A longer one would stop the page. */
  const LONG = 5000
  /** With this many rows or less all are drawn, so that the mouse can select over them. */
  const FEW = 1000

  const rows = $derived(app.folds.rows)
  const scroller = new Scroller(() => rows)
  const few = $derived(rows <= FEW)
  const first = $derived(few ? 0 : scroller.first)
  const last = $derived(few ? rows : Math.min(rows, scroller.last))
  const digits = $derived(laid.ends.length.toLocaleString('en').length)
  /** Whether everything is selected, also what is not drawn. */
  let all = $state(false)

  const drawn = $derived.by(() => {
    const { folds, indent } = app
    return Array.from({ length: Math.max(0, last - first) }, (_, i) => {
      const line = folds.lineOf(first + i)
      const text = lineOf(laid, line)
      const now = finder.now?.line === line ? finder.now.nth : -1
      const folded = folds.isFolded(line)
      return {
        line,
        indent: indent.repeat(laid.depths[line]),
        ...show(text, nameIn(text), finder.pattern, now, LONG),
        end: laid.ends[line],
        folded,
        inside: folded ? folds.count(line) : 0,
        closing: folded ? lineOf(laid, laid.ends[line]) : '',
      }
    })
  })

  onMount(() => {
    scroller.scrollTo(app.top)
  })
  $effect(() => {
    app.top = scroller.top
  })
  $effect(() => {
    void rows
    untrack(() => scroller.settle())
  })
  $effect(() => {
    void laid
    all = false
  })

  // Goes to the match that the user is at, and opens what it is folded in.
  $effect(() => {
    const { now } = finder
    if (!now) return
    untrack(() => {
      app.fold((folds) => folds.reveal(now.line))
      scroller.jump(app.folds.rowOf(now.line))
    })
    // Two frames: one until it is scrolled to, and one until it is drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.box?.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })))
  })

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') all = false
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      getSelection()?.empty()
      all = true
    }
    if (e.target !== scroller.box || e.ctrlKey || e.metaKey || e.altKey) return
    // The browser would skip lines in a long list, where the scrollbar stands for more than it can show.
    const page = scroller.view - ROW
    const to = { ArrowDown: scroller.top + ROW, ArrowUp: scroller.top - ROW, PageDown: scroller.top + page, PageUp: scroller.top - page, ' ': scroller.top + (e.shiftKey ? -page : page), Home: 0, End: scroller.full }[e.key]
    if (to === undefined) return
    e.preventDefault()
    scroller.scrollTo(to)
  }

  /** Copies the text itself: with what is folded, and without what only the page shows. */
  function oncopy(e: ClipboardEvent) {
    const text = all ? whole() : selected()
    if (text === undefined) return
    e.preventDefault()
    if (text === null) app.tooMuch()
    else e.clipboardData?.setData('text/plain', text)
  }
  const whole = () => textBetween(laid, app.indent, { line: 0, at: 0 }, { line: laid.ends.length - 1, at: Infinity }, MAX_COPY)
  function selected(): string | null | undefined {
    const selection = getSelection()
    if (!selection || selection.isCollapsed) return
    const range = selection.getRangeAt(0)
    const touched = [...scroller.box.querySelectorAll<HTMLElement>('[data-line]')].filter((row) => range.intersectsNode(row))
    if (!touched.length) return
    const place = (row: HTMLElement, node: Node, offset: number) => {
      const line = Number(row.dataset.line)
      const { indent, before, folded, end } = drawn.find((d) => d.line === line)!
      const text = new Range()
      text.selectNodeContents(row.querySelector('[data-text]')!)
      const side = text.comparePoint(node, offset)
      if (side < 0) return { line, at: 0 }
      if (side > 0) return { line: folded ? end : line, at: Infinity }
      text.setEnd(node, offset)
      const at = text.toString().length
      return { line, at: at > indent.length ? at + before : at }
    }
    return textBetween(laid, app.indent, place(touched[0], range.startContainer, range.startOffset), place(touched.at(-1)!, range.endContainer, range.endOffset), MAX_COPY)
  }
</script>

{#snippet left(count: number)}<span class="text-warn bg-warn-row mx-1 rounded px-1 select-none" title="Copy and Save have all of this line">{count.toLocaleString('en')} more characters</span>{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={scroller.box}
  bind:clientHeight={null, (h) => (scroller.height = h! + HEAD)}
  class="min-h-0 min-w-0 flex-1 text-soft overflow-auto font-mono text-sm [font-size-adjust:none] whitespace-pre"
  style:scroll-padding-inline="{digits + 7}ch 6ch"
  tabindex="0"
  role="region"
  aria-label="Formatted JSON"
  onscroll={scroller.onscroll}
  onpointerdown={() => (all = false)}
  onfocusout={() => (all = false)}
  {onkeydown}
  {oncopy}
  {@attach scroller.wheel()}
>
  <div class="w-max min-w-full" style:height="{scroller.spacer}px">
    <div class="[tab-size:4] {all ? 'bg-pick' : ''}" style:transform="translateY({few ? 0 : scroller.shift}px)">
      {#each drawn as d (d.line)}
        <div class="flex items-center" style:height="{ROW}px" data-line={d.line}>
          <span class="sticky left-0 z-10 h-full"><LineNumber line={d.line} {digits} /></span>
          {#if d.before}{@render left(d.before)}{/if}
          <span data-text>{d.indent}<Pieces pieces={d.pieces} /></span>
          {#if d.after}{@render left(d.after)}{/if}
          {#if d.end}<Fold line={d.line} end={d.end} />{/if}
          {#if d.folded}
            <span class="mr-1 font-sans text-xs select-none">{d.inside.toLocaleString('en')} {d.inside === 1 ? 'value' : 'values'}</span>
            <span class="select-none">{d.closing}</span>
          {/if}
          <span class="w-4 select-none"></span>
        </div>
      {/each}
    </div>
  </div>
</div>
