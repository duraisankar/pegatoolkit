<!-- Opens the help on writing a query. Stands last beside a query field, set apart like the display settings. -->
<script lang="ts">
  import Icon from './Icon.svelte'
  let { show }: { show: () => void } = $props()
</script>

<div class="ml-auto flex h-8 items-center">
  <span class="bg-line mx-1 h-5 w-px" aria-hidden="true"></span>
  <button class="btn-quiet" type="button" aria-haspopup="dialog" title="How to write a query" onclick={show}><Icon name="syntax" />Syntax</button>
</div>
