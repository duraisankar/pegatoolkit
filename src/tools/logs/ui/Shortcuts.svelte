<script lang="ts">
  import KeysDialog, { type KeyGroup } from '#shared/ui/KeysDialog.svelte'
  import { logs, type View } from './state.svelte.ts'

  let { search }: { search: () => void } = $props()
  let dialog: KeysDialog
  export const show = () => dialog.show()

  const GROUPS: KeyGroup[] = [
    ['Search', [
      [['/'], 'Go to the search'],
      [['Tab', '↓'], 'Take a suggestion'],
      [['F'], 'Show or hide the filters'],
      [['Backspace'], 'Back to the search before'],
    ]],
    ['In the list', [
      [['↑', '↓'], 'Previous or next entry'],
      [['E', 'Shift+E'], 'Next or previous error'],
      [['Escape'], 'Close the details'],
      [['Right-click', 'Shift+F10'], 'Entry options'],
    ]],
    ['Views', [
      [['1', '2', '3'], 'The views, from the left'],
      [['0'], 'Show all time'],
      [['?'], 'This list'],
    ]],
  ] // prettier-ignore

  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, dialog, [popover]')) return
    if (!run(e.key.toLowerCase(), e.shiftKey)) return
    e.preventDefault()
  }
  /** False when the key does nothing here. */
  function run(key: string, shift: boolean): boolean {
    const views: View[] = logs.result?.table ? ['list', 'table', 'groups'] : ['list', 'groups']
    const view = views[Number(key) - 1]
    if (view) logs.view = view
    else if (key === '/') search()
    else if (key === '?') show()
    else if (key === 'e') logs.nextError(shift ? -1 : 1)
    else if (key === 'f') logs.toggleFacets()
    else if (key === '0') logs.setRange(null)
    else if (key === 'backspace') logs.back()
    else if (key === 'escape' && logs.selected >= 0) logs.selected = logs.place = -1
    else return false
    return true
  }
</script>

<svelte:window {onkeydown} />
<KeysDialog bind:this={dialog} groups={GROUPS} />
