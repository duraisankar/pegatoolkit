import type { Stroke } from './home/CardArt.svelte'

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
  /** A short word for it, as an SVG path from 4,11 to 33,19, with the middle at 18.5. Its icon and its card's picture show it in their window. Its upright lines are in the middle of a pixel, as the icon is small. */
  word: string
  /** What its icon in the side bar shows below the word, as SVG paths from back to front: a line at 24, and the badge of its card's picture, which may reach 39,35. */
  icon: [Stroke, string][]
  /** Its colour, as a class: of its drop zone. */
  zone: string
  /** Its colour for its icon in the side bar, the icons on its start page and its card on the home page, as classes: the lines, and a tint behind them. */
  tint: string
  /** Its card on the home page. */
  card: {
    /** Which files it opens, and where people get them. */
    opens: string
    /** What its picture shows below the word, as SVG paths from back to front. The room inside the window is from 18,62 to 114,100. */
    picture: [Stroke, string][]
  }
  /** What it keeps in the browser's local storage, which the Storage dialog lists and deletes: the key of each item, and what people know it as, as in the middle of a sentence. */
  stored: [key: string, what: string][]
  /** What it keeps elsewhere in the browser. Only its own page can delete that, through `apart` of Shell. */
  storedApart?: string
  page: PageInfo & {
    /** Structured data: what kind of app this is. */
    app: { name: string; description: string; features: string[]; screenshot?: string }
  }
}
