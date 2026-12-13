---
status: done
area: process
---
# 0231 · The whole suite is CI's, before a merge too

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0238](0238-tests-for-real-questions.md).
<!-- /made -->

Interprets [0193](0193-tests-for-the-change.md) (which tests run where); follows
[0228](0228-against-a-main-that-moves.md).

**Status: built**, loosened by [0238](0238-tests-for-real-questions.md) (tests for real questions, none before a merge as a matter of course). Before a merge into `main`, a branch runs the tests its change reaches, as it did
while working, not `pnpm test`. The whole suite runs on CI, and only there, on each push to `main`. It
is obligatory there: a release is made only of a commit on which it passed (0228).

The owner: *"Would it make sense to make the tests optional when pushing to main, but to make them
obligatory right before sending upstream to github? That way, every minor feature doesn't need to run
the full suite before merging its worktree."* Then, choosing CI over a local run before each push:
*"yes, do all that, including using CI as the obligatory full run."*

## Why

0193 kept `pnpm test` (unit and integration) before every merge. That run was the merge's most costly
step, and it rarely found what the branch's own tests had not:

- **What it cost.** On 2 December 2026 it took 242 seconds, after 544 seconds waiting for a slot in
  the machine's test gate, and it held that slot from other chats meanwhile. Most of its time is the
  host's network tests, which most branches never reach.
- **What it added.** It ran tests the branch's change does not reach. A merge into `main` is local
  (`merge-to-main` moves this computer's `main`), and the same suite runs on CI when `main` is pushed.
  So the run before a merge added only an earlier warning of a break the branch's own tests could not
  see.
- **A local run before each push** would be the same suite CI runs minutes later. It would buy one
  thing, that origin's `main` is never red, and `pnpm release` already releases only commits that
  passed.

## What is decided

- **Before a merge: the tests the branch reaches.** `vitest related` on every file the branch
  changed; `pnpm test:integration` too if it changed the host, the server or the peers (as while
  working, 0193); the specs `pnpm e2e-for` names for the branch, in one engine. When `main` moved
  meanwhile, `merge-to-main` asks the same of the two together (0228).
- **`pnpm test` here only for a change whose reach can't be told**: the lockfile, a `package.json`'s
  dependencies, a tsconfig, the test configs, the specs' shared setup. These are the changes
  `scripts/merge-independent.mjs` will not take apart either.
- **The whole suite is CI's, and obligatory there.** Check (lint, typecheck, `pnpm test`), Tauri and
  Browsers run on each push to `main` and each pull request. `pnpm release` releases the newest
  commit on which all three passed since the last release, and nothing else (0228).
- **A failure on CI is fixed first, once known**, before more is merged. Worktrees start from local
  `main` and every branch merges it in, so a break left there reaches every chat. A break is known
  when the owner says so, when Actions shows it (`gh run list --branch main`), or when `pnpm release`
  refuses for it.

## What it costs

A break that only the whole suite would catch is now found on CI, after `main` is pushed, rather than
before the merge. Meanwhile it is in local `main`, and branches merged since have it too. Without
the local run, it is found at the next push, and fixed then.
