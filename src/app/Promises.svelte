<!-- What the start pages promise about privacy. firebase.json is what makes the first one true. -->
<script lang="ts">
  /** Lays out the list, such as in columns. */
  let { class: cls = '' }: { class?: string } = $props()

  const PROMISES = [
    ['Nothing is sent to a server.', 'The browser blocks the page from connecting to anything but its demo files.'],
    ['Your file is not stored.', 'This site keeps no copy of it.'],
    ['All processing is client-side.', 'Unzipping, reading and searching happen in your browser.'],
  ]
</script>

<p class="text-base font-semibold">Your file never leaves your computer.</p>
<ul class="mt-3 grid gap-y-3 {cls}">
  {#each PROMISES as [claim, detail] (claim)}
    <li class="text-soft text-pretty"><strong class="text-ink font-semibold">{claim}</strong> {detail}</li>
  {/each}
</ul>
