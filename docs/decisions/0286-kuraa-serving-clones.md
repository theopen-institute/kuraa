---
status: proposed
area: sync
---
# 0286 · Kuraa serving clones without the git program

**Status: proposed; to be decided later.** The owner (2026-12-03): serve `/git` only where the git program is for now
([0285](0285-a-host-without-the-git-program.md)), *"but write up the idea of kuraa serving clones as a decision to be
made later"*.

## The question

A host serves a workspace to git itself at `/w/<id>/git` (`git clone`, `git fetch`, `git push`), through the git
program's `http-backend` (0248). A host with libgit2 alone, a phone or a computer with no git program, serves none:
libgit2 is a client only. Should Kuraa serve at least clones itself?

## What it would take

- **The read half, git's smart HTTP fetch** (protocol v0/v2 over HTTP: `info/refs?service=git-upload-pack`, then
  `git-upload-pack` with the client's *wants* and *haves*): advertise the refs, read the wants and haves, find what the
  client lacks (a walk from the wants down to the haves), and send it as a pack made by libgit2's pack builder (as
  packs between devices already are, 0227, 0259, sent as made). Shallow clones, filters and the like can be refused.
  A few hundred lines; tested against git itself as a client, as `repository-libgit.test.ts` tests libgit2 against it.
- **The write half, receiving a push** (`git-receive-pack`): read a pack, check every object (as git's `fsck`
  on receive), run Kuraa's own checks in place of the pre-receive hook (no links added, 0037), update refs, and bring
  the change into open rooms. Much harder to get right, and where a fault loses or lets in work; left to the program.

## For it

- Every host the same: a phone or a computer without git could be cloned from (to read a workspace in another tool,
  to back it up by `git clone`).
- With a host's git all libgit2, the program's role shrinks to housekeeping that takes things away (pruning) and
  people's own scripts.

## Against it

- A git server is the part of git hardest to get right, and git's has years of care in it (0248).
- Who clones from a host by git? People who already use git, mostly on computers that have it. Devices sync by packs of
  Kuraa's own, which need none of this.
- Another protocol surface on every host, with its own authentication path and its own bugs.

## To decide on

How often people clone workspaces from hosts by git, and from which hosts; whether servers (which keep the program,
0248) are enough for it.
