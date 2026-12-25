import type { IconName } from '#shared/ui/Icon.svelte'
import type { PatternName, Stroke } from './home/CardArt.svelte'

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
  /** Its colour, as a class: of its drop zone. */
  zone: string
  /** Its colour for the icons on its start page and the picture on its card, as classes: the lines, and a tint behind them. */
  tint: string
  /** Its card on the home page. */
  card: {
    /** Which files it opens, and where people get them. */
    opens: string
    /** The lines behind its picture. */
    pattern: PatternName
    /** What its picture shows in a window, as SVG paths from back to front. The room inside is from 18,33 to 114,97. */
    picture: [Stroke, string][]
  }
  page: PageInfo & {
    /** Structured data: what kind of app this is. */
    app: { name: string; description: string; features: string[]; screenshot?: string }
  }
}
