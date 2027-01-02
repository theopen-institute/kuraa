---
status: done
area: process
---
# 0472 · Browser specs checked by lint for names the app no longer has

Adds to [0470](0470-ci-between-releases-and-one-way-to-release.md) (made files checked by lint), which left this
undecided; keeps [0238](0238-tests-for-real-questions.md) (no routine browser runs before a merge).

**Status: built.** Asked for by the owner (2026-12-07): *"build the static check for stale spec wording and test ids"*.

## Why

Most of what failed release candidates from 0.22.1 to 0.25.0 was a browser spec left stale by another branch's merge: a
test id or a class renamed, wording rewritten (0457's), while a spec elsewhere still looked for the old. A browser run
finds it; since 0238 a merge runs only the specs its own change raises a question for, so the run that found it was
CI's, hours or a day later. Most of it can be told without a browser: the specs look for names written as plain
strings, and the sources either have them or no longer do.

## What is decided

`node scripts/stale-specs.mjs`, run by `pnpm lint` (through `scripts/lint-made.mjs`), so before every merge; about a
second. It reads every spec and helper in `tests/e2e` for what it looks for, as plain strings, and says each the app no
longer has (`file:line`, the name, why):

- **Test ids** (`getByTestId('x')`, `[data-testid="x"]` in a locator), by their stem: against the whole repository.
  Defined in the sources as `scripts/e2e-for.mjs` reads them, or named there at all; made at run time where a
  template's start or end takes it (`` `image-align-${align}` ``, `` `${testid}-sync` `` after an id a parent gives);
  defined by the spec or a fixture (a component of the test's own).
- **Classes** (`locator('.x')`, `td.x`): named in the sources (a template, a style), made by a template's start
  (`` `editor-code-node-${type}` ``), or the editors' libraries' (CodeMirror's `cm-…`, ProseMirror's).
- **Wording** (`getByRole(…, { name })`, `getByText`, `getByLabel`, `getByPlaceholder`, `getByTitle`, `hasText`,
  `toHaveText`, `toContainText`): **against the change**, not the whole repository, since most of what specs read is
  text they typed or wording with their own values in it. What the change took out of the sources (a string, a
  template's words between its `${…}`, a template's text) and is now nowhere in them, that a spec still reads, whole
  or within what it reads, is stale. The change: what the checkout has since it left `main` (`git merge-base main
  HEAD`, committed or not), `--base <ref>`, or `KURAA_STALE_SPECS_BASE` (CI's Check gives the push's or pull request's
  base). On `main` itself, with none, wording is not checked.
- **A spec no project runs** (since 1160): each `*.spec.ts` is named by a project's `testMatch` in `playwright.config.ts`.
  Three had been written and never run, here or on CI, as the list there is by name.
- Passed over: names made at run time, regular expressions, names looked for to be gone (`.not.…`, `toHaveCount(0)`,
  `toBeHidden()`). A name it cannot find that is there all the same is said so in the spec, on its line or the one
  above: `// stale-specs: <name> is …`.

Tried on the repository's history: with the specs as they were after 0457's rewording (1ea0683d), it says the eight
names that two later fixes (fb339f71, the 0.25.0 candidate's f83e89ee) brought to the new wording, and nothing else;
over everything since v0.20.0 on today's `main` it says only the three the 0.25.0 candidate fixed by hand, before that
was merged, and nothing once it was. `apps/tauri/test/stale-specs.test.ts` holds it to that on a repository of its own.

## Not decided

- Wording a merge of `main` into a branch brings stale against the branch's own new spec (merge-to-main's exit 3) is
  read against the branch's change alone: the ids and classes are caught there, the wording on CI (`ci/main`).
  *Known limit.*
- Behaviour a spec depends on beyond names (a dialog that no longer opens, an order that changed): still the browser
  run's. *Decided against: what lint can read is names; behaviour is the browser run's.*
