---
status: done
area: process
changes: [0228]
---
# 0470 · CI between releases on ci/main, made files checked by lint, one way to release

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0478](0478-ci-on-main-pushed-by-the-owner.md).
<!-- /made -->

Adds to [0238](0238-tests-for-real-questions.md) (what runs where), [0416](0416-a-release-starts-by-pushing-main.md)
(main reaches GitHub as a release starts), [0272](0272-every-release-from-its-candidate.md) and
[0452](0452-a-release-made-on-green.md) (released on green); replaces 0228's search back through `main`'s runs for the
newest commit that passed.

**Status: built.** Asked for by the owner (2026-12-07), after a review of the release pipeline: *"Do all of this."*

## Why

0238 left the tests to CI, and feature chats do not push (0416), so between releases nothing ran the whole suite over
`main`: a release's candidate was the first run over a day of merges together. Every candidate from 0.20.1 to 0.25.0
failed on its first push and took three to nine pushes, one to three hours, to pass (about half an hour a round, Tauri
the longest). What failed was mostly not bugs but tests one merge had left stale for another (a class renamed, a
wording changed, a size off the scale, a list or schema made from a file that had changed), and flaky specs; one to
three real bugs a release, which is CI doing its work. The chat making the release fixed the rest, hours later, without
the context of the merges that caused them.

The cost of 0238 was moved to the release, not removed. Two things bring it back to where it is cheap: the static half
of those failures found at the merge, in seconds; the rest found by CI within the hour, against the few merges since it
last passed.

## What is decided

1. **Made files are checked by `pnpm lint`** (`scripts/lint-made.mjs`, after ESLint): sizes from the page's scale
   (`theme-scale.mjs --check`), the lists made from the table of what is shared (`shared-lists.mjs`), the JSON Schemas
   published for authors (`json-schemas.ts --check`, new), Kuraa's own manifests' "may" (`may-lists.ts --check`).
   Each was found only by a test, on CI, and each failed a candidate (0.22.1, 0.24.0, 0.25.0). About seven seconds
   together, beside ESLint's ten; the tests that held them stay. `pnpm lint` is one of the cheap checks every merge
   passes (0238), so a merge that leaves one stale is stopped there, by the chat that made it.
2. **`main` is tested on GitHub after each merge, on `ci/main`.** merge-to-main runs the repository's
   `git config claude.afterMerge` in the background once `main` has moved; here, `node scripts/ci-main.mjs --push`,
   which pushes `main` as it is here to origin's `ci/main`, a branch that only follows it (forced). Origin's `main` is
   still pushed only as a release starts (0416): the feature chat pushes nothing itself, and watches nothing (0238).
   - Check, Tauri, Browsers and iOS run on pushes to `ci/**` and `candidate/**` (and pull requests), no longer on
     `main`: the commit `main` is pushed at as a release starts is its candidate's, tested there.
   - On `ci/**` a run is not cancelled by the next push (it was, on `main`, and with several chats merging no commit
     got all three through, 0272): it goes on to its end, the newest push waiting and those between skipped. So Check's
     macOS and Windows libgit2 jobs always run there, as on a candidate: a run's previous push is not what was tested.
   - `node scripts/ci-main.mjs` says how each workflow stands there, and for one failing, the merges between the commit
     it last passed on and the first it failed on. `pnpm release --candidate` says it too, before the candidate is made.
   - GitHub's runners are free to this public repository; the cost is runners shared with a candidate's runs while
     both go (macOS's above all).
3. **One way to release: on green.** `pnpm release <version>` with a candidate on origin is what `--when-green` was
   (0452): released at once where CI has passed on its tip, refused where it failed, and while it runs, the notes left
   on the candidate for GitHub to release it once all three pass. `--when-green` stays, refusing where there is no
   candidate. With no candidate, `pnpm release <version>` releases origin's `main` tip (main here, pushed as it starts)
   if it passed all three (on `ci/main`), and otherwise says to make a candidate of it: the search back through
   `main`'s runs for the newest commit that passed (0228) is gone, as `main` has no runs of its own now and a release
   of an older commit is `--at`'s. `--fix` and `--into-main`, which only said what replaced them (0272), are gone.
4. **The token GitHub releases with is asked after.** Before leaving the notes for a release on green, `pnpm release`
   asks GitHub for the repository's secrets' names: with no `RELEASE_PUSH_TOKEN` it refuses (nothing would release
   it), and one set over eleven months ago is said (a fine-grained token lasts a year at most). A token that may not
   read the names is passed over.
5. **Check has a concurrency group**, as Tauri, Browsers and iOS had: a candidate's or a pull request's newer push
   cancels the run before it.

## Not decided

- Who mends `ci/main` when it is red between releases: still the chat making the release (0238), or one the owner asks.
  It now knows where to look. *Dropped: `ci/main` is deleted; the owner pushes main for CI (0478).*
- Static checks for wording and test ids a spec reads: the other half of the stale specs, built since as
  [0472](0472-stale-specs-checked-by-lint.md). *Done in [0472](0472-stale-specs-checked-by-lint.md).*
