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
that is merged and tested. Merges take turns ([0228](docs/decisions/0228-against-a-main-that-moves.md)):
the first run claims `main` for the branch until it is merged, and other branches wait in line. Once
the user has asked for the merge:

1. `~/.claude/bin/merge-to-main -m "Merge <branch>: what it brings"` in the worktree, **with
   `run_in_background: true`**: it may wait its turn ("waiting for main" lines say for whom). It merges
   `main` into the branch there, then makes the merge commit and fast-forwards `main` to it.
2. **Exit 2: a conflict.** Resolve it in the worktree, commit, run the tests the change reaches, and
   run it again. `main` stays claimed for the branch meanwhile.
3. **Exit 3: `main` had commits the branch lacked** that reach tests the branch's change reaches too
   (`scripts/merge-independent.mjs` says which); now merged into it there, and listed. Run the tests
   those changes reach together with the branch's (`vitest related`, `pnpm e2e-for` on the files
   listed and the branch's), through the test gate, then run it again. `main` stays claimed for the
   branch, so it will not have moved again. If the two reach no test in common, it merges without
   stopping.
4. **Exit 4: two decision records with one number.** Renumber the branch's (its file, its row in the
   README, its mentions), commit, run it again.
5. **Exit 5: the main checkout has uncommitted changes or a merge of its own.** Leave them: ask the user.
6. **Exit 6: waited an hour for its turn.** `merge-to-main --status` shows who holds `main`; run it
   again.
7. Merged: remove the worktree and its branch (`git worktree remove`, `git branch -d`). A merge given
   up: `merge-to-main --release`, so others need not wait for the claim to lapse (20 minutes without
   a run of it or of the test gate in the worktree).

## Tests for the change; the whole suite is CI's

Most of the suite's time is the host's network tests and the browser specs, and few changes reach
either. So ([0193](docs/decisions/0193-tests-for-the-change.md)), each run through the machine's
test gate where it has one (`~/.claude/CLAUDE.md`):

- **While working, the unit tests the change reaches**: `pnpm exec vitest related <changed files>
  --run`. `pnpm test:unit` (about 20 seconds) for a wider look; `pnpm test:integration` (hosts, servers, real
  network connections: slow) when the change is in the host, the server or the peers.
- **The browser specs the change reaches, in one engine**: `pnpm e2e-for` names them (from this
  branch's change, or the files given) and says why; then `pnpm test:e2e <those specs> --project web`.
  A change to layout or style: `--project webkit` too, as the desktop app on macOS is WebKit. If it
  names nothing, no browser test is needed.
- **Before a merge, the same, for the whole branch**: `vitest related` on every file the branch
  changed (`git diff --name-only main...`), `pnpm test:integration` too if it changed the host, the
  server or the peers, and the specs `pnpm e2e-for` names for the branch. Not `pnpm test`, nor every
  spec in every engine ([0231](docs/decisions/0231-the-whole-suite-is-ci-s.md)).
- **The whole suite is CI's, and it is obligatory there**: Check, Tauri and Browsers run every test
  on each push to `main` (and each pull request), and `pnpm release` releases only a commit on which
  all three passed. Run `pnpm test` here only for a change whose reach can't be told: the lockfile, a
  `package.json`'s dependencies, a tsconfig, the test configs, the specs' shared setup.
- **A failure on CI is fixed first, once known** (the user says so, Actions on GitHub shows it, or
  `pnpm release` refuses for it): before more is merged. Worktrees start from local `main`, and
  every branch merges it in, so an unfixed break reaches every chat. `gh run list --branch main`
  shows how the last pushes went. A release candidate that failed is fixed on a branch of its own,
  without what `main` has had since: `pnpm release --fix <version> --at <commit>`
  ([0234](docs/decisions/0234-a-candidate-fixed-out-of-line.md)).

## Where things are said

Each change that departs from or interprets the design is a decision record in
[docs/decisions/](docs/decisions/), listed in its README; the README at the top explains running
the app and its options.
