---
status: done
area: sync
---
# 0622 · Devices, backups and downloads on the change feed

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2H ("polling replaced by the change feed").
> Adds to [0204](0204-a-change-feed-for-every-page.md)'s feed three kinds of message and a word in its `ready`.

**Status: accepted; built.**

## What it was

The page read three things of the open workspace's host every few seconds while it showed them, whether or not
anything had changed: its devices and people (`/api/peers`, every 3 s, Settings › Devices and People), your backups
(`/api/backups`, every 3 s while a panel listens), and the downloads a block needs (`/api/tools`, every 1.5 s while a
block waits for one). The change feed (0204), which every page of the workspace holds, already said files, your
settings and components' words.

## What is said now

The host says, on the feed, to every page, each once for a burst (the feed's tenth of a second):

| Message | When |
| --- | --- |
| `{ type: 'peers' }` | Syncing started; a device connected or gone; one said its branches moved; the members changed (a record: a device paired, named, removed, the policy); one said what it offers; one began or stopped holding this device's latest work; a server said its health, or which devices it reaches (0121) |
| `{ type: 'backups' }` | The backups read again (added, removed, your settings changed); one began or ended a sync (synced, or why not); something committed here that they do not have yet |
| `{ type: 'downloads' }` | A download began, moved on, ended or failed, or was removed (what rooms are told as `tools`) |

Its `ready` names them: `{ type: 'ready', says: ['peers', 'backups', 'downloads'] }`. The page reads each again as
it is told, and all three once more when the feed lets it in again (what changed meanwhile was said to no one).

- **A host of an earlier release** says no `says` (0204: clients and hosts of different versions meet): the page
  reads from it as before, every 3 s and 1.5 s.
- **Devices and people once a minute besides.** Some of what `/api/peers` says changes with no event to hang a
  message on (this computer's network, as it learns it), and a change no message was made for is put right within
  the minute: read once a minute while shown, in place of every 3 s.
- **Downloads** are still told to rooms as `tools`, for pages of an earlier release; a page whose feed says
  `downloads` reads them once, from the feed.

## Also (2H)

- **A server's seats** keep each seat's passkeys and sessions in memory, read from the disk once, each change written
  there first and then kept, in the seat's turn as before: a request's session and a sign-in's passkey are looked up
  without reading a file (they read `sessions.json` at each request, and every seat's `passkeys.json` at each sign-in).
  A file that could not be read is read again next time; one not there is none.
- **The hub's list** (`GET /hub/api/workspaces`) says an open workspace's own id as its devices have it, and reads the
  repository's settings only for one not open or not syncing.
