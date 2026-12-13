---
status: done
area: servers
changes: [0112, 0121, 0264]
replaces: [0153, 0282]
---
# 0284 · A server that updates itself takes every release

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0477](0477-a-server-restarts-to-an-update-at-once.md).
<!-- /made -->

Changes [0112](0112-server-hardening.md) (a release that changes the protocol held until a device runs it), and
with it [0121](0121-server-review.md)'s and [0153](0153-a-hold-counts-workspaces-that-open.md)'s counting of
workspaces, [0264](0264-a-protocol-change-that-still-syncs.md)'s taking at once only a release that still syncs,
and [0282](0282-a-server-follows-its-devices-to-a-newer-protocol.md), which they all lead to.

**Status: built.** A server run with `--auto-update` held back a release that changed how devices sync. It put
the release in place only once devices of its workspaces ran it: devices of one workspace if it held one, else of
two. The aim was not to leave every member behind overnight. But a server holds several workspaces, each with
several devices, and they never all move together, so any count was a guess. The hold also went wrong in practice:
the owner's server sat on 0.15.0 while their devices ran 0.20.0, as none of them ever said what it waited for
(0264). Each fix since has added more to wait on.

The owner's rule instead: a server set to update itself takes each release as it comes out. Devices update
themselves (the desktop app is told when a device it meets runs a newer kuraa). A server meant to stay on one
version is run without `--auto-update`, and updated by hand.

## What changed

- **No hold** (`autoUpdate`, `updateFrom`, selfupdate.ts): each newer release, signed with the release key, is put in
  place as it is found, whatever protocol it speaks, and restarted to at night (between 3 and 5), or at once when a
  device of its workspaces runs a newer kuraa that does not sync with it (`newer`). The file a server kept of a
  release it held (`held`) is deleted as it starts.
- **`--auto-update-all` is `--auto-update`.** It is still accepted, as services written before this run it, and
  `install --service` no longer offers it. `server status` says `updating itself to each release`, or not.
- **Taken out:** the count of workspaces whose devices ran a newer protocol, the hub's count of the workspaces that
  open (`openWorkspaces`, 0153), and 0282's news of a newer protocol that still syncs (`onNewerProtocol`).
- **Kept:** `kuraa-host update` still says when the release it put in place will not sync with devices on older
  ones (0264's `MIN_PROTOCOL`), and a release that does not start three times is still gone back from (0099).

## What it does not do

It does not reach a server still running an older release. One on 0.16 to 0.20 holds any release with another
protocol until it is updated once by hand (`kuraa-host update`, then a restart). One on 0.21.0 takes at once the
release carrying this, as long as that release still syncs with 0.21.0's protocol, and every release after it.
