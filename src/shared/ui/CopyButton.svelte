<!-- Copies something, and turns into "Copied" for as long as the notice of it is there. What failed is only in the notice. -->
<script lang="ts">
  import { type Snippet, untrack } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon from './Icon.svelte'
  import { notices } from './notices.svelte.ts'

  interface Props extends HTMLButtonAttributes {
    /** Gives what `copy` in `copy.ts` gave. It needs the window of the button, as details can be in their own. */
    copy: (win: Window) => Promise<number | null>
    /** What is copied. Once this changes, the button no longer says that it was. */
    of: unknown
    /** Of the icon. */
    size?: string
    /** Without a text there is only the icon, and the button needs an `aria-label`. */
    children?: Snippet
  }
  let { copy, of, size = '', children, class: cls = 'btn', ...rest }: Props = $props()

  let notice = $state<number | null>(null)
  const copied = $derived(notice !== null && notices.has(notice))
  /** Counts what was there to copy, as reading it can take longer than it is shown. */
  let turn = 0
  $effect(() => {
    void of
    turn++
    untrack(() => (notice = null))
  })
  async function onclick(e: MouseEvent & { currentTarget: HTMLElement }) {
    const now = turn
    const made = await copy(e.currentTarget.ownerDocument.defaultView!)
    if (now === turn) notice = made
  }
  const LAYER = 'col-start-1 row-start-1 inline-flex items-center gap-1 transition duration-200 ease-out'
  const AWAY = 'opacity-0 motion-safe:scale-75'
</script>

<!-- Both are always there, so that the button keeps its width. Its name for screen readers stays, as they hear the notice. -->
<button type="button" class={cls} {onclick} {...rest}>
  <span class="grid place-items-center">
    <span class="{LAYER} {copied ? AWAY : ''}"><Icon name="copy" class={size} />{@render children?.()}</span>
    <span class="{LAYER} text-diff {copied ? '' : AWAY}" aria-hidden="true"><Icon name="check" class={size} />{#if children}Copied{/if}</span>
  </span>
</button>
