<!-- What went wrong, above the values it is about. -->
<script lang="ts">
  import Marked from '../Marked.svelte'
  import type { About } from './messages.ts'

  let { title, messages }: { title: string; messages: About[] } = $props()
</script>

<section class="bg-warn-row border-message mx-5 mt-3 rounded border px-3 py-2" aria-label={title}>
  <p class="font-semibold">{title}</p>
  <dl>
    {#each messages as { property, texts } (property)}
      <div class="flex flex-wrap gap-x-6 pt-1">
        <dt class="text-bad font-semibold break-all"><Marked text={property} /></dt>
        <dd class="min-w-0">
          <ol class={texts.length > 1 ? 'list-decimal pl-5' : ''}>
            {#each texts as text}<li class="break-words whitespace-pre-wrap"><Marked {text} /></li>{/each}
          </ol>
        </dd>
      </div>
    {/each}
  </dl>
</section>
