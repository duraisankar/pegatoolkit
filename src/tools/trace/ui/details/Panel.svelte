<script lang="ts">
  import { subjects, tabs as allTabs } from '../panels.ts'
  import { app } from '../state.svelte.ts'
  import Tabs from '../Tabs.svelte'
  import { compare } from '../views/compare.svelte.ts'
  import CopyXml from './CopyXml.svelte'
  import { dock } from './dock.svelte.ts'
  import EventPanel from './EventPanel.svelte'
  import PartSwitch from './PartSwitch.svelte'

  const tabs = $derived(allTabs())
  const current = $derived(tabs.some((x) => x.id === app.panel) ? app.panel : 'event')
  const Content = $derived(tabs.find((x) => x.id === current)?.content)

  const parts = $derived(!Content && subjects().some(({ t, row }) => app.hasParts(t, row)))
  /** The one event shown. Compared traces show two, each with its own line. */
  const event = $derived(app.view === 'compare' || Content ? -1 : app.shown)

  const right = $derived(dock.place === 'right')
  const size = $derived(right ? app.layout.panelWidth : app.layout.panel)
  function resize(to: number) {
    if (right) app.layout.panelWidth = Math.round(Math.max(280, Math.min(to, innerWidth * 0.7)))
    else app.layout.panel = Math.round(Math.max(96, Math.min(to, innerHeight * 0.7)))
  }

  const pick = (id: string) => (app.panel = id)

  function drag(e: PointerEvent) {
    const bar = e.currentTarget as HTMLElement
    const at = (p: PointerEvent) => (right ? p.clientX : p.clientY)
    const from = bar.parentElement![right ? 'offsetWidth' : 'offsetHeight'] + at(e)
    bar.setPointerCapture(e.pointerId)
    bar.onpointermove = (m) => resize(from - at(m))
    bar.onpointerup = bar.onpointercancel = () => {
      bar.onpointermove = null
      app.settings.saveLayout()
    }
  }
  function nudge(e: KeyboardEvent) {
    const by = e.key === (right ? 'ArrowLeft' : 'ArrowUp') ? 24 : e.key === (right ? 'ArrowRight' : 'ArrowDown') ? -24 : 0
    if (by === 0) return
    e.preventDefault()
    resize(size + by)
    app.settings.saveLayout()
  }
</script>

{#snippet place(id: typeof dock.place, label: string, filled: string, go: () => void)}
  <button id="dock-{id}" class="grid size-7 place-items-center rounded {dock.place === id ? 'text-accent bg-pick' : 'text-soft hover:text-ink hover:bg-hover'}" type="button" aria-label={label} title={label} aria-pressed={dock.place === id} onclick={go}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      {#if id === 'window'}<path d="M6.5 3.5h-4v10h10v-4M9.5 2.5h4v4M13.5 2.5l-6 6" />{:else}<rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1" /><path d={filled} fill="currentColor" stroke="none" />{/if}
    </svg>
  </button>
{/snippet}

<section
  class="@container flex {dock.window ? 'h-full flex-col' : right ? 'max-w-[70vw] shrink-0' : 'max-h-[70vh] shrink-0 flex-col'}"
  style:width={right ? `${size}px` : undefined}
  style:height={dock.place === 'bottom' ? `${size}px` : undefined}
  aria-label="Details"
>
  {#if !dock.window}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="bg-line hover:bg-accent shrink-0 touch-none {right ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'}" role="separator" tabindex="0" aria-orientation={right ? 'vertical' : 'horizontal'} aria-label="Resize details" aria-valuenow={size} onpointerdown={drag} onkeydown={nudge}></div>
  {/if}
  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
    <div class="bg-chrome border-line flex shrink-0 items-start gap-2 border-b px-1">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <div class="shrink-0"><Tabs tabs={tabs.slice(0, 1)} {current} label="Details" panel="panel" {pick} /></div>
        {#if parts}<div class="flex gap-1" role="group" aria-label="Part of the event"><PartSwitch /></div>{/if}
        {#if event >= 0}<CopyXml t={app.trace!} {event} />{/if}
      </div>
      <div class="flex shrink-0 items-center gap-0.5 py-0.5">
        <div class="flex gap-0.5" role="group" aria-label="Place of the details">
          {@render place('window', 'Open in a new window', '', () => dock.detach())}
          {@render place('bottom', 'Dock to the bottom', 'M2 9h12v4H2z', () => dock.to('bottom'))}
          {@render place('right', 'Dock to the right', 'M9.5 3H14v10H9.5z', () => dock.to('right'))}
        </div>
        <button class="text-soft hover:text-ink hover:bg-hover grid size-7 place-items-center rounded" type="button" aria-label="Close details" title="Close details (I)" onclick={() => dock.close()}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
        </button>
      </div>
    </div>
    {#if tabs.length > 1}
      <div class="border-line flex shrink-0 border-b px-1">
        <Tabs tabs={tabs.slice(1)} {current} label="Pages of the event" panel="panel" {pick} />
      </div>
    {/if}
    <div id="panel" class="min-h-0 flex-1 {app.view === 'compare' ? 'flex flex-col @2xl:flex-row' : 'overflow-auto'}" role="tabpanel" aria-labelledby="tab-{current}" tabindex="0">
      {#if app.view === 'compare'}
        {#if compare.result}
          {#each [{ t: compare.left!, row: compare.result.left[compare.at] }, { t: compare.right!, row: compare.result.right[compare.at] }] as { t, row }, k (k)}
            <section class="border-line min-h-0 min-w-0 flex-1 overflow-auto {k ? 'border-t @2xl:border-t-0 @2xl:border-l' : ''}" aria-label={k ? 'Right event' : 'Left event'}>
              {#if row >= 0}<EventPanel {t} {row} tab={current} />{:else}<p class="text-soft p-4">This event is not in the {k ? 'right' : 'left'} trace.</p>{/if}
            </section>
          {/each}
        {/if}
      {:else if Content}<Content />{:else}<EventPanel t={app.trace!} row={app.selected} tab={current} />{/if}
    </div>
  </div>
</section>
