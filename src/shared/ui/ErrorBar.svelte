<!-- What went wrong, above an open file, until it is dismissed. -->
<script lang="ts">
  let { message = $bindable() }: { message: string } = $props()
</script>

{#if message}
  <p class="text-bad border-line flex items-center gap-3 border-b px-3 py-1" role="alert">{message}<button class="btn text-ink" onclick={() => (message = '')}>Dismiss</button></p>
{/if}
