---
status: done
area: sync
changes: [0402, 0545]
---
# 1091 · A device that let past versions go does not hold all of your work

**Status: done (2026-12-29).** Asked for by the owner, from what
[1089](1089-only-what-is-checked-is-deleted.md) left for later.

Before a workspace is removed from a device, or its person signs out and takes their workspaces with them, Kuraa says so
where no other device has all of its work ([0402](0402-signing-out-of-a-device.md),
[0545](0545-a-workspace-deleted.md)). It went by the latest commits alone. A device that fetches past versions when
opened ([0756](0756-past-versions-of-large-files-fetched-when-opened.md)) has the latest commits, and not the past
versions of large files it let go of, each because another device had it. Where that other device was this one, the
warning stayed away, and removing this copy lost them.

## What it decides

**A device that let past versions go is not counted as having this device's work, however far its branches are.** Each
says so already (`letGo`, [0771](0771-one-whole-copy-not-warned-of.md)), and is remembered as it last said it, so it is
known while it is away, and for a workspace that is not open. *Built* (`onlyHere.ts`).

- **The warnings there are, made true; none added.** The owner keeps a whole copy, and what is said of whole copies is
  said in Health alone (0756, *Whole copies* 4 and 9). That stands: taking another device or a server out of the
  workspace warns of nothing.
- **It can be said where nothing would be lost**: where the device that keeps the whole history has not yet heard of the
  latest work, and the one that has let versions go. No other device is known to have all of it then, which is what the
  warning says.
