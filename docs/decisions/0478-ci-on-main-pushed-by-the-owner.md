---
status: done
area: process
changes: [0470]
---
# 0478 · CI on main, pushed by the owner

Changes [0470](0470-ci-between-releases-and-one-way-to-release.md) (CI between releases on `ci/main`, pushed after each
merge) and keeps [0416](0416-a-release-starts-by-pushing-main.md) (main pushed as a release starts).

**Status: built.** Asked for by the owner (2026-12-07): *"Instead of pushing to ci/main, can we just push to main? That
was the whole reason for the candidate branches anyway...to allow pushing to main without disturbing the release
currently working through."* Then: *"Generally speaking, let's skip the automated ci/main stuff. I'll push to main when
I want to trigger non-release ci, and I'll tell you when to issue a new release. When you issue a new release, push
everything to main, then create a new candidate branch from that endpoint. Keep going pushing fixes to that branch until
all checks pass, then issue a minimal release commit, then merge the candidate branch back to main."*

## What changes

1. **Nothing is pushed after a merge.** merge-to-main no longer runs `node scripts/ci-main.mjs --push` (`git config
   claude.afterMerge` unset in the main checkout; the `--push` mode is gone). A chat merging pushes nothing, as before
   0470. The owner pushes `main` when they want CI between releases.
2. **Check, Tauri, Browsers and iOS run on pushes to `main`** and `candidate/**` (and pull requests), no longer `ci/**`.
   On `main` a run is not cancelled by the next push (0470's rule for `ci/main`): it goes on to its end, the newest push
   waiting. Check's libgit2 jobs always run there.
3. **A release, when the owner asks for one**: `pnpm release --candidate <version>` pushes `main` (only forward:
   `pushMain` in `scripts/ci-main.mjs`, over the merge a published release made there, 0476, never past a release `main`
   here lacks), makes `candidate/v<version>` at that commit and pushes it. Fixes go on the candidate until Check, Tauri
   and Browsers pass (0237); `pnpm release <version>` makes the release commit, the versions alone, and it is released
   (on green, 0452); merge-to-main from the candidate's worktree brings it back into `main`.
4. **`node scripts/ci-main.mjs`** says how CI stands on `main` (as last pushed); `pnpm release` reads it there. A release
   with no candidate is `main`'s tip, where all three passed on it.
5. **`ci/main` is deleted** on origin.

## What it costs

- `main` is tested only when pushed: a candidate may again be the first run over many merges (0470's reason for
  `ci/main`), when the owner has not pushed in a while. `pnpm lint`'s checks of made files and stale specs (0470, 0472)
  stay, catching the most common of those failures at the merge.
- GitHub runs the Release and Release-on-green workflows as origin's `main` has them, so a change to `release.yml` pushed
  to `main` reaches a release under way.
