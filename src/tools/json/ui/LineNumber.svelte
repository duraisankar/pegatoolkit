<script lang="ts">
  /** `line` is from 0. */
  let { line, digits, wrong = false }: { line: number; digits: number; wrong?: boolean } = $props()
</script>

<span class="bg-page block h-full shrink-0 pr-4 pl-2 text-right text-xs leading-[22px] select-none {wrong ? 'text-bad font-semibold' : 'text-soft'}"><span class="inline-block" style:min-width="{digits + 1}ch">{(line + 1).toLocaleString('en')}</span></span>
