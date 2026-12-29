---
status: done
area: sync
changes: [0756, 0804]
---
# 0826 · This device's history checked, and mended from whole copies

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md) and [1081](1081-history-read-through-a-little-at-a-time.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), after a review of git, libgit2 and es-git; built.** What another device
sends is checked as it comes (objectCheck.ts, 0136, 0804). What is already here was never checked again. A file of the
history damaged on this disk (the disk's own fault, a file cut short by a stop before 0809's syncing, a pack another
program broke) was found only when something read it: that read failed, and every sync that read it failed after, with
nothing to say why or to mend it. The means to mend it were here already: a device that lets past versions go fetches
them, by their id and where they were, from devices keeping a whole copy (0756).

## Decided

1. **Checked as another device's pack is** (built: `history-check.ts`). Each history this device holds (the workspace's
   own branches, and each space's) is walked from its tips as `checkReached` walks what a pack brings: every commit and
   tree read and checked, each once.
   - **Lightly, a minute after the host starts, and each day after:** each file looked for.
   - **In full once a week:** each file read too, which libgit2 checks against its id (`readBlobs`), so that one there
     but damaged is found.
2. **Mended from a whole copy** (built). A file not here or damaged, and not let go of on purpose (0756's list), is asked
   of the devices keeping a whole copy, as a version let go of is: by its id, its space, and a commit and path where it
   was. One damaged is taken out first (`dropVersions`: libgit2 writes no object it takes itself to have), then written
   again, checked by its id. What was mended is said in the log.
3. **What cannot be mended is said** (built). A commit or tree damaged (a whole copy serves files, not those), or a file
   where no device keeping a whole copy can be reached, is kept as the check's problem (`.git/kuraa/history-checked.json`)
   and said:
   - in the log;
   - on the page, a bar: *This computer's copy of the workspace's history is damaged*, with what was found in its tip,
     until a check finds it whole, or mends it, a day later.

   The files in the folder are as they were: what is damaged is this device's copy of the history, which the other
   devices and online copies keep whole.

## Later

- A commit or tree damaged here, mended too: fetched from a device by a pack that leaves out nothing this device says it
  has (not how a fetch is asked now, which counts on what is here being whole). *Done in
  [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md).*
- A pack damaged where other objects are stored against the damaged one (deltas): taking it out reads them, and fails.
  Mending then is the same as a commit's (above). *Done in
  [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md).*
