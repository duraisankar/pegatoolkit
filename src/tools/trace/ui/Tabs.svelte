<script lang="ts">
  import type { Tab } from './panels.ts'

  interface Props {
    tabs: Tab[]
    current: string
    label: string
    /** Id of the element that shows the current tab. */
    panel: string
    pick: (id: string) => void
  }
  let { tabs, current, label, panel, pick }: Props = $props()

  /** The current tab may be in another row of tabs. */
  const has = $derived(tabs.some((x) => x.id === current))

  function onkeydown(e: KeyboardEvent) {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (by === 0) return
    e.preventDefault()
    const { id } = tabs[(Math.max(0, tabs.findIndex((x) => x.id === current)) + by + tabs.length) % tabs.length]
    pick(id)
    const doc = (e.currentTarget as HTMLElement).ownerDocument // the details may be in their own window
    doc.getElementById(`tab-${id}`)?.focus()
  }
</script>

<div class="flex min-w-0 flex-1 flex-wrap" role="tablist" aria-label={label} tabindex="-1" {onkeydown}>
  {#each tabs as x (x.id)}
    {const on = $derived(x.id === current)}
    <button id="tab-{x.id}" class="border-b-2 px-3 py-1.5 whitespace-nowrap {on ? 'border-accent font-semibold' : 'border-transparent'} {x.ink || (on ? '' : 'text-soft hover:text-ink')}" role="tab" aria-selected={on} aria-controls={panel} tabindex={on || (!has && x === tabs[0]) ? 0 : -1} onclick={() => pick(x.id)}>{x.label}</button>
  {/each}
</div>
