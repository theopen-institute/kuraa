---
status: done
area: sync
changes: [0384, 0545, 0783, 0860, 0956, 1018]
---
# 1089 · Only what is checked is deleted, and in one way

**Status: done (2026-12-29).** Asked for by the owner, from an audit of every place that deletes, repacks or replaces a
workspace's history or your settings, on the condition that each mend make the code simpler or more general, and not add
a case to it.

Most of those places know what they delete is elsewhere: a pack goes once a new one, on the disk itself, lists all it
held; a past version goes once a whole copy has proved that it has it. Five did not.

## What it decides

1. **Nothing is taken out of the sealed repository while what a chain needs cannot be told.** A collection
   ([0956](0956-the-sealed-repository-collected-by-what-is-kept.md)) keeps what each chain's line reaches, and takes away
   everything else. Where a commit in the middle of the line was gone, or a commit's tree, what lay beneath it was in no
   line, so the next collection took it away: the whole pack too, which may be the last copy of the work. Now it takes
   nothing until the chain is mended, or a sound base here holds all of it. *Built.*
2. **The place of your settings' store is cleared in one way.** Three places did it: one put a store opened there aside
   ([1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md)), and two removed whatever was there (going on
   without the store awaited, and a store awaited for an identity gone from the device). All three put it aside now, and
   remove only a copy cut short. Where nothing else was put aside, that store goes back in its place. *Built.*
3. **A store founded as a browser's page asks is gone** (0384, *Only a browser*). Nothing has asked for it since
   [0702](0702-one-holder-and-devices.md), and it removed the store's folder wherever the store did not open.
   *Built.*
4. **A server's second copy of a workspace is put away, not deleted** (0783): kept thirty days beside its list, as the
   copy it joined again for is. That the other copy holds all of it was taken for granted. *Built.*
5. **A folder moves to another disk in one way**: copied under a name of its own, put on the disk itself, given its name,
   and only then the original removed, as a history moves already ([0809](0809-edits-kept-on-the-disk-as-they-come.md)). A
   workspace's folder moved, and one put away ([0545](0545-a-workspace-deleted.md)), removed the original with the copy
   not yet on the disk. A server device's sealed copy is on the disk by its name, too, before what it was made from goes.
   *Built*, by the code that moved a history; a power cut is not tried.

6. **A damaged pack is kept where it held something no whole copy has.** Mending from the whole history
   ([0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md)) took such a pack out, and what only this
   device had with it: a version stored against a damaged one was lost, though its own bytes were sound. The pack and
   its index now go to `kuraa/history/damaged-packs` first, where nothing takes them away; if they cannot be kept, the
   pack is not taken out. Git reads the version from there beside a sound copy of the damaged one. *Built.*

## Later

- The last device with the whole history, removed while the others let past versions go
  ([0756](0756-past-versions-of-large-files-fetched-when-opened.md)), is not warned of: what is only here is told by the
  latest commits alone. *Done in [1090](1090-a-device-that-let-versions-go-holds-not-all.md)*, for removing it on the
  device itself.
- A chain no device can mend, and no base here holds, keeps the sealed repository from being collected: it grows until then.
- What a kept pack still has, read back by Kuraa itself: libgit2 does not go on to a sound copy where the one in the pack
  is damaged, as git does, so it takes a step of its own. Until then the log says where the pack is.
