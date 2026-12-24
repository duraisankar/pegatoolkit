<script lang="ts">
  import { HEAD } from '#shared/ui/scroller.svelte.ts'
  import { EVENT_TYPES } from '../../core/event-types.ts'
  import { rowFlags, sourceOf } from '../../core/filter.ts'
  import { type Box, boxesOf, planOf } from '../../core/flame.ts'
  import { COLUMNS, INK, seconds, severity, titleOf } from '../columns.ts'
  import { dock } from '../details/dock.svelte.ts'
  import { eventMenu, isMenuKey } from '../event-menu.svelte.ts'
  import { app } from '../state.svelte.ts'
  import Ruler from './Ruler.svelte'

  const LEVEL = 20
  const t = $derived(app.trace!)
  const plan = $derived(planOf(t, app.cover!, app.focus))
  let width = $state(1)
  let height = $state(1)
  let top = $state(0)
  const boxes = $derived(boxesOf(t, app.cover!, plan, app.inside, app.range, width, app.match && app.keep ? { match: app.match, keep: app.keep } : null))
  const view = $derived(Math.max(1, height - HEAD))

  let box: HTMLDivElement
  let canvas: HTMLCanvasElement

  // A canvas can't use the page's colours directly, so read them again when the theme changes.
  let theme = $state(0)
  $effect(() => {
    const watch = new MutationObserver(() => theme++)
    watch.observe(document.querySelector('meta[name="color-scheme"]')!, { attributes: true })
    return () => watch.disconnect()
  })
  const NAMES = ['plain', 'rule', 'db', 'alert', 'async', 'bad', 'warn'] as const
  type Name = (typeof NAMES)[number]
  function colours() {
    const read = (css: string) => {
      canvas.style.color = css
      return getComputedStyle(canvas).color
    }
    const each = (f: (n: Name) => string) => Object.fromEntries(NAMES.map((n) => [n, read(f(n))])) as Record<Name, string>
    const all = {
      full: each((n) => `var(--color-${n})`),
      tint: each((n) => `color-mix(in srgb, var(--color-${n}) 34%, var(--color-page))`),
      ink: read('var(--color-ink)'),
      soft: read('var(--color-soft)'),
      font: `12px ${getComputedStyle(canvas).fontFamily}`,
    }
    canvas.style.color = ''
    return all
  }

  const level = (b: Box) => severity(b.flags, t.typeIndex[b.row])
  $effect(() => {
    void theme
    const c = colours()
    const g = canvas.getContext('2d')!
    const scale = devicePixelRatio
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(view * scale)
    g.scale(scale, scale)
    g.font = c.font
    g.textBaseline = 'middle'
    const y = (l: number) => l * LEVEL - top
    const shown = (l: number) => y(l) > -LEVEL && y(l) < view
    g.fillStyle = c.soft
    for (const h of plan.headings) if (shown(h.level)) g.fillText(`Requestor ${t.strings[h.id] || '(unknown)'}`, 6, y(h.level) + LEVEL / 2, width - 12)
    for (const b of boxes) {
      if (!shown(b.level)) continue
      g.globalAlpha = b.dim ? 0.25 : 1
      const name = level(b) ?? EVENT_TYPES[t.typeIndex[b.row]].tone
      const x = Math.max(0, b.x)
      const w = Math.min(width, b.x + b.width) - x
      if (b.small) {
        g.fillStyle = c.full[name]
        g.fillRect(Math.floor(b.x), y(b.level) + 1, 1, LEVEL - 2)
        continue
      }
      g.fillStyle = c.tint[name]
      g.fillRect(x, y(b.level) + 1, Math.max(1, w - 1), LEVEL - 2)
      g.fillStyle = c.full[name]
      g.fillRect(x, y(b.level) + 1, Math.min(level(b) ? 3 : 1, w), LEVEL - 2)
      if (w < 28) continue
      const room = Math.floor((w - 10) / 6)
      const title = titleOf(t, b.row)
      g.fillStyle = c.ink
      g.fillText(title.length > room ? `${title.slice(0, Math.max(1, room - 1))}…` : title, x + 6, y(b.level) + LEVEL / 2, w - 8)
    }
  })

  /** Where the selected event is, even when it is too narrow to be drawn. */
  const picked = $derived.by(() => {
    const row = app.row
    const { from, to } = app.cover!
    if (row < 0 || from[row] > to[row] || to[row] < app.range[0] || from[row] > app.range[1]) return null
    let root = row
    while (root !== app.focus && t.parent[root] >= 0) root = t.parent[root]
    const start = plan.roots.find((r) => r.row === root)
    if (!start) return null
    const x = (ms: number) => Math.max(0, Math.min(width, ((ms - app.range[0]) / (app.range[1] - app.range[0])) * width))
    return { x: x(from[row]), width: x(to[row]) - x(from[row]), level: start.level + t.depth[row] - t.depth[root] }
  })

  function show(l: number) {
    if (l * LEVEL < box.scrollTop) box.scrollTop = l * LEVEL
    else if ((l + 1) * LEVEL > box.scrollTop + view) box.scrollTop = (l + 1) * LEVEL - view
  }
  $effect(() => {
    if (!app.target) return
    app.target = null
    if (picked) show(picked.level)
  })

  let hover = $state.raw<{ b: Box; x: number; y: number } | null>(null)
  $effect(() => {
    if (boxes) hover = null // the box under the pointer has moved
  })
  function find(e: MouseEvent): Box | null {
    const r = box.getBoundingClientRect()
    const x = e.clientX - r.left
    const l = Math.floor((e.clientY - r.top - HEAD + top) / LEVEL)
    let near: Box | null = null
    let gap = 3 // pixels; a sliver is hard to hit
    for (const b of boxes) {
      if (b.level !== l) continue
      const d = Math.max(b.x - x, x - b.x - Math.max(1, b.width), 0)
      if (d < gap) [near, gap] = [b, d]
    }
    return near
  }

  // Drag to move around; a press without movement selects.
  let grab: { x: number; y: number; from: number; to: number; top: number; moved: boolean } | null = null
  function down(e: PointerEvent) {
    if (e.button !== 0) return
    grab = { x: e.clientX, y: e.clientY, from: app.range[0], to: app.range[1], top: box.scrollTop, moved: false }
  }
  function move(e: PointerEvent) {
    if (!grab) {
      const b = find(e)
      hover = b && { b, x: e.clientX, y: e.clientY }
      return
    }
    const [dx, dy] = [e.clientX - grab.x, e.clientY - grab.y]
    if (!grab.moved && Math.hypot(dx, dy) < 4) return
    if (!grab.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    grab.moved = true
    hover = null
    const by = (dx / width) * (grab.to - grab.from)
    app.setRange([grab.from - by, grab.to - by])
    box.scrollTop = grab.top - dy
  }
  function up(e: PointerEvent) {
    const b = grab && !grab.moved && find(e)
    if (b) app.selected = b.row
    grab = null
  }
  function menu(e: MouseEvent) {
    const b = find(e)
    if (!b) return
    hover = grab = null
    app.selected = b.row
    box.focus({ preventScroll: true })
    eventMenu.open(e, t, b.row)
  }
  function wheel(node: HTMLElement) {
    const on = (e: WheelEvent) => {
      hover = null
      app.timeWheel(e, e.clientX - node.getBoundingClientRect().left, width)
    }
    node.addEventListener('wheel', on, { passive: false })
    return () => node.removeEventListener('wheel', on)
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const row = app.row
    if (isMenuKey(e)) {
      if (!picked) return
      const { x, level } = picked
      show(level)
      return eventMenu.openAt(e, t, row, () => {
        const r = box.getBoundingClientRect()
        return { x: r.left + x, y: r.top + HEAD + (level + 1) * LEVEL - box.scrollTop }
      })
    }
    if (e.key === 'Enter') {
      app.panel = 'event'
      dock.focus()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      let to = -1
      if (row < 0) to = plan.roots[0]?.row ?? -1
      else if (e.key === 'ArrowDown') to = t.firstChild[row]
      else if (row === app.focus) to = -1
      else if (e.key === 'ArrowUp') to = t.parent[row]
      else if (e.key === 'ArrowRight') to = t.nextSibling[row]
      else for (let k = t.parent[row] >= 0 ? t.firstChild[t.parent[row]] : t.firstRoot; k !== row; k = t.nextSibling[k]) to = k
      if (to >= 0) app.reveal(to)
    } else return
    e.preventDefault()
  }

  const status = COLUMNS.find((c) => c.id === 'status')!
  const facts = (row: number) => {
    const end = sourceOf(t, 'tree', row, true)
    const v = (label: string, s: number) => (s >= 0 ? `${label} ${seconds(s)} s` : '')
    return [t.strings[t.text.type[row]], v('total', t.elapsed[end]), v('own', t.own[end])].filter(Boolean).join(', ')
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  bind:this={box}
  bind:clientHeight={height}
  bind:clientWidth={width}
  class="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
  role="application"
  tabindex="0"
  aria-label="Flame graph. Arrow keys move between events. The tree view shows the same events as a list."
  aria-describedby="flame-at"
  onscroll={() => (top = box.scrollTop)}
  {onkeydown}
  {@attach wheel}
>
  <div class="bg-chrome border-line text-soft sticky top-0 z-10 border-b" style:height="{HEAD}px"><Ruler {width} /></div>
  <div
    class="relative cursor-default"
    style:height="{Math.max(view, plan.levels * LEVEL)}px"
    role="presentation"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={() => (grab = null)}
    onpointerleave={() => (hover = null)}
    oncontextmenu={menu}
    ondblclick={(e) => find(e) && app.zoomToSelected()}
  >
    <canvas bind:this={canvas} class="sticky block" style:top="{HEAD}px" style:width="{width}px" style:height="{view}px" aria-hidden="true"></canvas>
    {#if hover}
      <span class="border-soft pointer-events-none absolute border" style:left="{Math.max(0, hover.b.x)}px" style:top="{hover.b.level * LEVEL}px" style:width="{Math.max(3, Math.min(width, hover.b.x + hover.b.width) - Math.max(0, hover.b.x))}px" style:height="{LEVEL}px"></span>
    {/if}
    {#if picked}
      <span class="border-ink pointer-events-none absolute border-2" style:left="{Math.min(picked.x, width - 4)}px" style:top="{picked.level * LEVEL}px" style:width="{Math.max(4, picked.width)}px" style:height="{LEVEL}px"></span>
    {/if}
  </div>
  {#if plan.roots.length === 0}<p class="text-soft absolute top-12 left-4">These events have no timestamps, so there is nothing to draw.</p>{/if}
</div>
<p id="flame-at" class="sr-only" aria-live="polite">{app.row >= 0 ? `${titleOf(t, app.row)}. ${facts(app.row)}. ${status.value(t, 'tree', app.row)}` : ''}</p>

{#if hover}
  {const row = $derived(hover.b.row)}
  {const bad = $derived(severity(rowFlags(t, 'tree', row), t.typeIndex[row]))}
  <div
    class="bg-page border-line pointer-events-none fixed z-20 max-w-96 rounded border px-2 py-1 shadow-lg"
    style:left={hover.x < innerWidth / 2 ? `${hover.x + 12}px` : 'auto'}
    style:right={hover.x < innerWidth / 2 ? 'auto' : `${innerWidth - hover.x + 12}px`}
    style:top={hover.y < innerHeight / 2 ? `${hover.y + 14}px` : 'auto'}
    style:bottom={hover.y < innerHeight / 2 ? 'auto' : `${innerHeight - hover.y + 14}px`}
  >
    <p class="font-medium break-words">{titleOf(t, row)}</p>
    <p class="text-soft">{facts(row)}</p>
    {#if bad}<p class="{INK[bad]} font-semibold">{status.value(t, 'tree', row)}</p>{:else if hover.b.flags}<p class="text-soft">Contains problems. Zoom in to see them.</p>{/if}
  </div>
{/if}
