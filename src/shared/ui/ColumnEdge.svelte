<!-- The right edge of a column's header, to size the column with. Its parent is the header cell. -->
<script lang="ts">
  import { drag } from './drag.ts'

  interface Props {
    label: string
    width: number
    /** The last column keeps its edge inside, or it would make the table wider. */
    last?: boolean
    /** Called once a drag moves, before the first size is set. */
    start?: () => void
    set: (width: number) => void
    done?: () => void
    reset: () => void
  }
  let { label, width, last = false, start, set, done, reset }: Props = $props()

  const now = (handle: HTMLElement) => handle.parentElement!.offsetWidth
  function size(e: PointerEvent) {
    const x = e.clientX
    const from = now(e.currentTarget as HTMLElement)
    let moved = false
    const move = (m: PointerEvent) => {
      if (!moved && m.clientX === x) return
      if (!moved) start?.()
      moved = true
      set(from + m.clientX - x)
    }
    drag(e, move, () => moved && done?.())
  }
  /** Keeps the browser from selecting text, or dragging text that is selected, instead. */
  function hold(e: MouseEvent) {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
  }
  function nudge(e: KeyboardEvent) {
    const by = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0
    if (by === 0) return
    e.preventDefault()
    set(now(e.currentTarget as HTMLElement) + by)
    done?.()
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="group absolute inset-y-0 z-1 cursor-col-resize touch-none {last ? 'right-0 w-2' : '-right-1.5 w-3'}"
  role="separator"
  tabindex="0"
  aria-orientation="vertical"
  aria-label="Resize {label}"
  aria-valuenow={width}
  title="Drag to resize, double-click to reset"
  onpointerdown={size}
  onmousedown={hold}
  onkeydown={nudge}
  ondblclick={reset}
>
  <div class="bg-line group-hover:bg-accent group-active:bg-accent absolute inset-y-0 w-px group-hover:w-0.5 group-active:w-0.5 {last ? 'right-0' : 'right-1.5'}"></div>
</div>
