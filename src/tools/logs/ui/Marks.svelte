<!-- Text with what the query looks for marked. -->
<script lang="ts">
  import Marked from '#shared/ui/Marked.svelte'
  import { logs } from './state.svelte.ts'

  let { text }: { text: string } = $props()
</script>

<Marked {text} pattern={logs.marker} />
