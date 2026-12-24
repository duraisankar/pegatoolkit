<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import Marked from '../Marked.svelte'
  import type { Page } from './pages.ts'
  import { levelsWithin } from './xml.ts'
  import XmlNode from './XmlNode.svelte'

  /** `root` is the whole event. */
  let { root, page }: { root: Element; page: Page } = $props()
  const PAGE = 200
  /** Most values to start expanded: a page can hold far more than a browser shows without a wait. */
  const MOST = 3000
  let limit = $state(PAGE)

  const child = (el: Element | undefined, tag?: string) => [...(el?.children ?? [])].find((k) => k.tagName === tag)
  const content = $derived(child(root, page.content))
  const values = $derived([...(child(content, 'pagedata') ?? content)?.children ?? []])
  const levels = $derived(page.expanded ? levelsWithin(values, PAGE, MOST) : 0)
  const name = $derived(child(root, page.name)?.textContent)
  const type = $derived(child(root, page.type)?.textContent)
</script>

{#if name || type}
  <p class="px-5 pt-3 break-words">
    {#if name}<span class="font-semibold"><Marked text={name} /></span>{/if}
    {#if type}<span class="text-soft pl-1"><Marked text={type} /></span>{/if}
  </p>
{/if}
{#if values.length}
  <dl class="py-2">
    {#each values.slice(0, limit) as el}<XmlNode {el} {levels} />{/each}
  </dl>
  <ShowMore total={values.length} bind:limit by={PAGE * 5} class="mb-3 ml-5" />
{:else}
  <p class="text-soft px-5 py-3">{content ? 'Nothing in here.' : `This event has no ${page.label.toLowerCase()}.`}</p>
{/if}
