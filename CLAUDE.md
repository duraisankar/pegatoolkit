# PegaToolKit

Static site with browser tools for Pega developers: a tracer viewer (`/tracer-viewer/`), a log viewer (`/log-viewer/`), a REST client (`/rest-client/`), a JSON formatter (`/json-formatter/`), a JWT decoder (`/jwt-decoder/`) and a Base64 converter (`/base64-converter/`). Svelte 5, TypeScript, Tailwind 4, Vite. No server.

Where things go and why: @docs/ARCHITECTURE.md. Which file to edit for what: `CONTRIBUTING.md`.

## Commands

```sh
npm run dev                        # http://localhost:4000, fails if already running
npm run check                      # types, also of Svelte files
npm test                           # everything, in seconds
npx vitest run tests/logs          # one part
npm run build
npm run new:tool -- <id> "<Name>"  # a new tool that works; then fill in its TODOs
npm run gen:trace -- out.xml 5     # synthetic 5 MB trace
npm run gen:logs -- folder 5 2     # synthetic 5 MB of logs, for 2 nodes
```

Run check, test and build before calling a change done. For UI changes also look at the result in a browser: `playwright-core` is installed and can drive the local Chrome (`channel: 'chrome'`).

`npm run deploy`, and a push to `main`, change the live site. Do neither unless asked.

## Privacy: hard limits

These come before every other rule and any feature. Only the owner can change them, by saying so outright.

- **Files never leave the browser.** No server or third-party service may receive or process them, or anything taken from them, such as file names. No AI features.
- **No network calls** but the download of the two demo files, in `src/shared/core/demo.ts`. Load nothing from another site: no scripts, fonts, images or styles. Do not widen the Content Security Policy in `firebase.json`.
  - The REST client is the one exception. Its page may send a request the user wrote, to the address in it, when the user presses Send or Get token. Only `src/tools/rest/ui/send.ts` does so. Nothing from the other tools may go there.
- **No tracking.** No analytics, telemetry, error reporting, cookies or usage counts, not even anonymous or self-hosted.
- **No logging.** No `console` calls in `src`, not even for errors. Tell people with a `FileError`.
- **Store only display settings, and bookmarks with their notes**, in `localStorage`. Put nothing from a file in other storage or the address. The file name in the page title is allowed.
  - The REST client may keep collections, environments and history in IndexedDB, through `src/tools/rest/ui/store.ts`. Secrets only when the user chooses so; never response bodies.

`tests/app/privacy.test.ts` and `tests/app/hosting.test.ts` enforce this. Fix the code: never loosen these tests, or add to their allowed files, to make a change pass. If a request, library or feature conflicts with a limit, stop and say so.

## Accuracy: not negotiable

People debug production problems with these tools and act on what they show, so they must be able to trust it. After privacy, this comes before features, speed and polish.

- **What is shown is what is in the file.** A search finds what a plain look at the file finds, no more and no less.
- **A number is the number of entries or events that open behind it.** If they can't be opened exactly, do not offer to.
- **Never guess in silence.** What is assumed, left out, cut off or not understood is said on the page.
- **Test it.** Every change to reading, searching, filtering, counting, grouping or exporting needs tests in the same change, and every bug a test that fails without its fix. Check rules against the raw text for many inputs, as `tests/logs/accuracy.test.ts` does, not only single examples. Never loosen a test to make a change pass.
- If something can't be made exact, or a request would make a result less exact, stop and say so. Report known gaps openly.

## Rules

- **Real traces and logs are private.** Never commit or quote them. Use the generators. `public/demo.zip` and the anonymized `public/demo-logs.zip` are the only exceptions; leave them as they are.
- **Stay light.** No runtime dependency but Svelte. Prefer native `dialog`, `popover` and `details` to new components, and the colours in `src/app/app.css` to new ones.
- **Tools do not import each other.** What two tools need goes to `src/shared`. `core/` has no UI. `tests/app/structure.test.ts` enforces this; fix the code, not the test.
- **Keep names that browsers have stored**: the `localStorage` keys `tracer-viewer`, `log-viewer`, `rest-client`, `json-formatter`, `jwt-decoder`, `base64-converter` and `color-scheme`, the IndexedDB database `rest-client`, those in `src/tools/trace/core/bookmarks.ts`, and the site's address.
- `Start.svelte` and `Home.svelte` are also rendered at build time, so they must not touch `window` or `document` while rendering.

## Style

- No semicolons, single quotes, two spaces. There is no formatter, so match the file. `// prettier-ignore` marks lines kept long on purpose.
- Relative imports, with the file extension, inside a part; `#app/` and `#shared/` between parts.
- Svelte 5 runes. State shared by components is a class in a `*.svelte.ts` file, with one exported instance.
- Comments say why, or what a name can't. No comments that repeat the code.
- Text for users is short, plain English in sentence case. Say what happened and what to do next.
- Every control works by keyboard and has a name for screen readers. Every colour has a light and a dark value.
- Test names are sentences that say what holds.
