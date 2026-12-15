---
status: done
area: sync
changes: [0756, 0769]
---
# 0803 · Past versions fetched when opened, experimental

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0815](0815-partial-clones-list-kept-whole.md) and [0829](0829-carrying-apart-from-past-versions.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), built.** After the audit of Kuraa's git (0790), the owner, of Kuraa's
partial clone (0756: past versions of large files let go of and fetched when opened; 0769: packs that leave them out):
*"I would like to keep [it] completely off by default and marked in all interfaces as experimental."* Asked whether to
hide the choice or keep it in sight: *"label it experimental, keep it visible."*

## Decided

1. **Off unless a device's person turns it on** (as it was). Every device keeps the full history unless its person
   chooses *Fetched when opened* in Settings › Host, phones too (0756). Until one does, nothing is let go of, no fetch
   leaves anything out and no snapshot leaves anything out; a device that keeps the full history only answers others'
   asking.
2. **Said experimental wherever it shows** (built):
   - Settings › Host, *Past versions of large files*: the option reads *Fetched when opened (experimental)*, its help
     says so, and while it is chosen a line under it says what the device relies on and that changing back fetches
     every past version back.
   - The workspace's Health: each line about past versions let go of, and the warning that no device keeps the whole
     history, ends by saying that fetching them when opened is experimental.
   - The wiki's *Using Kuraa*, and the setting's own note in `settings.ts` (`pastVersions`, as `settings.json` has it).
3. **A device that chose it keeps its choice**, only labelled: putting it back would fetch every version it let go of at
   once, which the person did not ask for.

Why experimental: it is the most involved part of Kuraa's git, the part 0790 found most to fix in, tried little on
real devices (never on an iPhone), and safe only as long as a device that keeps the whole history proves what it holds.
Changing back to *Kept on this device* fetches everything back, so trying it is undone by the same setting.

## Not decided

- When it stops being experimental: tried on a phone and a computer letting go in a real workspace for some weeks,
  with a server as the whole copy, and nothing lost or left unfetched. *Settled by the owner (2026-12-15): experimental
  for some time yet; not to be asked again until they bring it up.*
