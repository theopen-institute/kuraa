---
status: done
area: people
changes: [0753, 0914, 1070, 1071]
---
# 1074 · A workspace's separate copies shown

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1075](1075-a-claim-joined-beside-the-copy-here.md).
<!-- /made -->

**Status: done (2026-12-28).** Forks have been workspaces of their own since
[1069](1069-a-fork-is-a-workspace-of-its-own.md), and known of each other since [1070](1070-forks-made-beside-and-known-of.md),
with nothing in the app to make one beside, see which exist, or go between them. The owner asked for an interface that is
minimal and out of the way, since few people will ever need it, except in the unexpected cases where it has to be seen.

To people a fork is a **separate copy** of the workspace. The word "fork" is not used in the app.

## 1. Listed in People, where there are any

At the foot of People, in Settings › Workspace, a folded line: *Separate copies of this workspace (2)*. Where there are
none, there is nothing. Opened, it lists the original and each fork known here, except the workspace it is in:

- One on this device has its name and **Open**.
- One that isn't says who started it and when, and that someone in it can send an invite link.
- A claim of ownership is said as its notice said it, with who has moved over. The list takes the place of *Claims of
  ownership*, which held only those dismissed.
- Where this workspace is a fork itself, the list says who started it and when.
- Where the workspace goes on as two ([1050](1050-a-change-of-owner-is-a-new-beginning.md)), that is said here too, to everyone in it.
  Only Health said it before, which members don't see.

A copy you deleted ([0545](0545-a-workspace-deleted.md)) isn't listed, nor is the original once you've deleted that: only
someone alone in a workspace that no server holds may delete it, so there is nothing left to go to. Your settings say it was
deleted, so this holds on each of your computers. No other workspace is told of a copy you deleted from then on.

*Built* (`WorkspaceCopies.vue`; `GET /hub/api/workspaces/:id/forks` now gives the name of each one here).

## 2. Made by Duplicate…

There is no new command. **Duplicate…** has a second box where others are in the workspace: *Keep everyone's place in the
copy, for when you invite them to it*. Ticked, the copy is a fork made beside (1070). It is encrypted if the workspace
is, so that box and *End-to-end encrypted* can't both be ticked.

Files only others can read are in no copy you make, whichever box is ticked, and don't come along later when their
readers join. Where there are such files, the question says so.

*Built* (`workspaceActions.ts`, `askConfirmOneOf`).

## 3. Seen where it must be

Two things are said over the page, to whoever has the workspace open, until dismissed: that someone has claimed
ownership of it, and that it goes on as two copies. People said the first only to someone who happened to look there.
**See People** opens it. Dismissed over the page, a claim is dismissed in People too, and the other way round.

A copy someone made beside is not announced. It asks nothing of anyone, and is in the list.

*Built* (`claims.ts`, `copiesNews`; the banner in `App.vue`).

## 4. A copy without versions that are nowhere any more

A copy is refused where past versions of large files can't be fetched back (1071). The refusal now names the files, and
the app asks whether to copy without those versions. The copy then lists them as not on the device, as the original does.

- Only what was named is left out. If the device lacks versions of another file by then, the copy is refused again.
- Where there is no room on the disk, it is not offered, as the versions can still be had.
- The same holds for a duplicate opened by Open a folder….

*Built* (`HubFolders.copiedWhole`'s `without`; `copied-whole.test.ts`).

## Later

- A copy someone else deleted is still listed for those who had heard of it: only its maker's own settings say it is gone.
  *Known limit.*
- Joining a claim beside the copy held here, as a fork made beside is joined, and not only by moving the copy over. *Done in [1075](1075-a-claim-joined-beside-the-copy-here.md).*
- Who is in each separate copy, where it is on this device. *Done in [1075](1075-a-claim-joined-beside-the-copy-here.md).*
