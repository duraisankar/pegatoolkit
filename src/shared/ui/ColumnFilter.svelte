<!-- Filters a list from the head of a column, while the filters beside it are hidden. -->
<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import ColumnFilterMenu from './ColumnFilterMenu.svelte'
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'

  let props: ComponentProps<typeof ColumnFilterMenu> = $props()
</script>

<Menu label="Filter by {props.label}" class="hover:text-ink shrink-0 rounded p-0.5 {props.asked ? 'text-accent' : 'opacity-60 hover:opacity-100'}">
  {#snippet button()}<Icon name="filter" class="size-3 {props.asked ? 'fill-current' : ''}" />{/snippet}
  <!-- Made anew each time the menu opens, so it starts with the values there are then. -->
  <ColumnFilterMenu {...props} />
</Menu>
