---
status: done
area: interface
changes: [0369]
---
# 0487 · File › Add a workspace…, in place of Your Workspaces and Open Folder…

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0788](0788-a-workspace-from-a-repository.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-08); built.** It changes the desktop app's File menu as
[0369](0369-what-the-platform-offers.md) (its step 4) has it, which the app carried over from the Electron app
([0127](0127-a-tauri-shell.md)).

The owner, of File › Your Workspaces: *"what does the 'Your workspaces' option even do? It just seems to reload the
page."* Then: *"Okay, get rid of it. Also, the 'Open folder' option is for creating a new workspace, no? … Yes, the
open folder is ambiguous right now. Replace it with add workspace."*

## What was there

The app's own items in File, beneath the page's New Document:

- **Your Workspaces** showed this computer's hub page, with no workspace named, at a new address. From the launcher, or
  from another host's pages joined, it led back to your own workspaces; on your own workspaces, which is nearly always,
  it only loaded the page again.
- **Open Folder… (⌘O)** made a folder already on the computer a workspace, which is one of the three ways **Add a
  workspace…** offers (a new folder, an existing folder, an invite link joined). Named as a file is opened, it read as
  the way to a new workspace, which it is not.

## What is decided

- **Your Workspaces is gone.** The launcher has its own *Your workspaces* button; from another host's pages, opening
  the app again shows your own.
- **Open Folder… is gone, and Add a workspace… is in File** beside New Document: the page's command
  (`core:add-workspace`, *Add a workspace…*), shown wherever the hub lets a workspace be added, put in File by the
  System menu bar component and listed after `>` in Go to file. It opens the same dialog as the workspaces' menu and the
  page with no workspace, so an existing folder is one choice in it. It has no keys; ⌘O stays kept from components, as
  a browser's.
- **Not under a dialog**, as Open Folder… was: chosen while one is open (Settings, Permissions, Invite), it does
  nothing, so no other workspace opens beneath what the dialog acts on.
- The launcher's own *Open folder…* button stays: there, no workspace is open to add one to.
