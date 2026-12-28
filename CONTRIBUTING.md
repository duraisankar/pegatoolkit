# Contributing to PegaToolKit

Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md). Report security problems in private, as [SECURITY.md](SECURITY.md) says.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first: it says where code goes and what may import what.

## Set up

Use Node 24 (`.nvmrc`).

```sh
npm install
npm run dev
```

The site is then at [localhost:4000](http://localhost:4000/), always on this port.

## Add a tool

```sh
npm run new:tool -- rule-diff "Rule diff"
```

This adds a tool that works: it opens a text file in a worker and counts its lines. It is on the home page and in the side bar at once. Then:

1. Fill in every `TODO` in `src/tools/rule-diff`, starting with `tool.ts`.
2. Write what the tool does in `core/`, with tests in `tests/rule-diff/`.
3. Build the page in `ui/App.svelte`. Look in `src/shared/ui` before writing a component.
4. Say on the home page what it opens: `src/app/home/page.ts`, and the title in `src/app/home/Home.svelte`.
5. Give it a link preview, 1200 by 630 pixels, in `public/`. Show synthetic data only.
6. Describe it in `README.md`.

The page's address, title, description, structured data and place in the sitemap all follow from `tool.ts`.

To remove a tool, delete `<path>/`, `src/tools/<id>/` and `tests/<id>/`, and its two lines in `src/app/tools.ts`.

## Share a component

Start inside the tool that needs it. Move it to `src/shared` when a second tool does. A shared component gets what it shows as props, and never imports the state of a tool.

## Change a tool

| To add or change | Edit |
|---|---|
| **Any tool** | |
| Its name, address, icon, colour, home page card or search engine texts | `src/tools/<id>/tool.ts` |
| How the pictures on home page cards are drawn | `src/app/home/CardArt.svelte` |
| Its start page | `src/tools/<id>/ui/Start.svelte` |
| What's new, in the About dialog | `src/app/changelog.ts`, together with `version` in `package.json` |
| An icon | `src/shared/ui/Icon.svelte` |
| What can be written in a search, in every tool | `src/shared/core/query.ts` |
| A colour | `src/app/app.css`, with a value for light and for dark |
| A size of text | `src/app/app.css`; use one that is there if you can |
| **Tracer viewer**, in `src/tools/trace` | |
| An event type | `core/event-types.ts` |
| A grid column | `ui/columns.ts` |
| A list of events in the overview | `ui/overview/reports.ts` |
| Another tab in the overview or details | `ui/panels.ts` |
| What a hotspot or repeated query is | `core/totals.ts` |
| A keyboard shortcut | `ui/Shortcuts.svelte` |
| An option when right-clicking an event | `ui/event-actions.ts` |
| Colours of rows in the table and tree | `ui/pega-colours.ts`, and `ui/type-colours.ts` for those by type |
| A field that can be searched | `core/fields.ts` |
| How properties on pages are found | `core/properties.ts` |
| Search examples | `ui/QueryHelp.svelte` |
| What counts as the same event | `core/compare.ts` |
| Which request an event belongs to | `core/requests.ts` |
| How two events are compared | `core/event-diff.ts` |
| What is saved or copied from a trace | `core/extract.ts` |
| **Log viewer**, in `src/tools/logs` | |
| Another kind of log file | `core/formats/`: one file for it, and a line in `index.ts` |
| How alerts and events are read, and the names of their values | `core/data.ts` |
| The names of Pega's logs, by which files are told apart | `core/meaning.ts` |
| A field of log entries | `core/fields.ts`, and where it is read: `meaning.ts` and `writer.ts` |
| A search command | `core/pipe.ts` |
| When files have the same entries | `core/overlap.ts` |
| Which entries open behind a row or a group | `core/behind.ts` |
| How numbers are read and compared | `core/numbers.ts` |
| What makes errors the same | `core/groups.ts` |
| A keyboard shortcut | `ui/Shortcuts.svelte` |
| An option when right-clicking an entry | `ui/entry-actions.ts` |

Keep the answers on the start pages true when features change.

## Before a pull request

```sh
npm run check && npm test && npm run build
```

CI runs the same three. A merge into `main` deploys to the live site.

- Try the change in the browser, in light and dark mode and with the keyboard alone.
- For code that reads files, compare `npm run bench:trace` or `npm run bench:logs` before and after.
- Do not add a runtime dependency. Native HTML does most of what is needed: `dialog`, `popover`, `details`.

## Never commit real files

Traces and logs can hold customer data. `*.xml` and `*.log` files are ignored by git, but zips are not. Make test files with `npm run gen:trace` and `npm run gen:logs`. There are two exceptions: `public/demo.zip`, which was recorded in a test environment for this purpose, with the name, email and password hash of the user who recorded it replaced, and `public/demo-logs.zip`, a log from a trial system with its names, addresses and ids replaced.
