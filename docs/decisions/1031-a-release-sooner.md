---
status: done
area: process
changes: [0416, 0684]
---
# 1031 · A release sooner: the Intel app on Apple silicon, the host's tests in four, main left to its candidate

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1107](1107-the-app-built-while-ci-runs.md).
<!-- /made -->

**Status: done (2026-12-25)**, not yet run on GitHub. Asked for by the owner: *"Is there anything else you recommend
doing to speed up release? Any other CI refactors?"*

## What took the time

0.37.0 took 83 minutes from its candidate to its publishing. Two rounds of CI lost to tests out of date took about 40;
the round that passed, 19; the release commit's check, 2; building and publishing, 22. Of what does not depend on the
tests being right:

- **The Intel Mac's app was the last built, at 19 minutes; the next took 12.** GitHub's Intel Mac compiled it in 9m15s,
  where an Apple silicon one compiles the same in 3m43s, and was slower at every other step. Publishing waits for it.
- **The host's tests, in two parts, took 10 to 17 minutes each**, the longest of CI in most rounds.
- **Every release ran all of CI twice on one commit**: `main` is pushed as a release starts (0416), and its candidate at
  the same commit. Nothing was learnt from the second, and with GitHub's few Macs shared between them, a job on one
  waited 10 minutes for its turn.

## Decided

1. **The Intel app is built on Apple silicon.** `KURAA_TARGET=mac-x64` says what the app is for
   (`apps/tauri/scripts/target.mjs`), to all that gathers, builds, signs, packs and starts it; Rust is given the target,
   and leaves the build in a folder of its own. What it carries was each target's own already: Node from nodejs.org,
   libgit2 from its pinned release, the native addons prebuilt. It is started once before it is released, as every
   build is, under Rosetta. Only a Mac's app, on a Mac: no other system's is built across. *Built.*
2. **The Tauri workflow builds it too**, beside the other platforms, as released but unsigned. It did not, so an Intel
   build that failed was found only once the release was being made. *Built.*
3. **The host's tests in four parts**, not two. Not more, nor the browsers' in more than three: the desktop builds take
   10 to 16 minutes, and CI waits for them. *Built.*
4. **A candidate is pushed before `main`, and `main`'s runs at its commit cancel themselves**
   (`dev/scripts/on-candidate.mjs`). Where that cannot be asked or done, they test, as before. *Built.*
5. **Cancelled, never passed; and a candidate is released by its own runs alone.** `pnpm release` took the newest run on
   the commit, whichever branch it was of: `main`'s, ended well with nothing tested, could have released a candidate
   whose tests failed. A run that tested nothing now says so, and `main`'s are not asked where the candidate has its own.
   *Built.*

## What to know

- The Intel app is no longer started on an Intel processor before it is released, only under Rosetta.
- The scripts the shell is made by changed, so copies take the next release whole, once, not its code alone (0223).

## Not decided

- **The signed builds made while CI runs, and published once it passes.** It would take about 20 minutes off every
  release, the most of anything here: a release would take as long as the longer of its tests and its builds. It means
  signing what has not passed its tests, though nothing would be published until it had, and the version set on the
  candidate from its start. *Done in [1107](1107-the-app-built-while-ci-runs.md).*
