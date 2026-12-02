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
- **Browser tests on a port of their own**: `KURAA_E2E_PORT=<free port> TMPDIR=/private/tmp/<short>
  pnpm test:e2e` (the default 4400 may be another checkout's; the TMPDIR must be short, as tsx makes
  a socket in it).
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
2. **Exit 2: a conflict.** Resolve it in the worktree, commit, and run it again (a test first only
   if the resolution leaves a real question). `main` stays claimed for the branch meanwhile.
3. **Exit 3: `main` had commits the branch lacked** that reach tests the branch's change reaches too
   (`scripts/merge-independent.mjs` says which); now merged into it there, and listed. Look at what
   they changed: if it and the branch's change raise a real question together (they change the same
   behaviour), run the tests that answer it, through the test gate; otherwise run it again straight
   away. `main` stays claimed for the branch, so it will not have moved again. If the two reach no
   test in common, it merges without stopping.
4. **Exit 4: two decision records with one number.** Renumber the branch's (its file, its row in the
   README, its mentions), commit, run it again.
5. **Exit 5: the main checkout has uncommitted changes or a merge of its own.** Leave them: ask the user.
6. **Exit 6: waited an hour for its turn.** `merge-to-main --status` shows who holds `main`; run it
   again.
7. Merged: remove the worktree and its branch (`git worktree remove`, `git branch -d`). A merge given
   up: `merge-to-main --release`, so others need not wait for the claim to lapse (20 minute## Tests for real questions; the whole suite is CI's

CI runs every test on each push to `main`, and nothing is released that failed there, so tests here
are for questions, not routine ([0238](docs/decisions/0238-tests-for-real-questions.md), which
loosens [0193](docs/decisions/0193-tests-for-the-change.md) and
[0231](docs/decisions/0231-the-whole-suite-is-ci-s.md)). Each run goes through the machine's test gate
where it has one (`~/.claude/CLAUDE.md`):

- **Run a test when there is something it would answer** that reading the change can't: a behaviour
  changed and you are not sure of it, a bug fixed (the test that shows it fixed), a test written or
  changed, a refactor whose moved parts could have lost a case. Then only the tests that answer it:
  `pnpm exec vitest related <changed files> --run`, `pnpm test:integration` (slow) for a question in
  the host, the server or the peers, and the specs `pnpm e2e-for` names, in one engine (`pnpm test:e2e
  <specs> --project web`; WebKit too for a question of layout or style, as the desktop app on macOS
  is WebKit).
- **No test for what no test reaches or can doubt**: docs, comments and wording, decision records,
  build, release and CI scripts no test imports, a change already tried by hand, a mechanical
  rename the typechecker covers.
- **No run before a merge as a matter of course.** The branch merges when its questions are
  answered; not `pnpm test`, nor the branch's whole reach again.
- **The whole suite is CI's, and it is obligatory there**: Check, Tauri and Browsers run every test
  on each push to `main` (and each pull request), and `pnpm release` releases only a commit on which
  all three passed. A change whose reach can't be told (the lockfile, a `package.json`'s
  dependencies, a tsconfig, the test configs, the specs' shared setup) is left to it too, unless
  there is a question to ask sooner.
dencies, a tsconfig, the test configs, the specs' shared setup.
- **A failure on CI is fixed first, once known** (the user says so, Actions on GitHub shows it, or
  `pnpm release` refuses for it): before more is merged. Worktrees start from local `main`, and
  every branch merges it in, so an unfixed break reaches every chat. `gh run list --branch main`
  shows how the last pushes went. A release candidate that failed is fixed on a branch of its own,
  without what `main` has had since: `pnpm release --fix <version> --at <commit>`
  ([0237](docs/decisions/0237-a-candidate-fixed-out-of-line.md)).

## Where things are said

Each change that departs from or interprets the design is a decision record in
[docs/decisions/](docs/decisions/), listed in its README; the README at the top explains running
the app and its options.
