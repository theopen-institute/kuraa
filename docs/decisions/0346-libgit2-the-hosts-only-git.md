# 0346 · libgit2 the host's only git; the program for what it does better

> Follows the second review of the core (3 December 2026, kept outside the repository): step 6 of its section 9,
> "libgit2 consolidation", and its section 5 row on "a second full git". Departs from
> [0283](0283-libgit2-and-packs-the-default.md), which kept the git program alone as the host's git where asked
> (`KURAA_GIT=program`) and where libgit2 does not load. Keeps [0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s
> roles for the program and 0283's setting, **Use the git program too**.

**Status: accepted; step 1 built.** The owner, asked whether to cut the program back to 0248's roles: *"Cut it back"*.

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
2. **The program cut back.** `ProgramRepository` keeps what libgit2's repository asks of it, 0248's roles: fetching and
   pushing with the person's credential helpers and SSH settings, serving `/git` (upload-pack and http-backend), tidying
   (gc), and commits git's own settings sign (`commit.gpgSign`, GPG). The rest goes, with `forMerging`'s second
   repository; tests that took the program as a whole repository take libgit2's.
3. **Commits through libgit2's own calls** where the program no longer writes them: a signature added and read by
   es-git (`commitSigned`, `extractSignature`) in place of splicing the `gpgsig` header by hand, as far as ids stay
   git's. `pnpm merge-history` shows they do.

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
