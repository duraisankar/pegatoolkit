# Traces and logs that people give you

They come from real systems, can hold customer data, and may be the only copy.

- Only read them, where they are. Never delete, move, rename, change or unpack them in place. Take a checksum before and after a test that uses them.
- Print counts, sizes and times, not lines, messages, names or values from them. The same holds for screenshots, tests, commit messages and pull requests.
- Never pass them, or anything from them, to a tool that sends it elsewhere, such as an artifact, a document or a web request.
- To show a bug in a test, write the smallest made-up text that has it, with the helpers in `tests/logs/helpers.ts` and `tests/trace/helpers.ts`.
- Generated files go in a temporary folder outside the repository. Clean up only what you made.

A hook asks the user before such files are deleted or moved, and refuses to add them to git. If it stops you, do not look for another way: tell the user.
