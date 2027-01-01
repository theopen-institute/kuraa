---
status: done
area: sync
changes: [0744, 0846]
---
# 0962 · Health says a device not in step: no history in common

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20), from 0846's open item (*Health says it*); built 2026-12-20.**

## What it was

A copy that began a history of its own before the workspace's came carries its work onto the workspace's
([0846](0846-a-copy-holds-the-workspaces-history.md), 3). Until it has, the device whose history is the workspace's
takes none of the other's, and said so in its log alone: *its history of main has none of this workspace's: not
brought in*. Its owner, looking at the workspace, saw nothing: the other device was connected, and its work did not
come.

## Decided

1. **The workspace's Health says it** ([0744](0744-a-workspaces-health-in-settings-workspace.md)), a line for each such
   device, delayed (yellow), among its other lines, for its owner and admins as the rest is: *Not in step with Bo on
   desk: no history in common. It adds its work to this workspace's by itself once it is on and has the workspace's
   history. Nothing is lost.* The device is named as People names it. No button: there is nothing to do here.
2. **What to do is 0846's, and nothing new.** That device carries its own work, by itself, as the workspace's history
   reaches it: so it has to be on, and nothing is done on this one. Where it runs an older Kuraa than this device (the
   release it last said, 0155), the line says that instead, as 0846 has a copy left so by an older Kuraa mended as it
   updates: *It runs an older Kuraa. Update Kuraa there, and it adds its work to this workspace's by itself.* A Kuraa
   from before 0846 (0.32.3) no longer syncs with this one at all (protocol 33), which the sync light's own line says,
   so *older* is any release before this device's: what mends a copy that does not carry is the newer release's.
3. **A fact of the host's, read as Health opens** (`GET /api/health`, `apart`): the devices whose work was not brought
   in for that reason, each by name, whose it is, a server's or not, and whether on an older Kuraa. As the log's line
   is, it is known from what that device sent since Kuraa started here, not kept: after a restart it is said again once
   that device has connected.
4. **It clears when the condition does**: as work of that device's comes that this history holds or shares a commit
   with (its carrying, or a copy made again there), and, read against the branch as it is, once its work has come into
   this history another way (its carrying taken from a third device). A device out of the workspace is not said.
5. **Said at once, not after a wait.** A copy that carries does so at its next sync, in seconds, and Health is read
   only as Settings › Workspace opens: a line that lasts a moment is rarely seen, and one that waited ten minutes after
   each restart would often not be seen at all.

Not said on the other device, the one whose history is its own: it has nothing to wait for but the workspace's
history, which its own line says while it waits (0846, 2; [0961](0961-a-copy-that-cannot-fill-says-why.md)).

## Steps

1. The host: the devices apart kept by Bringing as their work is refused (`apartNow`, `apartFrom`), named by
   `Peers.apart`, in `workspaceHealth`. *Built*, with a test of two devices (peers-joining.test.ts): said while the
   other has not carried, gone once it has.
2. The line (workspaceHealth.ts, `S.health.apart`, `apartOlder`). *Built*, with a unit test.
3. The wiki's [Using Kuraa](../wiki/Using-Kuraa.md) told of it. *Built*.

## Later

- **Kept across a restart.** The fact is known from what a device sent since Kuraa started. A device that stays away
  after this one restarts is not said until it connects again; what it last sent is still among the fetched refs, and
  could be read from there. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
