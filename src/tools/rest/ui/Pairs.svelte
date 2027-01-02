<!-- A list of names and values to edit: parameters, headers, form fields or variables. -->
<script lang="ts">
  import { tick } from 'svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import { isOn, type Pair, textOf, valueOf } from '../core/postman.ts'
  import { isSecretName } from '../core/secrets.ts'
  import Secret from './Secret.svelte'
  import { app } from './state.svelte.ts'

  interface Props {
    rows: Pair[]
    /** What one is called, such as "header". */
    what: string
    /** Gets the list again when a row was added or removed. */
    change: (rows: Pair[]) => void
    /** Changes a name or value as it is typed, such as to what a URL can have. */
    key?: (text: string) => string
    value?: (text: string) => string
    /** Called after a row was edited. */
    edited?: () => void
    /** Form fields, which can have files. */
    files?: boolean
    /** Variables, where the user says which are secret. */
    variables?: boolean
    /** Environments say which are on, and all others which are off. */
    enabled?: boolean
    /** The rows follow from something else, so only their values can be changed. */
    fixed?: boolean
  }
  let { rows, what, change, key = (t) => t, value = (t) => t, edited = () => {}, files = false, variables = false, enabled = false, fixed = false }: Props = $props()
  let list: HTMLElement

  async function add() {
    change([...rows, { key: '', value: '', ...(files && { type: 'text' }), ...(enabled && { enabled: true }) }])
    await tick()
    list.querySelector<HTMLElement>('li:last-child [data-key]')?.focus()
  }
  function turn(row: Pair, on: boolean) {
    if (enabled) row.enabled = on
    else if (on) delete row.disabled
    else row.disabled = true
    edited()
  }
  function write(row: Pair, text: string) {
    row.value = value(text)
    delete row.secretRemoved
    edited()
  }
  function kind(row: Pair, type: string) {
    row.type = type
    if (type === 'file') delete row.value
    edited()
  }
  const nameOf = (row: Pair, i: number) => row.key || `${what} ${i + 1}`
  const wanted = (row: Pair) => [row.src ?? []].flat().map((s) => s.split(/[\\/]/).at(-1)).join(', ')
</script>

<div bind:this={list}>
  {#if rows.length}
    <ul class="space-y-1">
      {#each rows as row, i (row)}
        <li>
          <div class="flex items-start gap-1.5 {isOn(row) ? '' : 'opacity-60'}">
            {#if !fixed}<input class="mt-1.5 size-4 shrink-0" type="checkbox" aria-label="Use {nameOf(row, i)}" title="Use it" checked={isOn(row)} onchange={(e) => turn(row, e.currentTarget.checked)} />{/if}
            <input data-key class="field w-1/3 min-w-0 shrink-0 font-mono text-xs" spellcheck="false" autocomplete="off" placeholder="Name" aria-label="Name of {what} {i + 1}" readonly={fixed} value={row.key ?? ''} oninput={(e) => ((row.key = key(e.currentTarget.value)), edited())} />
            {#if files}
              <select class="field shrink-0" aria-label="Kind of {nameOf(row, i)}" value={row.type === 'file' ? 'file' : 'text'} onchange={(e) => kind(row, e.currentTarget.value)}><option value="text">Text</option><option value="file">File</option></select>
            {/if}
            {#if files && row.type === 'file'}
              <label class="btn focus-within:border-accent min-w-0 flex-1 shrink">
                <Icon name="open" /><span class="truncate">{app.files.get(row)?.map((f) => f.name).join(', ') || (wanted(row) ? `Choose ${wanted(row)}` : 'Choose files')}</span>
                <input class="sr-only" type="file" multiple aria-label="Files of {nameOf(row, i)}" onchange={(e) => app.takeFiles(row, e.currentTarget)} />
              </label>
            {:else}
              <Secret class="flex-1" label="Value of {nameOf(row, i)}" value={valueOf(row)} secret={row.type === 'secret' || isSecretName(row.key ?? '')} removed={row.secretRemoved} oninput={(text) => write(row, text)} />
            {/if}
            {#if variables}
              <button class="btn px-1.5" type="button" aria-pressed={row.type === 'secret'} aria-label="{nameOf(row, i)} is a secret" title="Secret: hidden, and not kept unless you choose so" onclick={() => kind(row, row.type === 'secret' ? 'default' : 'secret')}><Icon name="lock" /></button>
            {/if}
            {#if !fixed}<button class="btn-close px-1.5" type="button" aria-label="Remove {nameOf(row, i)}" title="Remove" onclick={() => change(rows.filter((r) => r !== row))}><Icon name="close" /></button>{/if}
          </div>
          {#if textOf(row.description)}<p class="text-soft mt-0.5 ml-6 text-xs wrap-anywhere">{textOf(row.description)}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if !fixed}<button class="btn {rows.length ? 'mt-2' : ''}" type="button" onclick={add}><Icon name="plus" />Add {what}</button>{/if}
</div>
