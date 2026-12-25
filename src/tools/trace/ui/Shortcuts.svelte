<script lang="ts">
  import KeysDialog, { type KeyGroup } from '#shared/ui/KeysDialog.svelte'
  import { dock } from './details/dock.svelte.ts'
  import { bookmarks } from './overview/bookmarks.svelte.ts'
  import { app, VIEWS } from './state.svelte.ts'

  let dialog: KeysDialog
  export const show = () => dialog.show()

  const GROUPS: KeyGroup[] = [
    ['Views', [
      ...VIEWS.map(([, label], i): [string[], string] => [[String(i + 1)], label]),
      [['L'], 'Show or hide the filters'],
      [['I'], 'Show or hide the details'],
      [['?'], 'This list'],
    ]],
    ['Find your way', [
      [['H'], 'Hot path: down to where the time goes'],
      [['E', 'Shift+E'], 'Next or previous problem'],
      [['F'], 'Focus on the selected event'],
      [['Shift+F'], 'Show the whole trace again'],
      [['B'], 'Add or remove a bookmark'],
      [['G'], 'Go to a line'],
      [['/'], 'Go to the search'],
      [['Tab', '↓'], 'Take a suggestion'],
      [['F3', 'Shift+F3'], 'Next or previous match'],
    ]],
    ['In the list', [
      [['↑', '↓', '←', '→'], 'Move, open and close'],
      [['Enter', 'Double-click'], 'Event details'],
      [['Right-click', 'Shift+F10'], 'Event options'],
    ]],
    ['Waterfall', [
      [['W', 'S'], 'Zoom in or out (also + and -)'],
      [['A', 'D'], 'Earlier or later'],
      [['Z'], 'Zoom to the selected event'],
      [['0'], 'Show all time'],
    ]],
    ['Compare', [[['N', 'P'], 'Next or previous difference']]],
  ] // prettier-ignore

  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, dialog, [popover]')) return
    if (!run(e.key.toLowerCase(), e.shiftKey)) return
    e.preventDefault()
  }
  /** False when the key does nothing here. */
  function run(key: string, shift: boolean): boolean {
    if (key === '?') return (show(), true)
    const view = VIEWS[Number(key) - 1]
    if (view) return (app.setView(view[0]), true)
    if (key === 'i') return (dock.toggle(), true)
    if (app.view === 'compare') return false
    if (key === 'l') return (app.listing && app.toggleFilters(), true)
    if (key === 'h') return (app.goHot(), true)
    if (key === 'b') return (app.selected >= 0 && bookmarks.toggle(app.selected), true)
    if (key === 'e') return (app.nextProblem(shift ? -1 : 1), true)
    if (key === 'f') {
      if (shift && app.focus >= 0) app.setFocus(-1)
      else if (!shift && app.canFocus) app.setFocus(app.row)
      return true
    }
    if (app.view !== 'waterfall') return false
    if (key === 'w' || key === '+' || key === '=') app.zoom(0.5)
    else if (key === 's' || key === '-') app.zoom(2)
    else if (key === 'a') app.pan(-0.25)
    else if (key === 'd') app.pan(0.25)
    else if (key === 'z') app.zoomToSelected()
    else if (key === '0') app.setRange(app.extent)
    else return false
    return true
  }
</script>

<svelte:window {onkeydown} />

<KeysDialog bind:this={dialog} groups={GROUPS} />
