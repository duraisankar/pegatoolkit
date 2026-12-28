<!-- The frame around every tool: the bar with the tools, choosing and dropping files, and the progress of opening them. -->
<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte'
  import LoadToast from '#shared/ui/LoadToast.svelte'
  import Rail from './Rail.svelte'
  import { TOOLS } from './tools.ts'

  interface Props {
    /** The tool's id. */
    tool: string
    /** The name of the open file, or null on the start page. */
    file: string | null
    /** File types to offer, as in `<input accept>`. Any file can still be dropped. */
    accept: string
    multiple?: boolean
    /** Shown while files are dragged over the page. */
    drop: string
    /** Gets the files that were chosen or dropped, at least one. */
    open: (files: File[]) => void
    /** Shows the keyboard shortcuts, once a file is open. */
    help?: () => void
    /** The files being read, and `label`, which screen readers say once. */
    opening: (ComponentProps<typeof LoadToast> & { label: string }) | null
    children: Snippet
  }
  let { tool, file, accept, multiple = true, drop, open, help, opening, children }: Props = $props()

  // Leaving the page closes the file: back, refresh, closing the tab. Only the browser can ask then, in its own words.
  // Listens only while a file is open, as browsers may not keep a page that does ready for going back to it.
  $effect(() => {
    if (file === null) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  })

  const TITLE = document.title // from build/pages.ts
  const name = $derived(TOOLS.find((t) => t.id === tool)!.name)
  let picker: HTMLInputElement
  let dragging = $state(false)
  let chosen: (files: File[]) => void

  /** Lets the user choose files, for something else than opening them when `then` is given. */
  export function pick(many = multiple, then = open) {
    chosen = then
    picker.multiple = many
    picker.click()
  }
  function choose() {
    const files = [...picker.files!]
    picker.value = '' // so choosing the same file again still fires
    if (files.length) chosen(files)
  }
  /** Text and links can be dragged too, also by accident. Only files can be opened. */
  function ondragover(e: DragEvent) {
    e.preventDefault()
    dragging = e.dataTransfer?.types.includes('Files') ?? false
  }
  function ondrop(e: DragEvent) {
    e.preventDefault()
    dragging = false
    if (e.dataTransfer?.files.length) open([...e.dataTransfer.files])
  }
</script>

<svelte:window {ondragover} ondragleave={(e) => !e.relatedTarget && (dragging = false)} {ondrop} />
<svelte:head><title>{file === null ? TITLE : `${file} | ${name}`}</title></svelte:head>

<input bind:this={picker} type="file" {accept} hidden onchange={choose} />

<div class="flex h-full max-lg:flex-col">
  <Rail {tool} busy={file !== null} help={file === null ? undefined : help} />
  <div class="flex min-h-0 min-w-0 flex-1">{@render children()}</div>
</div>

<!-- Announced once, unlike the progress. It has to be here before it has text. -->
<p class="sr-only" role="status">{opening?.label ?? ''}</p>
{#if opening}<LoadToast {...opening} />{/if}

{#if dragging}
  <div class="border-accent bg-page/80 pointer-events-none fixed inset-2 z-40 grid place-items-center rounded-lg border-2 border-dashed text-xl font-semibold">{drop}</div>
{/if}
