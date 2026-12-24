<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from '#shared/ui/Icon.svelte'

  let { title, open = false, children }: { title: string; open?: boolean; children: Snippet } = $props()
</script>

<details {open} class="border-line group border-b">
  <summary class="flex list-none items-center justify-between gap-4 py-3 text-base font-semibold group-open:pb-1 [&::-webkit-details-marker]:hidden">{title}<Icon name="chevron" class="group-open:rotate-180" /></summary>
  <p class="pb-4">{@render children()}</p>
</details>
