---
status: done
area: apps
---
# 0155 · Each device says its release

> Follows [0099](0099-servers.md) (a device's hello says the release it runs, so a server may update
> sooner) and [0112](0112-server-hardening.md), [0121](0121-server-review.md) (a server's view under
> **People**).

**Status: built.** Someone running a server for their workspace could not tell from the app which
release it ran. People showed *newer Kuraa* or *older Kuraa* beside a device only when the two
spoke different protocols and did not sync; a server a release behind, speaking the same protocol,
looked like any other, and finding out meant `kuraa-host server status` on the server itself.

## What changed

- **Kept as said.** Each device already says, in its hello, the release it runs (`version`: a
  release's, the desktop app's; nothing from `pnpm dev`). A device now keeps what each member's
  device last said (`PeerNode.releases`), for as long as it runs, and drops it if a later hello says
  none. A member's alone: anyone can say hello, and what a stranger says is not kept.
- **In the status.** Each device carries `release` (`0.14.1`, or null: not known, or not a release),
  and this device its own (`device.release`).
- **Shown.** Beside each device's name in its person's or server's view under **People**, and in the
  list of other computers; a server's line in the list shows its release, as a server has one
  device (a person's line does not: their computers may run several). This computer's own release
  is beside it too, to compare. Each as a quiet tag, with what it is as its title; *newer* and
  *older Kuraa* stay as they were, the warning that the two do not sync.
- **Shown, never acted on.** A device says what it likes of its release. Updating still goes by what
  0099 and 0121 say (news only from a member, a protocol switch only where devices of two
  workspaces run it), not by what this shows.
