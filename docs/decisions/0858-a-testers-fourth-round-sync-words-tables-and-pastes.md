---
status: done
area: interface
changes: [0159, 0412, 0666]
---
# 0858 · A tester's fourth round: syncing's words, a table's columns, pastes and folders

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md), [0995](0995-warnings-the-colour-says-what-it-does.md) and [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-16), from a tester's fourth round (0853 and 0857 have the rest of it); built.**
The last of the round's reports, each friction more than a fault: what the light and the closing page say of syncing,
a server's copy's size, a table's columns, a paste from Google Docs, and opening a folder. (A server's device named by
its machine, not its domain, was 0856.)

## Decided

1. **Another device on an older Kuraa: yellow here, red there.** *"It's very aggressive. If one of my devices is on an
   older version of Kuraa, I don't mind if it's that aggressive on the device that's on the older version, but not on
   the other devices."* 0666 made both sides red, with the system's notification. Nothing is to be done on the device
   that is up to date: the update is the older one's. So there the light is yellow (syncing delayed, *"… runs an older
   Kuraa: the two do not sync until it is updated."*) and no notification is given; on the older device, which sees a
   newer one, it stays red and notified, as there it must be updated. *Built* (syncTrouble.ts, syncNotices.ts).
2. **Quitting says what it does.** *"When syncing (before closing the app) what does it have to sync to? Is it good
   enough to just sync to a server in your account?"* The closing page (0412) said *Syncing with your other devices…*,
   but quitting waits for no device: it sends its last changes to the online copies and to the devices connected then,
   for a few seconds at most, and what is not sent goes the next time Kuraa opens. It now says so (*Sending its last
   changes to the devices connected now…*), and its hint answers the question: *Nothing is lost by quitting now:
   anything not sent yet goes the next time Kuraa opens, and a server in the workspace passes on what it has while you
   are away.* *Built* (closing.html).
3. **A server's copy's size, explained where it is shown.** *"This seems like a large size"* (150 MB a workspace, in a
   server's settings). It is the server's whole folder: every version of the files and the sealed logs it passes to
   members' devices, which hold whole copies of the work as well as its changes (0073); several times the files' size,
   by design (here: 139 MB for 21 MB of files). Pointed at, the line says so. *Built* (YourServerSettings.vue).
4. **A table's columns made wider or narrower.** *"Make a way to manually make a column in a table wider."* A column's
   width in the file is its dashes, which Pandoc makes the columns' relative widths (a grid table's, 0102); no pixels
   (0159). The table's right-click menu has **Make the column wider** and **Make the column narrower** (the columns, with
   several selected): a quarter more or less of its dashes, never under what its widest line needs, Narrower left out
   where it is already that narrow. A pipe table so changed is written a grid table, as its widths need. And a table's
   widths are now drawn in the editor, as Pandoc makes them: each column its share, the table as wide as its dashes
   are of a line of 72, at most the whole. *Built* (tables.ts, schema.ts).
5. **A paste from Google Docs bold only where it was.** *"I pasted this from somewhere, and they look nice … but they
   both seem to be normal text… isn't one a hidden heading"*. Google Docs puts all it copies in a `<b>` of normal
   weight, its bold words in spans weighted 700; the schema took any `<b>` for bold, so a paste from it was bold
   throughout. It now reads bold as ProseMirror's own schema does: a `<b>` of normal weight is not bold, a weight said
   bold is. (The line in the report was most likely bold text, as its source had it, not a heading; the bar's list of
   styles says which, *Normal text* or *Heading n*.) *Built* (schema.ts).
6. **A folder opened by a double click.** *"Double click on a closed folder in the sidebar to open it."* A folder's row,
   clicked twice, opens or closes it as its icon does, its first click having shown it; not a folder that is one thing
   (0149), which never opens there. *Built* (TreeRow.vue).

## Later

- A column's width dragged at its edge, as well as by the menu: the same dashes, set by a handle.
  *Done in [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).*
