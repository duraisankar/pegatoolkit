<!-- The last section of a start page. Holds a Question for each. -->
<script lang="ts">
  import type { Snippet } from 'svelte'

  let { title, children }: { title: string; children: Snippet } = $props()
  const id = $props.id()
</script>

<section class="mx-auto mt-16 max-w-3xl pb-16" aria-labelledby={id}>
  <h2 {id} class="text-center text-xl font-semibold text-balance">{title}</h2>
  <div class="[&_a]:text-accent mt-4 [&_a]:underline">{@render children()}</div>
</section>
