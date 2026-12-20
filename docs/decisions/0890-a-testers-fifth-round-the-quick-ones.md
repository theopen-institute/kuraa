---
status: done
area: interface
changes: [0447, 0520, 0551, 0858, 0883]
---
# 0890 · A tester's fifth round: the quick ones

**Status: asked for by the owner (2026-12-18), from a tester's fifth round of 39 reports; built.** The round's small
faults and wordings, each with its cause found in the code. The rest of the round (the server's "behind" time that
never moves on, the editor's input, a restart after an update, a component's restart) is for later records.

## Decided

1. **The window dragged by the band its crumbs are over.** *"You can't click anywhere here to drag the window around
   macOS. The only way to move it is the top of the sidebar."* Along the window's top (0564), the tab strip and the
   formatting bar's place drag the window; the band above the bar where a document's crumbs and Back and Forward are
   drawn was not marked, nor were those two. They now are, what in them is a button still pressed as one. *Built*
   (PaneGroup.vue, style.css).
2. **The sidebar's warning clear of the view's name.** *"Overlapping, bad formatting"*: the yellow ⚠ before *Files ▾*
   was a 20px button taking 8px of the row, the view's name pulled 4px further over it. It takes the room of its mark,
   and the name after it is not pulled over. *Built* (sidebar styles.css).
3. **A picture chosen is not selected text.** *"Why is all this text selected"*: a picture chosen as one thing showed
   the words in it (WebKit's Live Text) and its bar's labels as selected text, the text's tint (0558) outweighing
   ProseMirror's rule that hides the browser's selection then. The tint is drawn only while no block is chosen whole,
   and the picture, its bar, handles and badges are never text to select. *Built* (text-editor and format-pandoc
   styles).
4. **A set's document whose title was emptied is *Untitled*.** *"I deleted the title of a document in a document set
   and now it's called this"*: its file's name was shown, which reads as a name given to it. Where its header still
   has a title but a blank one, the row says *Untitled* in grey, its field empty with that as its placeholder; a
   document with no title in its header is still called by its file's name. *Built* (SetView.vue).
5. **A file dragged over a field for text shows it would not be taken.** *"Dragging an image into a document set
   shows a little (+) icon even though it doesn't actually add/do anything."* Stray drops of files are refused
   (0447), but not over a field, which showed a copy's + and took nothing (a set's rows are all fields). Only a field
   for files, and editable text, now take a file as the engine does. *Built* (strayDrops.ts).
6. **A component's facts read as sentences.** *"I made a component and all these requirements are confusing — also it
   is badly formatted"* (*…shell.surfaces 2.0.Runs on computers.*). Vue's template dropped the space that began each
   optional part; the line is now built in code. What it may do and where it runs are said; the points of Kuraa's it
   requires, uses and offers are folded under *What it needs and offers*, as one of them missing is said already as
   why it is not in use. *Built* (ComponentsElsewhere.vue).
7. **Letting go of a workspace on your server says nothing below the list.** *"It let go of Misc.."* (its name's
   full stop and the line's): its row says it, gone or taken out (0876: said where it happens). *Built*
   (YourServerSettings.vue).
8. **Times without seconds.** *"last seen 12/16/2026, 4:12:34 PM"*: a time of another day is the day and the hour
   (*Dec 16, 2026, 4:12 PM*), of today the hour without a leading nought (*7:30 AM*). *Built* (labels.ts).
9. **What the server lacks, and what it took, said so they cannot disagree.** *"There's a disparity between when it
   'last took in work' and when it 'last synced'"*; *"It seems to be behind a lot."* The server's view said *Has not
   taken in your latest work since 04:53 PM* above *last took in work at 05:23 PM*: the first is when it was first seen
   without all of yours, the second when it last took anyone's. They say so: *Has been missing some of your work since
   4:53 PM* (and in Health, *The server … has been missing some of your work since …*), and *last took in anyone's
   work at 5:23 PM*. A device's *last synced* (0551), read as its last connection, is *last had all your work*. That the
   first time never moves on while the server stays one change behind is a fault, for later. *Built* (strings).
10. **A refusal of another question is not the server's status.** *"???"*, under a server's Status: *"kuraa.mateo.lol"
    refused: accounts are not on here as it runs…*. Any refused ask was kept as the server's word for a minute, and
    shown as its status (0520); the one refused was the given workspaces' top-up (0698), asked of a server with
    accounts off. A refusal still says the server was reached, but only that of the status's own question (who its
    people are) is said as its state. *Built* (yourServers.ts).
11. **A join to change it, by an admin, not said.** *"This is just gonna confuse people"*: *Peter Graif joined
    can-change by an invite link: it did not count, as no one in the workspace had let them in by the link.* An admin
    (the owner is one) may change the workspace whoever is in the group of those who may (0729), so their join to it
    that did not count gave them nothing: not said, as what holds anyway is not (0883). A member's still is, the group
    named by what it is: *… joined by an invite link to change it: it did not count, as …*. *Built* (clashes.ts).

## Later

- The server's *missing your work since* time moves on as it takes in more of yours: the oldest change of yours it
  lacks, not when it was first seen behind (peers.ts `behindSince`).
  *Done in [0896](0896-behind-since-the-oldest-work-it-lacks.md).*
