<!-- What the start pages promise about privacy. firebase.json is what makes the first one true. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'

  const PROMISES = [
    ['Nothing is sent to a server.', 'The browser blocks the page from connecting to anything but its demo trace.'],
    ['Your file is not stored.', 'This site keeps no copy of it.'],
    ['All processing is client-side.', 'Unzipping, reading and searching happen in your browser.'],
  ]
</script>

<p class="text-base font-semibold">Your file never leaves your computer.</p>
<ul class="mt-2 space-y-2">
  {#each PROMISES as [claim, detail] (claim)}
    <li class="flex gap-2 text-pretty"><span class="bg-tick mt-1 grid size-4 text-white shrink-0 place-items-center rounded-full"><Icon name="check" class="size-2.5" /></span><span><strong class="font-semibold">{claim}</strong> {detail}</span></li>
  {/each}
</ul>
