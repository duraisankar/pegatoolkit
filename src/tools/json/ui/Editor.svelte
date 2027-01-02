<!-- Where JSON is pasted and typed. The text field has the text itself, which is not visible. What is above it draws the lines in view with their colours, as a text field has only one. Both need the same font and height of lines. -->
<script lang="ts">
  import { flushSync, onMount, untrack } from 'svelte'
  import { pastedText } from '#shared/core/pasting.ts'
  import { HEAD, ROW, Scroller } from '#shared/ui/scroller.svelte.ts'
  import { show } from '../core/find.ts'
  import { nameIn } from '../core/lay.ts'
  import { placeOf, sameSpot } from '../core/text.ts'
  import { finder } from './finder.svelte.ts'
  import Fold from './Fold.svelte'
  import LineNumber from './LineNumber.svelte'
  import Pieces from './Pieces.svelte'
  import { app } from './state.svelte.ts'

  let field: HTMLTextAreaElement
  const text = $derived(app.text ?? '')
  const lines = $derived(text.split('\n'))
  const scroller = new Scroller(() => lines.length)
  const first = $derived(Math.min(scroller.first, lines.length - 1))
  const last = $derived(Math.min(lines.length, scroller.last))
  const digits = $derived(lines.length.toLocaleString('en').length)
  const drawn = $derived(
    lines.slice(first, last).map((line, i) => {
      const at = first + i
      const space = line.length - line.trimStart().length
      const name = nameIn(line.slice(space))
      return {
        line: at,
        end: (app.neat && app.laid?.ends[at]) || 0,
        // Never cut, as it has to be as long as the line in the text field.
        pieces: show(line, name && space + name, finder.pattern, finder.now?.line === at ? finder.now.nth : -1, Infinity).pieces,
      }
    }),
  )

  onMount(() => {
    scroller.scrollTo(app.top)
    field.setSelectionRange(0, 0)
    field.focus({ preventScroll: true })
  })
  $effect(() => {
    app.top = scroller.top
  })
  $effect(() => {
    void lines.length
    untrack(() => scroller.settle())
  })
  $effect(() => {
    const { now } = finder
    if (!now) return
    untrack(() => scroller.jump(now.line))
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.box?.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })))
  })

  /** Changes the text at once, and then puts the caret where it belongs. The text is scrolled as before. */
  function change(run: () => void, caret: (before: string) => number) {
    const [before, { top }] = [field.value, scroller]
    flushSync(run)
    if (!field?.isConnected) return // it may have become too large to edit
    const at = caret(before)
    field.setSelectionRange(at, at)
    scroller.scrollTo(top)
  }
  /** Lays out the text, and leaves the caret at the same character. */
  export function format() {
    const at = field.selectionEnd
    change(() => app.format(), (before) => sameSpot(before, at, field.value)) // prettier-ignore
  }
  export function clear() {
    change(() => (app.put(''), app.clear()), () => 0) // prettier-ignore
    field.focus()
  }
  export function trySample() {
    change(() => app.trySample(), () => 0) // prettier-ignore
    scroller.scrollTo(0)
    field.focus({ preventScroll: true })
  }
  export function goTo(line: number, column: number) {
    const at = placeOf(field.value, line, column)
    field.focus({ preventScroll: true })
    field.setSelectionRange(at, at + 1)
    scroller.jump(line - 1)
    // As wide as the text before it: the field itself does not tell where a character is.
    const width = field.scrollWidth * ((column - 1) / Math.max(1, ...lines.map((l) => l.length)))
    const { box } = scroller
    if (width < box.scrollLeft || width > box.scrollLeft + box.clientWidth - 120) box.scrollLeft = Math.max(0, width - box.clientWidth / 2)
  }

  function onpaste(e: ClipboardEvent) {
    const pasted = pastedText(e.clipboardData)?.replace(/\r\n?/g, '\n')
    if (!pasted) return
    e.preventDefault()
    const { selectionStart: from, selectionEnd: to, value } = field
    const [before, after] = [value.slice(0, from), value.slice(to)]
    if (!(before + after).trim()) {
      change(() => app.paste(pasted), () => 0) // prettier-ignore
      if (field?.isConnected) scroller.scrollTo(0)
      return
    }
    const end = from + pasted.length
    let room = false
    change(() => (room = app.insert(before + pasted + after)), () => (room ? end : to)) // prettier-ignore
    if (room && app.layout.auto) format()
  }
  function onkeydown(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    const key = e.key.toLowerCase()
    const by = key === 'z' ? (e.shiftKey ? 1 : -1) : key === 'y' ? 1 : 0
    const text = by && app.history.step(by, field.value)
    if (typeof text !== 'string') return
    e.preventDefault()
    const at = field.selectionEnd
    change(() => app.edit(text), (before) => sameSpot(before, at, text)) // prettier-ignore
  }
  /** What was typed is laid out once the user goes on to something else, as it would move under their hands before. */
  function onblur() {
    if (app.layout.auto && app.laid && !app.neat && document.hasFocus()) format()
  }
</script>

<div
  bind:this={scroller.box}
  bind:clientHeight={null, (h) => (scroller.height = h! + HEAD)}
  class="relative min-h-0 min-w-0 flex-1 overflow-auto font-mono text-sm [font-size-adjust:none] [tab-size:4]"
  style:scroll-padding-inline="{digits + 7}ch 6ch"
  onscroll={scroller.onscroll}
>
  <div class="flex min-h-full w-max min-w-full">
    <div class="bg-page sticky left-0 z-10 shrink-0 self-stretch">
      <div style:transform="translateY({first * ROW}px)">
        {#each drawn as d (d.line)}<div style:height="{ROW}px"><LineNumber line={d.line} {digits} wrong={app.problem?.line === d.line + 1} /></div>{/each}
      </div>
    </div>
    <div class="relative flex grow">
      <textarea
        bind:this={field}
        class="caret-ink placeholder:text-soft selection:bg-accent/25 block min-w-full resize-none overflow-hidden bg-transparent pr-12 whitespace-pre text-transparent outline-none [field-sizing:content] [tab-size:4] selection:text-transparent"
        style:line-height="{ROW}px"
        wrap="off"
        aria-label="JSON"
        placeholder="Paste or type JSON here. It is formatted at once."
        spellcheck="false"
        autocomplete="off"
        autocapitalize="off"
        value={text}
        oninput={(e) => (app.history.typed(), app.edit(e.currentTarget.value))}
        {onpaste}
        {onkeydown}
        {onblur}
      ></textarea>
      <!-- Clicks go through it to the text field, but for those on a button. -->
      <div class="text-soft pointer-events-none absolute top-0 left-0 whitespace-pre" style:transform="translateY({first * ROW}px)">
        {#each drawn as d (d.line)}<div data-line={d.line} style:height="{ROW}px" style:line-height="{ROW}px"><span aria-hidden="true"><Pieces pieces={d.pieces} /></span>{#if d.end}<Fold line={d.line} end={d.end} />{/if}</div>{/each}
      </div>
    </div>
  </div>
</div>
