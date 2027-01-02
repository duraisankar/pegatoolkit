<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import Marked from '../Marked.svelte'
  import { useFound } from './found.ts'
  import MessageBox from './MessageBox.svelte'
  import { findProperty, messagesOf } from './messages.ts'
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
  const inOrder = $derived([...(child(content, 'pagedata') ?? content)?.children ?? []])
  const messages = $derived(messagesOf(inOrder))
  const count = $derived(messages.reduce((sum, m) => sum + m.texts.length, 0))
  /** The properties that the messages are about. */
  const marked = $derived(messages.flatMap((m) => findProperty(inOrder, m.property) ?? []))
  const found = useFound()
  // Those come first, then what was searched for, as a page can have hundreds of values in no order.
  const values = $derived.by(() => {
    const first = new Set(inOrder.filter((el) => marked.some((m) => el.contains(m))))
    for (const el of inOrder) if (found().values.has(el) || found().holders.has(el)) first.add(el)
    return [...first, ...inOrder.filter((el) => !first.has(el))]
  })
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
{#if count}
  <MessageBox
    title="{count.toLocaleString()} {count === 1 ? 'message' : 'messages'} on this page"
    messages={messages.map((m) => ({ ...m, property: [name, m.property].filter(Boolean).join('.') || 'Page' }))}
  />
{/if}
{#if values.length}
  <dl class="mb-3 {name || type || count ? 'border-line mt-3 border-t' : ''}">
    {#each values.slice(0, limit) as el (el)}<XmlNode {el} {levels} {marked} />{/each}
  </dl>
  <ShowMore total={values.length} bind:limit by={PAGE * 5} class="mb-3 ml-5" />
{:else}
  <p class="text-soft px-5 py-3">{content ? 'Nothing in here.' : `This event has no ${page.label.toLowerCase()}.`}</p>
{/if}
