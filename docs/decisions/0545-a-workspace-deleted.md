---
status: done
area: interface
---
# 0545 · A workspace deleted, and a folder put in the Trash

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0900](0900-a-testers-fifth-round-second-quick-batch.md), [1089](1089-only-what-is-checked-is-deleted.md), [1091](1091-a-device-that-let-versions-go-holds-not-all.md) and [1131](1131-ten-more-open-questions-built-or-closed.md).
<!-- /made -->

> Extends [0376](0376-your-workspaces-on-all-your-computers.md) (an entry may say its workspace was deleted) and
> [0111](0111-settings-workspace.md)'s ways out of a workspace (a third, for one you are alone in). A new platform
> service, `platform.trash` 1.0, the host's side ([0391](0391-the-platform-for-the-host.md)). `PROTOCOL` is
> unchanged.

**Status: built.** The owner asked (2026-12-08): *"Is there no way to delete a workspace that is only yours? Can only
remove the device from it? Should deleting the files be an option too?"* Shown the two parts below, *"yes, build
both"*.

## Why

A workspace no one else is in could not be got rid of. **Leave this workspace…** is refused to the owner (0230), who
is to hand the role on first, and there is no one to hand it to. **Remove this device from this workspace…** takes
it off one computer and leaves its folder; the entry in your settings stays (0376), so your other computers go on
offering it, and the folders are deleted by hand in Finder, computer by computer.

## What is decided

### 1. Remove this device… may put the folder in the Trash

Its dialog has a box, **Also move its folder to the Trash**, unticked. Ticked, the folder goes once its host has
closed (its edits written and committed): `DELETE /hub/api/workspaces/:id?folder=away`, which answers where it went.
The page says it: *The folder of "…" is in the Trash*, or where Kuraa keeps it (§3). Where this device holds work no
other device is known to hold (`onlyHere`, 0402; `GET /hub/api/workspaces/:id/only-here`), the dialog says so before
it is asked: *if its folder goes to the Trash, the Trash holds the only copy*.

For every workspace, shared or not: it is this device's copy alone, as Remove this device… always was.

### 2. Delete this workspace…, where no one else is in it

In Settings › Workspace, under Leave and Remove, shown where the host lets workspaces be taken off its list and
no one but you is in it (one that does not sync is yours alone). The hub decides, and says why not in words
(`GET /hub/api/workspaces/:id/delete` → `{ why }`, asked before the page leaves the workspace, and again as it is
done):

- **someone else is in it**: delete only a workspace you are alone in; leave this one;
- **you are not its owner** (one from before 0070 may have another);
- **a server holds it**: take it out first (People › the server › Remove from workspace…). A server taken out
  deletes its copy once it hears so from a device of the workspace (0121), and once every computer of yours has
  deleted it there is none left to tell it. So it is taken out by hand first, and Delete waits for that.
- **your settings are not kept here**: your other computers could not be told.

Asked (*Delete "…"? It is taken off all your computers…*), `POST /hub/api/workspaces/:id/delete`:

1. Your settings' entry for it is sealed anew as `{ deleted: <ms> }` in place of what a copy is made by
   (`deleting`). It opens as no entry, so it is offered nowhere (the menu, Settings › You, a seat).
2. This computer takes it off its list and puts its folder away (§3).
3. Each other computer of yours that holds it, as its settings change or every five minutes (0376), finds the entry
   says deleted (`deletedHeld`), checks that you are alone in it there too, and does the same. It never writes
   the entry back as a workspace (`noting` passes a deleted one by).

Your personal backups of it are kept, and stay listed with your settings: Kuraa deletes no repository here. Deleting
one Kuraa made is [0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md)'s, from the backup (open the
workspace and remove its backup first); offering it in this dialog too, unticked, is left for later.

**Leave this workspace…** chosen by its owner, alone in it, now says there is no one to leave it to and points to
Delete, in place of telling them to transfer ownership.

### 3. A folder put away: the system's Trash, else kept thirty days

`putAway` (host `putAway.ts`) never deletes a folder outright. Where the device's app offers the platform's **`trash`**
service (`TrashService.put(path)`, the host's side only), the folder goes to the system's Trash, to be taken back as
anything else is: the desktop app gives it on every system through the `trash` crate (the Trash on a Mac, the Recycle
Bin on Windows, freedesktop's on Linux). Where none is given (the iPhone, which has no Trash for an app's own files; a
host run without an app), or it refuses, the hub keeps it itself: moved into **`Deleted workspaces`** beside its list
of workspaces, named `<folder> (deleted <date>)`, and deleted once thirty days have gone by (`sweepKept`, as the hub
starts). Not a phone's special case: any device without a Trash.

## Not decided here

- **Taking one back from Kuraa's own kept folder** is by hand (move it back, Open a folder…). An app with no Trash
  of the system's might list them. *Done in [1131](1131-ten-more-open-questions-built-or-closed.md).*
- **An older Kuraa on another computer of yours** reads a deleted entry as one that does not open: it does not offer
  it, but where it holds the workspace it writes the entry back, and the others offer it again. All your computers
  update together; this is left. *Decided against: all your computers update together; it is left.*
- **A workspace that could not be opened** cannot be deleted (its people cannot be read): remove it from each
  computer with its folder. *Answered in the item itself.*
- **Others in it**: ending a workspace for everyone is not this. The owner takes them out first, or leaves.
  *Answered in the item itself.*
