---
status: done
area: people
changes: [0376, 0479, 0496]
---
# 0500 · The people signed in: not in the workspace picker, in Settings › You

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0690](0690-people-on-a-device-not-in-settings.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"Don't show user lists in the workspace picker. Access to that should be in the top
> menu and settings only."*
> Then: *"also, make sure there's no divider bar between the existing workspaces and the remote ones. It should be a
> continuous group from the first workspace through the "Add a new workspace" line"*

**Status: asked for by the owner; built.** It changes [0479](0479-several-people-signed-in-at-once.md)'s *the same
under your name in the page's header menu, on every device* (its step 5 and step 6). Nothing in the host or the shells
changes.

## What was there

The header's menu, which picks the workspace (0087, 0429), listed below the workspaces and your views everyone signed in
on the device where several were (this window's person ticked, each other bringing their window forward, or switching
a phone's one window to them), then **Sign in someone else…**, above Settings….

## What is done

- **The workspace picker lists workspaces alone**, with your views (0429), Add a workspace… and Settings…, as before
  0479. No one signed in, and no Sign in someone else….
- **One group, from the first workspace through Add a workspace…**: no divider between the workspaces here and those
  offered from your other computers (0376; changes [0496](0496-yours-offered-by-name.md)'s *apart … as before*: they
  are told apart by their grey italics alone), nor above the line saying your settings are still arriving (0461) or the
  one asking your other devices (0467). Your views and Settings… stay apart below it.
- **Settings › You has them**, beside **Sign out…** (0402, 0484), under your devices (or in a section of their own where
  no devices are listed): everyone signed in, where several are, you tagged and each other with **Show** (their window
  brought forward on a computer, their page in this window on a phone); then **Sign in someone else…** beside Sign
  out…, opening the same dialog as before (someone kept here, or someone new). Only where the app has a window for each
  person or switches its one between them (`windows`, `switches`); a browser shows Sign out… alone, as before.
  *Taken out of Settings by [0690](0690-people-on-a-device-not-in-settings.md): Sign out… alone stays there.*
- **The app's People menu** on a computer (0479's *user menu*: everyone signed in, New Window As, Sign Out…) and the menu
  bar icon's menu are unchanged. On a phone, which has no menu bar, Settings › You is the one way to switch person or
  sign someone in.

## Why

The picker is for choosing where to work; who is signed in is a matter of the device and its people, which the menu bar
and Settings › You (where Sign out… already was) say. Settings rather than a new section, as Settings sections are not
added (the owner's rule): the people go where signing out is.
