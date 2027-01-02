<!-- What the site keeps in this browser, tool by tool, to delete all of it or a part. -->
<script lang="ts" module>
  /** What a tool keeps where only its own page can delete it. Its name is `storedApart` in tool.ts. */
  export interface Apart {
    /** Whether there is any. */
    some: boolean
    /** Throws when it is still there. */
    erase: () => Promise<void>
  }
</script>

<script lang="ts">
  import { FileError } from '#shared/core/zip.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import { notices } from '#shared/ui/notices.svelte.ts'
  import { forget, isKept } from '#shared/ui/settings.svelte.ts'
  import { theme } from './theme.svelte.ts'
  import { TOOLS } from './tools.ts'

  interface Props {
    /** The id of the tool whose page this is, or 'home'. */
    tool: string
    /** Whether a file is open. Links then open a new tab, so it stays open. */
    busy: boolean
    apart?: Apart
  }
  let { tool, busy, apart }: Props = $props()

  /** The id of the row for what belongs to no tool. */
  const SITE = 'site'
  let dialog: HTMLDialogElement
  let chosen: string[] = $state([])
  let deleting = $state(false)
  let failed = $state('')
  /** The items that the browser has, by tool. Read when the dialog opens, and after deleting. */
  let kept: Record<string, string[]> = $state.raw({})

  const rows = $derived([
    ...TOOLS.map((t) => {
      const here = t.id === tool
      return { id: t.id, name: t.name, what: [...(kept[t.id] ?? []), ...(here && apart?.some && t.storedApart ? [t.storedApart] : [])], elsewhere: here ? undefined : t.storedApart, path: t.path }
    }),
    { id: SITE, name: 'Theme', what: kept[SITE] ?? [], elsewhere: undefined, path: '' },
  ])
  const full = $derived(rows.filter((r) => r.what.length).map((r) => r.id))
  const ready = $derived(chosen.length > 0 && !deleting)

  function look() {
    kept = { ...Object.fromEntries(TOOLS.map((t) => [t.id, t.stored.filter(([key]) => isKept(key)).map(([, what]) => what)])), [SITE]: theme.isKept() ? ['light or dark mode'] : [] }
  }
  export function show() {
    look()
    chosen = []
    failed = ''
    dialog.showModal()
  }

  async function erase() {
    if (!ready) return
    deleting = true
    failed = ''
    const ids = [...chosen]
    const names = new Intl.ListFormat('en').format(rows.filter((r) => ids.includes(r.id)).map((r) => r.name))
    const problems: string[] = []
    for (const t of TOOLS.filter((t) => ids.includes(t.id))) {
      // Every item is tried, also after one that failed.
      if (t.stored.filter(([key]) => !forget(key)).length) problems.push(`The browser did not delete the data of ${t.name}.`)
      if (t.id !== tool || !apart?.some) continue
      try {
        await apart.erase()
      } catch (e) {
        problems.push(e instanceof FileError ? e.message : `The browser did not delete this: ${t.storedApart}. Reload the page and try again.`)
      }
    }
    if (ids.includes(SITE) && !theme.forget()) problems.push('The browser did not delete the choice of light or dark mode.')
    look()
    chosen = []
    deleting = false
    failed = problems.join(' ')
    // What went wrong stays here, beside what can be tried again, unless the dialog was closed meanwhile.
    if (!failed) {
      dialog.close()
      notices.done(`Deleted from this browser: ${names}.${ids.includes(tool) ? ' This page may look the same until you reload it.' : ''}`, 'storage')
    } else if (!dialog.open) notices.failed(failed, 'storage')
  }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby="storage-title" class="bg-page text-ink border-line m-auto max-h-[85vh] w-[30rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg">
  <form method="dialog" class="flex items-start gap-3">
    <h1 id="storage-title" class="flex-1 text-lg font-semibold">Stored in this browser</h1>
    <button class="text-soft hover:text-ink hover:bg-pick -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded" aria-label="Close"><Icon name="close" /></button>
  </form>
  <p class="text-soft mt-1">Only this browser has it. Traces, logs and other files that you open are not stored.</p>

  <fieldset class="mt-4" disabled={deleting}>
    <legend class="sr-only">What to delete</legend>
    <label class="border-line flex items-center gap-3 border-b px-1 py-2 font-semibold {full.length ? '' : 'text-soft'}">
      <input class="size-4 shrink-0" type="checkbox" disabled={!full.length} checked={full.length > 0 && chosen.length === full.length} indeterminate={chosen.length > 0 && chosen.length < full.length} onchange={(e) => (chosen = e.currentTarget.checked ? full : [])} />Select all
    </label>
    <ul>
      {#each rows as { id, name, what, elsewhere, path } (id)}
        <li class="border-line border-b px-1 py-2">
          <label class="flex items-start gap-3">
            <input class="mt-0.5 size-4 shrink-0" type="checkbox" value={id} disabled={!what.length} bind:group={chosen} />
            <span><span class="block font-semibold {what.length ? '' : 'text-soft'}">{name}</span><span class="text-soft block first-letter:uppercase">{what.join(', ') || (elsewhere ? 'No settings' : 'Nothing stored')}</span></span>
          </label>
          {#if elsewhere}
            <p class="text-soft mt-1 pl-7 first-letter:uppercase">{elsewhere} can only be deleted on its own page. <a class="text-accent whitespace-nowrap underline" href="/{path}/" target={busy ? '_blank' : undefined}>Open {name}{#if busy}<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="ml-1 inline size-3.5 align-[-0.125em]" />{/if}</a></p>
          {/if}
        </li>
      {/each}
    </ul>
  </fieldset>

  <p class="text-soft mt-3">Deleting can't be undone. Other tabs that are open may store theirs again.</p>
  <p class="text-bad mt-2" role="alert">{failed}</p>
  <div class="mt-3 flex justify-end gap-2">
    <button class="btn h-8 px-3" type="button" onclick={() => dialog.close()}>Close</button>
    <!-- Not `disabled`, which would drop the keyboard's place when something could not be deleted. -->
    <button class="bg-bad text-on-accent h-8 rounded px-3 font-semibold focus-visible:outline-offset-2 {ready ? 'hover:opacity-90' : 'cursor-default opacity-40'}" type="button" aria-disabled={!ready} onclick={erase}>Delete selected</button>
  </div>
</dialog>
