/** Closes a `closedby="any"` dialog on a click outside in Safari, which has no `closedby`. */
export function dismissOutside(dialog: HTMLDialogElement) {
  if ('closedBy' in HTMLDialogElement.prototype) return
  let pressedOutside = false
  const outside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  const down = (e: PointerEvent) => void (pressedOutside = outside(e))
  const up = (e: PointerEvent) => void (pressedOutside && outside(e) && dialog.close())
  dialog.addEventListener('pointerdown', down)
  dialog.addEventListener('pointerup', up)
  return () => {
    dialog.removeEventListener('pointerdown', down)
    dialog.removeEventListener('pointerup', up)
  }
}
