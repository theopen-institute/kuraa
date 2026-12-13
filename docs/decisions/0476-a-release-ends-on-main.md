---
status: done
area: process
---
# 0476 · A release ends on main

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0725](0725-a-release-on-main-not-tested-again.md).
<!-- /made -->

Adds to [0416](0416-a-release-starts-by-pushing-main.md) (main pushed as a release starts) and
[0272](0272-every-release-from-its-candidate.md) (every release from its candidate).

**Status: built.** Asked for by the owner (2026-12-07): *"v0.25.0 is released. The v0.25.0 commit is not on main. That
shouldn't happen."*

## What was wrong

A release is made on its candidate branch: the commit that sets the version goes on top of the commit tested there, and
the Release workflow publishes it. `main` here got it afterwards, by merge-to-main from the candidate's worktree; GitHub's
`main` did not. It was pushed as a release started (0416), at the commit the candidate began from, and not again until the
next release started. So for the whole time between releases, the release's own commit was on GitHub only as a tag and on
`ci/main` (0470): v0.25.0 was published with GitHub's `main` one commit short of it.

## What changed

- **Publishing a release brings origin's `main` to its commit.** The Release workflow's last job, once the release is
  published, moves `main` to the release commit: a fast-forward, as the candidate starts at `main` as it was pushed, or a
  merge of it into `main` where `main` was pushed again since (the next release started before this one was published).
  It pushes with `RELEASE_PUSH_TOKEN` where there is one (0452), else the workflow's own token. No workflow runs on
  `main`, so nothing is tested again. A release that is not published (a build failed) leaves `main` where it was.
- **The next release start takes it as forward.** `pnpm release --candidate` pushes `main` here only forward (0416).
  `main` here has the release commit by merge-to-main from the candidate, so a fast-forward on GitHub is in it already.
  A merge made on GitHub joins commits `main` here has: the push replaces it (with a lease on it), and nothing is lost,
  as its parents are in `main` here. A release `main` here lacks (released from elsewhere, or not yet merged here)
  stops the start, saying `pnpm release <its version>`, which now makes a worktree at it even where no candidate branch
  is left, for merge-to-main.

## What it does not change

Candidates, `ci/main` and release on green stay as they are (0272, 0452, 0470; CI runs on `main`, pushed by the owner, in place of `ci/main` since [0478](0478-ci-on-main-pushed-by-the-owner.md)). Releasing straight from `main`, without
candidate branches, was talked about the same day and left for a decision of its own.
