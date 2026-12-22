---
status: done
area: sync
---
# 0248 · libgit2 the host's git everywhere; the git program beside it on servers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md) and [0968](0968-the-git-program-runs-nothing-a-repository-names.md).
<!-- /made -->

Decides where [0227](0227-libgit2-in-the-host.md) goes, and what [0221](0221-a-host-on-phones.md)'s step 3 ends in.
*Built*: libgit2 is the host's git since [0283](0283-libgit2-and-packs-the-default.md), and always since [0346](0346-libgit2-the-hosts-only-git.md).

## Which git does what

- **The core, on every host, servers too: libgit2** (through es-git, `@kuraa/git-native`). Objects, refs, history,
  what a merge reads (the trees, what differs between them, their common ancestors), and fetching between
  devices (packs of Kuraa's own, 0227). One implementation, so what a server and a device compute cannot differ:
  a server makes a device's merges again to check them (0099), and it must read the same as the device did.
- **Beside it, where there is one: the git program**, for what libgit2 does not do or does worse:
  - **serving git to git itself**: `/git` (`git clone`, `git fetch` from a host: `git-http-backend`, `upload-pack`).
    libgit2 is only a client; to serve, Kuraa would write git's protocol itself;
  - **housekeeping**: repacking, and taking away what nothing reaches (`gc`, `maintenance`). libgit2 has none of
    it, and taking objects away is where a mistake loses work; git's has years of care in it;
  - **for now**, what the libgit2 backend still asks it (0227: a log of some paths or by message on a large
    history, until libgit2's is measured as fast enough; remotes' credential helpers).
    Where there is no program, libgit2 fetches and pushes itself ([0257](0257-libgit2-fetches-and-pushes.md)).
    Logs of paths, renames, the zip and the size: libgit2's since [0258](0258-libgit2-answers-history.md).

  `LibgitRepository` already works so: it answers what it can, and asks the program for the rest where the
  computer has one (`NotHere` where not).

## Where each runs

| Host | libgit2 | The git program |
|---|---|---|
| Server | the core | always there (Linux): `/git`, housekeeping |
| Desktop | the core | the computer's own, where installed (the app brings none since [0288](0288-the-desktop-app-brings-no-git-program.md)): `/git` and housekeeping as on a server; where not, Kuraa's own housekeeping, and no `/git` |
| Phone | the core | never: Kuraa's own housekeeping (0227: to come) |

As with the runtime (Bare on devices, Node on servers, 0221), but not the same split: Bare and Node run the same
JavaScript, while libgit2 and the git program are two gits. So servers do not run on the program alone: the
program only does there what nothing else needs to agree with.

## Why not the git program alone on servers

It would answer everything a server needs, and it is git. But the core would then be two implementations, one on
servers and one on devices, held to the same answers by tests for good (`repository-libgit.test.ts`, the
`libgit2` CI job), and a difference between them would show as a server judging a device's merge wrongly. And if
merging later moves onto libgit2's tree and line merge (0247), the server needs libgit2 for it anyway.

## Why not libgit2 alone everywhere

One git, nothing to install. But Kuraa would write and keep a git server and a garbage collector: the two parts of
git hardest to get right, and those where a fault is worst (a client refused, or work lost). Phones need
Kuraa's own housekeeping all the same, so it will exist; whether it replaces git's on servers, and whether a
server's `/git` is served without git, is decided later, on how it does and on whether people clone from hosts.

## What it takes

1. libgit2 answering all of the core: settings, the working tree and index (status, staging, checkouts), renames
   by likeness, a zip (0227's *Not yet*).
   The working tree and index: done ([0253](0253-libgit2-keeps-the-working-tree.md)); settings, remotes and making a
   repository: done ([0255](0255-libgit2-keeps-settings-and-remotes.md)).
2. Housekeeping where there is no program: Kuraa's own, by libgit2's pack builder (a phone's, then a desktop's).
   Done, its safe half ([0256](0256-housekeeping-without-git.md)).
3. Packs served as they are made, not whole in memory (0227): a server sends a first copy of large workspaces.
   Done ([0259](0259-packs-sent-as-made.md)).
4. libgit2 carried by the desktop app and the server, built once for each platform and pinned: done
   ([0281](0281-libgit2-carried-by-the-app-and-the-server.md), its releases pinned since: [0834](0834-what-differs-between-two-trees-by-libgit2s-diff.md)).
5. Then `KURAA_GIT=libgit2` the default, packs the default between devices, and the git program the helper
   above: done ([0283](0283-libgit2-and-packs-the-default.md), devices from 0.20 on); the desktop app brings no git program ([0288](0288-the-desktop-app-brings-no-git-program.md)).
