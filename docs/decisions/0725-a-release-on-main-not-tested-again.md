---
status: done
area: process
changes: [0476]
---
# 0725 · A release on main not tested again

Changes [0476](0476-a-release-ends-on-main.md), whose "No workflow runs on `main`, so nothing is tested again" stopped
being so with [0478](0478-ci-on-main-pushed-by-the-owner.md); keeps [0341](0341-a-release-commit-checked-for-its-version.md)'s
check of a release commit.

**Status: built.** Asked for by the owner (2026-12-13), on seeing the whole suite run on `main` for "Release v0.29.1":
*"is it useful/necessary to re-run all the tests when merging to main under the Kuraa release (on green) action?"*

## What was wrong

Once a release is published, the Release workflow brings origin's `main` to its commit (0476), with the owner's token
where there is one (0452). Since 0478 Check, Tauri, Browsers and iOS run on pushes to `main`, and a push with the
owner's token starts them, so the release commit was tested in full on `main`: the commit whose parent had just passed
all of them on the candidate, with nothing added but versions. On the candidate the same commit is skipped
(`scripts/version-only.mjs`, 0341); on `main` the skip did not apply. The runs cost runners' time (macOS and Windows
the most), and as a run on `main` is not cancelled, a push of `main` made meanwhile waited behind them.

## What changed

- **On `main`, a released release commit is skipped as on its candidate.** `node scripts/version-only.mjs --released`
  says whether HEAD is a release commit (one parent, versions alone) *and* origin's tag `v<its version>` is on it. Where
  it is, Tauri, Browsers and iOS skip it, and Check runs lint, typecheck and the test that reads the version (0341), as
  on the candidate. The tag is asked for so that only a published release is skipped: a version-only commit made on
  `main` by hand is tested.
- **A release merged into `main` is still tested.** Where `main` moved while the release went on (the next release
  started), the Release workflow merges the release into it: two parents, a combination nobody tested, so it runs in
  full.
