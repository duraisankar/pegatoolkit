<script lang="ts">
  import Rail from '../Rail.svelte'
  import Home from './Home.svelte'

  let dropped = $state(false)
</script>

<!-- A dropped file would otherwise replace the page. -->
<svelte:window ondragover={(e) => e.preventDefault()} ondrop={(e) => (e.preventDefault(), (dropped ||= !!e.dataTransfer?.files.length))} />

<div class="flex h-full max-lg:flex-col">
  <Rail tool="home" />
  <Home {dropped} />
</div>
