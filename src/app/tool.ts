import type { IconName } from '#shared/ui/Icon.svelte'

/** What search engines and link previews are told about a page. build/pages.ts writes it into the HTML. */
export interface PageInfo {
  title: string
  description: string
  /** Shown when a link to the page is shared. */
  share: { title: string; text: string; image: string; imageAlt: string }
}

/** A tool as the rest of the site knows it: src/tools/<id>/tool.ts. */
export interface Tool {
  /** Its folder in src/tools. */
  id: string
  /** Its address, and the folder of its page: `log-viewer` is at /log-viewer/. */
  path: string
  name: string
  icon: IconName
  /** Its card on the home page. */
  card: {
    text: string
    points: string[]
    opens: string
    /** A drawing of the tool at work, 520 by 260, in public/. Cropped from the right on narrow screens. */
    picture: string
  }
  page: PageInfo & {
    /** Structured data: what kind of app this is. */
    app: { name: string; description: string; features: string[]; screenshot?: string }
  }
}
