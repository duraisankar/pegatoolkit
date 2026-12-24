import { tool as logs } from '../tools/logs/tool.ts'
import { tool as trace } from '../tools/trace/tool.ts'
import type { Tool } from './tool.ts'

/** Every tool, in the order of the bar on the left and the home page. `npm run new:tool` adds to it. */
export const TOOLS: Tool[] = [
  trace,
  logs,
]
