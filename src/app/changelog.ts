export interface Release {
  version: string
  /** As people read it, such as "December 2026". */
  date: string
  changes: string[]
}

/** What the About dialog lists, newest first. A test checks that the first is the version in package.json. */
export const CHANGELOG: Release[] = [
  {
    version: '1.0.0',
    date: 'December 2026',
    changes: [
      'Tracer viewer: events of Constellation traces are grouped by request',
      'Tracer viewer: the details of a failed event start with its error message',
      'Tracer viewer: filters at the left, with counts, as in the log viewer',
      'Tracer viewer: rows of the table and tree are coloured by type, no longer by ruleset',
      'Tracer viewer: the details open at the right',
      'A new font, Source Sans',
    ],
  },
  {
    version: '0.1.0',
    date: 'December 2026',
    changes: [
      'Tracer viewer: tree, table and waterfall views, and two traces side by side',
      'Tracer viewer: search by field and by the values on pages, as in pyStatusWork=Open elapsed>0.5',
      'Both viewers: choose the columns and their order, and save the display settings',
      'Tracer viewer: step pages with messages are highlighted and listed',
      'Log viewer: logs of all nodes in time order, with repeated errors grouped',
      'Log viewer: choose the time zone',
    ],
  },
]
