---
status: done
area: process
changes: [0295]
---
# 0337 · libgit2 in Check: the pinned build, and only where a push reaches its tests

Changes [0295](0295-ci-for-libgit2-before-its-pin.md) (Check builds es-git on every platform, on every push) and
interprets [0238](0238-tests-for-real-questions.md) (the whole suite is CI's) for Check's libgit2 jobs.

**Status: built.** The owner, after the 0.23.0 candidate's macOS libgit2 job failed: *"is there anything we can do to
streamline all these libgit2 checks? Are they going to be necessary every time, or will the workflow pin a build like
with other resources?"*, then, of what was proposed, *"start building 1-3"*.

## What was so

Check's five libgit2 jobs (Linux with the git program beside it, Linux with libgit2 alone, macOS, Windows x64, Windows
on Arm) each built es-git from its sources on every push, with Rust's build cached: 0.8 minutes on Linux, 1.2 on
macOS, 2.5 on Windows, far longer when the cache was cold (es-git.patch changed). A release carried something else:
the pinned build `sources.json` names (`carry.mjs`, 0281), fetched and checked by its hash. The Tauri workflow already
used the pin where it was the checkout's, and built only where not (0295).

The three platform jobs ran on every push to main, whatever it changed: three runners, two of them Windows and one
macOS, for a change to the page's styles or to a decision record.

## What is decided

1. **Check tries the pinned build where it is this checkout's.** Each libgit2 job asks `pinned.mjs` (as tauri.yml
   does); where the pin is this checkout's es-git and patch and has this platform, `use-pin.mjs` fetches it
   (`carry.mjs`'s checked download) and puts it where a build of the checkout's goes: `native/es-git.<platform>.node`
   for Node, and the same bytes as `prebuilds/<platform>/kuraa__git-native.node` for Bare. Where not (before a pin,
   or with es-git.patch changed since), es-git is built as before, cached as before. The tests then try the bytes a
   release carries, not a build of CI's.
2. **The macOS and Windows jobs run only where a push reaches their tests.** A `changes` job asks
   `scripts/reaches-tests.mjs` whether what changed since the push's previous commit (a pull request's base) reaches
   the platform jobs' tests (`PLATFORM_TESTS`, and the Bare test on macOS), by the rules merge-independent.mjs uses
   for merge-to-main (0228): vitest's module graph; a script a test names; and *yes* wherever it cannot be told (no
   previous commit, a file deleted or moved, what every test stands on, `check.yml` itself, libgit2's build files).
   On a release candidate (`candidate/**`) they always run: a release is tried in full.
3. **The two Linux jobs, with the whole suite, stay on every push.** libgit2 is the app's git (0288) and libgit2 alone
   is a phone's (0260): those two are the configurations people run, and Check's own job (the git program alone) is a
   server's without libgit2. They also found this release's real failures, where the platform jobs found a runner's.

## What it costs

- A `changes` job on Linux (an install and vitest's module graph, about a minute) before the platform jobs, which now
  start a minute later; they were never what Check waits for (the Linux jobs take about ten minutes, they five).
- A change that reaches the platform jobs' tests only through something no module graph shows (a file read at run
  time, an addon's bytes) is tried there only on a release candidate, or where its file is one of those always taken.
- When es-git.patch changes, nothing in Check builds es-git on macOS and Windows unless a push reaches their tests;
  "Dependency: libgit2" (0295) builds every platform before a pin, as it did.

## Tried

- `use-pin.mjs` on a Mac (darwin-arm64): `es-git-326e273-kuraa.2` fetched and checked; the platform job's tests and
  the Bare test (59 tests) passed against it, Bare loading the pinned bytes as the package's addon.
- `reaches-tests.mjs`: *no* for main's last merge (scripts/theme-scale.mjs alone); *yes* for 0327's reconnect (the
  host's peers, reaching the Bare test); *yes* with no previous commit.
- Not tried: the workflow on GitHub. It runs at the first push to main after this merge.
