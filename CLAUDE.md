# Working in this repository

## Each new feature in a worktree of its own

Several Claude Code chats may work here at once, and the main checkout (this folder) is the
user's: they switch branches and run `pnpm dev` in it while chats work. So:

- **Start each new feature, or any change of more than a few edits, in a new git worktree**
  (EnterWorktree, under `.claude/worktrees/`), before editing anything. Not for a question, a
  look around, or a small fix the user asks for here. If the user says to work in the main
  checkout, do.
- **In the worktree, `pnpm install` first** (seconds: pnpm links from its store). It has its own
  `.dev-workspaces/`, so its `pnpm dev` has workspaces of its own.
- **Never take port 5173**, the user's `pnpm dev`: run `pnpm dev --port 5174` (or another free
  port).
- **Browser tests**: `TMPDIR=/private/tmp/<short> pnpm test:e2e` (the TMPDIR must be short, as tsx makes a
  socket in it). Each worktree has ports of its own, from its path (`dev/tests/e2e/env.ts`; the main checkout keeps
  4400): leave `KURAA_E2E_PORT` unset.
- **Commit on the worktree's branch**; merge into `main` only when the user asks (below). At the end
  of the task, say whether the worktree is kept, where, and on which branch.

## Merging into main: from the worktree, by merge-to-main

Several chats may merge at once, so `main` moves only through `~/.claude/bin/merge-to-main`, run in
the branch's worktree (a hook refuses `git merge` in the main checkout on `main`). Its conflicts are
resolved in the worktree, and the main checkout, the user's, only ever moves forward to a commit
that is merged. Merges take turns ([0228](docs/decisions/0228-against-a-main-that-moves.md)):
the first run claims `main` for the branch until it is merged, and other branches wait in line. Once
the user has asked for the merge:

1. `~/.claude/bin/merge-to-main -m "Merge <branch>: what it brings"` in the worktree, **with
   `run_in_background: true`**: it may wait its turn ("waiting for main" lines say for whom). It merges
   `main` into the branch there, then makes the merge commit and fast-forwards `main` to it.
2. **Exit 2: a conflict.** Resolve it in the worktree, run the cheap checks (below), commit, and run
   it again (a test first only if the resolution leaves a real question). `main` stays claimed for the branch meanwhile.
3. **Exit 3: `main` had commits the branch lacked** that reach tests the branch's change reaches too
   (`dev/scripts/merge-independent.mjs` says which); now merged into it there, and listed. Look at what
   they changed: if it and the branch's change raise a real question together (they change the same
   behaviour), run the tests that answer it, through the test gate; otherwise run it again straight
   away. `main` stays claimed for the branch, so it will not have moved again. If the two reach no
   test in common, it merges without stopping.
4. **Exit 4: the decision records.** When main took a record's number meanwhile, merge-to-main renumbers the
   branch's itself and goes on ([0703](docs/decisions/0703-the-decisions-index-made-from-the-records.md)); it stops
   only for lines the branch added that still say the old number and are not plainly about the record (listed): change
   those that are, commit everything, run it again. It stops too for a record whose header is wrong: mend it, commit,
   run it again.
5. **Exit 5: the main checkout has uncommitted changes or a merge of its own.** Leave them: ask the user.
6. **Exit 6: waited an hour for its turn.** `merge-to-main --status` shows who holds `main`; run it
   again.
7. Merged: remove the worktree and its branch (`git worktree remove`, `git branch -d`). A merge given
   up: `merge-to-main --release`, so others need not wait for the claim to lapse (20 minutes without
   a run of it or of the test gate in the worktree).

## Checks, tests and CI: what runs where

Three kinds, told apart by what they cost ([0238](docs/decisions/0238-tests-for-real-questions.md),
which loosens [0193](docs/decisions/0193-tests-for-the-change.md) and
[0231](docs/decisions/0231-the-whole-suite-is-ci-s.md)):

- **Cheap checks, always, before a merge** (and after resolving a conflict): `pnpm typecheck` and
  `pnpm lint`, about 10 and 17 seconds on the whole repository (lint checks the made files too: sizes from the
  page's scale, the shared lists, the authors' JSON Schemas, the manifests' "may";
  [0470](docs/decisions/0470-ci-between-releases-and-one-way-to-release.md); and the browser specs' test ids, classes
  and wording, as the app has them, [0472](docs/decisions/0472-stale-specs-checked-by-lint.md)); while working, `pnpm exec eslint
  <changed files>` takes under a second. Not through the test gate, as they are not tests, but
  through the machine's check gate, one at a time (`~/.claude/bin/check-gate pnpm typecheck`, in
  the foreground: it waits at most 100 s for its turn), as a whole-repo typecheck takes ~2.5 GB and
  three at once pushed the Mac into swap; `eslint <changed files>` needs no gate. A branch merges
  only once both pass. And `pnpm compat`, the compatibility check of every published contract
  ([0434](docs/decisions/0434-feature-kit-split-by-part-old-majors-served.md),
  [0808](docs/decisions/0808-every-published-contract-held-to-the-last-release.md)): after changing the
  declarations or points of a kit, the type of lines (`text-type`), the editor's `/contract`, `feature-ui` or a
  component's `/contract`, run `pnpm compat --write` and commit `contracts/compat/declarations/` (a conflict there is
  resolved by running it again), or CI's Check fails.
