import { EVENT_TYPES } from '../core/event-types.ts'

/**
 * A colour of rows in the table and the tree. Blue through violet only: red, yellow and green read
 * as status, and pink is for alerts. `deep` is a darker shade, for what mostly
 * contains other events; none has the blue of the selected row, hue 265.
 */
export interface Colour {
  hue: number
  deep: boolean
}
const DATA: Colour = { hue: 312, deep: true }

/** The types that make up most of a trace. They keep their colour in every trace; the others share a grey. */
const COLOURS: Record<string, Colour> = {
  Activity: { hue: 288, deep: true },
  Step: { hue: 275, deep: false },
  'Data Transform': { hue: 220, deep: true },
  Action: { hue: 225, deep: false },
  When: { hue: 300, deep: false },
  'Data Pages': DATA,
  'DB Cache': DATA,
  'DB Query': DATA,
  'Named Transactions': DATA,
}

/** The colour of each type, by its place in the registry. Null for grey. */
export const TYPE_COLOURS = EVENT_TYPES.map((type): Colour | null => COLOURS[type.name] ?? null)
