---
status: done
area: process
changes: [0193, 0231]
---
# 0238 · Cheap checks always, tests for real questions, CI the release's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0921](0921-a-network-sim.md) and [1119](1119-people-simulated.md).
<!-- /made -->

Loosens [0193](0193-tests-for-the-change.md) and [0231](0231-the-whole-suite-is-ci-s.md) (which tests
run where); keeps [0228](0228-against-a-main-that-moves.md)'s turns.

**Status: built** (CLAUDE.md, and the machine's `~/.claude/CLAUDE.md`). Three kinds of check, told
apart by cost: typecheck and lint (seconds) before every merge; a test when there is something it
would answer that reading the change can't, otherwise none, before a merge too; the whole suite on
CI, obligatory there, and red checks the business of the chat making a release, not of a feature's.

The owner, on 2 December 2026: *"update your instructions to be more sparing with tests. CI will
catch things in the end, and I'm looking to streamline the merge and release process. Tests are
definitely there to be used if there are real questions, but there's no need to run them just as a
matter of course."*, and later that day, after a lint error and a type error reached `main` on
GitHub: *"Cheap checks taking just a few seconds should still be done. I'd like to differentiate these
flows effectively."* And: *"claude sessions working on their own features shouldn't be worried about
github commits or deployments. Non-release related sessions can proceed even if github has red
checks."*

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

- **Cheap checks, always, before a merge**: `pnpm typecheck` and `pnpm lint`, about 10 seconds each on
  the whole repository (measured 2 December 2026, the computer under load), `pnpm exec eslint <files>`
  under a second while working. Not through the test gate. Both of that day's breaks on GitHub's
  `main` (a lint error in the Mac's packaging script, a type error in a notebook's page) were ones
  these catch, merged by chats that ran neither.
- **A test answers a question.** Run one when a behaviour changed and the chat is not sure of it, a
  bug was fixed (the test that shows it), a test was written or changed, a refactor's moved parts
  could have lost a case. Then only the tests that answer it, found as before (`vitest related`,
  `pnpm e2e-for`, one engine).
- **No test for what none reaches or can doubt**: docs, wording, decision records, build, release and
  CI scripts no test imports, a change tried by hand, a rename the typechecker covers.
- **No test run before a merge as a matter of course**, nor on merge-to-main's exit 2 or 3 unless the
  conflict's resolution, or what `main` brought together with the branch, leaves a real question.
- **CI unchanged**: the whole suite, obligatory, on each push to `main`.
- **CI and GitHub are the release's business.** A chat on a feature does not push, watch Actions or
  wait on red checks; it merges into local `main` and goes on. A failure on GitHub is fixed by the chat
  making a release (`pnpm release` refuses a commit that failed) or one the user asks to look at CI.
  This replaces 0231's "a failure on CI is fixed first, before more is merged".

## What it costs

More breaks reach local `main` and are found at the next push rather than before the merge; branches
merged meanwhile carry them until they are fixed. The judgment of what is a real question is the
chat's, and a wrong one shows up on CI.
