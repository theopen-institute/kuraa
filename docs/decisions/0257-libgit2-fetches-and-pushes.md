---
status: done
area: sync
---
# 0257 · libgit2 fetches and pushes where there is no git program

Part of what [0248](0248-libgit2-the-core-git-beside-it-on-servers.md) leaves the program "for now": fetching
from and pushing to remotes that are not Kuraa devices (online copies, 0039 and 0115: GitHub, GitLab, any git
host, a folder). Devices already fetch from each other by packs of Kuraa's own (0227).

## Which git does it

- **Where there is a git program: git's own**, as before. It has the person's credential helpers, their SSH
  settings and keys, protocol v2, and years of care for every server's quirks. libgit2 has none of the
  person's set-up.
- **Where there is none (a phone): libgit2**, through es-git's `remote.fetch` and `remote.push`.

So this answers "can a phone keep an online copy" without changing what a computer does.

## As the program's

- **Fetch** as `git fetch --prune --no-write-fetch-head`: the refspecs given; refs the remote no longer has taken
  away where the refspecs put them; FETCH_HEAD not written. (libgit2 empties FETCH_HEAD on every fetch whatever
  it is asked, `git_remote_update_tips`: an empty file, no lock held.) es-git gains `updateFetchhead` for it.
- **Push** of the refspecs given, commit ids as sources (online copies push each branch at the commit it is at).
  What happened to each ref is said as `git push --porcelain` says it, which online copies read: a ref the remote
  refused `!` with `[remote rejected] (why)`; a push that is not a fast-forward, which libgit2 refuses whole before
  sending where it knows what the remote has, each ref `[rejected] (non-fast-forward)`, so online copies fetch,
  merge and push again, as with git.
- **A failure said, not thrown**, as the program's: a remote not there, refused, out of time.
- **Stopped** past the time given or once it has said nothing for as long (`timeoutMs`, `idleMs`), by the
  AbortSignal es-git takes; where libgit2 does not look at it in time, the call is no longer waited for.
- **Progress** said as it comes: the remote's own words, objects received or written.
- **Fetching with every object checked** (`checkObjects`, git's `fsckObjects`) is only asked when fetching from
  devices by git's protocol, which a host with no program never does (it fetches by packs, checked by Kuraa:
  `objectCheck.ts`). libgit2 says it does not do it (`NotHere`).

`repository-libgit.test.ts` pushes to and fetches from two bare repositories on the disk, one through the git
program and one through libgit2 alone, and compares: the refs the remote has after a push, a push refused
because another device pushed first (as online copies tell it), the refs fetched and those taken away, a remote
not there.

## Who it is

With no credential helper, libgit2 offers a remote that asks:

- **over SSH**, the SSH agent where one runs, else the person's own key (`~/.ssh/id_ed25519`, `id_ecdsa`,
  `id_rsa`), as ssh would try them;
- **over https**, nothing of its own: a user and password (a token) in the remote's address are used by libgit2
  itself.

## Later: a phone's credentials (the owner's to decide)

A phone has no SSH agent, no `~/.ssh` and no credential helper. Where a phone keeps a token or a key for an online
copy, and how the person gives it one, is not decided. Credentials are settings of the person or the device,
never workspace data, and syncing them is a problem of its own. Until then an online copy on a phone works where
its address carries a token, or the remote asks for nothing (a folder, a public repository to fetch from). *Settled by [0383](0383-a-phone-keeps-a-personal-backup.md).*

Left for later by the owner (2026-12-04): *"let's mark online copies as something to do later. I don't want to decide
about it now."* The ways it could go, as put to them then: a phone pushes no online copy (a computer or server of
yours does, 0221's step 9); a token given on the phone, kept as that device's setting; a token sealed for your own
devices (0206, 0298), so each of yours has it; or a key the phone makes, its public half given to the git host. *Settled by [0383](0383-a-phone-keeps-a-personal-backup.md).*
