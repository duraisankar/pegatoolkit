export interface Release {
  version: string
  /** As people read it, such as "December 2026". */
  date: string
  changes: string[]
}

/** What the About dialog lists, newest first. A test checks that the first is the version in package.json. */
export const CHANGELOG: Release[] = [
  {
    version: '1.2.1',
    date: 'December 2026',
    changes: [
      'Both viewers: filter from the head of a column also while the filters at the left are open',
      'Log viewer: the message stands out in the list and in the details, where JSON has coloured names',
      'Log viewer: values in a JSON message are shown exactly as they are in the log, also long numbers',
      'Both viewers: Close looks different from the other buttons',
    ],
  },
  {
    version: '1.2.0',
    date: 'December 2026',
    changes: [
      "Tracer viewer: rows of the table and tree have the colours of Pega's own Tracer; Display has colours by type",
      'Both viewers: rows are less high, so more of them fit',
    ],
  },
  {
    version: '1.0.0',
    date: 'December 2026',
    changes: [
      'Tracer viewer: events of Constellation traces are grouped by request',
      'Tracer viewer: the details of a failed event start with its error message',
      'Tracer viewer: filters at the left, with counts, as in the log viewer',
      'Tracer viewer: rows of the table and tree are coloured by type, no longer by ruleset',
      'Tracer viewer: the details open at the right',
      'Log viewer: alert, security event, data flow, cluster and BIX logs, with their values named',
      'Log viewer: a row of a table or a group opens exactly the entries it counts, and a word is found only where it is in the log',
      'Log viewer: search by time, and by number as in kpi>2000; head and dedup take the newest entries, as in Splunk',
      'Log viewer: logs in Windows-1252 and UTF-16, and entries that several files have are listed once',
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
