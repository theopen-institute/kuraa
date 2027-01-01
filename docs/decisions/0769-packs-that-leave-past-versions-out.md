---
status: done
area: sync
changes: [0756, 0073, 0227]
---
# 0769 · Packs that leave past versions out

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0803](0803-past-versions-fetched-when-opened-experimental.md), [0815](0815-partial-clones-list-kept-whole.md) and [0868](0868-sealed-packs-on-refs-of-their-own.md).
<!-- /made -->

Three items [0756](0756-past-versions-of-large-files-fetched-when-opened.md) left for *Later*, asked for by the owner
(2026-12-14: *"do 1 and 2 and 4"*): a device that let past versions go gets its sealed logs to roll again, devices that
let them go send each other history without them, and the versions fetched when opened can be let go of at once.

## What is decided

1. **The versions fetched when opened, cleared at once.** Settings › Host, under *Past versions of large files*, says
   for each workspace how many versions opened lately are kept here, and how much they take, with *Let them go now*:
   the list of those opened (0756's cache, 30 days after each was last opened) emptied, and a round of letting go run
   at once. A version that no whole copy proves it holds stays, as in any round. Only on a device that fetches them
   when opened. `opened.json` keeps each version's size beside when it was last opened, so the card can say it without
   reading them. How long they are kept stays 30 days: a setting for it is *Later*, if asked for.

2. **A pack that leaves past versions out**, for an asker that lets them go too ([0227](0227-libgit2-in-the-host.md)'s
   packs). A device that fetches past versions when opened asks with `leaveOut` (the size from which it lets them go).
   The serving device leaves out of the pack every version of a file that large which the refs it sends no longer
   have, and any it let go of itself, and names each it left out: its space, a commit and path, its size, and
   challenges about it. A device that has the version works them out afresh; one that let it go gives up half the
   challenges it keeps (each still asked once only). The asker takes the pack apart as ever (`checkReached` reads no
   file), then asks a whole copy one challenge of each it names: those answered rightly are listed as let go of, and
   the rest fetched whole from a whole copy before its refs are set. One that cannot be had fails the fetch, as a pack
   that cannot be made did before. So a device that let go serves its history to another that lets go (before, a
   pack that would carry a version it let go of failed), and a device joining, or long away, takes the current files
   and only the past versions it keeps. Packs are whole where something is left out (no thin pack: its deltas read
   their bases).

3. **Snapshots from a device that let go**, in a sealed space (0756, step 8). It wrote none, so its log never rolled
   and the carriers kept all of it. Now it writes one as any device does, leaving out the versions it let go of, and
   names each in the envelope (`away`): where it is held whole, its size, a commit and path.
   - **Only where it is held for good.** A version is left out only where it is held whole in the newest snapshot of
     another device's log, that snapshot leaving nothing out (a device of full history wrote it): that device's next
     snapshot holds it again, and those who let it go follow it there (0756, 8f). Two devices that let go never leave
     a version out on each other's word, which could lose it as both logs roll.
   - **Else carried.** A version held only in this device's own log, or nowhere such, is read back from where its list
     says (the blocks, from a carrier where they are not here), put in the snapshot, and let go of again: its place
     then the snapshot's. One that cannot be read now, or that the pack holds only as a change of another file (it
     could not be read out of its blocks), means no snapshot this time: the device's packs build on its last, as
     before.
   - **Readers.** A device taking such a snapshot lists each version it names and does not have as let go of, at the
     place named, its challenges worked out over those blocks where they are here, before the snapshot's branches are
     set: never a commit here whose version is neither here nor listed. A device of full history fetches them back at
     once (its round, told now, as for any it lists); one that lets them go keeps them listed. As the log that holds
     one takes a snapshot, each follows it there (0756, 8f).
   - With no device of full history among the space's readers, every version the snapshot reaches is carried: it
     holds the whole history, leaves nothing out, and others may rely on it in turn.

## Steps

1. Clearing the versions fetched when opened (*What is decided* 1). *Built*: `OpenedList.held`, `clear`; the hub's
   `letGoOpened` (`POST /hub/api/past-versions/let-go-opened`), the node's `pastVersionsRound`; the card's line and
   button. `openedListFor` now finds its list by the folder itself, as `letGoListFor` does (a list asked for by
   another name was another list).
2. Packs that leave past versions out (2). *Built*: `writePackLeaving` (libgit2's pack builder, each object put in
   itself), `servePack`'s `leaveOut` and `left`, `fetchPack`'s `takeLeft`, `LetGoList.giveChallenges`; tried in
   `packs.test.ts`.
3. Snapshots from a device that let go (3). *Built*: the envelope's `away`, a snapshot's `leaves`,
   `snapshotLeaving`, `heldForGood`, `followOwn`, `listAway`, `repoint` following what a snapshot left out; tried end
   to end in `past-versions-network.test.ts` (Bo's snapshot leaving a take of Ada's out, his older packs cleared, the
   take read back).

Found as step 3 was tried: a device that let a version go and then took in a snapshot of another's log that held it
had it here again, whole, and kept it for good, as a round passed over a version already listed. Each round now takes
out again what is listed and here, unless a branch has it now (`letGoRound`, `dropVersions`).

## Later

- **How long fetched versions are kept, as a setting**, if asked for: 30 days for now. *Decided against in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): 30 days, and they can be let go of at once.*
