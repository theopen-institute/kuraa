---
status: done
area: sync
changes: [0826]
---
# 0860 · Damaged commits, trees and packs mended from the whole history

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1089](1089-only-what-is-checked-is-deleted.md).
<!-- /made -->

**Status: built.** Builds what [0826](0826-history-checked-and-mended.md) left for later, asked for by the owner
(2026-12-16) from the list of what the records leave open. `PROTOCOL` is unchanged: a device that serves packs today
serves what this asks for.

## Why

0826 checks this device's own copy of a workspace's history, and mends a file that is missing or damaged from a device
that keeps a whole copy, asking for it by its id and where it was. Two kinds of damage it could only say:

- **A commit or a tree.** A whole copy answers for files only. A fetch from a device does not mend them either: it is
  asked with the tips this device has, and the other device leaves out everything those reach, the damaged commit or
  tree too, as it counts on what is here being whole.
- **A pack where other objects are stored against the damaged one** (deltas). To take the damaged object out, the
  pack is written again without it, and the objects stored against it cannot be read to be written. So the pack was
  left as it was, still damaged, and the file was said to be mended when it was not: libgit2 writes no object it takes
  itself to have.

## Decided

1. **The whole of the history, asked with nothing said to be had** (built). Where a history's check still fails after
   its files are mended, the device asks a whole copy (servers that read first, then people's devices that keep the
   whole history) for a pack of everything that history's branches reach. It asks as any fetch does, on the link's pack
   stream, but says it has nothing and wants no delta against anything here, so the pack leaves out nothing this device
   lacks. It is bounded by the room on the disk, as every fetch is. Where this device lets past versions go (0769), past
   versions of large files are left out of it, as they are of any fetch, and mended as files are (0826).
2. **Taken in apart, kept nowhere** (built). The pack goes into a quarantine of its own that sees none of this
   repository's objects (`quarantine({ alone: true })`), so that what is read from it is what the pack brought, never a
   damaged object here. Nothing of it is kept: once the damaged objects are mended, the quarantine is taken away.
3. **What is damaged, found from it** (built): every commit and tree of the history read here (they are few and small);
   every object it holds looked for here, but files let go of on purpose (0756); the files the check could not mend; and
   every object of a pack here that holds any of these, read too, so that the objects stored against a damaged one are
   found with it. An object is damaged where it cannot be read, or its bytes are not what its id says.
4. **Mended as files are** (built). Each damaged object is read from the pack, and taken only where its bytes are what
   its id says. A whole copy cannot send anything else in its place: the id is the object's content, already checked
   as it first came (objectCheck.ts). Each copy is kept on the disk first (`.git/kuraa/mending/<id>.<kind>`, 0832), the
   damaged objects then taken out, and the copies written. A copy kept from a mending cut short is written at the next
   check, by its kind.
5. **A damaged pack taken out whole** (built). The objects of that pack that cannot be read and that the whole copy's
   history does not have (another space's, or nothing's) are taken out with it, as the pack cannot be written again
   without them. They were lost already; missing now, a check of the history that has them can mend them. The log says
   how many.
6. **A file said to be mended only once it can be read** (built). Where its damaged copy could not be taken out, the
   check now knows it is still damaged, and the whole history is asked for (1).

## Not decided

- Whether a device should say "I have these" for the commits whose whole reach it has just read whole, so that the
  pack is smaller than the whole history. Mending is rare, and saying nothing is what makes the pack sure to hold
  every damaged object; measured once a large workspace needs it. *Known limit.*
