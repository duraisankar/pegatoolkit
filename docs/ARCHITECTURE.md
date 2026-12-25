# Architecture

PegaToolKit is one static site with a page for each tool. It has no server and no runtime dependency but Svelte. Files that people open are read in their browser and never sent anywhere.

## Parts

```
<path>/index.html    The page of a tool: only a stub, the build fills in its head
build/pages.ts       Makes the heads, the prerendered start pages and the sitemap
src/
  app/               The site around the tools
    tools.ts           The list of tools
    tool.ts            What a tool tells about itself
    Shell.svelte       Frame of every tool: side bar, choosing and dropping files, progress
    StartPage.svelte   Start page of every tool
    HowTo.svelte       Its optional sections: steps beside a screenshot,
    Questions.svelte   and questions with answers
    home/              The home page
    app.css            Colours, the font and shared styles
    fonts/             Source Sans 3, served from the site itself
  shared/            Building blocks that know no tool
    core/              Zip files, workers, strings, error messages, the query language
    ui/                Icon, Menu, dialogs, the query field, filters, long lists, display settings, downloads
  tools/<id>/        One tool, complete
    tool.ts            Its name, address, icon, home page card and page description
    main.ts            Starts its page
    core/              Reading and working out, without UI
    workers/           Runs core off the main thread
    ui/                Svelte components and their state
templates/tool/      A small tool that works, copied by `npm run new:tool`
tests/<part>/        Tests, in the same parts
```

## Who may use what

| Code in | May import |
|---|---|
| `shared` | `shared` |
| `app` | `app`, `shared`, and in `tools.ts` only, the `tool.ts` of each tool |
| `tools/<id>` | itself, `app`, `shared`; never another tool |

Inside a tool, and inside `shared`:

- `core` uses only `core`. It never imports Svelte, UI or workers, so tests and scripts run it in Node.
- `workers` use `core`, and `ui` uses both.
- `tool.ts` imports only types. Every page loads every `tool.ts`, so code in one would slow down all of them.

Inside a part, imports are relative. Between parts they start with `#app/`, `#shared/` or, in tests and scripts, `#tools/`. These names are in `imports` in `package.json`, which Node, Vite and TypeScript all understand.

`tests/app/structure.test.ts` checks these rules. They are there so that a tool can be changed, or removed, without breaking another.

## How a page starts

1. The build takes `<path>/index.html` and writes a `<head>` into it from the tool's `tool.ts`: title, description, link preview and structured data.
2. It also renders `ui/Start.svelte` into the page. Crawlers that run no scripts can read it, and people see it before the app has loaded. That is why a start page must not touch the browser while rendering.
3. `main.ts` calls `start` in `src/app/mount.ts`, which replaces that copy with the app.

Tools are separate pages, not routes. Opening one loads none of the code of the others.

## How a tool works

`ui/App.svelte` puts its content in `Shell`, and gives it the name of the open file and what to do with new ones. Without an open file it shows `ui/Start.svelte`.

`ui/state.svelte.ts` holds what the whole page shares. A feature with its own state has its own `*.svelte.ts` file beside its component, such as `bookmarks.svelte.ts`. When a `ui` folder gets hard to scan, split it by feature, as the tracer viewer does with `views`, `details` and `overview`.

Files are read in a worker, so the page stays usable. A worker passes its functions to `serve` in `src/shared/core/worker.ts`, and the page calls them through a `WorkerClient`:

```ts
// workers/open.worker.ts
const calls = { open: (file: File) => readFile(file) }
export type Calls = typeof calls
serve(calls)

// ui/state.svelte.ts
const client = new WorkerClient<Calls>(new OpenWorker())
const summary = await client.ask('open', file)
```

An error that people should read is a `FileError`, with a message written for them. `explain` in `src/shared/core/failure.ts` puts the others into words.

The two tools hold their files differently:

- **Tracer viewer.** A trace is never held in memory. A worker reads it once in 8 MB chunks and keeps an index: where each event starts, plus the values shown in the grid. Opening an event reads just that event. Search answers what it can from the index, and re-reads only the events that this leaves open, in up to four workers. The index is handed to the page, so its workers do not use `serve`.
- **Log viewer.** Logs are held in memory, in one worker, so that any search takes a moment only. That worker lets up to four others read the files, or the logs in a zip, at the same time. Each makes a `Part` of one file, and `joinParts` puts them together. Each different message and stack trace is kept once, as most of a log is the same traces again. The page asks the worker for the rows in view. Every part of a query keeps the entries it found, so changing one filter works out only that one.

Both search with the language in `src/shared/core/query.ts`. It reads the text of a query and knows no fields. Each tool passes its own names to `queryLanguage` in its `core/query.ts`, and finds what matches in its own way. So new syntax works in every tool, and a new field takes a line in one `core/fields.ts`.

In a trace, a name that is no field is a property of the event or its pages. Properties are not in the index, as there are millions of values; `core/properties.ts` finds them in the XML. `core/search.ts` keeps for each part of a query what is known of each event: no, yes, or not read yet. That tells which events have to be read, and gives right results for `NOT` while a search still runs. The column filters and Problems have no state of their own: they change the text of the query. What one search read is handed to the next, so that this does not read the file again.

A zip can't be read from the middle, so a trace in one is unzipped into a `Blob`. The browser may keep a large one in its own temporary storage until the page closes.

## Security and privacy

`firebase.json` sets a Content Security Policy that lets the page connect to nothing but the demo files, `public/demo.zip` and `public/demo-logs.zip`. That is what makes "Nothing is sent to a server" true, so do not widen it. The rule names the live addresses, so the demos do not load on pull request previews. Fonts may only come from the site itself, never from a font service, which would learn who visits. It also blocks inline scripts and styles set through `style` attributes in HTML.

Browser storage holds only how things are shown, and bookmarks with their notes. Never store anything else from a file.

Each tool keeps its settings in one item, through `Settings` in `src/shared/ui/settings.svelte.ts`. It has two parts. `display` is how the contents of a file are shown, such as the columns, and is kept when the user presses Save. `layout` is the room that parts of the page take, and is kept by itself. A tool lists its settings with a kind for each, from `src/shared/core/settings.ts`, which gives the default and checks what was stored. A new setting takes a line there. Only what differs from the defaults is stored, and a value that no longer fits becomes its default, so there are no versions to convert.

## Decisions

- **One package, not a monorepo.** One person or team releases everything together. The import rules give the separation without the setup.
- **The list of tools is written out**, not found by scanning folders. It sets their order, and shows at a glance what is on the site.
- **A tool's address is its `path`, not its `id`.** The id names its folders in the code.
- **The address is pegatoolkit.web.app, and should stay.** Bookmarks and preferences belong to an address. The move from pegatracerviewer.web.app in December 2026 left those saved there behind, and another move would do the same. The names of the stored items, `tracer-viewer` and `log-viewer`, stay so that nothing saved is lost.
