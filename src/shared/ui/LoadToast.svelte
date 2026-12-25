<!-- Progress of the files being read, at the bottom right. The page behind it stays usable. -->
<script lang="ts">
  interface Loading {
    read: number
    /** 0 when not known. */
    size: number
    events: number
    downloading?: boolean
  }
  interface Props {
    title: string
    names: string[]
    /** The one being read. */
    at: number
    loading: Loading
    /** What is counted while reading. */
    unit: string
    cancel: () => void
  }
  let { title, names, at, loading, unit, cancel }: Props = $props()
  const percent = $derived(loading.size ? Math.min(100, Math.floor((loading.read / loading.size) * 100)) : 0)
  const status = $derived(
    !loading.downloading ? `${percent}%, ${loading.events.toLocaleString()} ${unit} found`
    : loading.size ? `Downloading, ${percent}% of ${loading.size < 1e6 ? `${Math.ceil(loading.size / 1e3)} KB` : `${Math.round(loading.size / 1e6)} MB`}`
    : 'Downloading') // prettier-ignore
</script>

<!-- A manual popover is above everything but dialogs, and a click elsewhere leaves it open. -->
<div popover="manual" role="region" aria-label="Opening files" class="top-auto right-4 bottom-4 left-auto w-96 max-w-[calc(100vw-2rem)] p-4" {@attach (el) => el.showPopover()}>
  <div class="flex items-center justify-between gap-4">
    <p class="text-sm font-semibold">{title}</p>
    <button class="btn" type="button" onclick={cancel}>Cancel</button>
  </div>
  <ol class="mt-2 space-y-3">
    {#each names as name, i (i)}
      <li>
        <p class="truncate font-semibold" title={name}>{name}</p>
        <progress class="mt-1 block h-1.5 w-full" value={i < at ? 1 : i > at ? 0 : loading.read} max={i === at ? loading.size || 1 : 1} aria-label="Reading {name}"></progress>
        <p class="text-soft mt-1 text-xs">{i < at ? 'Done' : i > at ? 'Waiting' : status}</p>
      </li>
    {/each}
  </ol>
</div>
