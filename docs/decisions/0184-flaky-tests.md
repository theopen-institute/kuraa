# 0184 · Tests that fail once and pass the next time

**Status: built.** On CI a browser test that fails is run once more and, passing, reported flaky;
`pnpm flaky` lists them across runs; and an image's package lists are fetched whole or tried again.

The owner: *"a lot of my tests seem to be failing once but then succeeding on a second try. Why is
that happening? Is there anything to do about it? How should I interpret it?"*, and, told the three
answers below, *"Do all of that."*

## What was failing

The Browsers workflow (0122) on the commits of 29 and 30 November 2026: four of the last six that ran
it were run again by hand, some twice, before they passed; Check's unit tests almost never needed it.
Nothing retried a test then: each re-run was a person's. What failed was of three kinds:

- **The world outside**: the R image's `apt-get update` reached neither Ubuntu's archive nor its
  security mirror from the runner, and ended well anyway (below), so every test that renders or runs
  code failed in two engines at once.
- **Races**, one engine on one commit, passing on the next: the same few tests again and again.
- **Changes that broke a test**, failing in all three engines on each commit until put right: a run
  again does nothing for those, and is not what this is about.

A test passed on a second try has not passed: it fails some of the time. Either it looks before what
it waits for is there, or the app has a race a person can meet as well. The commit before this one
(c0c7dc2) found the latter in half the tests it put right (the file tree given the focus while its
list was still coming).

## What is decided

**On CI, a test that fails is run once more** (`retries: process.env.CI ? 1 : 0`, `playwright.config.ts`).
Playwright reports one that passes then as *flaky*, apart from passed and failed; with the `github`
reporter (on CI only), each failed attempt is an error annotation on the run, at the line that
failed, shown on a pull request's diff and in the run's summary, the job passing. Its trace is kept
(the workflow uploads `test-results/` whenever the job was not cancelled, not only when it failed).
On this computer a test is never run twice: one that fails here is looked at here. A run by hand on
GitHub is still for what is not a test (a runner lost, a download stopped).

**`pnpm flaky`** (`scripts/flaky.mjs`, through `gh`) lists each test that failed or was flaky in the
Browsers workflow's last runs (30, or as many as given), with how often, in which engines and on
which commits, most often first. A test failing in all three engines on one commit is a change that
broke it more likely than a flaky one; one failing in one engine, now and then, is a race to find.

**An image's package lists are fetched whole, or tried again** (`APT_UPDATE`, `@kuraa/run-kit`):
`apt-get update` takes a mirror it cannot reach as a warning ("Some index files failed to download.
They have been ignored, or old ones used instead") and ends well, and the install after it then
works from lists some new and some as old as the base image: on 30 November it failed with *curl :
Depends: libcurl4t64 (= 8.5.0-2ubuntu10) but 8.5.0-2ubuntu10.16 is to be installed … held broken
packages*, with nothing about the network. Now `apt-get -o APT::Update::Error-Mode=any update` (a
fetch that fails is an error) is tried up to three times, 15 and then 30 seconds apart, saying so,
and after the third goes on with what it has, as before. The R image (`recipe.ts`), pak's build from
its source (`pak.ts`) and TinyTeX's installer image do so. A person whose network drops for a moment
as their R environment is first built is helped as CI is. The recipe changed, so each computer
builds its R image once more. Keeping the built image between CI runs was weighed and not done: it
is about 3 GB, and built in about 40 seconds when the mirrors answer.

## Not done

- The browser tests still do not hold up a release (0122).
