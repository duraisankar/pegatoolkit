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
    ui/                Icon, Menu, dialogs, the query field, filters, long lists, dragging, opening files, display settings, exporting, downloads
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
const summary = await this.opening.run([file.name], async (told, signal) => {
  const client = new WorkerClient<Calls, Progress>(new OpenWorker(), told, signal)
  return await client.ask('open', file)
})
```

`Opening` in `src/shared/ui/opening.svelte.ts` runs one job at a time, holds how far it is for the page, and stops it when the user cancels or opens something else. Once a job has its answer it is over, so cancelling can't end a worker that the page goes on using. A worker that dies fails every question, also later ones. A worker that is closed answers none, so what waits for it does not go on.

State where only some combinations make sense is one value, not several flags: `null`, or an object with an `is` that says which case it is. `ui/search.svelte.ts` of the tracer viewer is an example.

An error that people should read is a `FileError`, with a message written for them. `explain` in `src/shared/core/failure.ts` puts the others into words.

The two tools hold their files differently:

- **Tracer viewer.** A trace is never held in memory. A worker reads it once in chunks and keeps an index: where each event starts, plus the values shown in the grid. Opening an event reads just that event. Search answers what it can from the index, and re-reads only the events that this leaves open, in up to four workers. The index is handed to the page, which gives it to the workers that search or compare. The text for AI assistants (`core/ai-text.ts`) starts with a table from the index; a worker reads the events for the rest. Copying or saving events as XML reads them from the file, those near each other in one read.
- **Log viewer.** One worker holds what is kept of the files: for each entry its time, its place in the file and a number for each field, and each different value, message and stack trace once. Most of a log is the same texts again, so this is a small part of it. Files are read by a `LogWriter` (`core/writer.ts`), about 1 MB at a time. It hands on batches of entries with only the values and texts it did not see before, and a `LogBuilder` (`core/log.ts`) puts these together, each text once. Several files that make up 200 MB or more are read by up to four workers, each with its own `LogWriter`. Fewer are read in the worker that holds the log, by the same code. Files in a zip count one by one. The worker that holds the log asks for each batch, so none pile up. A text search unpacks the texts block by block. Saving entries as text, or copying them, reads the files again. The answer to a search has the first rows to show with it, and the page asks for others as they come into view. The entries that parts of a query found are kept for the next query, up to 8 MB, so changing one filter works out only that one.

All of Pega's logs share one line layout in Pega Cloud. Elsewhere some have a shorter one or none, which `core/formats/pegarules.ts` and `events.ts` read. They get UTF-8: `core/encoding.ts` changes other encodings while a file is read, also when it is read again, so that places in it stay right. An alert or an event is a list of values: `core/data.ts` makes its message a text to read, and keeps the values as they are in the first line below it, so that they are found by a search and take no more room. `readData` names them only when an entry is opened.

Both search with the language in `src/shared/core/query.ts`. It reads the text of a query and knows no fields. Each tool passes its own names to `queryLanguage` in its `core/query.ts`, and finds what matches in its own way. So new syntax works in every tool, and a new field takes a line in one `core/fields.ts`.

People debug with these tools, so what they show has to be right, and `tests/logs/accuracy.test.ts` holds the log viewer to three rules. A text search finds the entries that a plain look at the file finds, so `SEARCHED` in `core/engine.ts` has only fields with text of the entry itself. A number is the number of entries that open behind it, so whatever opens them gets its query from `core/behind.ts`, which keeps the commands that chose them, or gives none when a query can't say it. Entries that several files have are left out of all but one by `core/overlap.ts`, before the log is put together. And what the viewer assumes, such as a time that an entry does not have, is marked. `tests/trace/accuracy.test.ts` does the same for the tracer viewer. Do not build such queries from text in a component.

In a trace, a name that is no field is a property of the event or its pages. Properties are not in the index, as there are millions of values; `core/properties.ts` finds them in the XML. `core/search.ts` keeps for each part of a query what is known of each event: no, yes, or not read yet. That tells which events have to be read, and gives right results for `NOT` while a search still runs. The column filters and Problems have no state of their own: they change the text of the query. What one search read is handed to the next, so that this does not read the file again.

In a trace with DX API calls, `core/requests.ts` works out the request of each event from the index, and puts the rows of the table and tree in that order. The row of a request is a number below -1 among the event numbers, so anything that reads `app.rows` has to expect those.

A zip can't be read from the middle, so a trace in one is packed again in blocks of 1 MB that can, by `src/shared/core/packed.ts`. The log viewer keeps its texts in such blocks too.

### Memory

People open large files on laptops, beside other programs, so memory counts more than the last bit of speed.

- Never hold a whole file, or a second copy of anything that grows with it. Read in chunks, and keep what repeats once.
- A buffer that is no longer needed goes to `release` in `src/shared/core/release.ts`. The browser alone collects late, and lets tens of MB pile up. Chunks from `zip.ts` are released once the next one is asked for.
- A number for each entry goes in an `IdList`, which uses one or two bytes where that is enough. Texts go through an `Interner`, as each small text from a `TextDecoder` costs Chrome some 200 bytes.
- What ends has to end its workers. A trace that nothing shows any more is released in `ui/App.svelte`.
- Measure the browser's processes, not the JavaScript heap, which leaves out most of it.

## Security and privacy

`firebase.json` sets a Content Security Policy that lets the page connect to nothing but the demo files, `public/demo.zip` and `public/demo-logs.zip`. That is what makes "Nothing is sent to a server" true, so do not widen it. The rule names the live addresses, so the demos do not load on pull request previews. Fonts may only come from the site itself, never from a font service, which would learn who visits. It also blocks inline scripts and styles set through `style` attributes in HTML.

Browser storage holds only how things are shown, and bookmarks with their notes. Never store anything else from a file.

Each tool keeps its settings in one item, through `Settings` in `src/shared/ui/settings.svelte.ts`. It has two parts. `display` is how the contents of a file are shown, such as the columns, and is kept when the user presses Save. `layout` is the room that parts of the page take, and is kept by itself. A tool lists its settings with a kind for each, from `src/shared/core/settings.ts`, which gives the default and checks what was stored. A new setting takes a line there. Only what differs from the defaults is stored, and a value that no longer fits becomes its default, so there are no versions to convert.

## Decisions

- **Chrome and Edge on a PC or laptop**, in current versions. There are no workarounds for other browsers. In a window narrower than 1024 px, as on phones and most tablets, the side bar is at the top, with the tools in a menu. The tools themselves have no layouts for phones.
- **Large sets of logs are read by up to four workers.** 400 MB in four files open in under 2 s, not over 3 s, with a peak of about 340 MB, not 250 MB. For a single file or less than 200 MB, one more worker saves only some tenths of a second, so there the worker that holds the log reads them itself.
- **One package, not a monorepo.** One person or team releases everything together. The import rules give the separation without the setup.
- **The list of tools is written out**, not found by scanning folders. It sets their order, and shows at a glance what is on the site.
- **A tool's address is its `path`, not its `id`.** The id names its folders in the code.
- **The address is pegatoolkit.web.app, and should stay.** Bookmarks and preferences belong to an address. The move from pegatracerviewer.web.app in December 2026 left those saved there behind, and another move would do the same. The names of the stored items, `tracer-viewer` and `log-viewer`, stay so that nothing saved is lost.
