# 0341 · A release commit: Check tries what its version reaches, not the whole suite again

Changes [0272](0272-every-release-from-its-candidate.md) (Check runs on the release commit, and starts the Release
workflow) and interprets [0238](0238-tests-for-real-questions.md) (tests for real questions) for that commit.

**Status: built.** The owner, after 0.23.0's release commit ran Check's whole suite again: *"If everything just passed on
the candidate branch, why is it necessary to have the Release v0.23.0 commit also perform tests?"*, then, of making
Check do what the other workflows do there, *"Okay, do that"*. As it was being built, Check's libgit2 job failed on that
release commit (a session's idle stop in `components.test.ts`, timed in milliseconds), and the release waited on a
rerun: *"case in point"*.

## What was so

`pnpm release <version>` puts its release commit on a candidate's tip that passed every workflow, and changes one line:
`apps/tauri/package.json`'s version (`scripts/version-only.mjs` tells such a commit). Tauri, Browsers and iOS skip it.
Check ran everything again, its five jobs about ten minutes, because the Release workflow starts when Check passes
(`workflow_run`), and because a test could read the version. Only one does: `apps/tauri/test/updater-manifest.test.ts`,
which runs `updater-manifest.mjs` and expects the version in latest.json. The release and code-update tests make copies
at versions of their own; the scripts that read it otherwise (stage, package-mac, build-server, the iOS build) no test
runs.

So a release waited ten minutes on the tests of a commit that had passed them, and on their flakes a second time.

## What is decided

1. **Check's first job asks whether the push is a release commit** (`release-commit`: a push to `candidate/**` that
   `version-only.mjs` calls one), as Tauri, Browsers and iOS ask it.
2. **On one, Check runs lint, typecheck and `updater-manifest.test.ts`**, and skips the whole suite, both libgit2 jobs
   on Linux, and the `changes` job (so the macOS and Windows jobs, 0337). It passes, and the Release workflow starts as
   before.
3. **Anything else is tried as before**: every other commit of a candidate in full, main's pushes and pull requests as
   0337 has them.
4. **The flakes that held 0.23.0 are fixed with it**: `components.test.ts`'s sessions wait for what they test (a session
   opened, a run finished, an idle session stopped and said so) up to five seconds, not 20 or 150 milliseconds; and
   `peers.test.ts`'s removed computer is looked for among Bo's remotes and their addresses in one read (`git remote
   -v`), not listed and then asked one by one, when the remote it waits to see go could go in between. A
   release is where flakes show, a second run of the same tests on a busy runner; the owner: *"As a general rule, always
   do what you can during releases to improve flaky tests."*

## What it costs

- Every Check run waits for the `release-commit` job (a checkout of two commits, some seconds) before its jobs start.
- A test that comes to read the app's version must be named in `check.yml`'s release-commit step, or it runs there only
  on the candidate's tip before it. A version that breaks something no test reads is found as before: by the release's
  own build.

## Tried

- `actionlint` on the workflow. `components.test.ts` five times over on a Mac; the peers test once. Not tried: the workflow on GitHub. It runs at the next release after main is pushed.
