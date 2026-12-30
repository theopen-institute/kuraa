---
status: done
area: interface
changes: [0128, 0205]
---
# 0379 · The folders you closed follow you

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md).
<!-- /made -->

> Changes [0128](0128-folders-stay-as-they-were-left.md) (folds kept on each device, *"not something to sync between
> their devices"*) and [0205](0205-your-settings-kept-in-step.md)'s part 4 (a feature's settings for you merged whole);
> moves `kuraa:files-collapsed` out of 0205's *this device* row.

**Status: built.** The owner's request: *"Folder Open Status memory syncs across devices. For example, if you open Kuraa
on your browser, Mac, or whatever, the status of folder openness will sync. This is for the same user."* Asked, the
owner chose: a folder closed on one device closes on another that has the workspace open, at once; folds kept by the
workspace's id, not its name; and how two devices folding at the same moment are merged left to us.

## What changed

- **Folds are kept with your settings** (0205): the file tree's settings for you (`ctx.you`), one key for each
  workspace, by its id, a list of the folders closed in it (an empty list where all are open). Where your settings are
  kept by the host (the desktop app, the phone, a browser using your own computer's host), they follow you to every
  device of yours; elsewhere (a seat on a server, until 0205's part 3; a host whose person is someone else) `ctx.you`
  keeps them in that browser, as 0128 did.
- **Changed on another device, changed here**: a folder closed or opened on one device closes or opens on another that
  has the workspace open, as its settings come (0204's feed). A change made here and not yet kept is the later, so one
  coming meanwhile does not undo it.
- **Kept a moment after**: folding is quick, and each change to your settings is a commit in their store; a burst of
  folding is kept as one change, 0.8 s after the last, and at once when the workspace changes or the tree closes.
- **By id, not by name**: a workspace's name settles as it opens and can be renamed, and two may share one; its id is
  the same on every device. The core gives a navigation view the open workspace's id: `NavigationContext.workspaceId()`
  (feature contract 4.12).
- **The app opened again keeps the open document's folders closed** (0128), now by rule: the tree opens them as it is
  shown, but not the first time on a page. 0128 had it by timing alone: the folds were read by a name not yet settled as
  the tree was shown, and came only after. Navigation views are told of the workspace's name and id changing too.
- **What a browser kept before** (`kuraa:files-collapsed:<name>`) is taken in, once, for a workspace your settings have
  nothing for yet: a device joining takes your folds, rather than overwriting them with its own.
- **Kept small**: what no longer exists is let go of, as 0128 has it. Under the 64 KB the host keeps of a feature's
  settings for you, other workspaces' folds are let go of first (those with none closed before others), never this one's.

## A feature's settings for you merged key by key

0205 kept each feature's settings for you as one setting (`feature:<id>`), the later change winning whole. For the file
tree that would lose a change: a device folding in one workspace while another, offline or not yet told, folds in
another, the later would undo the earlier's, in every workspace.

So the host now keeps **each key of a feature's settings as a setting of its own** (`feature:<id>:<key>`, null where it
was taken away), and dates only the keys a change changes. `ctx.you` is as it was (`get`, `set` whole, `onChanged`): the
host compares what is given with what it keeps. Two devices changing two keys apart keep both; one key changed on both,
the later, as before. For every feature, not only the tree: Words' target too.

- **What was kept whole before** is still read: each of its keys as set when it was, and a key changed since, on either
  side, is the later. A Kuraa from before reads only the whole, and merges the new entries as settings it does not know
  (by when each was set, as every entry), so the file merges the same on both.
- **No limit on reading**: keys set apart on two devices may come to more than the 64 KB a change may give, and none of
  them is lost for it.

## Left open

- **Seats**: a browser on a server has no settings store until 0205's part 3; its folds stay in that browser. *Done in [0384](0384-a-seat-keeps-your-settings.md).*
- **Workspaces left**: a workspace you leave keeps its folds in your settings until the 64 KB makes room.
  *Known limit.*
