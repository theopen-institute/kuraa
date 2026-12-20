---
status: done
area: servers
changes: [0115, 0170]
---
# 0382 · A seat keeps its person's backup

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0385](0385-a-seat-keeps-its-persons-devices.md), [0422](0422-the-personal-backup-a-persons-feature.md), [0950](0950-who-uses-a-server-from-a-browser.md) and [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

> Changes [0115](0115-a-personal-backup.md) (*A server keeps none*) for seats, which [0170](0170-signing-in-to-a-server-from-a-browser.md)
> made after it. The server itself still keeps none. `PROTOCOL` is unchanged. The run and feature contracts are unchanged.

**Status: built.** Someone using Kuraa in a browser, signed in to a server, can keep their personal backup from there, as
from the desktop app. The owner asked: *"Can you make the personal GitHub backup work not just on the Mac app. I'm
thinking for the web app, and for the server?"* Shown that the server's own hub has no person, while a seat does:
*"For 3, I meant seats, not the server itself."*

## Why

0115 kept the backup off servers because a backup is a person's, and a server has no person and no credentials of one.
Since 0170, a server holds **seats**: one hub for each person signed in from a browser. 0174 calls a seat *a computer of
its person's on the server*. Its key signs as them, and it is marked as one a server holds, so nothing it signs changes
the workspace itself. A seat has a person, so it can keep that person's backup. What it brings in from the backup is
judged as that person's work (`Peers.asOwnDevice`, 0115), signed by the seat's held key: it can change files, as their
edits in the browser can, and never who is in the workspace or what they may do.

Since [0285](0285-a-host-without-the-git-program.md) and [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md),
a backup can sign in to an https site with a token the person gives Kuraa. The token is kept with Kuraa's credentials,
not in git's. That is what a seat can use: it has no SSH key or credential helper of its person's.

## What is decided

- **Each seat may keep backups** (`Seats` `backups`, on unless the server is started with `--no-seat-backups`). A seat's
  hub loads the personal backup component. Each of its workspaces' hosts may add and remove backups (`manageOnline`), and
  is given `seatBackups`.
- **Its tokens are its own.** They are kept in the seat's folder (`seats/<id>/credentials/online/<site>`), beside its
  keys, never with the server's own person's credentials (`credentialed.ts`: `askers`, `keepsHere`). In a seat, the
  credentials routes deal in the backup's tokens alone: no Zotero key, reMarkable pairing or voice key is kept there.
  None is shared with the person's other computers from a seat, because a seat keeps no settings of theirs (0206). The
  token is typed into the seat, in Settings › Components, once the address is added, as on a computer.
- **https addresses on the internet, nothing else** (`seatAddressRefused`, at `POST /api/syncs/<id>`). No SSH address
  (that would use the server's own SSH key), no folder (another seat's workspaces, or the server's files), no remote's
  name, and no address on the server's own network by its name or number (loopback, private, link-local and unique-local
  ranges, `.local`, `.internal`).
- **None of the server's own git set-up** (`NetworkOptions.confined`, for every fetch and push of a seat's backup). With
  the git program: no global or system git config (an address its owner rewrites, a header they send), every credential
  helper forgotten before Kuraa's own, no askpass program, https as the only protocol, and no redirect to another site.
  With libgit2: an https address only, unchanged by the server's git config, no SSH key or agent, and no redirect to
  another site.
- **The server itself still keeps none.** Its own hub has no person (0099, 0115).

## The cost

**The token sits on the server's disk**, beside the seat's signing key, which already signs as the person (0174's
problem). Whoever gets a copy of the server's folder can push to the person's backup with it. The repository it reaches
is one the person made for this, private and shared with no one (0115's help). A token made for that repository alone,
where the site allows it (GitHub's fine-grained tokens), limits what it reaches to that repository.

## Bounds

- **A seat runs while it is used** (it stops 15 minutes after its last page closes, 0170). So its backup syncs while the
  person is in the browser. As it stops, it pushes what is left (`pushPending`, as every host does). Their other
  computers push to the same backup when they run.
- **A name that resolves to the server's own network** is not caught by the address check. What bounds it: https alone,
  no redirect to another site, the token sent only to the address given, and the server's own firewall.

## Not done here

- **A token shared from your computers into a seat.** It would need the seat to keep your settings' workspace (0205,
  0206), which it does not. *Decided against: built as 0587, then removed by 0702.*
- **An SSH key for a seat.** A key the seat made, its public half given to the git host, would avoid tokens. It is
  another thing to explain, and tokens serve. *Decided against: another thing to explain, and tokens serve.*
