# PegaToolKit

Static site with browser tools for Pega files: a tracer viewer (`/tracer-viewer/`) and a log viewer (`/log-viewer/`). Svelte 5, TypeScript, Tailwind 4, Vite. No server.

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

## Rules

- **Files never leave the browser.** No network calls, analytics or AI features. The Content Security Policy in `firebase.json` allows only the two demo files; do not widen it.
- **Real traces and logs are private.** Never commit or quote them. Use the generators. `public/demo.zip` and the anonymized `public/demo-logs.zip` are the only exceptions; leave them as they are.
- **Stay light.** No runtime dependency but Svelte. Prefer native `dialog`, `popover` and `details` to new components, and the colours in `src/app/app.css` to new ones.
- **Tools do not import each other.** What two tools need goes to `src/shared`. `core/` has no UI. `tests/app/structure.test.ts` enforces this; fix the code, not the test.
- **Keep names that browsers have stored**: the `localStorage` keys `tracer-viewer`, `log-viewer` and `color-scheme`, those in `src/tools/trace/core/bookmarks.ts`, and the site's address.
- `Start.svelte` and `Home.svelte` are also rendered at build time, so they must not touch `window` or `document` while rendering.

## Style

- No semicolons, single quotes, two spaces. There is no formatter, so match the file. `// prettier-ignore` marks lines kept long on purpose.
- Relative imports, with the file extension, inside a part; `#app/` and `#shared/` between parts.
- Svelte 5 runes. State shared by components is a class in a `*.svelte.ts` file, with one exported instance.
- Comments say why, or what a name can't. No comments that repeat the code.
- Text for users is short, plain English in sentence case. Say what happened and what to do next.
- Every control works by keyboard and has a name for screen readers. Every colour has a light and a dark value.
- Test names are sentences that say what holds.
