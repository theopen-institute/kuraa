---
status: in progress
area: research
changes: [0186, 0190, 0232, 0276]
---
# 0429 · Yours beside the workspaces: the Library and Devices are the person's places

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0605](0605-into-keeps-what-you-read.md) and [0770](0770-no-settings-in-the-workspace-menu.md).
<!-- /made -->

**Status: decided (2026-12-06); steps 1–3 built** (see *Step 1, as built* and *Steps 2 and 3, as built*); step 4
later. The Library and Devices are not views
of a workspace's files but places of the person's, beside the workspaces. The sidebar's header names the place
shown, a workspace or one of yours, and its menu is the one menu of places: the workspaces, and apart below them
your views. At one of yours, the bar above it says which workspace what you do there goes into (*Into Thesis ▾*),
and changing it changes the open workspace without leaving the view. What you choose there is kept for you, not
for each workspace. Settings is at the foot of that menu, and no longer at the sidebar's foot. This revises
[0190](0190-the-sidebar-without-its-strip.md) (the views in the workspaces' menu under the workspace's name; ⚙
at the sidebar's foot), [0232](0232-the-views-under-the-files-name.md) (every view in the bar's menu),
[0276](0276-the-sidebars-views-as-peers.md) (the views as peers of the files, kept by workspace) and
[0186](0186-settings-in-the-strip-and-the-sidebars-width.md) (⚙ at the foot).

The owner:

> "“Files/Library/devices” shouldn’t vary with workspace. Everything but files is the same across workspaces,
> no? I currently dislike the design on how you switch between them. I feel like devices/libraries almost deserve
> their own workspace? […] Are devices and libraries better treated as workspace-adjacent, rather than components
> of a workspace?"

Offered four points (a menu of places, the views' state the person's, actions naming where they go, tabs beside
the draft as now), the owner took them all: *"Yes, 1-4 are all good."* Asked three questions, the owner answered
*"yes, later, yes"*: a destination in the bar (yes), the views with no workspace open (later), tabs kept with
their workspace (yes).

Then, while step 1 was being built: *"With this, does it make sense to move the settings widget out of the window
and over into the Workspace/device/library dropdown? I don't like where it's currently placed."*

## Why

What the Library and Devices show was always the person's. A Zotero key and a reMarkable pairing are settings of
the person's, never workspace data ([0177](0177-reference-libraries.md), [0181](0181-devices.md)); the libraries'
copies, the notes' drafts and the device's connection are kept once for every workspace (their person parts,
[0417](0417-feature-5-shell-and-surfaces.md) §4, [0427](0427-run-kits-kinds-become-brokers-points.md)). Only the
sidebar said otherwise: it drew them under the workspace's name, kept which one was shown by workspace (0176,
0276), and so a switch of workspace could take you from the Library back to the files.

What does differ by workspace is narrow: what the workspace cites from a library and which notes it links; what
was sent from it to a device; and where Cite, Copy, Link, Bring in and Send put things. That is the destination
of an action, not the place. So the place is the person's, and the destination is said where it matters.

**Not a workspace of their own.** A workspace is a folder in git, with its members, its sync and its tabs; the
Library and Devices have none of these. And what they are for is reading a source beside the draft: a Zotero PDF
or a tablet's notebook in one pane, the chapter in the other. A place of their own, with its own panes, would
part them.

0190 had the Library and Devices in the workspaces' menu once. It drew them under the workspace's name, checked
the workspace and not the view, and kept the choice by workspace, so they still read as the workspace's; 0232
moved them out. Here the header names the place shown, the menu checks it, and the choice is yours.

## What is decided

### 1. The header names the place; its menu is the places

- **A view says whose it is** (`NavigationView.scope`, `shell.views` 1.1): `'workspace'` (the default: the
  files, a view of them a component adds) or `'person'` (the Library, Devices: what a person has wherever they
  work). A view written before 1.1 is the workspace's, as it was.
- **The header** shows the workspace's name at one of its views, and the view's name (*Library*) at one of yours.
  Its menu is the core's menu of workspaces, with your views apart below them (the layout's own items, `more`,
  0190), the place shown checked: the workspace at its views, the view at yours. With no workspace open, your views
  are not offered (below, *Later*). On a host of one folder alone, which has no menu of workspaces, the header is a
  menu of the folder and your views where there are any.
- **Choosing a workspace there shows it** (its files, or the view of its own last shown), the open one too: from
  the Library, choosing the open workspace goes back to its files. The core tells the layout a workspace was
  chosen from it (`workspaceMenu(at, more, { chosen })`, `shell.surfaces` 1.1).
- **The bar at a workspace** is as 0232 has it, with its views alone: *Files ▾* lists the files and the views of
  them components add; with the files alone, their name is words, no menu.
- **The bar at one of yours**: *Into* and the open workspace's name, its light before it (the workspace's, so it
  stands with its name: 0156's light), a menu of the workspaces (the core's, nothing of the layout's in it);
  choosing one opens it and stays where you are. The magnifier at its right, as at every view (0276).
- The ＋ and the panels' buttons stay in the header: they are the open workspace's, and ＋'s tooltip says where it
  makes a document (0378).

### Settings, at the menu's foot

Settings opens at You ([0304](0304-the-sidebars-settings-open-at-you.md)), which is the person's, as the Library
and Devices are. So **Settings…** is the last item of the header's menu, apart below your views, there whatever is
open (with no workspace open too), opening at You as ⚙ did. The sidebar's foot keeps the button that puts it away
alone, at its left, where the core's button brings it back (0190). ⌘, still opens Settings at what is in front of
you; the item names no keys, as it opens at You. The menu the core draws where no navigation is (0087's, at the upper
left) has its own Settings…, as before.

