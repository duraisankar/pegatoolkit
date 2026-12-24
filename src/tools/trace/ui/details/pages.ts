import { Flag } from '../../core/trace.ts'

export interface Page {
  id: string
  label: string
  /** Set on events that have this page. */
  flag: number
  /** Elements of the event that hold the page's values, name and class. */
  content: string
  name?: string
  type?: string
  /** Label in the right-click menu, for a page that can be opened from there. */
  view?: string
  /** Its values start expanded. */
  expanded?: boolean
}

/** Pages of an event that have a tab of their own in the details. */
export const PAGES: Page[] = [
  { id: 'primary', label: 'Primary Page', flag: Flag.primary, content: 'PrimaryPageContent', name: 'PrimaryPageName', type: 'PrimaryPageClass', expanded: true },
  { id: 'param', label: 'Param Page', flag: Flag.param, content: 'ParameterPageContent', name: 'ParameterPageName', view: 'View parameter page' },
  { id: 'locals', label: 'Local Variables', flag: Flag.locals, content: 'LocalVariables' },
]
