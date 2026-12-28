---
status: done
area: people
changes: [0756, 0914, 1070]
---
# 1071 · A copy made with its whole history

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1074](1074-a-workspaces-separate-copies-shown.md).
<!-- /made -->

**Status: done (2026-12-28).** A device set to fetch past versions of large files when they are opened
([0756](0756-past-versions-of-large-files-fetched-when-opened.md)) lets go of versions another device of the workspace
holds. A duplicate ([0914](0914-a-workspace-unsealed-by-its-owners-choice.md)) or a fork made beside
([1070](1070-forks-made-beside-and-known-of.md)) is a workspace of its own, with none of those devices in it. Made on
such a device, it listed versions that nobody in it had or could fetch. The workspace copied still had them, but
if it were later removed they would be gone.

- **They are fetched back before anything is copied**, from the devices that keep the full history. The copy is made in
  the host's turn, and only while nothing is let go of. Afterwards the device lets go of the original's again, by its
  setting, in its next round.
- **Where they can't be had, the copy is refused.** Nothing is copied. The message says how many versions this device doesn't
  keep, and to try again while a device that keeps the full history is online, or once there is room on the disk.
- **This holds for each way of copying a folder on this computer**: Duplicate…, a fork made beside, and Open a folder… on a
  duplicate of a folder whose history is kept beside it ([0700](0700-a-workspaces-history-beside-its-folder.md)).
- **A claim of ownership brings back what it can, and is not refused.** Its copy leaves the workspace, so it is the last
  chance to ask. But a claim is often made because no one there answers, and forking must stay possible then. What
  could not be fetched stays listed as not on this device, and is fetched if someone who has it joins the claim.

*Built* (`madeWhole` in `peers/letGo.ts`, `HubFolders.copiedWhole`, `Syncing.fork`; `copied-whole.test.ts`).

## What this does not reach

A folder copied by hand with its history inside it, or a history put back
([1068](1068-a-history-put-back-as-a-folder.md)), is a copy already when Kuraa first sees it. Opened as a workspace of
your own, it lacks what the device had let go of. The versions are listed as not on the device, as before.

## Not decided

- Copying all the same, where the versions are nowhere any more: a device that kept them gone for good. Until then such
  a workspace can't be duplicated or forked beside from this device, though it can from another that keeps the full
  history. Recommended: a choice to copy without them, naming the files, with the fork interface. *Settled by [1074](1074-a-workspaces-separate-copies-shown.md): so.*
