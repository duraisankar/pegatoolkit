import { tool as logs } from '../tools/logs/tool.ts'
import { tool as trace } from '../tools/trace/tool.ts'
import { tool as rest } from '../tools/rest/tool.ts'
import { tool as json } from '../tools/json/tool.ts'
import { tool as jwt } from '../tools/jwt/tool.ts'
import { tool as base64 } from '../tools/base64/tool.ts'
import type { Tool } from './tool.ts'

/** Every tool, in the order of the side bar and the home page. `npm run new:tool` adds to it. */
export const TOOLS: Tool[] = [
  trace,
  logs,
  rest,
  json,
  jwt,
  base64,
]
