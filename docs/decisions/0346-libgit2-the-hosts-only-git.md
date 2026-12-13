---
status: done
area: sync
---
# 0346 · libgit2 the host's only git; the program for what it does better

> Follows the second review of the core (3 December 2026, kept outside the repository): step 6 of its section 9,
> "libgit2 consolidation", and its section 5 row on "a second full git". Departs from
> [0283](0283-libgit2-and-packs-the-default.md), which kept the git program alone as the host's git where asked
> (`KURAA_GIT=program`) and where libgit2 does not load. Keeps [0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s
> roles for the program and 0283's setting, **Use the git program too**.

**Status: built (steps 1 and 2); step 3 weighed and not done.** The owner, asked whether to cut the program back to 0248's roles: *"Cut it back"*.

## Why

Since 0281 every build of the app and the server carries libgit2, and since 0283 it is the host's git by default. The
program alone was kept for a host where libgit2 does not load and for those who ask for it. That keeps a second
complete git in the host, `ProgramRepository` (about 650 lines of objects, refs, history and the working tree, each
also written for libgit2), a test job of its own, and a way the host can behave that no shipped build takes. Only a
checkout had no libgit2: in development the host ran on the program, so what developers tried was not what people ran.

## The plan

1. **libgit2 required.** `pnpm install` puts the pinned libgit2 in place (`use-pin.mjs --quiet-fail`, beside the render
   tools' fetch), so every checkout runs the git a release carries. `KURAA_GIT` takes `libgit2` or `libgit2-alone`; the
   program alone is refused, saying so. Where libgit2 does not load there is no git: the host and the server say why as
   they start and open no workspace (said, not refused at start, as 0151 has it, so an updating server is not put back a
   release), and Settings says so under **Use the git program too**. CI's job with the program alone becomes a third
   libgit2 job, devices fetching by git's protocol (`KURAA_PEER_PACKS=0`, kept for `git fetch <device>`); the Browsers
   workflow builds es-git where no pin is the checkout's, as Check and Tauri do.
2. **The program cut back.** The host keeps what libgit2's repository asks of the program, 0248's roles: fetching and
   pushing with the person's credential helpers and SSH settings, serving `/git` (upload-pack and http-backend), tidying
   (gc), and commits git's own settings sign (`commit.gpgSign`, GPG). The program as a whole repository is the measure
   the tests check libgit2 against, so it moves to them rather than going.
3. **Commits through libgit2's own calls**: weighed and not done. es-git as Kuraa carries it writes a signed commit
   (`commitCreateBuffer`, `commitSigned`) but reads no signature back, so `splitSignature`, which checks what devices
   sign, stays; libgit2 makes a commit's people from a name, an email and an offset in minutes, so Kuraa's cleaning of
   them as git does stays too, and a zone such as `-0000` would not come back as written, changing a commit's id from
   git's. What would go is about ten lines (the commit's text and the `gpgsig` splice): not worth a risk to ids.

### Not in the plan: trees written by libgit2

The review also proposed writing trees by libgit2 (`git_tree_create_updated`), which es-git does not expose: about 40
lines of Rust more in `es-git.patch`, so a new carried release for six platforms, for about 100 lines of TypeScript
less. Kuraa's `writeTree` is tested and its ids are git's; reading trees by es-git's `Tree` measured slower than
Kuraa's own parse here (4–6 ms against 2–3 ms for this repository's 2,107 files, warm). Worth it only with the patch
offered upstream, so the fork shrinks rather than grows: the owner's to decide.

## Step 1: built

- **`package.json`'s `postinstall`** runs `use-pin.mjs --quiet-fail` after the render tools: offline, or with
  `es-git.patch` changed since the pin, it says so in a line and how to get libgit2, and install goes on.
- **`gitMode`** (repositoryProgram.ts): libgit2, with the program beside it as the setting and the computer have it;
  `KURAA_GIT=program`, or anything else not taken, throws saying what it takes; libgit2 not loading throws, saying why.
  `gitInUse` and `gitWarning` say it; `repositoryAt` throws it, so no workspace opens.
- **Settings › Host › Saving › Advanced**: where libgit2 did not load, *Kuraa's own git did not load here, so no workspace
  can open*, beside the git in use, which says why.
- **CI** (check.yml): the check job lints and typechecks; the libgit2 jobs are three (beside the program, by packs; the
  same, by git's protocol; alone). browsers.yml builds es-git where the pin is not the checkout's.
- **README**: git is needed for the tests, and optional for the host; `pnpm install` puts libgit2 in place.

## Step 2: built

- **`GitProgram`** (gitProgram.ts, 150 lines): `fetch`, `push`, `serveFetch`, `serveHttp`, `tidy`, `setting` and
  `writeCommit` (git's own, for GPG), with `setAuthor` to commit as libgit2's repository does; and the upload-pack
  arguments and fsck settings they use. libgit2's repository, in place and on its threads, has one beside it or none.
- **The choice of git** (repositoryAt.ts: `repositoryAt`, `gitInUse`, `gitWarning`, `useGitProgram`), apart from it.
- **The repository for merging has no program beside it**: a merge's commit is never git's to sign (`gitSigns: false`),
  and it asked the program nothing else; the program's own repository for merging goes.
- **`ProgramRepository`, whole, is the tests'** (packages/host/test/programRepository.ts): the measure
  repository-libgit.test.ts checks libgit2 against, packs.test.ts's other side, and host.test.ts's program taking a
  sign-in; its fetching, pushing, serving and tidying are `GitProgram`'s. Tests that took it as a repository for the
  host's logic (identities, peers, merging, the gate, records, outputs, links made from) take `repositoryAt`, the host's.
  `pnpm merge-history` makes its merges through libgit2 too, as the host does.
- **`gitProblem` goes**: it said a git older than 2.38 could not merge, which has not been so since 0222 (Kuraa merges
  itself) and says nothing of the host's git since step 1.
- The host's sources are about 760 lines shorter. `Git.forMerging` stays in git.ts, used by the tests' measure alone.

### What moving the tests onto libgit2 found

Tests that took the program as a repository had never asked libgit2 what they asked, though libgit2 had been the
host's git since 0283. Two things differed:

- **A config closed for its secret was opened again.** 0136 keeps the repository's config, which holds the workspace's
  secret, for this computer's user alone (`closeConfig`), on the word that git keeps a config's mode as it writes it
  again. libgit2 does not: it writes the file anew with the default mode, so the next setting written made the secret
  readable by every user of the computer. libgit2's repository now puts the mode back after each change to its
  settings, its remotes and `core.autocrlf`/`core.eol` (`keepingConfigMode`), as git does; there is still a moment,
  between libgit2's rename and the mode put back, when it is open.
- **A repository with sha256 ids** cannot be read by libgit2 as Kuraa carries it (libgit2's sha256 is an experimental
  build that git2-rs does not offer), so such a repository cannot be a workspace: a known limit (README). The merge's
  rules with 64-digit ids stay tested through git itself (the tests' measure).
