<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import QueryField from '#shared/ui/QueryField.svelte'
  import QueryHelp from './QueryHelp.svelte'
  import { app } from './state.svelte.ts'
  import { suggest } from './suggest.ts'

  let field: QueryField
  let help: QueryHelp
  const position = $derived(app.hitRows.indexOf(app.selected) + 1)
  const none = $derived(app.hitRows.length === 0)

  function run(q: string) {
    if (q.trim() && q.trim() === app.query) app.nextHit(1)
    else app.search(q)
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'F3') {
      e.preventDefault()
      app.nextHit(e.shiftKey ? -1 : 1)
    } else if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, dialog')) {
      e.preventDefault()
      field.focus()
    }
  }
</script>

<svelte:window {onkeydown} />

<QueryHelp bind:this={help} use={(q) => field.run(q)} />

<form class="border-line flex flex-wrap items-start gap-2 border-b px-3 py-2" role="search" onsubmit={(e) => (e.preventDefault(), field.run())}>
  <div class="flex min-w-64 flex-1">
    <QueryField bind:this={field} query={app.query} error={app.queryError} label="Search the events" placeholder="type=Step elapsed>0.5 primary.pyStatusWork=Open &quot;any text&quot;" limit={30} {suggest} {run} />
  </div>
  <button class="btn h-8" type="button" aria-haspopup="dialog" onclick={() => help.show()}>Syntax</button>
  {#if app.query && !app.queryError}
    <div class="flex h-8 items-center gap-1">
      <span class="text-soft min-w-20 px-1 whitespace-nowrap" role="status">
        {#if app.searching !== null}{Math.floor(app.searching * 100)}%, {app.hitRows.length.toLocaleString()} found
        {:else if none}{app.focus < 0 ? 'Not found' : 'Not found in focus'}
        {:else}{position ? `${position.toLocaleString()} of ` : ''}{app.hitRows.length.toLocaleString()}{/if}
      </span>
      <button class="btn h-8" type="button" aria-label="Previous match" title="Previous match (Shift+F3)" disabled={none} onclick={() => app.nextHit(-1)}><Icon name="up" /></button>
      <button class="btn h-8" type="button" aria-label="Next match" title="Next match (F3)" disabled={none} onclick={() => app.nextHit(1)}><Icon name="down" /></button>
      {#if app.listing}<button class="btn h-8" type="button" aria-pressed={app.hitsOnly} disabled={none && !app.hitsOnly} onclick={() => app.toggleHitsOnly()}><Icon name="filter" />Only matches</button>{/if}
    </div>
  {/if}
</form>
