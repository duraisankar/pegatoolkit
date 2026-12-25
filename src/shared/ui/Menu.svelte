<script lang="ts">
  import { flushSync, type Snippet, tick } from 'svelte'
  interface Props {
    label: string
    class?: string
    disabled?: boolean
    button: Snippet
    children: Snippet<[() => void]>
  }
  let { label, class: cls = 'btn', disabled = false, button, children }: Props = $props()
  const id = $props.id()
  let trigger: HTMLButtonElement
  let panel: HTMLDivElement
  let open = $state(false)
  let height = $state(0)
  /** Opens it for a shortcut. Drawn first, so that it has the keyboard before the next key. */
  export function show() {
    open = true
    flushSync()
    panel.showPopover()
  }
  const close = () => panel.hidePopover()

  async function place(e: ToggleEvent) {
    open = e.newState === 'open'
    if (!open) return
    await tick() // the content decides the size
    panel.querySelector<HTMLElement>('[autofocus]')?.focus()
    fit()
  }
  function fit() {
    const r = trigger.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = panel
    panel.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`
    panel.style.top = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - h - 8))}px`
  }
  // Content that comes later may need more room.
  $effect(() => {
    if (height > 0) fit()
  })
</script>

<button bind:this={trigger} class={cls} {disabled} popovertarget={id} aria-label={label} title={label}>{@render button()}</button>
<!-- A list that the menu is in must not scroll with it. -->
<div bind:this={panel} bind:offsetHeight={height} {id} popover="auto" ontoggle={place} onwheel={(e) => e.stopPropagation()}>
  {#if open}{@render children(close)}{/if}
</div>
