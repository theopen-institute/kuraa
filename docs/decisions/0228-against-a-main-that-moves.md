---
status: done
area: process
---
# 0228 · Merging and releasing against a main that moves

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0261](0261-release-notes-written-before-releasing.md), [0272](0272-every-release-from-its-candidate.md), [0470](0470-ci-between-releases-and-one-way-to-release.md) and [0888](0888-fewer-merges-stopped-for-nothing.md).
<!-- /made -->

Interprets [0051](0051-the-app-updates-itself.md) (how a release is made) and
[0193](0193-tests-for-the-change.md) (which tests a merge runs).

**Status: built; where the release commit goes, and how main gets it, changed by
[0272](0272-every-release-from-its-candidate.md)** (to `candidate/v<version>`, merged by merge-to-main).
A release is made of a commit of main that GitHub has tested, and of nothing
merged after it. Merges into main take turns, and one whose tests and main's new commits share
nothing is not tested again.

The owner, with several chats working on branches at once: *"A branch will test, then realize that
main has moved since it started, restart, then do that again"*; and of releases, *"new merges are
getting integrated between the last content push and the release push. Is there a way to allow
that, and push the release commit without including other things that have changed since?"*

## Why it looped

Both checks were made against the tip of main, and the tip moved while they ran.

- **Merging.** `merge-to-main` held main only for the moment it moved it. A branch's tests ran
  before that, and its wait for the test gate too. Any merge in that time sent it back (exit 3) to
  test again, and with three or four chats merging that happened most of the time.
- **Releasing.** `pnpm release` made the release commit on top of the checkout's `HEAD` and pushed
  `main` with the tag. Its `HEAD` had the merges made here since the commit GitHub tested, so either
  that commit was not the one tested (refused), or the push took them with it.

## What is decided

**A release is of a commit, not of main's tip.** `pnpm release <version>` takes the newest commit of
origin's main on which Check, Tauri and Browsers passed (asked of GitHub, as before), or the one
named by `--at <commit>`, which must be on origin's main and must have passed them too. It makes the
release commit on top of that commit, changing the app's version alone, and pushes that commit and
its tag alone: to the branch `release/v<version>`, and the tag, atomically. Nothing of main goes
with them, and it says what origin's main has after the commit, left for the next release.

- **The release commit is kept** (0051): the version is in the commit that is built. The Check
  workflow runs on pushes to `release/**` too, and the Release workflow starts once Check passes
  there, as it did on main. Tauri and Browsers run on main alone, so they no longer need to skip a
  release commit.
- **Main gets the version by a merge**: the release commit merged into main here, under the lock
  `merge-to-main` takes, by a fast-forward of the main checkout. Main's tree is taken as it is, with
  the version set (or kept, if a later release's is there already). If the main checkout has
  uncommitted changes or a merge of its own, the release is out all the same, and
  `pnpm release --into-main` merges it later. Main goes to origin with the next push.
- **No working tree is touched** to make the release: the commit is made from the tested commit's
  tree in an index of its own. A release can be made from any checkout, with anything uncommitted.
- **Never a commit the last release has already.** Only commits newer than the last release are
  considered, and `--at` refuses an older one. Otherwise, with nothing since passing every
  workflow, it would have released the last release's code again under a new number. Then it says
  what failed on origin's newest commit.
- **The next version is above the last tag**, as well as above the released commit's version. A
  commit tested before the last release's version reached main still has the version before it.

**Merges take turns** (`~/.claude/bin/merge-to-main`, the machine's, not the repository's). Main is
claimed for the branch from its first `merge-to-main` until it is merged. Others wait in line, first
come, first served, rather than each testing against a main that moves under it. So after exit 3, a
branch tests once and merges. A claim lapses after twenty minutes without a sign of life: a run of
`merge-to-main` or of `test-gate` in that worktree. It lapses at once if its branch is gone, merged,
or checked out nowhere. `merge-to-main --release` gives a claim up; `--status` shows who holds main
and who waits. The test gate puts the claim holder's runs first, so a branch holds main for its
tests alone, not for its wait in line. `merge-to-main` waits for its turn, so chats run it in the
background.

**Two changes that share no test are not tested again together.** When main has moved,
`merge-to-main` asks the repository (`git config claude.mergeIndependent`) whether what main brought
and what the branch changed reach any test in common. Here that is `scripts/merge-independent.mjs`.
It says no when:

- neither side deletes or renames a file, and they do not both change one file;
- neither changes what every test stands on (a `package.json` beyond its version, the lockfile, a
  tsconfig, the test and build configs, the browser specs' shared setup);
- the tests vitest relates to each side have none in common. Vitest's module graph is read on the
  merged tree; for a script, the tests that name it count, since they run it rather than import it;
- the specs `pnpm e2e-for` names for each side have none in common.

Then it merges without stopping. A test that reaches only one side saw that side tested where it was
made, and the other side's change is nowhere on its path. This is 0193's question asked of two
changes. Like 0193's, it is a choice for working, not a proof: what no test reaches (a type the two
now use differently, say) is left to Check, which runs lint, typecheck and every test on main. It
takes a few seconds, and far less once vitest has the graph.

## Not done

- ~~**Release branches are kept** on origin (`release/v<version>`), one for each release.~~ Since 2
  December 2026 (the owner: *"will the release/v0.19.2 branch ever get merged or deleted?"*, and, told
  it could go: *"yes"*): the tag keeps the commit, and the branch is only what the workflows are
  started from, so the Release workflow deletes it once it has published, and each `pnpm release`
  deletes any release or candidate branch (0237) on origin that origin's `main` has already.
