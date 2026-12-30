---
status: done
area: process
changes: [0051, 0136, 1031]
---
# 1107 · The app built and signed while CI runs, published once it passes

> Builds what [1031](1031-a-release-sooner.md) had left undecided, and changes when the app is built
> ([0051](0051-the-app-updates-itself.md)): not only once CI has passed.

**Status: decided by the owner (2026-12-30): *"Yes"*. Built, not yet run on GitHub.**

## What took the time

0.39.4's release took 20 minutes from its commit's passing to its publishing, and 19 of them were the desktop app's five
builds; all else (the server, the kits, Kuraa Notes) was done in 5. They began only once CI had passed, on runners that
had stood idle for them, though what they build is known as soon as the candidate is pushed.

## What is decided

1. **As Check starts on a candidate, its app is built and signed**, for all five targets, by a workflow of its own
   (*Release: builds ahead*, `release-ahead.yml`). It publishes nothing: each build is left as an artifact of the run.
   *Built.*
2. **What is built is the files the release will be made of**: the candidate's tip with the app's version and the kits'
   set. One function says which files those are (`dev/scripts/release-tree.mjs`), for `pnpm release`, which commits them,
   and for the builds. The candidate itself needs no version from its start, as 1031 thought: a release is made as
   before. *Built.*
3. **A release takes the builds that are of its own files**, told by git's name for them (their tree), waiting for one
   still being built. A fix pushed to the candidate makes other files, so what was built before it is never taken; its
   push stops those builds and starts others. *Built.*
4. **What is missing is built then, as before**: where nothing was built ahead, one failed, or a release is made of a
   commit of main with no candidate. The same workflow builds both (`release-build.yml`). So the builds ahead can save
   time and never hold a release back. *Built.*
5. **Signed only for a commit an admin pushed.** It signs what has not passed its tests, and until now signing began
   with a `v*` tag, which only an admin may make. *Built.*

## What to know

- A release should take some 7 minutes after CI instead of 20 or more. CI may take a little longer: GitHub runs few Macs
  at a time for a repository, and two more jobs ask for one while it runs.
- A candidate fixed three times is built three times, though each push stops the builds of the one before.
- GitHub runs this workflow as its `main` has it, and a candidate is pushed a moment before `main` (1031). So a change
  to it, and its own first run, come with the release after the one that carries it.

## Tested

`apps/tauri/test/release.test.ts`: the patch the builds are given makes the files the release is made of, the kits'
versions among them. The workflows by actionlint alone; their first run is a release's.

## Later

- CI's Tauri workflow builds the same five apps unsigned, to rehearse the release. On a candidate the builds ahead do as
  much, started once too: once they have run for a release or two, the rehearsal could go there.
