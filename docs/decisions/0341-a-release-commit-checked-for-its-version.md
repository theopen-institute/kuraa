---
status: done
area: process
changes: [0272]
---
# 0341 · A release commit checked for its version; flaky tests said, and fixed by the release

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0967](0967-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md).
<!-- /made -->

Changes [0272](0272-every-release-from-its-candidate.md) (Check runs on the release commit, and starts the Release
workflow) and interprets [0238](0238-tests-for-real-questions.md) (tests for real questions) for that commit.

**Status: built.** The owner, after 0.23.0's release commit ran Check's whole suite again: *"If everything just passed on
the candidate branch, why is it necessary to have the Release v0.23.0 commit also perform tests?"*, then, of making
Check do what the other workflows do there, *"Okay, do that"*. As it was being built, Check's libgit2 job failed on that
release commit (a session's idle stop in `components.test.ts`, timed in milliseconds), and the release waited on a
rerun: *"case in point"*. Then, as another flake failed the rerun: *"In cases like this, is it possible to just retry
the check that failed rather than the whole suite, or to ask the suites to run failed checks a few times before
declaring them failed?"*; of retries said rather than hidden, and the flakes fixed: *"yes, add all this. I'm getting
really annoyed with flaky tests. Retrying doesn't feel like a great solution, but for some of the timing sensitive things
I don't know how else to improve it"*; and *"After each full CI run, the release agent should try to improve the
accuracy of tests that needed to repeat, even if they ultimately passed."*

## What was so

`pnpm release <version>` puts its release commit on a candidate's tip that passed every workflow, and changes one line:
`apps/tauri/package.json`'s version (`scripts/version-only.mjs` tells such a commit). Tauri, Browsers and iOS skip it.
Check ran everything again, its five jobs about ten minutes, because the Release workflow starts when Check passes
(`workflow_run`), and because a test could read the version. Only one does: `apps/tauri/test/updater-manifest.test.ts`,
which runs `updater-manifest.mjs` and expects the version in latest.json. The release and code-update tests make copies
at versions of their own; the scripts that read it otherwise (stage, package-mac, build-server, the iOS build) no test
runs.

So a release waited ten minutes on the tests of a commit that had passed them, and on their flakes a second time.

A failed test failed its job: GitHub reruns a job, not a test, and the Linux jobs run the whole suite (some 2,700
tests, ten minutes). Browsers tried a failed test once more (Playwright, 0188) and counted one that passed then as
flaky, which no one read. In the week to 0.23.0, Check's reruns cleared nine tests that had failed once (peers,
sessions, render, servers, search in PDFs, the repository through libgit2), and in Browsers a few tests failed first in
run after run.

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
   do what you can during releases to improve flaky tests."* So too two of Browsers' that failed first and passed
   on the retry: `features.spec.ts`'s (?) is pointed at until its text shows (pointing scrolls it into view, and a scroll
   after the pointer closes it); `header.spec.ts` presses its keys once the editor has the click's caret (the browser's
   selection change after the click: keys sent sooner went to where the caret had been, the title, whose Enter goes to
   the text's start).
5. **On CI, vitest tries a failed test twice more** (`retry: 2` in `vitest.config.ts`, as Playwright's one retry).
   Each that passes so is said, not hidden: a "Flaky test" warning on the run (`scripts/flaky-tests.mjs`) and a line
   of the job's summary ("Flaky Tests", vitest's own GitHub reporter). Here, a failure is a failure: no retry.
6. **The chat making a release fixes the flaky tests it meets** (CLAUDE.md): after each full CI run, those that needed
   a retry or a rerun, even though they passed, made to wait on what they test rather than on time. The retry keeps a
   release going; it is not the fix.
7. **A document opens once, with its features** (`Editor.vue`'s `featuresKnown`): it waits up to three seconds for the
   host to say which are on. Opened before, as the page started, it was opened again as they came (`reopen`), and
   what the person did meanwhile was put back where they had been.

## What it costs

- Every Check run waits for the `release-commit` job (a checkout of two commits, some seconds) before its jobs start.
- A retry hides a rare real failure, unless someone reads the warnings: that is the release chat's (6). A test that
  fails on every try fails as before.
- A document shown right after the page starts waits for the host's list of features (a request, a moment) before it
  opens.
- A test that comes to read the app's version must be named in `check.yml`'s release-commit step, or it runs there only
  on the candidate's tip before it. A version that breaks something no test reads is found as before: by the release's
  own build.

## Tried

- `actionlint` on the workflow. `components.test.ts` five times over on a Mac; the peers test once.
- The reporter, on a test made to fail once and then pass, with `CI` set: the warning, and vitest's summary listing it.
- `header.spec.ts`'s test four times each in Chromium, WebKit and Firefox (it had failed nearly every time here);
  `features.spec.ts`'s five times in Chromium and WebKit.
- Not tried: the workflow on GitHub. It runs at the next release after main is pushed.
