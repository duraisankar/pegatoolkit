const held = new WeakSet<Element>()

/**
 * Follows the pointer that was pressed on an element until it is let go. Other buttons and other fingers do nothing.
 * `end` is always called: with false when the browser took the pointer away, as it does for a touch that turns into scrolling.
 */
export function drag(e: PointerEvent, move: (e: PointerEvent) => void, end: (letGo: boolean) => void = () => {}) {
  const el = e.currentTarget as HTMLElement
  const { pointerId } = e
  if (e.button !== 0 || held.has(el)) return
  held.add(el)
  el.setPointerCapture(pointerId)
  const onmove = (m: PointerEvent) => void (m.pointerId === pointerId && move(m))
  const onend = (u: PointerEvent) => {
    if (u.pointerId !== pointerId) return
    held.delete(el)
    el.removeEventListener('pointermove', onmove)
    el.removeEventListener('pointerup', onend)
    el.removeEventListener('pointercancel', onend)
    end(u.type === 'pointerup')
  }
  el.addEventListener('pointermove', onmove)
  el.addEventListener('pointerup', onend)
  el.addEventListener('pointercancel', onend)
}
