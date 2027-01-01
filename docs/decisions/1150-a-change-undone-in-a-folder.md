---
status: done
area: sync
changes: [0724]
---
# 1150 · A change undone in a folder, and a pack that never ended

> Found by the people sim ([1119](1119-people-simulated.md)) in its night run: two of its computers took all the memory
> there was, seconds after Kuraa opened, each time it opened.

**Status: built.**

## What happened

Someone changed a document in a folder, and it was changed back before another device had fetched, with something else
changed before each. The other device, fetching, never finished: libgit2 went round for good taking the pack in, each
round in memory of its own, and the system stopped Kuraa or slowed to a standstill. Opened again, it fetched the same
again. Nothing was lost, and nothing was said. Any two devices could meet it; every version with thin packs has it.

## Why it was so

[0724](0724-thin-packs.md) leaves out of a thin pack what the receiver has: each version a commit of the receiver's has
at the places the pack's commits change. A folder the first commit sent leaves alone is not looked into there, so its
files were not counted as the receiver's. The document's old version was then sent as a delta of the new, and the new as
a delta of the old.

libgit2's indexer, when nothing more can be made, fills in a base from the receiver's own objects. It filled in the old
version, made the new of it, then made the old of the new, found it had that already, refused it, and tried again.

## What it decides

- **The sender leaves out every version the receiver has that a delta is made from.** A version a parent in the pack
  has, which nothing so far has put in the pack, is the receiver's (the walk gives parents first). Every base in the
  pack is then one before it, whatever was changed back.
- **The receiver refuses such a pack, at once.** Devices of before go on sending them. In `libgit2.patch`, an object
  filled in that then comes in the pack too is an error, as is a delta whose base is there and which still cannot be
  made. The pack is then asked for again with no delta of what the receiver has (0756), and comes. git's own
  `index-pack` keeps such an object twice; then a lookup may find either, and reading through the pack's goes round as
  taking it in did.
- `packs.test.ts` has both: the change undone, between every pair of the two gits, and a pack as a device of before
  sends it. With `kuraa.10` both go round for good.

## Later

- In a sealed space a pack is kept as it was sealed, and cannot be asked for again without deltas. One that a device of
  before seals of a change undone is refused, not gone round for good, and what it holds waits for that space's next
  base. Once its devices are updated none is made.
  *Known limit.*

Both are in the libgit2 Kuraa is built with, so a release of its builds comes before this is merged (0724).
