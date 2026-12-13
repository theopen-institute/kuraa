---
status: done
area: process
---
# 0193 · Tests for the change, the whole suite on CI

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0238](0238-tests-for-real-questions.md).
<!-- /made -->

**Status: built**, loosened by [0238](0238-tests-for-real-questions.md) (tests for real questions), and interpreted by [0231](0231-the-whole-suite-is-ci-s.md): before a merge too, the
tests the change reaches, the whole suite on CI alone. While working, the tests a change reaches;
before a merge, the unit and integration suites; every browser in every spec on CI alone. The unit tests in two projects, *unit*
and *integration*; `pnpm e2e-for` names the browser specs a change reaches.

The owner, running several chats at once on one computer whose tests together overloaded it: *"Good
tests are critical, but I wonder if they are being organized efficiently. Does a sidebar layout edit,
for example, need to test all the podman interfacing?"*, and, told the answers below, *"do 1-4"*.

## Where the time went

Vitest's record of its last run on 30 November 2026 (a loaded computer, so the ratios matter more
than the seconds): 180 files, 1,040 seconds between them. `packages/host` took 862 (83%), five of its
files 485 (`peers`, `sessions`, `servers-network`, `packages`, `runner`): hosts started, peers
connected over the network. Podman and R (`env-podman`, `render-podman`, `engine-r`) took about 31,
skipped unless Podman answers; 123 files took under a second. Every chat ran all of it after every
change, and the browser tests in three engines (about 150 spec runs, one at a time, each run building
the web client first) on top.

So a sidebar edit was not paying for Podman. It was paying for the host's network tests, and for the
browser specs that never go near the sidebar.

## What is decided

**While working, the tests the change reaches.** `pnpm exec vitest related <changed files> --run`
follows the imports from the changed files to the tests that load them. For the browser,
`pnpm e2e-for` (below) names the specs, run in one engine: `pnpm test:e2e <specs> --project web`; a
change to layout or style in WebKit too (`--project webkit`), which the desktop app on macOS draws
with (0127).

**Before a merge, the unit and integration suites** (`pnpm test`), and the browser specs the branch
reaches. **Every spec in every engine is CI's** (Browsers, 0122, on each pull request and each push to
`main`; Check runs `pnpm test`): a run of all of them on this computer is for a change whose reach no
one can tell, like one to the specs' shared setup.

**Two projects** (`vitest.config.ts`): *integration*, the files that start a host or a server or
open real network connections (`startHost(`, `createServer(`, `.listen(`, `node:net`, hyperdht's
testnet), and *unit*, the rest. A file is put in one by what it does, read when the config loads, so
a new test needs no list kept: 149 files are unit, 42 integration. Run one after the other on
1 December 2026, both suites took 169 seconds (`pnpm test`) and the unit project alone 21
(`pnpm test:unit`). `pnpm test:integration` is what a change to the host, the server or the peers
needs; `pnpm test` runs both, as before.

**`pnpm e2e-for [files…]`** (`scripts/e2e-for.mjs`): the browser specs a change reaches, by default
this branch's change since it left `main`. The specs find the app's parts by `data-testid` (some
2,000 times), so a changed file leads to the specs using the test ids it defines. Ids that more than
twelve specs use (the file list, the editor, the connection's status: what each spec waits on before
it begins) tell nothing and don't count. A file without other ids leads to the specs a short table
(`AREAS`) names for its package (the host, the formats, the run components: packages without ids of
their own), else to those its package's other files lead to; one that reaches most of the app that
way (a stylesheet, the client's shell) to three smoke specs (`app`, `navigation`, `panes`). A spec
leads to itself, the specs' shared setup to all of them. It prints the specs on one line and, apart,
why each was chosen.

## What it is not

Not a proof that the other specs pass: a change can reach what no test id shows, which is what CI's
full run is for. Not a smaller suite: nothing is removed or skipped, on CI or in `pnpm test`. And the
cost of the host's integration tests themselves (a host started for each test where one per file
would do; fixed waits where a wait for the condition would be shorter and steadier) is left for
later, as the time saved that way is less than what running the right tests saves.
