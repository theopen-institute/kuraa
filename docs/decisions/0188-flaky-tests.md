---
status: done
area: process
---
# 0188 · Tests that fail once and pass the next time

**Status: built.** On CI a browser test that fails is run once more and, passing, reported flaky;
`pnpm flaky` lists them across runs; an image's package lists are fetched whole or tried again; and
the tests that failed most often are put right, nearly all of them in the app.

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

## The tests that failed most often, put right

Each was found by holding back, in the test, what came late on CI, which made it fail every time,
and kept so in the test as proof. All but one were the app's races, which a person can meet too:

- **Import… missing from a menu opened as the page opens** (`import.spec.ts`, 4 times): a file's,
  a folder's or ＋'s menu made its items once, as it opened, before the host had said which
  components are on; now they are made again while it is open (`FileActions.vue`). The test's
  right-click tried again until Import… was there (a449bfc); it no longer does.
- **A box checked in a set, unchecked again** (`sets.spec.ts`, 2): a list asked for before the
  click, or read by the host before it had the change, put the old value back; values the host has
  not yet said it wrote are laid over every list that answers (`SetView.vue`). A card's status,
  synopsis, label and target had the same (`CorkboardView.vue`). The corkboard's own failures (3)
  were before 4090f22, which put right the order a late list undid.
- **Enter in the folder picker went nowhere while home's folders were coming** (`preferences.spec.ts`):
  Go was disabled while a listing was on its way, and a form drops Enter then.
- **A new document's tab, kept or closed by a reload, by which came first** (`newfile.spec.ts`;
  0122 had blamed the title's focus): the tab followed its file's new name only once the host
  answered the rename; the panes kept in the browser now have it as made while it is asked
  (`App.vue`, `renaming`). The test, written before tabs (0178), expected a blank page after the
  reload; it now expects the document open again.
- **Open after an import waited on Podman** (seen here, never on CI): the workspace's description
  checked Podman again each ten seconds, taking seconds on a Mac, and the page waited for it; now one
  check is shared, and the description gives the last while the next is made (`runner.ts`).

One was the test's:

- **The offline banner's Try again** (`polish.spec.ts`, 2): the app tries again by itself, and an
  attempt made as the test let the connection back came before its click, the banner going with the
  button in it. The test holds the page's timers (`page.clock`) until the click has reconnected.
  The "Unknown or stale room" printed in every run, with a stack, was a client back after the host
  let go of its room, refused as it should be: refused as before, with no message to print.
And one found on the way, failing on main too when some specs ran before it: `panes.spec.ts`'s drag
took a file's row where it was, below the sidebar's fold once the shared workspace held what earlier
tests left; the drag now scrolls both ends into sight first, as a person would.

Others had been put right since they failed: a Text view's editor read-only until the host said who
may change it (`onetext.spec.ts`, e1561cb), and, in c0c7dc2, the strip's focus, a tab's scroll and a
rename under typing.

## Not done

- The browser tests still do not hold up a release (0122). *Done in [0228](0228-against-a-main-that-moves.md).*
- `devices.spec.ts`'s member leaving failed once in WebKit (the workspace menu without its Settings),
  through a path to Settings the tests no longer take; not seen since, no cause found. *Dropped: the tests no longer take that path to Settings, and it has not been seen since.*
- Returning to a room the host let go of shows, for a moment, the banner for an access code refused,
  as the client moves to the file's new room: the refusal is the same answer as a code refused. *Done
  (2026-12-20, rooms.ts): a room's refusal is said as connecting until the host is asked for the file's room; moved, it
  is followed without the banner; still the same room, or the code refused by the host too, it is said as before.*
- On a loaded computer the host can take seconds to answer (an order, a set's change), longer than a
  test's five-second wait; seen here with several runs at once, not yet on CI.
  *Answered by practice: tests wait on what they test, with KURAA_TEST_SLOW, and the test gate runs two at a time ([0341](0341-a-release-commit-checked-for-its-version.md)).*
