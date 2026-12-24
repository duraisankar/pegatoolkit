<script lang="ts">
  /** Nothing when the whole list is shown. */
  let { total, limit = $bindable(), by, class: cls = 'm-3' }: { total: number; limit: number; by: number; class?: string } = $props()
</script>

{#if total > limit}<button class="btn {cls}" onclick={() => (limit += by)}>Show more ({(total - limit).toLocaleString()} left)</button>{/if}
