---
status: done
area: process
---
# 0237 · A release candidate fixed out of line

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0272](0272-every-release-from-its-candidate.md) and [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

Follows [0228](0228-against-a-main-that-moves.md) (a release is of a commit tested, and nothing
merged after it).

**Status: built; a candidate made for every release since
[0272](0272-every-release-from-its-candidate.md)** (`--candidate`, which replaces `--fix`). When a commit pushed to be released fails CI, its fix can be made on a branch that
starts at that commit, tested there, and released, without what has been pushed to `main` since.

The owner: *"Will it also be possible to do this for fixes that address CI failures? Can the 'cut the
line' to sit in front of commits that have been added after the release candidate was pushed to
github?"*, and, told that this means one more full CI run for each fix: *"okay, build it"*.

## The problem

0228 releases the newest commit of `main` that passed Check, Tauri and Browsers. If the candidate X
fails, and Y and Z have been pushed since, a fix F on `main` comes after Z. The next candidate is then
X + Y + Z + F, and Y and Z must pass too: the loop 0228 ended for releases, back for fixes. A pull
request does not help, because GitHub tests a pull request merged into today's `main`, Y and Z with it.

## What is decided

**A candidate branch, `candidate/v<version>`, at the commit that failed.**

```text
main:       … ── X ── Y ── Z ─────────── M   (merge-to-main: the fix and the version)
                 │                      ╱
candidate:       └── F ── R  (R: "Release v<version>", the version alone)
                     ✓ Check, Tauri and Browsers, on X + F
```

1. `pnpm release --fix <version> --at <X>` makes the branch at X, which must be a commit of origin's
   `main` newer than the last release, in a worktree of its own (`.claude/worktrees/candidate-v<version>`).
   It says what failed on X. Without `--at`, it lists `main`'s commits since the last release and how
   CI went on each.
2. The fix is committed there, with the tests it reaches as for any change (0231), and the branch
   pushed. **Check, Tauri and Browsers run on pushes to `candidate/**`**, so X + F is tested exactly
   as it will be released.
3. `pnpm release <version> --at candidate/v<version>`: `--at` takes a commit of a candidate branch
   pushed to origin, as well as one of `main`; it must have passed all three, as any commit released.
   It says what is released: `main` at X, and the fixes on top. The release commit is made and pushed
   as in 0228 (to `release/v<version>`, with its tag), and the branch here is moved to it.
4. **The fix reaches `main` by `merge-to-main`** in the candidate's worktree, as any branch does: with
   its tests, its turn, and its check against what `main` had since (0228, 0231). The version comes
   with it. The release does not merge it into `main` itself, as it does a release of `main`'s own
   commit: that merge would bring code, not only the version. `pnpm release --into-main` says so for
   such a release.

**What it costs: one more full CI run for each fix,** on the candidate branch. That run is what tests
X + F, the code released. The fix's run on `main` is not another one: it goes with the next push of
`main`, which CI runs anyway. A release that needs no fix runs CI as before (0228).

Release commits stay on `release/**`, where Check alone runs: a version change never starts a whole
Tauri and Browsers run.

**Once its fix is in `main` on origin** (merged by merge-to-main, and `main` pushed), the candidate
branch is done with: the next `pnpm release` deletes it on origin, as it does a release branch left
over (0228).

## Also: 0228's merge into main, put right

0228 merged a release into `main` here as `main`'s own tree with the version set. That is the merge
only if `main` here has everything the release has but the version. If the commit released came from
another computer, pushed to origin's `main` but not here, that merge recorded it as merged without
its changes: they were dropped, and never brought in again. Now the release merges into `main` only
when `main` has the commit released. Otherwise it says what is missing: a candidate's fix, for
`merge-to-main`; or origin's commits, to bring in first, then `pnpm release --into-main`.

## Also: prose both sides change does not stop a merge

`scripts/merge-independent.mjs` (0228) took two changes to one file as reaching a test in common,
whatever the file. Most branches add a row to the decision records' index, so nearly every merge after
`main` had moved was stopped for it (this one was, for that and the README). A markdown file of prose
reaches no test, so both sides changing one no longer counts. A markdown file under a `test/` or
`tests/` folder, a test's fixture, still does.

## Not done

- **Candidate branches are kept** on origin, as release branches are (0228). *Decided against: kept on origin, as release branches are (0228).*
