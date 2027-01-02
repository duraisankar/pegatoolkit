---
paths:
  - "src/**/*.svelte"
  - "src/**/ui/**"
  - "src/app/**"
  - "templates/tool/ui/**"
---

# Interface

Before writing a component, look in `src/shared/ui`, then for a native element: `dialog`, `popover`, `details`. Use the colours, text sizes and utilities such as `btn` and `field` in `src/app/app.css`. Tailwind's own colours and text sizes are turned off there, so a class such as `text-gray-500` does nothing.

**The dev server does not send the Content Security Policy, so what it blocks works until it is live.** Set styles with `style:name={value}`, never a `style` attribute. No `{@html}`, inline scripts, `data:` images or addresses of other sites. Icons go in `Icon.svelte`.

- A number that opens something gets its query from the tool's `core`, never from text put together in a component.
- What is assumed, left out or cut off is said where the result is shown.
- Long lists show only the rows in view, with `src/shared/ui/scroller.svelte.ts`.
- `Start.svelte` and `Home.svelte` are rendered at build time, without `window` or `document`. Keep their answers, and `README.md`, true when a feature changes.
- A change that users notice gets a line in `src/app/changelog.ts`, under new, improved or fixed, when a version is released, together with `version` in `package.json`.

Then look at it in a browser, on port 4000: in light and dark, with the keyboard alone, and in a window narrower than 1024 px if the frame of the page changed. Use the demo or generated files, not real ones.
