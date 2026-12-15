---
status: done
area: sync
changes: [0373, 0723, 0818]
---
# 0821 · Deletions made outside the app asked, and a folder taken away paused

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0822](0822-deletions-from-other-devices-put-away.md) and [0824](0824-put-back-for-everyone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15); built.** Files deleted outside the app are committed, and so deleted on
every device (0373). 0818 stopped that where the whole folder emptied, told by `.kuraa/format.json` gone with the rest.
The owner found that too narrow. A deletion nobody chose can come from:
- a sync program clearing part of a folder;
- a script, or another app;
- a folder deleted by mistake;
- a disk taken away.

Only the last left the sign 0818 looked for. This puts what 0818 did in a general form, in the spirit of 0723
(nothing destroyed by default).

## Decided

1. **Many deleted at once are asked** (built). Files deleted outside the app, more than ten at once, or three or more
   that are half of the workspace's files, are held, not committed. Files gone while some are held join them.
   - The page shows a bar: *12 files deleted outside Kuraa. They are not deleted for anyone else yet, in case it was a
     mistake*, with the files named in its tip, and two answers:
     - **Delete for everyone**: committed as any deletion made outside the app;
     - **Put them back**: each written again as its last commit has it.
   - Files that come back by themselves are let go of, and nothing has changed.
   - A move made in the file browser (0800) is not a deletion, and is not counted.
   - A few deleted by hand are committed as before.
   - Deletions are taken once none has come for two seconds (so since 0822; a file at a time before). The watcher tells of a folder emptied a few
     files at a time, so a burst is judged as one, never a few committed before the rest. New files found meanwhile
     wait with it, as a move made in the file browser is one of each.
   - The notes app's host, which has no one to ask, commits them as before.
   - The hold is in memory: after a restart, the same deletions are found and asked again.
2. **A workspace folder taken away pauses it** (built). A disk taken away leaves the folder gone, or, on Linux, an empty
   folder in its place (the mount point, on the computer's own disk). The host now tells it apart (`WorkspaceFolder`):
   the folder is the workspace's where it is on the disk it was on, or, on another disk, holds its history's pointer
   (`.git`: a network drive mounted again).
   - Where it is not the workspace's folder, nothing changed outside the app is committed (looked at again every
     thirty seconds).
   - Nothing is saved: the saving bar says *the workspace's folder is not there: its disk may have been taken away*,
     and the edits stay kept (the journal, 0809, or the room cache) and are saved once it is back.
   - Before, an open document's room took its folder for deleted and closed (`folderGone`), and a document at the
     workspace's top was written into the empty mount point.
3. **0818's sign is no longer used**. Its other part stays: a file the disk could not say anything of is looked at
   again, never taken for deleted.

## Found: deletions that come from another device

Looked into at the owner's request, not changed here. When another device's work deletes files, the files are removed
from this device's folder outright:
- **The checked-out branch:** by libgit2's checkout, safe mode (`repositoryLibgit.ts` `fastForward`, through
  `integrate.ts`).
- **A space's files:** by `rm` (`space-moves.ts` `bringSpace`, `follow-git.ts`).

Nothing is put away as a delete made in the app is (0814, `putAway`), and a large deletion is applied as a small one is.

A file changed here and not yet committed is safe: it is committed first (`commitInTheWay`), and the merge keeps a
file changed on one side and deleted on the other. Otherwise the checkout refuses the whole bring-in.

So what is lost is only what was the same here as in the history, and the history keeps it. The cost is in finding it
again: a person sees files vanish from their folder with no Trash to look in.

## Later

- Deletions brought in from another device put away, as one made in the app is (0814: the system's Trash, or kept for
  thirty days), so that a file another device deleted can be found again without the history. Small for a space's files
  (`rm` in two places); for the checked-out branch, the files the checkout will delete are listed first (the diff of
  the two trees) and moved away before it. Many at once could be told to the person, as in step 1. *Done in
  [0822](0822-deletions-from-other-devices-put-away.md).*

## Not decided

- Whether a deletion as large as step 1's, brought in from another device, should wait for the person too, or only be
  put away and told (above). Waiting would hold up everything that comes after it, from that device and others.
  *Settled by [0822](0822-deletions-from-other-devices-put-away.md): put away and told, never waiting.*
