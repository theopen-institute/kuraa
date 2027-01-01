---
status: done
area: sync
changes: [0445, 0666]
---
# 0782 · What a copy and a backup say of how they stand

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0789](0789-one-of-your-workspaces-from-its-server.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14), from a tester's reports; built.** Two reports from the tester's third
round, both of the app saying more than it knew: a workspace copied here *"from Mateo's Mac"* while that Mac was off,
the phone's list saying it was connected to it; and a personal backup on GitHub turning the light red on a sync that
went through a few minutes later, by itself.

## Decided

- **A copy of one of your workspaces looks for your computer before saying it copies from it.** The first notice
  named the computer it would try (*Downloading "Past Papers" from Mateo's Mac…*) before anything had answered. It now
  says *looking for Mateo's Mac*, and where the workspace has a backup, *else from your backup at …*; it names the
  computer as the one copied from once that computer has let this device in, and the backup once it comes from there.
  *Connecting to …* is said once one of those computers connects, not any device of the workspace (a server, which
  it is not copied from).
- **Computers not seen lately are waited for less.** 0445 waits 15 seconds for your computers before the backup. Where
  none of those holding the workspace has been seen by this computer in the last minute, most likely they are off: it
  waits 5 seconds, enough for one that has only just come online, and goes on to the backup.
- **Connected means connected.** A device was said to be connected while its link had been let in, though it had
  closed and not yet been taken off the list; now only while it is open.
- **A backup's failure that may pass is tried again before it is said to fail.** A failed sync turned the light red
  at once (0666: red is failing). Most of those pass by themselves: the site not reached or too slow, the backup
  moved on while this device synced, git busy here, or a site's passing error of no known kind. Those now show yellow
  (*a sync did not go through, and is being tried again*), and red once they have lasted ten minutes over two tries
  at least. Those that need someone to act (a sign-in refused, the repository not found, no permission, the disk full)
  are red at once, as before. The host says since when a backup's syncs have failed and how many in a row
  (`failingSince`, `failures`); in `kuraa.sync-state` an online copy whose failure is being tried again is `behind`,
  with the reason `error`, since when it began. A host that does not say since when is read as before: failing.

## Why

- **What it does not know, it does not say.** A notice naming a computer that is off, or a light saying it is
  connected, sends someone to look for a fault that is not there.
- **Red asks for something to be done.** A failure the app is already seeing to, and that usually passes, is not
  that; one that lasts, or that only someone can mend, is.

## Not decided

- A phone back from the background shows its links as they were until they time out (15 seconds without word). Its
  links could be checked again as it comes to the foreground. *Done in [0984](0984-back-from-the-background-without-a-wait.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) and [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md).*
