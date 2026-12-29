---
paths:
  - "tests/**"
  - "templates/tool/open.test.ts"
---

# Tests

- Work out what is expected from the raw text that the test wrote, not with the code under test.
- For a rule, check many inputs against the raw text, as both `accuracy.test.ts` files do. A single example is for a single bug.
- Random inputs come from a fixed seed, so a failure can be repeated.
- Names, addresses and ids are made up: `example.com`, `10.0.0.x`, `Ann`.
- When a test fails, find out which is wrong, the code or the test. If the test has to change, tell the user what it no longer checks.
- `privacy.test.ts`, `hosting.test.ts` and `structure.test.ts` in `tests/app` hold decisions of the owner. Editing them, or `firebase.json`, asks for permission each time. Making one stricter is fine to suggest.
