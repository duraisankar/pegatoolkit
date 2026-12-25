<!-- What the start pages promise about privacy. firebase.json is what makes the first one true. -->
<script lang="ts">
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'

  /** Lays out the list, such as in columns. */
  let { class: cls = '' }: { class?: string } = $props()

  const PROMISES: [IconName, string, string][] = [
    ['cloudOff', 'Nothing is sent to a server.', 'The browser blocks the page from connecting to anything but its demo files.'],
    ['storageOff', 'Your file is not stored.', 'This site keeps no copy of it.'],
    ['computer', 'All processing is client-side.', 'Unzipping, reading and searching happen in your browser.'],
  ]
</script>

<ul class="grid gap-y-3 {cls}">
  {#each PROMISES as [icon, claim, detail] (claim)}
    <li class="flex gap-3">
      <Icon name={icon} class="text-accent size-6" />
      <p class="text-soft text-pretty"><strong class="text-ink block font-semibold">{claim}</strong> {detail}</p>
    </li>
  {/each}
</ul>
