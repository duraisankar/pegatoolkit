/** The kinds of changes, in the order the About dialog lists them. */
export const KINDS = { new: 'New', improved: 'Improvements', fixed: 'Fixes' } as const
export type Kind = keyof typeof KINDS

export interface Release {
  version: string
  /** As people read it, such as "December 2026". */
  date: string
  /** Only the kinds that the version has. */
  changes: Partial<Record<Kind, string[]>>
}

/** How many versions the About dialog lists. */
export const SHOWN = 3

/** All versions, newest first. A test checks that the first is the version in package.json. */
export const CHANGELOG: Release[] = [
  {
    version: '1.3.0',
    date: 'January 2027',
    changes: {
      new: [
        'REST client: imports and exports Postman collections and environments',
        'REST client: variables, auth with OAuth 2.0 client credentials, forms and files, a history, and cURL commands both ways',
        'REST client, JSON formatter, JWT decoder and Base64 converter: samples to try them with',
        'JSON formatter: takes text you paste or files up to 100 MB, shows where a mistake is and changes no value',
        'JWT decoder: explains the claims of a token, says when it expires and checks its signature',
        'Base64 converter: for text and for files up to 500 MB, both ways',
        'Every page: see what is stored in this browser, and delete it for one tool or all',
      ],
      improved: [
        'Every page: what was copied, deleted or imported, and what failed, is said at the bottom right',
        'Every page: a copy button shows that it copied',
        'Side bar: while a file is open, pointing at a tool shows that it opens in a new tab',
        'Tracer viewer: filter by a value in the details, exclude it or copy it, with the buttons beside it',
        'Tracer viewer: the details open once you select an event, not with the trace',
        'Home page: the cards of the tools are smaller',
      ],
    },
  },
  {
    version: '1.2.1',
    date: 'December 2026',
    changes: {
      improved: [
        'Both viewers: filter from the head of a column also while the filters at the left are open',
        'Log viewer: the message stands out in the list and in the details, where JSON has coloured names',
        'Both viewers: Close looks different from the other buttons',
      ],
      fixed: ['Log viewer: values in a JSON message are shown exactly as they are in the log, also long numbers'],
    },
  },
  {
    version: '1.2.0',
    date: 'December 2026',
    changes: {
      improved: [
        "Tracer viewer: rows of the table and tree have the colours of Pega's own Tracer; Display has colours by type",
        'Both viewers: rows are less high, so more of them fit',
      ],
    },
  },
  {
    version: '1.0.0',
    date: 'December 2026',
    changes: {
      new: [
        'Tracer viewer: events of Constellation traces are grouped by request',
        'Tracer viewer: filters at the left, with counts, as in the log viewer',
        'Log viewer: alert, security event, data flow, cluster and BIX logs, with their values named',
        'Log viewer: search by time, and by number as in kpi>2000; head and dedup take the newest entries, as in Splunk',
        'Log viewer: logs in Windows-1252 and UTF-16, and entries that several files have are listed once',
      ],
      improved: [
        'Tracer viewer: the details of a failed event start with its error message',
        'Tracer viewer: rows of the table and tree are coloured by type, no longer by ruleset',
        'Tracer viewer: the details open at the right',
        'Log viewer: a row of a table or a group opens exactly the entries it counts, and a word is found only where it is in the log',
        'A new font, Source Sans',
      ],
    },
  },
  {
    version: '0.1.0',
    date: 'December 2026',
    changes: {
      new: [
        'Tracer viewer: tree, table and waterfall views, and two traces side by side',
        'Tracer viewer: search by field and by the values on pages, as in pyStatusWork=Open elapsed>0.5',
        'Both viewers: choose the columns and their order, and save the display settings',
        'Tracer viewer: step pages with messages are highlighted and listed',
        'Log viewer: logs of all nodes in time order, with repeated errors grouped',
        'Log viewer: choose the time zone',
      ],
    },
  },
]
