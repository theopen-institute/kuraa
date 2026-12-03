# 0282 · libgit2 and packs the default; devices from 0.20 on

[0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s item 5: libgit2 the host's git, and packs of Kuraa's own
the way devices fetch from each other, by default; and, by the owner's choice, the oldest devices a release syncs with
raised to those that serve packs.

**Status: built.** The owner (2026-12-03), asked whether to stop syncing with devices before 0.20: raise it; *"We're
still in extremely rapid prototyping with no public use. Backwards compatibility has very low value."*

## The host's git (`KURAA_GIT`)

- **Not set: libgit2 wherever it loads**, the git program beside it for what only the program does (0248: serving
  `/git` to git, housekeeping, remotes with the person's own credentials, GPG signing). Where libgit2 does not load (a
  build that carries none: none does until its release is pinned, 0281; or one that fails to load), the git program
  alone, and the host says why as it starts (`gitInUse`).
- `libgit2`: libgit2, failing where it does not load (the release's smoke test asks for it so, 0281).
- `libgit2-alone`: libgit2 with no program beside it, as a phone (0260).
- `program`: the git program alone, as before.
- Anything else: refused, saying the four.

## Packs (`KURAA_PEER_PACKS`)

A device fetches by packs (0227) from every device that says it serves them, as every device since 0.20 does;
`KURAA_PEER_PACKS=0` has a computer fetch by git's protocol, which it keeps for `git fetch <device>` on the command
line. A device with no git program fetches by packs whatever it is told, as before (0260).

## Devices from 0.20 on: `MIN_PROTOCOL` 15

A release syncs with devices whose protocol is 15 or later (0.20 on), not 13. A device before 0.20 fetches and serves
only by git's protocol, which a device with no git program (a phone) cannot; with packs every device's way, it is the
only device left needing git's. From 0.21, a device before 0.20 is refused as any device too old is (node.ts), until
it is updated. A server on 0.20 takes 0.21 by itself (0264: 0.21's oldest, 15, is its own protocol); one on 0.15 to
0.19 waits, under 0264, until a device of its workspaces runs 0.21. A workspace's rules are untouched: rules 13 and
14 still hold between devices of 15 or later.

## CI

`CI: Check`'s first job runs the suite with the git program alone and git's protocol between devices (`KURAA_GIT=program`,
`KURAA_PEER_PACKS=0`): as a host where libgit2 does not load. The `libgit2` jobs (0281) run it with the defaults, with
the program beside libgit2 and without it.

## Not yet

- **Git's fetch between devices taken out**: now kept only for `KURAA_PEER_PACKS=0` and the command line; the helper
  (`git-remote-kuraa`) and serving `upload-pack` to devices could go, with the code for protocols before 15.
- **A pinned libgit2** (0281): until then no build carries it, and every shipped host asks the git program alone.
- 0248's remaining gaps without a git program: credentials for online copies, GPG signing, serving `/git`, pruning.
