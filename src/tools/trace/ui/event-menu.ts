import { ContextMenu } from '#shared/ui/context-menu.svelte.ts'
import type { Trace } from '../core/trace.ts'

/** The right-click menu of an event. One serves every view. */
export const eventMenu = new ContextMenu<[t: Trace, row: number]>()
