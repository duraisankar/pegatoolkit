import type { LogFormat } from './format.ts'
import { events } from './events.ts'
import { pegarules } from './pegarules.ts'

/** The first one that matches a file reads it. */
export const FORMATS: LogFormat[] = [pegarules, events]
