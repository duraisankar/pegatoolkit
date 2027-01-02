<!-- The box after an opening bracket, which folds what is in it. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { app } from './state.svelte.ts'

  /** The line that opens something and the one that closes it, from 0. */
  let { line, end }: { line: number; end: number } = $props()
  const folded = $derived(app.folds.isFolded(line))
  const number = (at: number) => (at + 1).toLocaleString('en')
</script>

<button class="text-accent hover:bg-pick pointer-events-auto mx-1 inline-grid size-5 place-items-center rounded align-middle select-none" type="button" aria-expanded={!folded} aria-label="Lines {number(line)} to {number(end)}" title={folded ? 'Open' : 'Fold'} onclick={() => app.fold((f) => f.toggle(line))}><Icon name={folded ? 'boxPlus' : 'boxMinus'} /></button>
