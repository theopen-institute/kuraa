---
status: done
area: process
---
# 0452 · A release made by GitHub once its candidate passes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0973](0973-the-rest-of-the-audit-closed.md).
<!-- /made -->

Adds to [0272](0272-every-release-from-its-candidate.md) (every release from its candidate) and
[0261](0261-release-notes-written-before-releasing.md) (its notes written before it).

**Status: built.** Asked for by the owner (2026-12-07). Waits on the owner for one secret, `RELEASE_PUSH_TOKEN`
(below), and on the next release's `--candidate` to reach GitHub (it pushes `main`, 0416, and GitHub runs this
workflow as `main` has it).

## What was wrong

Releasing 0.24.1, the candidate's fixes were pushed at 00:23 (the owner's time) and CI passed on them at 00:50. The
step after it, `pnpm release 0.24.1`, makes the release commit and its tag and pushes them: it runs on this computer,
which had gone to sleep at 00:28. Nothing could take the step until it woke at 06:46, so the build began at 06:52. The
owner: *"I was hoping it would all be done this morning."*

Nothing in that step needs this computer. The commit and tag are not signed, the release commit is made from the
tested commit's tree alone (`commit-tree`, no working tree), and the notes are text.

## What changed

- **`pnpm release <version> --when-green`** asks for the candidate to be released once CI passes on it. It checks now
  everything it can: the notes written (not the draft), libgit2 pinned (0408), the version above the last, the kits'
  peer ranges and their compatibility with the last release (0434 §7). Where CI failed on the candidate's tip it
  refuses, as `pnpm release` does; where it has passed already, it releases at once. While CI is still running it
  leaves the notes on the candidate's tip, as a git note in `refs/notes/release` whose first line is
  `Kuraa-Release: v<version>`, pushes that, and stops. Asked again, the note is replaced (notes rewritten, say).
- **The workflow "Release: on green"** (`.github/workflows/release-on-green.yml`) runs each time Check, Tauri or
  Browsers finishes, successfully, on a push to a `candidate/v…` branch. Where a release was asked for and is not made
  yet, it runs `pnpm release <version> --on-green`: once all three have passed on the candidate's tip, that makes the
  release commit and its tag, with the notes left, and pushes them, as `pnpm release` here would. Check runs on it, and
  the Release workflow builds and publishes it, as before. CI still running: nothing, said. Something failed:
  nothing, said; a fix pushed to the candidate, or a flaky run re-run, and it is released once all three pass.
- **A fix pushed after the asking is released with the notes left before it**: the note is looked for on the
  candidate's tip and the commits before it, back to where the candidate left `main`. What was pushed since is listed in
  the run's log. (Unlike 0261's check here, which stops once when the commit is not the one the notes were drafted for:
  at night nobody is there to answer it, and a candidate's fixes are fixes.)
- **Main still gets the version by `merge-to-main` here.** `main` lives on this computer, so the workflow does not touch
  it. `pnpm release <version>`, run here once the release is out, brings the candidate's branch here to the release
  commit (its worktree made, or fast-forwarded), as a release made here leaves it; then `merge-to-main` there, as
  before. It does so whether origin's candidate branch is still there or the published release has deleted it.

## The token

A push made with the workflow's own token (`GITHUB_TOKEN`) starts no other workflow, so Check would never run on the
release commit and the Release workflow would never start. And the repository's tag ruleset lets only the owner make
`v*` tags. So the push is made with **`RELEASE_PUSH_TOKEN`**, a repository secret: a fine-grained personal access
token of the owner's, for this repository alone, with *Contents: read and write*. Its pushes are the owner's, so they
start workflows and meet the ruleset. Without it, a release asked for on green fails its run with an error saying so,
and `pnpm release <version>` here still releases.

## What it costs

- A release asked for on green goes out with nobody watching that moment: a green candidate is the approval. What is
  checked before (CI, the kits, the pin) is what `pnpm release` here checks.
- The owner's token sits in the repository's secrets; it can push to this repository and nothing else.
- Each CI run finishing on a candidate starts a short run of this workflow (a few seconds when nothing was asked).
