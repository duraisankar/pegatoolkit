<!-- The field for a query, with suggestions while typing, and its button. Goes in a form that calls `run` when submitted. -->
<script lang="ts">
  import type { Suggestion } from '../core/query.ts'
  import Icon from './Icon.svelte'

  interface Props {
    /** The query that was run. What is typed follows it when it changes. */
    query: string
    error: string
    /** Says what is searched, for screen readers. */
    label: string
    placeholder: string
    suggest: (query: string, cursor: number) => Suggestion[] | Promise<Suggestion[]>
    run: (query: string) => void
    /** Most suggestions to list. */
    limit?: number
  }
  let { query, error, label, placeholder, suggest: find, run: search, limit = 12 }: Props = $props()

  let input: HTMLInputElement
  // svelte-ignore state_referenced_locally
  let draft = $state(query)
  let suggestions = $state.raw<Suggestion[]>([])
  let picked = $state(-1)
  let open = $state(false)
  const id = $props.id()
  const unchanged = $derived(draft.trim() === query)

  // Other controls change the query too.
  $effect(() => {
    draft = query
  })

  export function focus() {
    input.focus()
    input.select()
  }

  let turn = 0
  async function suggest() {
    const mine = ++turn
    const found = await find(draft, input.selectionStart ?? draft.length)
    if (mine !== turn) return
    suggestions = found.slice(0, limit)
    picked = -1
    open = suggestions.length > 0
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
  /** Runs what is typed, or a query from elsewhere. */
  export function run(q = draft) {
    hide()
    draft = q
    search(q)
  }
  function oninput() {
    // An empty field must not leave the results of the last query on the page.
    if (query && !draft.trim()) search('')
    suggest()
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

<div class="flex min-w-0 flex-1 items-start gap-2">
  <div class="relative min-w-0 flex-1">
    <Icon name="search" class="text-soft absolute top-2 left-2" />
    <input
      bind:this={input}
      bind:value={draft}
      class="field h-8 w-full pr-8 pl-8 font-mono text-xs {error ? 'border-bad' : ''}"
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      role="combobox"
      aria-label={label}
      aria-expanded={open}
      aria-controls="{id}-list"
      aria-autocomplete="list"
      aria-activedescendant={open && picked >= 0 ? `${id}-${picked}` : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-keyshortcuts="/"
      {placeholder}
      {oninput}
      onclick={suggest}
      onblur={hide}
      {onkeydown}
    />
    {#if draft}
      <button class="text-soft hover:text-ink absolute top-1 right-1 grid size-6 place-items-center rounded" type="button" aria-label="Clear the search" title="Clear the search" onclick={() => (run(''), input.focus())}><Icon name="close" /></button>
    {/if}
    {#if error}<p id="{id}-error" class="text-bad mt-1" role="alert">{error}</p>{/if}
    <ul id="{id}-list" class="bg-page border-line absolute top-9 left-0 z-30 max-h-80 w-full max-w-2xl overflow-y-auto rounded-md border py-1 shadow-lg {open ? '' : 'hidden'}" role="listbox" aria-label="Suggestions">
      {#each suggestions as s, i (s.label)}
        <!-- The keyboard goes through the field. Pressing must not take the focus from it. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li id="{id}-{i}" class="flex cursor-pointer items-baseline gap-4 px-3 py-1 {i === picked ? 'bg-pick' : 'hover:bg-hover'}" role="option" aria-selected={i === picked} onpointerdown={(e) => e.preventDefault()} onclick={() => use(s)}>
          <span class="min-w-0 truncate font-mono text-xs">{s.label}</span><span class="text-soft ml-auto max-w-1/2 shrink-0 truncate text-xs">{s.note}</span>
        </li>
      {/each}
    </ul>
  </div>
  <!-- No submit button: while disabled, it would keep Enter from submitting the form, which goes to the next match in a trace. -->
  <button class="bg-accent text-on-accent h-8 rounded px-3 font-semibold enabled:hover:opacity-90 disabled:cursor-default disabled:opacity-40" type="button" disabled={unchanged} onclick={() => (run(), input.focus())}>Search</button>
</div>
