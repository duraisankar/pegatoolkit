<!-- What just happened, at the bottom right. The page stays usable. Each page has one of these, and so has the separate window of the tracer viewer. -->
<script lang="ts">
  import { type Snippet, tick, untrack } from 'svelte'
  import Icon, { type IconName } from './Icon.svelte'
  import { type Notice, notices } from './notices.svelte.ts'

  interface Props {
    /** The window it is in, when that is not the page. */
    win?: Window | null
    /** What stays in the corner, below the notices: the progress of opening files. */
    children?: Snippet
  }
  let { win = null, children }: Props = $props()
  const LOOKS: Record<Notice['is'], [IconName, string]> = { done: ['check', 'text-diff bg-diff-row'], note: ['info', 'text-warn bg-warn-row'], failed: ['problem', 'text-bad bg-bad-row'] }
  const shown = $derived(notices.list.filter((n) => n.window === win))

  let region: HTMLElement
  let home: HTMLElement
  /** The last one that was announced. */
  let said = 0
  /** Where the keyboard was before it came here. */
  let before: HTMLElement | null = null

  /** Puts it into an open dialog, as all outside of one is out of reach, and back once that closes. */
  function place() {
    const dialog = [...region.ownerDocument.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1)
    const to = dialog ?? home
    if (region.parentElement !== to) {
      to.append(region)
      dialog?.addEventListener('close', place, { once: true })
    }
    // A manual popover is above the page, and a click elsewhere leaves it open.
    if (!region.matches(':popover-open')) region.showPopover()
  }
  $effect(() => {
    home = region.parentElement!
    place()
    return () => notices.leave(win)
  })
  $effect(() => {
    const fresh = shown.filter((n) => n.id > said)
    if (!fresh.length) return
    said = fresh.at(-1)!.id
    untrack(place)
    for (const n of fresh) region.ownerDocument.ariaNotify(n.text, { priority: n.is === 'failed' ? 'high' : 'normal' })
  })

  async function dismiss(n: Notice) {
    notices.close(n.id)
    await tick()
    // The button that was pressed is gone, which would leave the keyboard nowhere.
    const next = region.querySelector<HTMLElement>('[data-notice] button') ?? (before?.isConnected ? before : null)
    next?.focus({ preventScroll: true })
    free()
  }
  function onfocusin(e: FocusEvent) {
    const from = e.relatedTarget as HTMLElement | null
    if (!from || !region.contains(from)) before = from
    notices.hold()
  }
  const free = () => !region.matches(':hover, :focus-within') && notices.release()
</script>

<!-- Above the status line that some tools have at the bottom. -->
<div
  bind:this={region}
  popover="manual"
  role="region"
  aria-label="Notifications"
  class="pointer-events-none top-auto right-0 bottom-0 left-auto max-h-dvh max-w-full flex-col items-end gap-2 overflow-y-auto border-0 bg-transparent p-4 pb-12 shadow-none open:flex"
  onpointerenter={notices.hold}
  onpointerleave={free}
  {onfocusin}
  onfocusout={free}
>
  {#each shown as n (n.id)}
    {const [icon, tint] = $derived(LOOKS[n.is])}
    <div data-notice={n.is} class="bg-page border-line pointer-events-auto flex w-fit max-w-[min(24rem,100%)] shrink-0 items-start gap-2.5 rounded-md border py-2.5 pr-2 pl-3 shadow-lg transition duration-200 ease-out starting:opacity-0 motion-safe:starting:translate-y-3">
      <span class="grid size-5 shrink-0 place-items-center rounded-full {tint}"><Icon name={icon} class="size-3" /></span>
      <p class="min-w-0 flex-1 wrap-anywhere">{n.text}</p>
      <button class="text-soft hover:text-ink hover:bg-pick ml-1 grid size-5 shrink-0 place-items-center rounded" type="button" aria-label="Dismiss" title="Dismiss" onclick={() => dismiss(n)}><Icon name="close" class="size-3" /></button>
    </div>
  {/each}
  {@render children?.()}
</div>
