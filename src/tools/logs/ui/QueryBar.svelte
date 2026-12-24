<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { FIELD } from '../core/fields.ts'
  import { COMMANDS } from '../core/pipe.ts'
  import { quote, splitPipe, type Suggestion, suggestFields, valueAt } from '../core/query.ts'
  import { short } from './format.ts'
  import QueryHelp from './QueryHelp.svelte'
  import { logs } from './state.svelte.ts'

  let input: HTMLInputElement
  let help: QueryHelp
  let draft = $state(logs.query)
  let suggestions = $state.raw<Suggestion[]>([])
  let picked = $state(-1)
  let open = $state(false)
  const id = $props.id()

  // Facets and links change the query too.
  $effect(() => {
    draft = logs.query
  })

  export function focus() {
    input.focus()
    input.select()
  }

  let turn = 0
  async function suggest() {
    const mine = ++turn
    const at = input.selectionStart ?? draft.length
    const found = await find(draft, at)
    if (mine !== turn) return
    suggestions = found.slice(0, 12)
    picked = -1
    open = suggestions.length > 0
  }
  async function find(q: string, at: number): Promise<Suggestion[]> {
    let piped = false
    try {
      piped = splitPipe(q.slice(0, at))[1] !== null
    } catch {
      // In an open quote, which may still be a value.
    }
    if (piped) {
      const command = /\|\s*([a-z]*)$/i.exec(q.slice(0, at))
      if (!command) return suggestFields(q, at, true)
      const start = at - command[1].length
      return COMMANDS.filter(([name]) => name.startsWith(command[1].toLowerCase())).map(([name, example]) => ({ label: name, note: example, query: `${q.slice(0, start)}${name} ${q.slice(at)}`, at: start + name.length + 1 }))
    }
    const value = valueAt(q, at)
    if (!value) return suggestFields(q, at, false)
    const { values } = await logs.client!.ask('values', value.field, value.typed.replaceAll('*', ''), 12)
    return values.map((v) => {
      const text = quote(v.value)
      const rest = q.slice(at).replace(/^"/, '')
      return { label: v.value, note: `${FIELD[value.field].label}, ${short(v.count)}`, query: `${q.slice(0, value.from)}${text}${rest || ' '}`, at: value.from + text.length + (rest ? 0 : 1) }
    })
  }

  function use(s: Suggestion) {
    draft = s.query
    input.focus()
    requestAnimationFrame(() => {
      input.setSelectionRange(s.at, s.at)
      suggest()
    })
  }
  function hide() {
    turn++
    open = false
    picked = -1
  }
  function run(e?: Event) {
    e?.preventDefault()
    hide()
    logs.setQuery(draft)
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return void suggest()
      const n = suggestions.length
      picked = e.key === 'ArrowDown' ? (picked + 1) % n : (picked <= 0 ? n : picked) - 1
      document.getElementById(`${id}-${picked}`)?.scrollIntoView({ block: 'nearest' })
    } else if (open && ((e.key === 'Enter' && picked >= 0) || (e.key === 'Tab' && !e.shiftKey))) {
      e.preventDefault()
      use(suggestions[Math.max(0, picked)])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      hide()
    }
  }
</script>

<QueryHelp bind:this={help} use={(q) => ((draft = q), run())} />

<form class="border-line flex items-start gap-2 border-b px-3 py-2" role="search" onsubmit={run}>
  {#if logs.canGoBack}
    <button class="btn h-8" type="button" title="Back to the search before this one" onclick={() => logs.back()}><Icon name="back" />Back</button>
  {/if}
  <div class="relative min-w-0 flex-1">
    <Icon name="search" class="text-soft absolute top-2 left-2" />
    <input
      bind:this={input}
      bind:value={draft}
      class="field h-8 w-full pr-8 pl-8 font-mono text-xs {logs.queryError ? 'border-bad' : ''}"
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      role="combobox"
      aria-label="Search the logs"
      aria-expanded={open}
      aria-controls="{id}-list"
      aria-autocomplete="list"
      aria-activedescendant={open && picked >= 0 ? `${id}-${picked}` : undefined}
      aria-invalid={logs.queryError ? true : undefined}
      aria-describedby={logs.queryError ? `${id}-error` : undefined}
      aria-keyshortcuts="/"
      placeholder="level=ERROR user=* &quot;access token&quot; | stats count by logger"
      oninput={suggest}
      onclick={suggest}
      onblur={hide}
      {onkeydown}
    />
    {#if draft}
      <button class="text-soft hover:text-ink absolute top-1 right-1 grid size-6 place-items-center rounded" type="button" aria-label="Clear the search" title="Clear the search" onclick={() => ((draft = ''), run(), input.focus())}><Icon name="close" /></button>
    {/if}
    {#if logs.queryError}<p id="{id}-error" class="text-bad mt-1" role="alert">{logs.queryError}</p>{/if}
    <ul id="{id}-list" class="bg-page border-line absolute top-9 left-0 z-30 max-h-80 w-full max-w-2xl overflow-y-auto rounded-md border py-1 shadow-lg {open ? '' : 'hidden'}" role="listbox" aria-label="Suggestions">
      {#each suggestions as s, i (s.label)}
        <!-- The keyboard goes through the field. Pressing must not take the focus from it. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li id="{id}-{i}" class="flex cursor-pointer items-baseline gap-4 px-3 py-1 {i === picked ? 'bg-pick' : 'hover:bg-hover'}" role="option" aria-selected={i === picked} onpointerdown={(e) => e.preventDefault()} onclick={() => use(s)}>
          <span class="min-w-0 truncate font-mono text-xs">{s.label}</span><span class="text-soft ml-auto shrink-0 text-xs">{s.note}</span>
        </li>
      {/each}
    </ul>
  </div>
  <button class="bg-accent text-on-accent h-8 rounded px-3 font-medium hover:opacity-90">Search</button>
  <button class="btn h-8" type="button" aria-haspopup="dialog" onclick={() => help.show()}>Syntax</button>
</form>
