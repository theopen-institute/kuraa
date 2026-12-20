---
status: done
area: people
changes: [0402, 0479, 0700]
---
# 0705 · Every person in a folder of their own, their history with them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

> Changes [0402](0402-signing-out-of-a-device.md) and [0479](0479-several-people-signed-in-at-once.md), where the
> first person's files were the device's folder itself, and [0700](0700-a-workspaces-history-beside-its-folder.md),
> where every person's git folders were kept together.

**Status: asked for by the owner (2026-12-13); built, steps 1 to 5.** Asked what goes in `~/.kuraa`, and why a workspace's
history is in `~/.kuraa/repositories` on the computer's own disk but in `<disk>/.kuraa/<account>/repositories` on
another (*"Can't we keep these parallel?"*), the owner pointed out that one account on a Mac already holds several
identities (*"I can have multiple identities operating from my single macos user account already. How are these
stored and differentiated?"*). They then asked whether signing out offers to remove a person's history (it removed
the workspaces and left their histories behind: fixed first, before this record), and *"why is there a distinction
between the first person and additional people? Would it make more sense to use people/<v>/\* for everyone?"* Told
that it would, and that per-person history and the sign-out fix touch the same folders, they said to write it up and
build it.

## What was there

- **The first person was the device's folder.** Their identity, keys, settings' store and credentials were in
  `~/.kuraa` itself (on a phone, the app's own folder), beside what is the device's: the list of people
  (`people.json`), what the DHT and relays keep, the data format (0644), a server's install. Everyone added since
  (0402) had a folder of their own, `~/.kuraa/people/<16 hex digits>/`. Every place that handles people handled the
  first one apart: never let go of, forgotten only in part (their folder stayed, as the device's), named `''`.
- **Their app data the same.** The first person's list of workspaces and preferences were the app's data folder's
  own; each other's in `people/<folder>/` there. The first person's preferences were also the app's (the git program
  it starts with).
- **One history folder for everyone.** Every workspace's git folder (0700) went in `~/.kuraa/repositories`, whoever's
  it was, and in `<disk>/.kuraa/<account>/repositories` on another disk: a person signing out, or forgotten, left
  theirs among everyone's.

## What is decided

1. **Every person in `people/<folder>/`, the first included.** The device's folder keeps only the device's own:
   `people.json`, `people/`, `format.json`, `dht-nodes.json`, `relay.json`, a server's `server/` and `server-data/`
   (and, until the workspaces in it open again, the `repositories` of before; on a phone, the app's own files beside
   them). Nobody is `''` any more.
   - **Moved once, as the app starts** (`DevicePeople.settle`): a device whose first person is still in its folder
     has them given a folder of their own, and everything of theirs moved into it (all but the device's own), before
     any hub starts. The list says it first, so a move cut short goes on at the next start. A device with no one yet
     makes its first person a folder at once.
   - **What is kept by their name elsewhere keeps it.** Their page's storage (0173) and the device's search (0629)
     knew the first person as `''`: their entry in the list is marked `first`, and they still are, so nothing kept in
     the browser or in Spotlight is lost. Their workspaces folder keeps its name (`~/Kuraa Workspaces`, no name in
     it). Their keys in the system's key store keep the names they had: each file names its own (0576), and only keys
     written from now on take the folder's prefix.
   - **Whoever is "the" person** of a process that keeps one (the command line, `pnpm dev`): whoever is signed in in
     the window, read from the list (`homePersonFile`); `~/.kuraa/person.json` only on a device not yet moved.

   Built.
2. **Each person's app data in `people/<folder>/` of the app's data folder, the first's included.** Their list of
   workspaces, their search record and the workspaces put away (0545) are moved there with them; their preferences
   copied there, the app's own `preferences.json` staying the device's (the git program it starts with, before
   anyone's hub). Built.
3. **Each person's history in their own folder, the same on every disk.** `~/.kuraa/people/<folder>/repositories` on
   the computer's own disk; `<disk>/.kuraa/<account>/people/<folder>/repositories` on another. `<disk>/.kuraa/<account>`
   is to that disk what `~/.kuraa` is to the computer's own: the account named there because a disk is shared by
   every account that mounts it, where a home folder is one account's already. Letting go of a person's folder lets
   go of their histories with it.
   - **Those kept before in the shared folder move as each workspace opens**, under its lock, like a git folder moved
     out of its workspace (0700 step 4): renamed on the same disk, its pointer written anew. One not opened again
     stays where it is, and is still found by its pointer, and removed with its workspace.

   Built.
4. **Signing out, or forgetting someone, takes their workspaces' histories with them** (0402): built before this
   record, as the fix that started it. Built.
5. **The wiki says it**: Workspaces and hubs (where histories are kept), Working together (`~/.kuraa`), Desktop app,
   Development (`pnpm dev`'s identity). Built.

## Not decided

- Folders on a phone named by the app (the log, the bench, a signed-out person's workspaces out of the Files app's
  sight) stay where they are: they are the app's, not a person's.
  *Answered in the item itself: they stay where they are.*
- An older Kuraa, started after the move, finds the people where this one put them (0402's list), and the first
  person listed with an empty folder beside them, which it does not let go of. Not marked a newer format (0644), as
  nothing is lost by it.
  *Dropped: no Kuraa from before the move is in use (protocol 32, [0942](0942-a-handover-is-final.md)).*
