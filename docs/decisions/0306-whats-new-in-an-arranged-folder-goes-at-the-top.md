---
status: done
area: interface
changes: [0093, 0273]
---
# 0306 · What is new in an arranged folder goes at the top, and stays there

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0778](0778-a-testers-third-round-small-faults.md).
<!-- /made -->

**Status: built.** Revises [0093](0093-order-and-compile-over-folders.md) (where what a folder's order does not name is
shown, where a move puts a thing, and New file after the open file) and [0273](0273-a-draft-said-as-people-say-when.md)
(a draft first in an arranged folder, now so for everything new there).

The owner: "Now that files can be dragged into any sort order, I'm a bit confused by how they're given an initial
order in the sidebar. Sometimes they appear at the top, sometimes the bottom, and sometimes the middle. What is a better
way to do it?"

Three rules, each sound alone, decided where a new file went, and the same file could be in two of them a minute apart:

- a draft (0273) went to the top, above the folders;
- given a title, it was a draft no longer: in a folder sorted by name it went to its place by name (the middle); in an
  arranged folder it went after everything the order names (the bottom), as creating a file never wrote the order;
- anything else the order did not name (a file dropped, imported, synced from another device, made outside Kuraa)
  went after what it named, and a move into an arranged folder went to its end.

0093 also said New file goes after the open file in an arranged folder; nothing did that any more, and a place that
depends on what happens to be open is the kind of guess this replaces.

Asked whether new things should go at the top or the bottom of an arranged folder (the bottom suits a book written a
chapter at a time, the top drafts and notes), the owner chose the top.

## What is decided

**A folder is sorted by name or arranged, and each has one rule.**

- **Sorted by name** (no `.kuraa-order`): as before. A draft is at the top until it has a title, then takes its place
  by name: that move is what sorting by name is.
- **Arranged**: nothing moves but by someone's hand. **What is new goes at the top**, and is named there in the order at
  once, so it stays there when it is given a title (its file renamed after it: the new name where the old was, 0093).

**What the order does not name is shown first** (`inOrder`, `arranged`, `@kuraa/files/contract`): drafts newest first,
then folders by name, then files by title, then what the order names, as it names it. So a file the order has not yet
named (synced from a device that did not name it, made by git or another program, or one whose naming failed) is at
the top too, where something new is looked for; the next arrangement of the folder names it where it is shown. Every view
reads orders through these (the file tree, the corkboard, Compile's book and its panel, subdocuments, the templates
list), so a book's chapter not yet named is its first, as the tree shows it.

**The host names what is made at the start of its folder's order** (`Host.placeNew`, `ordersAfterCreate` in
`order.ts`), in a commit of its own (`Order after adding …`), where that folder has an order: New file (`POST
/api/files`), New folder (`POST /api/folders`), a draft's file when it is first written (0097), files dropped or added
and imports (`createFiles`), and a file a component makes (`editFile`). A folder made with them (an import's) is named in
the folder above too, up to the first folder that was there before; what the file tree does not show (the app's own
files, a `.gitkeep`, what is kept beside a document) is passed over. A component that places what it makes itself (a
book's section after another, `subdocuments`) writes its order after, and that order stands.

**A move into an arranged folder goes to its top** (`ordersAfterRename`; the client's at once, `showMoved`), and a row
dropped onto an arranged folder's middle likewise. Dropped between two rows, it goes where it was dropped, as before.

The header an order file is written with says so: *one file or folder name per line; others come first, by name.*

## Left as it is

- Which kind a folder is shows only on its menu (**Sort by name** where it is arranged). A mark on an arranged folder's
  row was considered and left until it is missed.
- Order files written before say *others follow, by name* in their first line until they are next written; the line is
  a comment, read by nobody.
- Only the device that makes a thing names it: one that only reads a folder never writes its order for what it sees.
