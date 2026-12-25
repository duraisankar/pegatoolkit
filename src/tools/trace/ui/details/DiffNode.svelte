<script lang="ts">
  import ShowMore from '#shared/ui/ShowMore.svelte'
  import type { PropDiff } from '../../core/event-diff.ts'
  import Arrow from '../Arrow.svelte'
  import Self from './DiffNode.svelte'

  let { node, onlyChanges, depth = 0 }: { node: PropDiff; onlyChanges: boolean; depth?: number } = $props()
  const PAGE = 200
  const kids = $derived(onlyChanges ? node.kids.filter((k) => k.changed > 0) : node.kids)
  let toggled = $state<boolean | null>(null)
  let limit = $state(PAGE)
  /** Differences are open from the start, except long lists of them. */
  const open = $derived(toggled ?? (node.changed > 0 && node.changed <= 50))
  const group = $derived(node.kids.length > 0)
  /** Deep pages stop moving right, to leave room for names. */
  const indent = $derived(Math.min(depth, 6) * 10)
  const name = $derived(`${node.name}${node.index ? ` (${node.index})` : ''}`)
</script>

{#snippet side(v: string | null, where: string)}
  <span class="min-w-0 break-words whitespace-pre-wrap {v === null ? 'missing min-h-5 self-stretch' : ''}">{#if v === null}<span class="sr-only">Not in the {where} event</span>{:else}{v}{/if}</span>
{/snippet}

{#if group}
  <button class="hover:bg-hover flex w-full items-center gap-2 py-0.5 text-left" style:padding-left="{indent + 4}px" aria-expanded={open} onclick={() => (toggled = !open)}>
    <Arrow {open} class="text-soft" />
    <span class="min-w-0 font-semibold break-words">{name}</span>
    {#if node.changed > 0}<span class="text-soft">{node.changed.toLocaleString()} {node.changed === 1 ? 'differs' : 'differ'}{node.left === null ? ', only on the right' : node.right === null ? ', only on the left' : ''}</span>{/if}
  </button>
{/if}
<!-- A value on one side can face a page on the other. -->
{#if !group || node.left || node.right}
  <div class="diff-row py-0.5 {node.left === node.right ? '' : 'bg-diff-row'}">
    <span class="text-soft min-w-0 break-words" style:padding-left="{indent + 20}px">{name}</span>
    {@render side(node.left, 'left')}
    {@render side(node.right, 'right')}
  </div>
{/if}
{#if open}
  {#each kids.slice(0, limit) as kid}<Self node={kid} {onlyChanges} depth={depth + 1} />{/each}
  <ShowMore total={kids.length} bind:limit by={PAGE * 5} class="my-1 ml-6" />
{/if}
