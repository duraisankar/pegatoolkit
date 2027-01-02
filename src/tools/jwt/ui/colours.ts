import type { PartName } from '../core/marks.ts'

/** The same colour for a part in the token, the heading of its section and the names in it. */
export const COLOURS: Record<PartName, string> = {
  header: 'text-jwt-header',
  payload: 'text-jwt-payload',
  signature: 'text-jwt-signature',
}
