<!-- Everything about the selected entry. -->
<script lang="ts">
  import { drag } from '#shared/ui/drag.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import type { Details } from '../core/engine.ts'
  import { entryText } from '../core/entry.ts'
  import { FIELD, FIELDS, type Field, type FieldId, KINDS } from '../core/fields.ts'
  import { layOut, withHits } from '../core/json.ts'
  import { BARS, clock, day, UNDATED } from './format.ts'
  import Marks from './Marks.svelte'
  import Stack from './Stack.svelte'
  import { logs } from './state.svelte.ts'

  let d = $state.raw<Details | null>(null)
  $effect(() => {
    const row = logs.selected
    if (row < 0) {
      d = null
      return
    }
    logs.client?.ask('details', row).then((found) => {
      if (logs.selected === row) d = found
    })
  })

  const HIDDEN: FieldId[] = ['level', 'exception', 'cause', 'rule', 'group', 'hash']
  const fields = $derived(d ? FIELDS.filter((f) => !HIDDEN.includes(f.id) && d!.fields[f.id]) : [])
  const stack = $derived(d ? /^\s+at |^Caused by/m.test(d.body) : false)
  const json = $derived(d && layOut(d.message))
  const INK = { name: 'text-tool-purple', message: 'font-semibold', rest: '' }

  let copied = $state('')
  async function copy(id: string, text: string) {
    if (!(await logs.copy(text))) return
    copied = id
    setTimeout(() => copied === id && (copied = ''), 1500)
  }

  const clamp = (w: number) => Math.max(320, Math.min(innerWidth - 480, w))
  function pull(e: PointerEvent) {
    const from = logs.layout.panel + e.clientX
    drag(e, (m) => (logs.layout.panel = clamp(from - m.clientX)), () => logs.settings.saveLayout()) // prettier-ignore
  }
  function resize(e: KeyboardEvent) {
    const by = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0
    if (!by) return
    e.preventDefault()
    logs.layout.panel = clamp(logs.layout.panel + by)
    logs.settings.saveLayout()
  }
</script>

