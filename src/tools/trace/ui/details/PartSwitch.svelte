<script lang="ts">
  import { app } from '../state.svelte.ts'
</script>

<!-- For a begin and end pair: which of the two the details show. -->
<button class="btn" aria-pressed={!app.showEnd} onclick={() => (app.showEnd = false)}>Begin</button>
<button class="btn" aria-pressed={app.showEnd} onclick={() => (app.showEnd = true)}>End</button>
