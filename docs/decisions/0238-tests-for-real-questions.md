# 0238 · Tests for real questions, not as a matter of course

Loosens [0193](0193-tests-for-the-change.md) and [0231](0231-the-whole-suite-is-ci-s.md) (which tests
run where); keeps [0228](0228-against-a-main-that-moves.md)'s turns.

**Status: built** (CLAUDE.md, and the machine's `~/.claude/CLAUDE.md`). A chat runs a test when there
is something it would answer that reading the change can't; otherwise none, before a merge too. The
whole suite stays CI's, and obligatory there.

The owner, on 2 December 2026: *"update your instructions to be more sparing with tests. CI will
catch things in the end, and I'm looking to streamline the merge and release process. Tests are
definitely there to be used if there are real questions, but there's no need to run them just as a
matter of course."*

## Why

0231 dropped `pnpm test` before a merge, but kept every branch's whole reach (`vitest related` on
every file, `pnpm test:integration` for the host, the specs `pnpm e2e-for` names) before each merge,
and again when `main` moved under it (merge-to-main's exit 3). That same day, a one-file change to the
Mac's packaging script waited behind two other chats' runs: one branch, holding `main`, waited for a
slot in the test gate for an integration test after `main` moved; both slots were held by a third
running seven browser specs and `vitest related` for a refactor that moved code as it was. Merges
take turns, so every run before a merge holds up the merges behind it.

What those runs bought was an earlier warning of what CI finds anyway: Check, Tauri and Browsers run
everything on each push, and `pnpm release` releases only a commit all three passed (0228).

## What is decided

- **A test answers a question.** Run one when a behaviour changed and the chat is not sure of it, a
  bug was fixed (the test that shows it), a test was written or changed, a refactor's moved parts
  could have lost a case. Then only the tests that answer it, found as before (`vitest related`,
  `pnpm e2e-for`, one engine).
- **No test for what none reaches or can doubt**: docs, wording, decision records, build, release and
  CI scripts no test imports, a change tried by hand, a rename the typechecker covers.
- **No run before a merge as a matter of course**, nor on merge-to-main's exit 2 or 3 unless the
  conflict's resolution, or what `main` brought together with the branch, leaves a real question.
- **CI unchanged**: the whole suite, obligatory, on each push to `main`; a failure there fixed first,
  once known.

## What it costs

More breaks reach local `main` and are found at the next push rather than before the merge; branches
merged meanwhile carry them until they are fixed. The judgment of what is a real question is the
chat's, and a wrong one shows up on CI.
