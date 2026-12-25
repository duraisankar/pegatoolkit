<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import Arrow from '../Arrow.svelte'
  import Marked from '../Marked.svelte'
  import { INK, MESSAGES } from '../columns.ts'
  import { app } from '../state.svelte.ts'
  import { useFound } from './found.ts'
  import { holdsMessage, isMessage, propertyOf } from './messages.ts'
  import { indexOf } from './xml.ts'
  import Self from './XmlNode.svelte'

  let { el, open: startOpen = false, levels = 0, depth = 0, inMessage = false, marked = [] }: { el: Element; open?: boolean; /** Levels to start open, this one included. */ levels?: number; depth?: number; inMessage?: boolean; /** Elements that messages are about. */ marked?: Element[] } = $props()
  const PAGE = 200
  const kids = $derived([...el.children])
  const index = $derived(isMessage(el) ? propertyOf(el) : indexOf(el))
  const found = useFound()
  const isHit = $derived(found().values.has(el))
  const holdsHit = $derived(found().holders.has(el) || (app.marker !== null && el.textContent!.search(app.marker) >= 0))
  const message = $derived(inMessage || isMessage(el) || marked.includes(el))
  const holdsMarked = $derived(marked.some((m) => el.contains(m)))
  let toggled = $state<boolean | null>(null)
  let limit = $state(PAGE)
  const open = $derived(toggled ?? (startOpen || levels > 0 || holdsHit || message || holdsMarked))
  const hidden = $derived(!open && (holdsMarked || holdsMessage(el)))
</script>

{#if kids.length === 0}
  <div class="flex gap-3 py-0.5 pr-4 {message ? MESSAGES : ''}" style:padding-left="{depth * 14 + 20}px">
    <dt class="{message ? '' : 'text-soft'} w-48 shrink-0 break-words"><Marked text={el.tagName} />{index ? ` (${index})` : ''}</dt>
    <dd class="max-w-[100ch] min-w-0 break-words whitespace-pre-wrap">{#if isHit}<mark>{el.textContent}</mark>{:else}<Marked text={el.textContent ?? ''} />{/if}</dd>
  </div>
{:else}
  <div>
    <dt>
      <button class="{message ? MESSAGES : 'hover:bg-hover'} flex w-full items-center gap-2 py-0.5 text-left" style:padding-left="{depth * 14 + 4}px" aria-expanded={open} title={hidden ? 'Contains messages' : undefined} onclick={() => (toggled = !open)}>
        <Arrow {open} class={message ? '' : hidden ? INK.warn : 'text-soft'} />
        <span class="font-semibold">{el.tagName}{index ? ` (${index})` : ''}</span>
        <span class={message ? '' : 'text-soft'}>{kids.length}</span>
        {#if hidden}<span class="sr-only">Contains messages</span>{/if}
      </button>
    </dt>
    {#if open}
      <dd>
        <dl>
          {#each kids.slice(0, limit) as kid}
            <Self el={kid} depth={depth + 1} inMessage={message} {marked} levels={levels - 1} open={kids.length === 1 || kid.tagName === 'pagedata'} />
          {/each}
        </dl>
        <ShowMore total={kids.length} bind:limit by={PAGE * 5} class="my-1 ml-6" />
      </dd>
    {/if}
  </div>
{/if}