### 2. What you choose there is yours

- **Which of your views is shown** is kept for you in this browser, not by workspace. Switching workspace from
  *Into ▾*, by a workspace's keys (0394), or by a notification or a link opening a document in another
  ([0391](0391-the-platform-for-the-host.md)) leaves it shown. Choosing a workspace in the header's menu leaves it.
- **Which of the workspace's views is shown**, and the view Search was opened over, are kept by workspace, as
  0276 has it.
- **A view's own state** (the Library's filter, collection, order and scroll; Devices' filter, open folders and
  scroll) is kept by the view for you, so a switch of workspace, which draws the view again with that workspace's
  context, finds it as it was. *Step 2.*

### 3. What you do there says where it goes

Each action that puts something in a workspace names it: *Cited as @smith2020 in Thesis*, *Copy into Thesis*,
*Link into Thesis*, *Bring into Thesis*, *Sent from Thesis*. From the workspace's name a view and a tab are given
already (`workspaceName()`). *Step 3.*

### 4. Tabs stay with their workspace

A Zotero item, a PDF or a notebook opened from the Library or Devices opens in the open workspace's panes, beside
the draft, as now; switching workspace takes the panes with it, and coming back brings them (0192, `tabPlaces`).
An open source is part of that workspace's work. (Narrowed by [0605](0605-into-keeps-what-you-read.md): chosen from
*Into ▾*, the source you were reading comes along, and stays in the workspace left too.)

### Later

**Your views with no workspace open.** It needs what they browse served by their person parts: Devices' library,
its folders, trash, documents, pages and edits; the Library's listing, collections and items, with what a
workspace adds (what it cites, what was sent from it, its links, Bring in) asked of the workspace apart and drawn
over. *Into* then says there is none, and those actions wait for one. It reshapes what 0427's Devices merge
reshapes, so it goes with or after it.

## The steps

1. The views' scope, the header's menu of places and *Into ▾*, the choice of your view kept for you, Settings at
   the menu's foot (the contract, the core's menu, the sidebar; the Library and Devices declare `'person'`).
2. The views' own state kept for you (the Library, Devices).
3. Actions naming their destination (the Library, Devices).
4. *Later*, as above.

## Step 1, as built

- **The contract.** `NavigationView.scope?: 'workspace' | 'person'` (`@since shell.views 1.1`); the region's
  `views()` gives each view's `scope`, and `workspaceMenu(at, more?, o?)` takes `o.chosen(id)`, told of a
  workspace chosen from that menu before it is opened (`@since shell.surfaces 1.1`). `POINTS`: `shell.views` 1.1,
  `shell.surfaces` 1.1. An item of `more` that is checked is the place shown: the workspaces' ✓ is then left out,
  so the menu has one.
- **The core** (`workspaceSync.ts`, `workspaceMenu.ts`): the workspaces' ✓ left out where the layout checks one of
  its own, `chosen` told before switching (the open workspace too); with no menu of workspaces, the layout's items
  alone; **Settings…** at the foot of the menu a layout opens (`workspace-settings`), always, opened at You. The
  workspaces' items no longer have Settings with none open; the fallback menu adds its own always.
- **The sidebar** (`SidebarLayout.vue`): the header's name and menu (always a menu now, as it has Settings), the
  bar's *Into ▾* at one of yours with the light (in the header again while Search is open over it), the bar's menu
  of the workspace's views alone; your view kept under `kuraa:sidebar-yours` in this browser, the workspace's view
  and whether Search is open by workspace; ⚙ gone from the foot.
- **The Library and Devices** declare `scope: 'person'`.

## Steps 2 and 3, as built

The owner, of steps 2 and 3: *"do steps 2 and 3"*.

- **The Library's state, yours** (`LibraryView.vue`): kept in this browser under `kuraa:library`, as the library and
  the order were, now with what is typed, the collection, the tree open and its open collections, and how far down
  the list was with how many items it showed. A view drawn again (a workspace switched, another view shown and back,
  a reload) chooses the collection again once its library is shown, asks for as many items as it showed at once, and
  scrolls back to where it was. Typing or choosing another library or collection lets that go.
- **What it showed, at once** (`store.ts`, `lastShown`): the sources, the collections, the notes on their own and the
  list as last drawn, kept while the page lives, drawn at once when the view is drawn again with the same choices,
  and looked at again. The list is drawn without where the workspace cites each item, which is the workspace's: the
  marks come with the look again.
- **Devices' state, yours** (`DevicesView.vue`, `viewMemory.ts`): the filter, the folders open, the devices whose
  library was listed once (Kuraa's folder opened that first time only, not again on a later visit), and how far down,
  under `kuraa:devices-view`; the devices, their libraries and which could be changed from here, as last shown, drawn
  at once and looked at again.
- **Destinations named** (step 3): the open workspace's name, from navigation (`workspaceName()`, which a view and a
  tab have), in place of *the workspace*:
  - the Library: an item's mark in the list (*Cited as @okafor2020borders in Thesis*), where an item's page says it is
    cited (*in Thesis's bibliography*, or *in refs.bib, in Thesis*), and a note's Copy, Link and Edit, by their
    tooltips (the rows' words stay short);
  - a device's notebook: **Copy into Thesis** and **Link into Thesis** on its bar, their tooltips, and *Read from your
    reMarkable: not in Thesis.*
- **Not named**: the note window over the page (*Keep in the workspace too…*), which is given no navigation, and the
  citation picker's empty list (*The workspace's bibliography…*), which is the editor's, where one is writing in it.
  *Sent from Thesis* had no place left to say it (0233 took the view's list of what was sent).
