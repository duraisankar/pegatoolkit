<script lang="ts">
  import Notices from '#shared/ui/Notices.svelte'
  import { notices } from '#shared/ui/notices.svelte.ts'
  import Rail from '../Rail.svelte'
  import Home from './Home.svelte'

  /** A dropped file would otherwise replace the page. */
  function ondrop(e: DragEvent) {
    e.preventDefault()
    if (e.dataTransfer?.files.length) notices.note('Choose a tool first, then drop your file there.', 'drop')
  }
</script>

<svelte:window ondragover={(e) => e.preventDefault()} {ondrop} />

<div class="flex h-full max-lg:flex-col">
  <Rail tool="home" />
  <Home />
</div>
<Notices />
