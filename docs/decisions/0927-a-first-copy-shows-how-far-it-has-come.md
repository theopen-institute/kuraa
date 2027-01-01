---
status: done
area: sync
changes: [0846]
---
# 0927 · A first copy shows how far it has come

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: asked by the owner (2026-12-19); built.** Copying App Testing (sealed refs, 0868) to the iPhone from a
server, the app said only *Still being copied*, with nothing to show that anything was happening: worst for a large
workspace, whose copy takes long.

## What was asked

A copy waiting for its history (0846) shows how far it is: a bar of what has come of what there is, updating, with
words ("120 of 480 MB"), and that nothing has come where nothing has for a while. In the band under the sidebar's bar
and on the workspace's row in the menu of workspaces (0846's *Later*), on the iPhone too.

## What was decided

1. **Counted where it is fetched, and only while a copy waits** (`peers/copyProgress.ts`). Each workspace's node keeps
   a count of what its fetches bring, in bytes, each thing by its id, and when the last bytes came. It counts only while
   the host says the copy waits for its history (`awaitingHistory`, given the node by its host), and lets the count go
   at the first fetch after: a device in step counts nothing. *Built.*
2. **The sealed chains' fetch says what there is before it comes** (0868, `sealedRefs.ts`). Its commits and trees come
   first, and the trees name each blob (the envelope, the pack's parts, the large files' parts) but not its size, which
   the asking device cannot read before the blob is here: so the serving device says each blob's size with the commits
   (`sizes`, an added field: a release before says none, and its copy shows no bar; past 40,000 blobs none are said, to
   keep within a frame). Each is counted by that size, those already here as come, so a fetch broken off and taken up
   again, after a restart too, goes on from where it was rather than from none; each counted as come as it is written.
   A blob fetched from two devices at once is counted once. *Built.*
3. **The plain fetch of branches** (`transfer.ts`, `packs.ts`), for a copy whose history comes in the clear from a
   member's device: its pack counted by the size it is said to be, as it comes. A pack asked again (a link replaced)
   counts from none; one not kept (refused, broken off) is no longer counted, neither as come nor as there. *Built.*
4. **Said with why it waits** (`HistoryWait.came`: come, of, and for how long nothing has come). The hub's list,
   asked every 3 s while a copy waits (0846), carries it as it carries why. *Built.*
5. **Shown** (`ConnectionInfo.waiting.bar`, shell.surfaces 2.8): a bar and its words under the heading, in the
   sidebar's band and on the row in the menu of workspaces (whose words are muted then rather than the row faded, so
   that the bar reads); the line under them still says what it waits for. Connected, with nothing come for 30 s, the
   line says *Nothing has come for half a minute. It carries on by itself when the connection allows.* All of it
   here, *All of it is here. Opening it…* while it is read and brought in. What has come is rounded down, so that it
   says all only once all has. *Built.*

## Not decided

- **How fast.** A rate and the time left could be said from the same count; left out until a copy shows whether the
  bytes come evenly enough for a time left to be true.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*

## Later

- **The sealed pack logs.** A workspace sealed before sealed refs (0073) has its history replicated as pack logs,
  whose blocks are not counted: its copy shows the band as before, without a bar.
  *Settled by [0868](0868-sealed-packs-on-refs-of-their-own.md): history no longer travels by pack logs.*