- **Tests, only for a real question**, through the machine's test gate (`~/.claude/CLAUDE.md`):
  - **Run a test when there is something it would answer** that reading the change can't: a
    behaviour changed and you are not sure of it, a bug fixed (the test that shows it fixed), a test
    written or changed, a refactor whose moved parts could have lost a case. Then only the tests that
    answer it: `pnpm exec vitest related <changed files> --run`, `pnpm test:integration` (slow) for a
    question in the host, the server or the peers, and the specs `pnpm e2e-for` names, in one engine
    (`pnpm test:e2e <specs> --project web`; WebKit too for a question of layout or style, as the
    desktop app on macOS is WebKit).
  - **No test for what no test reaches or can doubt**: docs, comments and wording, decision records,
    build, release and CI scripts no test imports, a change already tried by hand, a mechanical
    rename the typechecker covers.
  - **No test run before a merge as a matter of course**, nor on merge-to-main's exit 2 or 3 unless
    a real question is left; not `pnpm test`, nor the branch's whole reach again.
- **The whole suite is CI's, and it is obligatory there**: the `CI:` workflows (Check, Tauri, Browsers) run every test
  on each push to `main` (and to a candidate, and each pull request), and `pnpm release` releases only a commit on
  which all three passed. Nothing pushes `main` after a merge: the user pushes it when they want CI between releases
  ([0478](docs/decisions/0478-ci-on-main-pushed-by-the-owner.md)), and a release pushes it as it starts. The chat
  does nothing for it, and watches nothing. A change whose reach can't be told (the lockfile, a `package.json`'s
  dependencies, a tsconfig, the test configs, the specs' shared setup) is left to it too, unless
  there is a question to ask sooner.
- **CI and GitHub are the release's business, not a feature's.** A chat working on a feature does
  not push, watch Actions or wait on red checks: it works, merges into local `main` and goes on, even
  while `main` is red on GitHub. `main` reaches GitHub when the user pushes it, and when a release starts:
  `pnpm release --candidate` pushes it first and makes the candidate there ([0416](docs/decisions/0416-a-release-starts-by-pushing-main.md)); once a release is published, GitHub's
  `main` is brought to its commit ([0476](docs/decisions/0476-a-release-ends-on-main.md)). A failure there is fixed by the chat making a release (`pnpm
  release` refuses a commit that failed) or by one the user asks to look at CI, on a branch of its
  own, merged like any other (`node dev/scripts/ci-main.mjs` says how `main` stands there, and since which merges each
  workflow fails there). A release
  goes out from its candidate branch, tested there and fixed there without what `main` has had since:
  `pnpm release --candidate <version>` ([0237](docs/decisions/0237-a-candidate-fixed-out-of-line.md),
  [0272](docs/decisions/0272-every-release-from-its-candidate.md)). With its notes written, `pnpm release <version>`
  releases it on green: at once where CI passed, else GitHub releases it once CI passes on it, nothing here needing to
  be awake ([0452](docs/decisions/0452-a-release-made-on-green.md), 0470); `pnpm release <version>` here then brings the candidate to
  the release for merge-to-main.
- **The chat making a release fixes the flaky tests it meets** ([0341](docs/decisions/0341-a-release-commit-checked-for-its-version.md)).
  On CI a failed test is tried again (vitest twice, Playwright once), and one that passes then is
  *flaky*: listed in Check's job summary ("Flaky Tests") and Browsers' (Playwright's flaky count),
  and as warnings on the run. After each full CI run (the candidate's, and main's), look at those
  lists, and at any test that failed outright and passed on a rerun, and make each test wait on
  what it tests, not on time: a condition polled (`vi.waitFor`, `expect.poll`, `until`), one read
  where two could race, a limit long enough for a busy runner (`KURAA_TEST_SLOW`). Rerun to keep the
  release going; fix the test too, on the candidate or a branch of its own, even though it passed.

## Where things are said

Each change that departs from or interprets the design is a decision record in
[docs/decisions/](docs/decisions/), with a header (status, area, the records it changes or replaces) that its README,
the index, is made from: how to write one is at the README's top, and `node dev/scripts/decisions.mjs --write` makes the
index again ([0703](docs/decisions/0703-the-decisions-index-made-from-the-records.md)). A record holds the decision and
its steps, each marked built in a word as it is; the building itself is the commits'. What it leaves open goes under
`## Not decided` and `## Later`, gathered in [open.md](docs/decisions/open.md); a record that settles or builds such an
item marks it there (*Settled by …*, *Done in …*, *Known limit*: [0704](docs/decisions/0704-what-the-records-leave-open.md)). How the app is used, run and built (its
features, settings, options, servers, development and releases) is in the wiki's pages,
[docs/wiki/](docs/wiki/Home.md): a change that alters what they say updates the page it belongs on.
Code kept only to carry older devices or older data across a change (an old form read, a key made again, a
statement asked for once) is marked where it begins, `// TRANSITION(<record>, until <major>.<minor>): what it does`,
by default two minor versions after the one it comes in, so it can be dropped then
([0754](docs/decisions/0754-transitions-marked-to-go.md)); `node dev/scripts/transitions.mjs --due` lists those that may go.
What changes a device's state to how a new version has it (files, keys, records, statements) is a *carry*: a file of its
own in `core/host/src/carries/`, listed in its `index.ts`, saying its record, version, scope (device, workspace,
settings, holder), whether it is `needed()` from the state alone, and an idempotent `carry()`; its test sets up the old
state and carries twice.
The README at the top is a short introduction for writers, not coders, with screenshots: leave details and technical terms (git, Markdown, servers) out
of it. `node dev/scripts/publish-wiki.mjs` copies the pages to the GitHub wiki (the release's business).
