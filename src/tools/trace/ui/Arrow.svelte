<script lang="ts">
  let { open, class: cls = '' }: { open: boolean; class?: string } = $props()
</script>

<!-- Points down when open. The button around it says so to screen readers. -->
<svg class="shrink-0 {open ? 'rotate-90' : ''} {cls}" width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true"><path d="M2 0l5 4-5 4z" /></svg>
