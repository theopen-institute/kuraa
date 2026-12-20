---
status: done
area: process
changes: [0228, 0237]
---
# 0272 · Every release from its candidate branch

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0341](0341-a-release-commit-checked-for-its-version.md), [0416](0416-a-release-starts-by-pushing-main.md) and [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

Changes [0228](0228-against-a-main-that-moves.md) (where a release commit is pushed, and how `main` gets
it) and [0237](0237-a-candidate-fixed-out-of-line.md) (a candidate made only once a commit has failed).

**Status: built; changed by [0341](0341-a-release-commit-checked-for-its-version.md)**, which has Check run on the
release commit only lint, typecheck and the test that reads the version, **and by [0416](0416-a-release-starts-by-pushing-main.md)**:
a release starts by pushing `main`. A release goes out from `candidate/v<version>`: the commit tested, any fix on it, and
the release commit, all on that one branch. `main` gets the version from that branch by `merge-to-main`,
like any other branch. `release/v<version>` is gone.

The owner: *"I like having a dedicated Release commit that only changes the version number, but explain
again why that needs to be pushed out to a separate release/vX branch and can't be pushed to the
candidate/vX branch that already exists (or main if the build passes the first time)? It seems simpler."*
And: *"even if CI fixes aren't needed, could a new candidate branch be created from main … triggering
tests there?"* Told how both could work: *"yes"*.

## Why not `main`

That stays as 0228 has it. The release commit sits on the commit that was tested. Once anything has been
merged after that commit, the release commit is no longer a fast-forward of `main`. Pushing it there would
mean merging, which puts untested code at `main`'s tip and pushes it, or rewriting `main`. Pushing `main` is
also the owner's to do, and Tauri and Browsers run in full on every push to `main`.

## Why `release/v<version>` was its own branch, and why it can go

Only the workflow triggers kept it apart. `candidate/**` ran Check, Tauri and Browsers, because that is where
fixes are tested. `release/**` ran Check alone, and it was the only branch besides `main` that Release listened
to. A release that needed no fix had no candidate branch, so `release/` gave both kinds of release one place
to go.

Once every release has a candidate branch, and Tauri and Browsers skip the release commit on it, the
release branch has nothing left to do.

## What is decided

**A candidate at the start, not only after a failure.** `pnpm release --candidate <version>` makes
`candidate/v<version>` at `main`'s tip here, or at `--at <commit>` of `main` here or origin's, newer than
the last release. It is made in a worktree of its own (`.claude/worktrees/candidate-v<version>`) and
pushed.

- Check, Tauri and Browsers run on it in runs of its own. Pushes to `main` don't cancel them: Tauri and
  Browsers cancel per branch, and each push to `main` cancelled the runs on the commit before it. With
  several chats pushing, no commit of `main` got all three through (2 December 2026, releasing 0.19.3).
- **A commit that failed CI already** gets its branch and worktree, but is not pushed: the fix is
  committed there first, then pushed (0237's way, which `--fix` used to start; `--fix` now says to use
  `--candidate`).
- **A commit that passed all three already** needs no candidate. It says so, makes nothing, and names
  `pnpm release <version> --at <commit>`.
- A candidate can start from `main` here before `main` is pushed. The candidate's push sends those
  commits to GitHub as that branch; `main` itself is pushed by the owner, as before.

**The release, on the candidate.** `pnpm release <version>` takes the tip of origin's
`candidate/v<version>`, if there is one. Otherwise it takes the newest commit of origin's `main` that
passed all three, as before. `--at` still names a commit of origin's `main` or of a pushed candidate, and
it must be the candidate's tip if that version has a candidate: the release commit goes on top of what was
tested, never beside it. The release commit (the version alone) and its tag are pushed atomically to
`candidate/v<version>`, creating the branch if there was none.

- **Check runs on the release commit**, and Release starts once it passes (`release.yml` now listens on
  `candidate/**` only).
- **Tauri and Browsers skip it.** A first job, `changes`, asks `scripts/version-only.mjs` whether the
  commit has one parent and changes nothing but `apps/tauri/package.json`'s `"version"`. It asks only on
  a push to `candidate/**`. Elsewhere, and for any other commit, everything runs. Its parent is the
  commit `pnpm release` found to have passed them, so the version is all there is left to test.
  - `merge-to-main` always makes a two-parent merge commit, so `main`'s tip is never skipped, even when
    the merge brings only the version: that push carries other commits that need their run.
  - The check reads the diff, not the commit message, so a fix can't skip its tests by being named like a
    release.

**`main` gets the version as any branch does.** The release moves the candidate branch here to the
release commit. If there is none here yet, the release makes it, in its worktree. Then `merge-to-main` in
that worktree brings the version, and any fix, into `main`, with its turn and its check against what
`main` has had since. Asking for a release already includes this merge. The script's own merge into
`main` (0228's merge commit under the lock, and `pnpm release --into-main`) is gone: one path into `main`
instead of two.

**Branches on origin.** The Release workflow deletes `candidate/v<version>` once it has published, as it
deleted `release/v<version>`. The tag keeps the commit, and `main` gets it from the branch here. Each
`pnpm release` still deletes the candidate branches origin's `main` already has, except the newest
release's, and the `release/*` branches left from before.

## What it costs

- **A candidate's run on a commit `main` would also have tested** is a second full run of the same code,
  when `main` is quiet. `--candidate` refuses a commit that has passed already, and a release with no
  candidate still uses `main`'s runs, so this happens only when the candidate is made while `main`'s run is
  still going.
- **The `changes` job:** a few seconds on one runner before Tauri and Browsers start.
- **A conflict on the version** is now `merge-to-main`'s exit 2, to resolve in the worktree. That happens
  only if a later release's version reached `main` first, which 0228's merge handled by itself.
