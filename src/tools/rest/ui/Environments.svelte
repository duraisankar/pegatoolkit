<!-- The environments and their variables. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import type { Environment } from '../core/postman.ts'
  import type Confirm from './Confirm.svelte'
  import Pairs from './Pairs.svelte'
  import { app, type Saved } from './state.svelte.ts'

  let { confirm }: { confirm: Confirm } = $props()
  let dialog: HTMLDialogElement
  let open = $state(false)
  let id = $state('')
  const shown = $derived(app.environments.find((e) => e.id === id) ?? app.environments[0])
  export function show() {
    id = app.environment
    open = true
    dialog.showModal()
  }

  // Saved when anything in it changes, but not when another one is shown.
  let before: unknown
  $effect(() => {
    if (!open || !shown) return
    $state.snapshot(shown.doc)
    if (before === shown) app.touch(`environment:${shown.id}`)
    before = shown
  })
  const isGlobals = (e: Saved<Environment>) => e.doc._postman_variable_scope === 'globals'
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby="environments-title" class="bg-page text-ink border-line m-auto h-[36rem] max-h-[85vh] w-[56rem] max-w-[92vw] rounded-md border shadow-lg" onclose={() => ((open = false), (before = null))}>
  {#if open}
    <div class="flex h-full flex-col">
      <header class="border-line flex items-center gap-2 border-b px-5 py-3">
        <h1 id="environments-title" class="flex-1 text-lg font-semibold">Environments</h1>
        <button class="btn" type="button" onclick={() => (id = app.addEnvironment().id)}><Icon name="plus" />New environment</button>
        <button class="btn" type="button" onclick={() => dialog.close()}>Close</button>
      </header>
      <div class="flex min-h-0 flex-1">
        <ul class="border-line w-52 shrink-0 overflow-y-auto border-r py-2" aria-label="Environments">
          {#each app.environments as e (e.id)}
            <li><button class="w-full truncate px-5 py-1 text-left {e === shown ? 'bg-pick' : 'hover:bg-hover'}" type="button" aria-pressed={e === shown} onclick={() => (id = e.id)}>{e.doc.name || '(no name)'}{#if isGlobals(e)}<span class="text-soft"> (always used)</span>{/if}</button></li>
          {/each}
        </ul>
        <div class="min-w-0 flex-1 overflow-y-auto p-5">
          {#if shown}
            {#key shown}
              <div class="mb-4 flex flex-wrap items-center gap-2">
                <input class="field min-w-40 flex-1 font-semibold" aria-label="Name of the environment" autocomplete="off" bind:value={shown.doc.name} />
                <button class="btn" type="button" title="For Postman, without passwords and tokens" onclick={() => app.export(shown.doc, false)}><Icon name="save" />Export without secrets</button>
                <button class="btn" type="button" onclick={() => app.export(shown.doc, true)}>With secrets</button>
                <button class="btn-close" type="button" onclick={() => confirm.ask(`Delete ${shown.doc.name}?`, 'Its variables are deleted from this browser.', () => app.removeEnvironment(shown))}><Icon name="trash" />Delete</button>
              </div>
              <p class="text-soft mb-3">Write {'{{name}}'} to use a variable. The lock marks one as a secret. Those with a name such as password or token are secrets too.</p>
              <Pairs what="variable" variables enabled rows={shown.doc.values} change={(rows) => (shown.doc.values = rows)} />
            {/key}
          {:else}<p class="text-soft">An environment has the values that differ between systems, such as the address of Dev and of Test. Import one from Postman, or make a new one.</p>{/if}
        </div>
      </div>
    </div>
  {/if}
</dialog>
