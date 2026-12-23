---
status: done
area: interface
changes: [0388, 0402, 0479, 0718, 0854, 0902]
---
# 1002 · A tester's reports of 21 December: Sign out readable, Someone New, a set's New document, the recovery key apart

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1003](1003-an-identity-retired-into-another.md), [1015](1015-the-iphones-reports-of-23-december.md) and [1016](1016-the-ways-of-opening-one-list.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-21)**, from App Testing's reports, triaged: the simple bugs fixed, the rest
recommended to the owner, who answered *"do it all as you recommend"*. Built.

## Decided

1. **Sign out's button can be read.** *"Sign out button not readable"*: with *Delete my keys from this device* ticked,
   Sign out of this device?'s button (0402, step 3) is the one to press and a danger, drawn in the warning's colour
   (feature-ui's `button.primary.danger`). Settings' own `.settings .danger`, which colours a danger's words in the
   warning's colour, is more specific than `button.primary`'s words in the page's ground, so the words were drawn in
   the colour of the button they are on. That rule now leaves out a button to press (`:not(.primary)`), for every
   such button in Settings. The dialog's boxes are set apart from their words too, as the other dialogs' are.
   *Built* (style.css, SignOutDialog.vue).
2. **Someone New, until they say their name.** *"New identity called Someone"*: in the desktop app's Accounts menu
   (0479), someone made by New Window As › Someone New… and not yet named was listed as *Someone*, which read as a
   person of that name. They are listed as *Someone New* until their welcome names them. *Built* (strings.rs).
3. **A server's workspaces: those it holds in a line.** *"Has it on server settings a clumsy way to depict"*: a
   server's view in Settings › You (0718) listed every workspace with a box, those it holds already ticked, greyed and
   saying *Has it*, which looked like boxes to tick. They are now named in one line above the boxes, marked ✓: *On it
   already: Field notes, App Testing.* The boxes are for the rest alone, and the line asking to tick them is shown only
   where there are some. *Built* (ServerWorkspaces.vue).
4. **A set's New document in its toolbar.** *"New document input on document sets is strangely positioned"*: the field
   at the top of a set's list (0388, 0681, drawn as a field only when pointed at, 0787) sat in the title's column, pale,
   and above *No document matches the filters* where nothing did. The toolbar now ends with **＋ New document**, in the
   accent, which puts the cursor in that field. The field stays where it is, so several are typed one after another.
   *Built* (SetView.vue, styles.css).
5. **Open what you add.** *"Open file when creating new document set doc"*: a document added by Return stayed in the
   list, the field kept for the next (0388), with Return again to open it (0902), which nothing shows. Open in's menu
   now ends with **Open what you add**, a choice of the set's list (`openAdded: true` in `.kuraa-set.yml`): ticked, one
   added by Return opens once made, where a click on it would; a title left in the field by clicking elsewhere is
   added as before, not opened. Unticked, as before. *Built* (set.ts, routes.ts, index.ts, SetView.vue).
6. **The recovery key apart from the ways in.** *"Recovery key as sign in option?"*: the welcome's Sign in (0854)
   offered *I have my recovery key* as a third way, beside another device and a server account, as if a convenience.
   It is now a line of its own below the ways in and those already on the device: *Lost every device? Use your
   recovery key…*, leading where it did. *Built* (SettingsDialog.vue).
7. **Two identities are not merged.** *"Merge two identities?"*: nothing merges two identities; each workspace's
   admins already decide who has a place (0686, 0738), and *Give them the place…* (0752) gives one identity's place in a
   workspace to another already in it. Someone with two keeps one, has the other's places given to it, and signs the
   other out of its devices; the wiki (Working together) says so. *Built* (the wiki only).

## Later

- A shortcut for step 7: **Move to my other identity…**, asking the admins of each workspace the other has a place in,
  rather than the person asking each of them. *Settled by [1003](1003-an-identity-retired-into-another.md): the
  identity retired into the other, by its own act, not by the admins.*
