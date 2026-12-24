<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import Arrow from '../Arrow.svelte'
  import Marked from '../Marked.svelte'
  import { app } from '../state.svelte.ts'
  import { indexOf } from './xml.ts'
  import Self from './XmlNode.svelte'

  let { el, open: startOpen = false, levels = 0, depth = 0 }: { el: Element; open?: boolean; /** Levels to start open, this one included. */ levels?: number; depth?: number } = $props()
  const PAGE = 200
  const kids = $derived([...el.children])
  const index = $derived(indexOf(el))
  const holdsHit = $derived(app.query !== '' && el.textContent!.toLowerCase().includes(app.query.toLowerCase()))
  let toggled = $state<boolean | null>(null)
  let limit = $state(PAGE)
  const open = $derived(toggled ?? (startOpen || levels > 0 || holdsHit))
</script>

{#if kids.length === 0}
  <div class="flex gap-3 py-0.5" style:padding-left="{depth * 14 + 20}px">
    <dt class="text-soft w-48 shrink-0 break-words"><Marked text={el.tagName} />{index ? ` (${index})` : ''}</dt>
    <dd class="max-w-[100ch] min-w-0 break-words whitespace-pre-wrap"><Marked text={el.textContent ?? ''} /></dd>
  </div>
{:else}
  <div>
    <dt>
      <button class="hover:bg-hover flex w-full items-center gap-2 py-0.5 text-left" style:padding-left="{depth * 14 + 4}px" aria-expanded={open} onclick={() => (toggled = !open)}>
        <Arrow {open} class="text-soft" />
        <span class="font-medium">{el.tagName}{index ? ` (${index})` : ''}</span>
        <span class="text-soft">{kids.length}</span>
      </button>
    </dt>
    {#if open}
      <dd>
        <dl>
          {#each kids.slice(0, limit) as kid}
            <Self el={kid} depth={depth + 1} levels={levels - 1} open={kids.length === 1 || kid.tagName === 'pagedata'} />
          {/each}
        </dl>
        <ShowMore total={kids.length} bind:limit by={PAGE * 5} class="my-1 ml-6" />
      </dd>
    {/if}
  </div>
{/if}
