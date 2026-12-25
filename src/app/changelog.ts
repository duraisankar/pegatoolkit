export interface Release {
  version: string
  /** As people read it, such as "December 2026". */
  date: string
  changes: string[]
}

/** What the About dialog lists, newest first. A test checks that the first is the version in package.json. */
export const CHANGELOG: Release[] = [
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
