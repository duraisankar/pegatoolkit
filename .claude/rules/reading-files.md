---
paths:
  - "src/**/core/**"
  - "src/**/workers/**"
  - "templates/tool/core/**"
  - "templates/tool/workers/**"
---

# Code that reads, searches or counts

Before the change:

- Ask what a wrong result would look like to someone who trusts it, and write that test first. For a bug, see it fail before the fix.
- Look for the one place that owns the rule, such as `core/behind.ts`, `core/fields.ts` or `core/overlap.ts`. The table in `CONTRIBUTING.md` lists them. Do not add a second one.

In the code:

- A text can be cut anywhere by a chunk: in a character, a tag, a line or an entry. Test with small chunks too, as `index(xml, chunk)` in `tests/trace/helpers.ts` does.
- What can't be read is kept and said, not dropped. Throw a `FileError` only when nothing useful can be shown.
- Nothing that grows with the file is held twice. Buffers go to `release`, numbers for each entry in an `IdList`, texts through an `Interner`.
- `core` runs in Node too: no `window`, `document`, Svelte or workers.

After the change, if it reads or searches files, compare `npm run bench:trace` or `npm run bench:logs` with a generated file before and after, and tell the user both numbers.
