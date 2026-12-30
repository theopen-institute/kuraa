---
status: done
area: interface
changes: [0181, 0298, 0422, 0873, 1007, 1008, 1009]
---
# 1086 · Connections a line each, a workspace's own links with the workspace, Tablets, and a site given a workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

**Status: agreed by the owner and built (2026-12-29).** The owner said yes to three questions
[1085](1085-once-each-and-said-plainly.md) left open, from App Testing reports of the same day: the Connections page is
confusing, *Devices* is a poor name for a reMarkable, and a Ghost site is hard to bring in and to take out.

## What it decides

1. **What Kuraa connects to is a line each** (changes [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md)'s row, and
   [1009](1009-components-settings-by-topic.md)'s cards): what it is, whose is connected or *Not connected*, and
   **Connect…** or **Change…**. Its fields, what its key may do, where to find one, Remove and *Use on all my
   computers* show once that is pressed. In Connections the lines come first in a card, and what else its component
   sets (the Library's libraries) beneath. A place that asks for a key opens its line, ready to be typed. *Built.*
2. **What is one workspace's alone is in Settings › Workspace** (changes [1007](1007-a-components-settings-on-its-page.md)
   and [1008](1008-the-main-panels-drawn-by-the-core.md), which left Workspace to the core): the sites linked to it, and
   your personal backup of it ([0422](0422-the-personal-backup-a-persons-feature.md)), a card each, saying which
   component it is from, and on that component's page too. Connections is what is yours in every workspace, and says at
   its foot what is in Workspace. Linked sites is left out while no site is connected and none is linked. *Built:*
   `shell.settings` 1.3, a panel's place `open-workspace`, and `show` in its frame.
3. **Devices is called Tablets** (changes [0181](0181-devices.md)): a person's devices are their computers and phones.
   Its name alone: ids, routes and contracts stay `devices`. A kind of device that is no tablet will want another
   name. *Built.*
4. **A site is given a workspace of its own in one go** (changes [0873](0873-a-site-linked-whole.md)): **New workspace
   for The Daily…**, beside the site in Connections and in Linked sites. Kuraa's own dialog asks its name, the site's
   suggested, with your servers as for any new one; then the site is linked to all of it and it opens. If it can't be
   linked, the workspace made is kept, not opened, and the card says why. *Built:* `kuraa.page.window` 1.4,
   `newWorkspace` and `mayMakeWorkspace`, giving a component its own routes in the workspace made and no other's.
5. **Unlinking a site offers to delete its documents**, unticked. Ticked, what the link made goes: its documents, each
   with its own files, and the site's folder. A file you put among them stays, with the folder it is in. They can be
   brought back, as anything deleted. *Built.*

## Why

Connections held each service's instructions open at once, so what is connected could not be seen; and it held both
what is yours everywhere and what is about the open workspace, with only the wording to tell them apart. 1008 asks
whether a setting is still there with its component off, to say whose it is. That keeps a component's interface out of
Workspace, which is right for its settings; but a link to a site is a fact about the workspace, and is looked for there.

## Later

- A tablet's folders linked to a workspace, among its settings as its sites are: they are seen and unlinked in Tablets.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
