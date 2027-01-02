<!-- What is wrong with JSON that is too large for the editor, and where. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import type { Problem } from '../core/check.ts'

  let { problem }: { problem: Problem } = $props()
  const place = $derived(`line ${problem.line.toLocaleString('en')}, column ${problem.column.toLocaleString('en')}`)
</script>

<div class="min-w-0 flex-1 overflow-y-auto p-4">
  <div class="bg-bad-row max-w-3xl rounded px-4 py-3">
    <h2 class="text-bad flex items-center gap-2 font-semibold"><Icon name="problem" />This is not valid JSON</h2>
    <p class="mt-1"><span class="font-semibold">{place[0].toUpperCase()}{place.slice(1)}:</span> {problem.why}</p>
    <p class="bg-page mt-3 rounded px-3 py-2 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{problem.cut[0] ? '…' : ''}{problem.before}<span class="bg-bad text-page">{problem.here || ' '}</span>{problem.after}{problem.cut[1] ? '…' : ''}</p>
    <p class="mt-3">This text is too large to edit here. Correct it in an editor, then open it again.</p>
  </div>
</div>
