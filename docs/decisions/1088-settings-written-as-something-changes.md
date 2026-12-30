---
status: done
area: sync
changes: [0256, 0376, 0464, 0935]
---
# 1088 · Your settings smaller, and written as something changes, not by the clock

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1093](1093-a-change-to-your-settings-as-its-steps.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

**Status: done (2026-12-29).** Not yet tried on the owner's devices.

## Why

The owner's settings, measured on 29 December: a file of 1.1 MB, 1 MB of it ten workspaces' entries
([0376](0376-your-workspaces-on-all-your-computers.md)), each with all of its workspace's records. Of 80 changes in a week, 48
only said which workspaces their computers know of, most of them probably a computer saying again that it held what it had
the day before. The history took 96 MB, 69 of them 290 loose objects; packed afresh, the whole of it is 31.

What stays: your settings are a plain file on your computers and travel as a sealed chain (0830, 0868), and what a server
device of yours must not read is sealed in the file as well (0206).

## An entry without key records

The records that carry keys (`xwing`, `backup-xwing`, `person-key`, `person-key-for`, `secret-for`) are left out of an
entry: about 54% of what eight of the owner's held. A copy has them from the computer or server it comes from, which holds
them all. The rest stay, for good: a personal backup holds no record (0445), so a workspace copied from one alone has who
owns it and who is in it from its entry. So do the X-Wing keys named for the two devices of a sign-out that carries the
workspace's secret (those of before 1056): whether that secret counts is told by them (1029), and a copy made from an
entry without them could go back to the secret of before.

An entry written with them loses them as any computer of yours next writes to the list for a reason of its own, whether it
holds that workspace or not: no pass of its own. It is written only where the entry it was made from is there still, and dated
just after that one, so that a new secret said meanwhile elsewhere wins. An older Kuraa reads such an entry as it is, and does not write it back, as it never compared the
records. No change to the protocol. *Built.*

## A holder said as it changes

A computer says that it holds a workspace as it begins to, and again as its name or its signing key changes, not each day.
Whatever else it writes to the list dates its holders again in the same change. When a computer was last about is told by when
this one last met it, in any workspace or in your settings, which was already the later of the two.

So a fortnight's silence decides nothing now:

- A copy is asked of every computer that holds the workspace and was not removed, those heard from latest first. One long
  silent (the app deleted and installed again) is named last, until it is removed in Settings › You.
- A workspace you are out of is marked out by the last of your computers to find it so, as before, but one that is silent
  counts as holding it still. By its date alone, a computer holding it and saying so once would have been passed over
  after a fortnight, and the two would have marked it out and written it back by turns. So while an old copy of the app is
  listed as holding a workspace you have left, your other computers go on offering it, until that copy is removed.
- A computer that joined again under another device key is told by the key it signs with, which stays: its holder of before
  never counts as another computer, and goes with its own.
- A workspace taken off a computer is taken off its entry whether it was open or not; where the list cannot be written
  then, as it next is, until Kuraa quits. Nothing else would take it off now.
- A holder written before 0464 says no signing key, so it cannot be told to be a computer removed: it stays, last.

A Kuraa from before still goes by the fortnight, so until 0.41 a holder a week old is said again: a week rather than a
day, as that is well within it.

## The list looked at as something changes

Every five minutes each computer looked at whether the list still said what it held. Now it looks as what the list says may
have changed: a workspace's members or secret, a server saying another address than before, its syncing started, its name; and as before when a workspace opens and when your settings change. What comes within a
second is looked at once. A copy that is leaving its workspace for a fork of it (1069) is passed over until it has gone on in the fork: it says
it leaves, and waits for the others to have heard, longer than that second on a slow network, and the list would have marked
out the one before, which stays on it as it was. A list that could not be written is tried again after a minute, then twice as long each time, an
hour at most, as the five minutes no longer come round to it; sooner where something changes, but not within a minute, as
it most likely fails again. One that could be written, but without a workspace that could not be told of then, is looked at
again after five minutes.

## Loose objects packed by what they weigh

Loose objects are packed once they take up more than the packs do, and 4 MiB at least, as a chain is made whole again once
what came since comes to as much (0868). git's own rule, about 6,700 of them, stays beside it. On a computer with git it is
git that packs them (`git repack -d`), in the background; elsewhere, Kuraa (0256). `gc.auto` 0 turns it off with the rest.
Whether it is due is looked at after a fetch and every fifty commits, as before, and at the first commit after a workspace
opens: counted from nothing at each start, fifty seldom came. And after sealed work is brought in, which is how your settings
and a sealed workspace mostly come: a device that only took such work in never looked (found on the owner's Mac, 29 December).
Only where the packs named something new: work waiting for a policy is tried again each minute.

One repository at a time, in the background: after an update every workspace of a server may be due at once, and each
packed beside the others is what [0099](0099-servers.md) keeps its housekeeping from. Kuraa's own goes 16 MiB at a time, in the order
the objects were written: all at once it held libgit2's thread, and every workspace's fetch, for 4 s (76 MiB, on a Mac);
now for half a second at most (81 MiB), for packs a little larger (5.8 MiB, not 4.0). Where git fails, or takes over half an hour, it
is said in the log, and tried again once as much more has come or as Kuraa next starts; what it left half written is taken
away a day on.

Looked at so soon after a workspace opens, it could still be under way as the workspace closed, and write in a folder that
was moved or deleted next (26 of the host's test files could not clear theirs away). So a workspace that closes ends its housekeeping
first: git's pack is stopped, which leaves nothing half made, and Kuraa's own waited for, five seconds at most.
And packing and letting go of past versions (0756) take turns: a pack being made fails for a version let go of meanwhile, or
holds it again.

By this rule the owner's settings (69 MB loose, 26 packed) and Aging Project (52 and 32) are due, App Testing (20 and 70) is not.

## Later

- **Loose objects beside large packs** stay until they weigh as much: 20 MB beside App Testing's 70. A ceiling (32 MiB, say)
  would pack them sooner, as only what is loose is written again, whatever the packs weigh.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
- **The old entries in the history** stay in it, as every past version does. Beginning your settings' history again would
  drop them. *Known limit.*
