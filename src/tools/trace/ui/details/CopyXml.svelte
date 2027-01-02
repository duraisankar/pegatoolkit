<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import { readEvent, type Trace } from '../../core/trace.ts'
  import { copy } from '../files.ts'

  let { t, event }: { t: Trace; event: number } = $props()
</script>

<CopyButton of={[t, event]} copy={(win) => copy('the event as XML', () => readEvent(t, event), win)}>Copy XML</CopyButton>
