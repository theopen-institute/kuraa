---
status: done
area: sync
changes: [0028, 0696, 0742]
---
# 1066 · What Kuraa keeps of a workspace on a device, sorted by what may be done with it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1068](1068-a-history-put-back-as-a-folder.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-28), built.** What Kuraa keeps of a workspace on one device is in a `kuraa`
folder in the workspace's git folder. It had grown to some forty files and folders side by side: records every device
has, this device's secrets, edits not yet written, and caches. What a copy must not take, what counts as history and
what may be deleted were each a list of names kept by hand somewhere else, so a new file was right only if whoever
added it knew every list. The workspace's id and secret were not there at all, but in git's `config`, where any git
tool shows them.

## 1. Five folders

| Folder | What is in it | What may be done with it |
|---|---|---|
| `shared/` | The records (who is in the workspace, and its policy) and what this device read from them | The other devices have the records |
| `device/` | This device's key, the workspace's secret, the links it made, a join under way, runs waiting | Never copied to another device |
| `history/` | What is kept of the history beside git's own: sealed copies, packs, which versions are not here | Counted as history; not made again from here alone |
| `work/` | Edits not yet written, what features keep, deleted files, results of runs | Nothing makes it again |
| `cache/` | Text read from files, drawings, renders, published pages | Safe to delete while the workspace is closed |

Four were proposed; `history/` is the fifth, as sealed copies are neither the records nor a cache, and the disk's
measure counts them with the history. `host.lock` stays at the top: an older Kuraa looks for it there, and must see
that the workspace is open.

One table (`core/host/src/base/stateFolder.ts`) says which folder a name is in, and every path is made through it
(`inState`), so that a name not in it does not compile. A copied folder made this device's own loses `device/`, all but the keys to
its sealed spaces, and the disk's measure counts `history/` as history: neither goes by a list of names any more. *Built.*

## 2. What the workspace is, in a file of its own

`device/workspace.json`, readable only by the account that runs Kuraa: the workspace's id and secret, the beginning
its log is pinned to, what it was forked from, this device's name in it, the links revoked and the lines put away in
Health. Git's config keeps what is git's: the remotes, whose signatures are whose, and `kuraa.folder` (0700), read
of a git folder before anything else is known of it. A file that cannot be read stops the workspace opening and is said, never
taken for no workspace. *Built.*

## 3. Sorted as it is first opened

A carry (0754) of a new scope, *folder*, run before anything reads the folder, by a host, the command line, or a hub:
each thing is renamed into its place, so one stopped on the way goes on at the next open, and what is written in the
new place already is kept, the older beside it as `….from-before-<time>`. The settings are written to their file whole
before they are taken out of git's config. *Built* (`state-sorted.test.ts`).

An older Kuraa would find no records there and take the workspace for one that does not sync. So it opens
nothing: the change is named in `~/.kuraa/format.json` (0644), and an older Kuraa on the computer says to update. And a
workspace open in an older Kuraa is not sorted under it: it is said to be open there.

On a phone the name was never written (found on the owner's iPhone, 2026-12-28): it was looked for in `~/.kuraa`, and a
phone's data is in its app's own folder. A device's Kuraa folder is now asked in one place for each device
(`kuraaHome`): the app's own folder in a phone's app, `~/.kuraa` on a computer. The name is written there at the next
start, data sorted before then included.

## 4. What older versions left

Cleared by the same carry, by name: the policy's base and its order (`base/`, `base-order.json`), which nothing has read since
[0903](0903-the-policy-settled-by-checkpoints.md), and files no version since November reads (`words.json`, `accept.json`,
`peer.json`, `held-back.json`, `legacy-last.json`, `joined-link.before-0761`, `bin/`, `tmp/`), with packs and temporary files
cut short. A name Kuraa does not know is left where it is. *Built.*

## 5. Histories whose folder is gone

A workspace's history is beside its folder ([0700](0700-a-workspaces-history-beside-its-folder.md)), so a folder
deleted in the Finder leaves its history, which nothing showed. Settings › Host, under Disk use, lists each: its name, where the
folder was, its versions, when the last was made, its size, and **Remove…**. Nothing removes one by itself, as it may
be the last copy. Removed, it goes to the Trash, or is kept thirty days on a device with none (0900). Not listed: one
a workspace on the list has, one open in another Kuraa, one whose folder is on a disk not connected now, and one that does not say
what folder it was of. *Built* (`leftHistories.test.ts`).

## Later

- At 0.41, the carry and the reading of git's config in its place dropped.
- A history whose folder is gone put back as a folder from the same list, not only removed. *Done in
  [1068](1068-a-history-put-back-as-a-folder.md).*
