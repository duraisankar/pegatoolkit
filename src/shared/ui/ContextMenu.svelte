<!-- The right-click menu of a list. -->
<script lang="ts" generics="T">
  import type { Action, ContextMenu } from './context-menu.svelte.ts'
  import Icon from './Icon.svelte'

  /** `label` names it for screen readers, and `actions` gives its options, in groups. */
  let { menu, label, actions }: { menu: ContextMenu<T>; label: string; actions: (on: T) => Action[][] } = $props()
  const groups = $derived(menu.at ? actions(menu.at.on) : [])

  let panel: HTMLDivElement
  const items = () => [...panel.querySelectorAll<HTMLButtonElement>('button:enabled')]

  $effect(() => {
    if (!menu.at) return
    const { x, y } = menu.at
    if (!panel.matches(':popover-open')) panel.showPopover()
    const { offsetWidth: w, offsetHeight: h } = panel
    panel.style.left = `${Math.max(8, x + w + 8 > innerWidth ? x - w : x)}px`
    panel.style.top = `${Math.max(8, y + h + 8 > innerHeight ? Math.min(y - h, innerHeight - h - 8) : y)}px`
    items()[0]?.focus()
  })
  // Reported late, so a new menu may be open by now, or the page may show another file.
  const toggled = () => panel && !panel.matches(':popover-open') && (menu.at = null)
  const close = () => menu.at && panel.hidePopover()

  function pick(item: Action) {
    panel.hidePopover() // first, as this puts the keyboard back in the list
    item.run()
  }
  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation() // single keys are shortcuts elsewhere
    if (e.key === 'Tab') {
      e.preventDefault()
      return close()
    }
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    let to: HTMLElement | undefined
    if (e.key === 'ArrowDown') to = all[(at + 1) % all.length]
    else if (e.key === 'ArrowUp') to = all.at(at <= 0 ? -1 : at - 1)
    else if (e.key === 'Home') to = all[0]
    else if (e.key === 'End') to = all.at(-1)
    else if (/^\S$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      to = [...all.slice(at + 1), ...all.slice(0, at + 1)].find((b) => b.innerText.trim().toLowerCase().startsWith(e.key.toLowerCase()))
    } else return
    e.preventDefault()
    to?.focus()
  }
</script>

<svelte:window onresize={close} onwheel={(e) => !panel.contains(e.target as Node) && close()} />

<!-- The menu key also sends `contextmenu`, by then to the open menu. -->
<div bind:this={panel} popover="auto" class="max-h-[calc(100vh-16px)] max-w-96 min-w-56 overflow-y-auto py-1" role="menu" tabindex="-1" aria-label={label} ontoggle={toggled} {onkeydown} oncontextmenu={(e) => e.preventDefault()}>
  {#each groups as group, i (i)}
    {#if i > 0}<hr class="border-line my-1" aria-hidden="true" />{/if}
    {#each group as item (item.label)}
      <button
        class="focus:bg-pick disabled:text-soft flex w-full items-center gap-2 px-3 py-1 text-left whitespace-nowrap disabled:cursor-default disabled:opacity-60"
        type="button"
        role="menuitem"
        tabindex="-1"
        disabled={item.disabled}
        onpointermove={(e) => e.currentTarget.focus({ preventScroll: true })}
        onclick={() => pick(item)}
      >
        <Icon name={item.icon} /><span class="truncate">{item.label}</span>
        {#if item.key}<span class="text-soft ml-auto pl-6 text-xs" aria-hidden="true">{item.key}</span>{/if}
      </button>
    {/each}
  {/each}
</div>