{#snippet value(id: FieldId, text: string)}
  <div class="group hover:bg-hover relative flex gap-3 py-0.5 pr-2 pl-4">
    <dt class="text-soft w-28 shrink-0">{(FIELD[id] as Field).label}</dt>
    <dd class="min-w-0 flex-1 wrap-anywhere"><Marks {text} /></dd>
    <dd class="bg-hover absolute top-0 right-1 flex gap-1 pl-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
      {#if FIELD[id].follow}<button class="btn h-6 text-xs" title="Show all it did, on every node" onclick={() => logs.follow(id, text)}><Icon name="path" class="size-3.5" />Follow</button>{/if}
      <button class="btn h-6 px-1" aria-label="Only this {FIELD[id].label}" title="Show only this" onclick={() => logs.pick(id, [text])}><Icon name="filter" class="size-3.5" /></button>
      <button class="btn h-6 px-1" aria-label="Exclude this {FIELD[id].label}" title="Exclude this" onclick={() => logs.exclude(id, text)}><Icon name="exclude" class="size-3.5" /></button>
      <button class="btn h-6 px-1" aria-label="Copy the {FIELD[id].label}" title="Copy" onclick={() => copy(id, text)}><Icon name={copied === id ? 'check' : 'copy'} class="size-3.5" /></button>
    </dd>
  </div>
{/snippet}

{#if d}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="hover:bg-accent focus-visible:bg-accent bg-line w-1 shrink-0 cursor-col-resize touch-none"
    role="separator"
    aria-orientation="vertical"
    aria-label="Width of the details"
    aria-valuenow={logs.layout.panel}
    tabindex="0"
    onpointerdown={pull}
    onkeydown={resize}
  ></div>
  <aside class="flex min-w-0 shrink-0 flex-col" style:width="{logs.layout.panel}px" aria-label="Entry details">
    <header class="bg-chrome border-line flex items-center gap-2 border-b py-1.5 pr-2 pl-4">
      <span class="h-5 w-1 rounded-xs {BARS[KINDS[d.kind]]}" aria-hidden="true"></span>
      <h2 class="min-w-0 truncate font-semibold">{d.fields.level || 'No level'}, {day(d.time)} {clock(d.time)}</h2>
      <div class="ml-auto flex gap-1">
        <button class="btn px-1" aria-label="Previous entry" title="Previous entry" onclick={() => logs.selectPlace(logs.place + (logs.display.newestFirst ? 1 : -1))}><Icon name="up" /></button>
        <button class="btn px-1" aria-label="Next entry" title="Next entry" onclick={() => logs.selectPlace(logs.place + (logs.display.newestFirst ? -1 : 1))}><Icon name="down" /></button>
        <button class="btn px-1" aria-label="Close the details" title="Close (Escape)" onclick={() => (logs.selected = logs.place = -1)}><Icon name="close" /></button>
      </div>
    </header>
    <div class="min-h-0 flex-1 overflow-y-auto pb-6">
      <div class="flex flex-wrap gap-1 px-4 pt-3">
        <button class="btn" title="Show what the file has before and after this entry" onclick={() => logs.surroundings(d!.row, d!.fields.file)}><Icon name="lines" />Surrounding lines</button>
        {#if d.fields.requestor}<button class="btn" title="Show all this requestor did, on every node" onclick={() => logs.follow('requestor', d!.fields.requestor)}><Icon name="path" />Follow requestor</button>{/if}
        <button class="btn" title="Show entries that say the same" onclick={() => logs.drill(`group=${d!.fields.group}`)}><Icon name="groups" />Same message</button>
        <button class="btn" onclick={() => copy('all', entryText(d!))}><Icon name={copied === 'all' ? 'check' : 'copy'} />{copied === 'all' ? 'Copied' : 'Copy message'}</button>
      </div>
      {#if d.undated}<p class="text-warn px-4 pt-3">{UNDATED}</p>{/if}
      <section class="border-line mx-4 mt-3 flex overflow-hidden rounded border" aria-label="Message">
        <span class="w-1 shrink-0 {BARS[KINDS[d.kind]]}" aria-hidden="true"></span>
        <div class="min-w-0 flex-1 px-3 py-2 font-mono text-xs leading-5 wrap-anywhere">
          {#if json}{#if json.before}<p class="whitespace-pre-wrap"><Marks text={json.before} /></p>{/if}<pre class="font-mono whitespace-pre-wrap">{#each withHits(json.parts, logs.marker) as p, i (i)}{#if p.hit}<mark class={p.kind === 'message' ? INK.message : ''}>{p.text}</mark>{:else if p.kind === 'rest'}{p.text}{:else}<span class={INK[p.kind]}>{p.text}</span>{/if}{/each}</pre>
          {:else}<p class="whitespace-pre-wrap"><Marks text={d.message.trim() || '(no message)'} /></p>{/if}
        </div>
      </section>
      {#if d.fields.exception}
        <section class="border-bad bg-bad-row mx-4 mt-3 rounded border-l-4 py-2" aria-label="Exception">
          <dl>
            {@render value('exception', d.fields.exception)}
            {#if d.fields.cause}{@render value('cause', d.fields.cause)}{/if}
            {#if d.fields.hash}{@render value('hash', d.fields.hash)}{/if}
          </dl>
        </section>
      {/if}
      {#if d.fields.rule}
        <section class="px-4 pt-3" aria-label="Rules in the stack">
          <h3 class="font-semibold">Rules in the stack <span class="text-soft font-normal">(innermost first)</span></h3>
          <ol class="mt-1 flex flex-wrap gap-1">
            {#each d.fields.rule.split(', ') as r (r)}<li><button class="btn h-6 text-xs" title="Show entries with this rule in the stack" onclick={() => logs.drill(`rule="${r}"`)}>{r}</button></li>{/each}
          </ol>
        </section>
      {/if}
      <dl class="mt-3">
        {#each fields as f (f.id)}{@render value(f.id, d.fields[f.id])}{/each}
        <div class="flex gap-3 py-0.5 pl-4"><dt class="text-soft w-28 shrink-0">Line</dt><dd>{d.line.toLocaleString('en')}</dd></div>
      </dl>
      {#if d.data.length}
        <section class="pt-3" aria-label={d.fields.alert ? 'Alert data' : 'Event data'}>
          <h3 class="px-4 font-semibold">{d.fields.alert ? 'Alert data' : 'Event data'}</h3>
          <dl class="mt-1">
            {#each d.data as [name, text], i (i)}<div class="flex gap-3 py-0.5 pr-4 pl-4"><dt class="text-soft w-28 shrink-0 wrap-anywhere">{name}</dt><dd class="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap"><Marks {text} /></dd></div>{/each}
          </dl>
        </section>
      {/if}
      {#if d.body}
        <section class="px-4 pt-3" aria-label="Lines below">
          <h3 class="mb-1 font-semibold">{stack ? 'Stack trace' : 'More lines'}</h3>
          {#key d.row}<Stack text={d.body} />{/key}
        </section>
      {/if}
    </div>
  </aside>
{/if}
