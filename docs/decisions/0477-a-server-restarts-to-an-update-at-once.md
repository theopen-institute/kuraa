---
status: done
area: servers
changes: [0052, 0284]
---
# 0477 · A server restarts to an update at once

Changes [0052](0052-the-server-updates-itself.md) and [0284](0284-a-server-takes-every-release.md): a server running
with `--auto-update` restarted to the release it had put in place at night (between 3 and 5), or at once only when a
device of its workspaces ran a newer kuraa that did not sync with it.

**Status: built.** Asked for by the owner (2026-12-07): kuraa updates quickly, but they often had to run
`systemctl --user restart kuraa` for an update to take hold. *"I think it's better to restart as soon as the update
arrives."*

## What was wrong

Nothing broke: the server took each release within six hours of its publishing (sooner when a device ran it), put
it beside the one running, and then waited for a random time between 3 and 5 at night, by the server's own clock,
before restarting to it. The desktop app and phones update themselves at once, so for most of a day after each
release the person's devices ran it and their server did not. The night fell by the server's time zone, often UTC
on a rented server, which can be anyone's afternoon. And a server is restarted quickly: it saves everything first,
its service starts it again ten seconds later, and devices connect again on their own. Waiting for the night spared
members those seconds and left the server behind for a day instead.

## What changed

- **Restarted to at once** (`autoUpdate`, selfupdate.ts): once a release is put in place, the server says
  `kuraa <version> is in place: restarting to use it` and stops, saving everything, for its service (systemd's
  `Restart=always`, launchd's `KeepAlive`) to start the new one. `untilNight` and the wait for a device of a newer
  protocol (`newer` now only has it look at once, as `newerRelease` does) are taken out.
- **Kept:** a server still waits for a workspace being joined to be in (an hour at most, 0099), takes every release
  whatever protocol it speaks (0284), goes back to the last version that ran well should a new one not start three
  times, and is run without `--auto-update` to stay on one version.

## What it does not do

It does not pick a quiet moment: members connected as it updates lose touch with it for the seconds of the restart,
which their devices bear as any break in the connection. Two releases published within hours of each other are two
restarts.
