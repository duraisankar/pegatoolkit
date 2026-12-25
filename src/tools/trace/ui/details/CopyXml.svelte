<script lang="ts">
  import { readEvent, type Trace } from '../../core/trace.ts'
  import { copy } from '../files.ts'

  let { t, event }: { t: Trace; event: number } = $props()
  let copied = $state(-1)

  async function run(e: MouseEvent) {
    const from = event
    const win = (e.currentTarget as HTMLElement).ownerDocument.defaultView as Window & typeof globalThis
    if (await copy(readEvent(t, from), win)) copied = from
  }
</script>

<button class="btn" type="button" onclick={run}>{copied === event ? 'Copied' : 'Copy XML'}</button>
