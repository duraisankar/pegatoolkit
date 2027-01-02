<!-- The left side: collections, or the history. -->
<script lang="ts">
  import { tick } from 'svelte'
  import ContextMenuView from '#shared/ui/ContextMenu.svelte'
  import { type Action, ContextMenu } from '#shared/ui/context-menu.svelte.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { type Collection, countRequests, isFolder, nameOf, type Node } from '../core/postman.ts'
  import type Confirm from './Confirm.svelte'
  import { app, type Saved } from './state.svelte.ts'

  let { pick, curl, confirm }: { pick: () => void; curl: () => void; confirm: Confirm } = $props()
  /** More rows would slow the page, and nobody reads them. */
  const MOST = 300
  const METHODS: Record<string, string> = { GET: 'text-diff', POST: 'text-warn', PUT: 'text-accent', PATCH: 'text-tool-purple', DELETE: 'text-bad' }
  let view = $state<'collections' | 'history'>('collections')
  let filter = $state('')

  interface Row {
    of: Saved<Collection>
    node: Node
    depth: number
  }
  /** What is shown: all that is open, or with a filter all with the text in their name or URL, and what they are in. */
  const rows = $derived.by(() => {
    const out: Row[] = []
    const text = filter.trim().toLowerCase()
    const fits = (node: Node) => nameOf(node).toLowerCase().includes(text) || (node.request?.url?.raw ?? '').toLowerCase().includes(text)
    const add = (of: Saved<Collection>, node: Node, depth: number, all: boolean): boolean => {
      const at = out.length
      const here = all || fits(node)
      out.push({ of, node, depth })
      let inside = false
      if (isFolder(node) && (text || app.open.has(node))) for (const child of node.item!) if (add(of, child, depth + 1, text !== '' && here)) inside = true // prettier-ignore
      if (!text || here || inside) return true
      out.length = at
      return false
    }
    for (const of of app.collections) add(of, of.doc, 0, false)
    return out
  })

  const menu = new ContextMenu<Row>()
  async function rename(row: Row) {
    app.show(row.of, row.node)
    await tick()
    document.querySelector<HTMLInputElement>('#node-name')?.select()
  }
  function remove({ of, node }: Row) {
    const n = countRequests(node)
    const what = isFolder(node) ? `It has ${n.toLocaleString('en')} ${n === 1 ? 'request' : 'requests'}. ` : ''
    confirm.ask(`Delete ${nameOf(node) || 'this'}?`, `${what}This can't be undone. Files that you imported are not changed.`, () => app.remove(of, node))
  }
  const actions = (row: Row): Action[][] => {
    const { of, node } = row
    const into = (add: () => void) => () => (app.show(of, node), add())
    return [
      ...(isFolder(node) ? [[{ label: 'New request', icon: 'plus', run: into(app.newRequest) }, { label: 'New folder', icon: 'open', run: into(app.newFolder) }] satisfies Action[]] : []), // prettier-ignore
      [
        { label: 'Rename', icon: 'edit', run: () => rename(row) },
        { label: 'Duplicate', icon: 'copy', run: () => app.duplicate(of, node) },
        { label: 'Move up', icon: 'up', disabled: !app.canMove(of, node, -1), run: () => app.move(of, node, -1) },
        { label: 'Move down', icon: 'down', disabled: !app.canMove(of, node, 1), run: () => app.move(of, node, 1) },
      ],
      ...(node === of.doc
        ? [[{ label: 'Export without secrets', icon: 'save', run: () => app.export(of.doc, false) }, { label: 'Export with secrets', icon: 'save', run: () => app.export(of.doc, true) }] satisfies Action[]] // prettier-ignore
        : []),
      [{ label: 'Delete', icon: 'trash', run: () => remove(row) }],
    ]
  }
  function press({ of, node }: Row) {
    if (isFolder(node) && app.shown?.node === node) toggle(node)
    else if (isFolder(node)) app.open.add(node)
    app.show(of, node)
  }
  const toggle = (node: Node) => (app.open.has(node) ? app.open.delete(node) : app.open.add(node))
  function onkeydown(e: KeyboardEvent, row: Row) {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
      menu.openAt(e, row, () => ({ x: r.left + 24, y: r.bottom }))
    } else if (isFolder(row.node) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      if (e.key === 'ArrowRight') app.open.add(row.node)
      else app.open.delete(row.node)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = [...document.querySelectorAll<HTMLElement>('[data-row]')]
      all[all.indexOf(e.currentTarget as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  }
  const when = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
</script>

{#snippet method(name: string)}<span class="w-11 shrink-0 truncate text-right text-xs font-semibold {METHODS[name] ?? 'text-soft'}">{name === 'DELETE' ? 'DEL' : name}</span>{/snippet}
{#snippet option(label: string, run: () => void, close: () => void)}<li><button class="hover:bg-hover w-full px-3 py-1 text-left" onclick={() => (close(), run())}>{label}</button></li>{/snippet}

<div class="flex h-full flex-col">
  <div class="flex items-center gap-1 px-3 pt-3">
    <Menu label="Import">
      {#snippet button()}<Icon name="open" />Import<Icon name="caret" class="fill-current" />{/snippet}
      {#snippet children(close)}<ul class="min-w-52 py-1">{@render option('Postman files or zip', pick, close)}{@render option('cURL command', curl, close)}</ul>{/snippet}
    </Menu>
    <Menu label="New">
      {#snippet button()}<Icon name="plus" />New<Icon name="caret" class="fill-current" />{/snippet}
      {#snippet children(close)}<ul class="min-w-40 py-1">{@render option('Request', app.newRequest, close)}{@render option('Folder', app.newFolder, close)}{@render option('Collection', app.newCollection, close)}</ul>{/snippet}
    </Menu>
    <Menu label="What is kept in this browser" class="btn-quiet ml-auto">
      {#snippet button()}<Icon name="lock" />Storage{/snippet}
      {#snippet children(close)}
        <div class="w-80 space-y-3 p-4">
          <p>Collections, environments and the last 100 requests are kept in this browser, and nowhere else. Responses are not, nor the bodies of saved examples.</p>
          <label class="flex items-start gap-2"><input class="mt-0.5 size-4 shrink-0" type="checkbox" checked={app.keepSecrets} onchange={(e) => app.setKeepSecrets(e.currentTarget.checked)} /><span><span class="font-semibold">Keep secrets in this browser</span><br />Passwords and tokens are then stored too, and are not encrypted. Otherwise they last until you close the page.</span></label>
          <p class="text-soft">A secret that is written in a path, a text body, a script or a note can't be told apart, so it is always stored. Put it in a variable instead.</p>
          <button class="btn-close -ml-2" type="button" onclick={() => (close(), confirm.ask('Delete everything?', 'All collections, environments and the history are deleted from this browser. Export what you want to keep first.', () => app.forgetAll()))}><Icon name="trash" />Delete everything</button>
        </div>
      {/snippet}
    </Menu>
  </div>
  <div class="px-3 pt-3">
    <div class="bg-line/50 flex rounded p-0.5" role="group" aria-label="Show">
      <button class="view-tab h-6 flex-1 justify-center" type="button" aria-pressed={view === 'collections'} onclick={() => (view = 'collections')}>Collections</button>
      <button class="view-tab h-6 flex-1 justify-center" type="button" aria-pressed={view === 'history'} onclick={() => (view = 'history')}>History</button>
    </div>
  </div>

  {#if view === 'collections'}
    <div class="px-3 py-2"><input class="field w-full" type="search" placeholder="Filter by name or URL" aria-label="Filter by name or URL" autocomplete="off" bind:value={filter} /></div>
    <ul class="min-h-0 flex-1 overflow-y-auto pb-4" aria-label="Collections">
      {#each rows.slice(0, MOST) as row (row.node)}
        {const { node, depth } = $derived(row)}
        {const folder = $derived(isFolder(node))}
        {const here = $derived(app.shown?.node === node)}
        <li class="group flex items-center pr-2 {here ? 'bg-pick' : 'hover:bg-hover'}" style:padding-left="{depth * 14 + 8}px">
          {#if folder}
            <button class="text-soft hover:text-ink grid size-5 shrink-0 place-items-center" type="button" tabindex="-1" aria-label="{app.open.has(node) ? 'Close' : 'Open'} {nameOf(node)}" disabled={filter !== ''} onclick={() => toggle(node)}><Icon name="chevron" class="size-3 {app.open.has(node) || filter ? '' : '-rotate-90'}" /></button>
          {/if}
          <button data-row class="flex h-7 min-w-0 flex-1 items-center gap-2 text-left" type="button" aria-current={here ? 'true' : undefined} aria-expanded={folder ? app.open.has(node) || filter !== '' : undefined} title={nameOf(node)} onclick={() => press(row)} oncontextmenu={(e) => menu.open(e, row)} onkeydown={(e) => onkeydown(e, row)}>
            {#if folder}<Icon name={depth ? 'open' : 'groups'} class="text-soft" />{:else}{@render method(node.request?.method ?? 'GET')}{/if}
            <span class="truncate {depth ? '' : 'font-semibold'}">{nameOf(node) || '(no name)'}</span>
          </button>
          <button class="text-soft hover:text-ink grid size-6 shrink-0 place-items-center rounded opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" type="button" aria-label="Options for {nameOf(node)}" aria-haspopup="menu" onclick={(e) => menu.open(e, row)}><Icon name="more" /></button>
        </li>
      {/each}
      {#if rows.length > MOST}<li class="text-soft px-4 py-2">And {(rows.length - MOST).toLocaleString('en')} more. Use the filter, or close some folders.</li>{/if}
      {#if !rows.length}<li class="text-soft px-4 py-2">{app.collections.length ? 'Nothing has this in its name or URL.' : 'No collections yet. Import one, or press New.'}</li>{/if}
    </ul>
  {:else}
    <ul class="min-h-0 flex-1 overflow-y-auto pt-2" aria-label="History">
      {#each app.history as past (past)}
        {const here = $derived(app.shown?.is === 'past' && app.shown.past === past)}
        <li>
          <button class="w-full px-3 py-1 text-left {here ? 'bg-pick' : 'hover:bg-hover'}" type="button" aria-current={here ? 'true' : undefined} onclick={() => app.showPast(past)}>
            <span class="flex items-center gap-2">{@render method(past.node.request?.method ?? 'GET')}<span class="truncate" title={past.node.request?.url?.raw}>{nameOf(past.node)}</span></span>
            <span class="text-soft flex gap-2 pl-13 text-xs"><span class={past.status === null || past.status >= 400 ? 'text-bad' : ''}>{past.status ?? 'No answer'}</span><span>{Math.round(past.ms).toLocaleString('en')} ms</span><span class="ml-auto">{when.format(past.at)}</span></span>
          </button>
        </li>
      {:else}<li class="text-soft px-4 py-2">The last 100 requests that you send are listed here.</li>{/each}
    </ul>
    {#if app.history.length}<div class="border-line border-t p-2"><button class="btn-close" type="button" onclick={() => confirm.ask('Clear the history?', 'The list of sent requests is deleted from this browser. Your collections stay.', () => app.clearHistory())}><Icon name="trash" />Clear history</button></div>{/if}
  {/if}
</div>
<ContextMenuView {menu} label="Options" {actions} />
