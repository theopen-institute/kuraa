---
status: done
area: research
changes: [0177]
---
# 0239 · An item's notes as rows, and a new note started from its page

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md).
<!-- /made -->

**Status: built.** On an item's page in the Library, and among a library's notes on their own in the
sidebar, each note is a row like a file's: its title, then **Edit**, then **Link** and **Copy** (or,
where it is linked to a document, **Open**, **Sync** and **Unlink**). Its text is no longer read open
in the list. The item's page has **New note**, which adds an empty note to the item and opens it to be
written in place. This changes how [0177](0177-reference-libraries.md), step 3, shows notes, and adds
to what it lets Kuraa write: an empty note, beside one made from a document.

The owner, looking at an item's one note drawn open under a disclosure triangle, its whole text above
*Link into the workspace*, *Copy into the workspace* and *Edit in place*: *"Rather than showing the
note as a disclosure triangle here, just show the title along with the link/copy buttons and a button
to edit in place (before them). Some items may have multiple notes, so make the view display well if
it does. Also, make it possible to add a new note from here."* And for the buttons, the files' *Open*
and *Save*: *"a nice style. The text will need to be shorter than it currently is."*

## What is decided

**A row each, as files are.** The note's title, cut short with an ellipsis where it is long (the
whole on hovering), and its buttons at the end of the row, as the item's files have *Open* and
*Save*: link-styled, short. *Edit* first, as asked; the longer words each button had are its tooltip
now. Where the row is narrow (the sidebar), the buttons wrap under the title. A linked note says,
under its row, what it is linked to and how the two stand, as before.

**Its text is read where it is edited.** Drawn open in the list, one long note pushed the item's files
out of sight, and several would have made the page a column of notes. *Edit* opens the note in the
Library's window, where it is read and, where Kuraa may change the library's notes, edited; where it
may not, the window shows it read-only and says why, as it did.

**Whether a note can be linked is said when Link is asked.** The list read each note opened, and so
knew beforehand whether it could be kept in step with a document (`why`), and greyed out *Link*. Not
reading it, the list offers *Link* on every note; one that cannot be kept in step is refused, saying
why, as the host already did (*Copy* is always there). Reading every note on showing the page, to grey
the button out, would fetch every note's text for a choice seldom made.

**Link the open document to it goes from the row.** The row would have had a fourth, long button. The
same was in the document's ⋯ menu, *Link to a Zotero note…*, which found the item and listed its notes (since
[0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md), no longer).

**New note: empty, then written in place.** As Zotero's own *New Note* makes one. It is made only
where what is typed in it can go to the library: the key may write there, and editing that library's
notes from Kuraa is switched on ([0191](0191-outside-data-viewed-copied-or-linked.md)); else it is
refused, saying which and how to change it. An empty note left as it is stays in Zotero empty, as one
left so in Zotero does. When its window closes, the item's notes are listed again, so it shows by the
title it was given (and so does any note retitled in the window).

- A new feature-contract call, `ReferenceService.startNote(item)` (feature contract 2.18), served by a
  route of the Library's, `POST note/start`.
- The run contract's `addNote` takes an empty text to mean an empty note. `@kuraa/references-zotero`
  refused it, as *a document with no text*; that refusal is the Library's `note/new` route's now, which
  makes a note from a document.
- An empty note (HTML of nothing at all, as one just made) is read as nothing, not as a note from an
  older editor of Zotero's ([0234](0234-older-zotero-notes-edited.md): such notes have no schema
  version, and neither has an empty one), so its window does not say its layout may not stay.

**A note's title is its first line: the window has no title line.** The note window drew the
editor's title line, as a document's page does, but a document's title is its header's `title:`, and
a note has no header: what was typed there never reached Zotero, and was gone the next time the note
was read. The owner, having typed a title there and seen Zotero name the note by its first paragraph:
*"Maybe that 'title' should just be the first line of the note? That seems to be how zotero does it."*
So the note window shows no title line, and its heading follows the note's first line as it is typed,
without the Markdown that marks it (`#`, `*`). A heading wanted at the top is typed there (`# `), as in
Zotero. The title line, where an editor hides it (here, and a document's notes, 0210), no longer takes
the caret on ↑ from the first line, where what was typed next went out of sight.

## Tests

The conversion's: an empty note read as nothing, losing nothing, going both ways. Zotero's: an empty
note added on an item. The host's: a new note refused while editing is off and where the key may not
write, then added empty, nothing in the workspace; a document of nothing refused by `note/new`. In the
browser: the rows' buttons, unlinked and linked; a new note started from Hall's page, opened, typed in,
no title line, the window's heading following its first line, ↑ from it keeping what is typed in the
note, the text reaching Zotero, its title then in the list.

## Found on the way

The note window said why editing is off twice for a note with something typed and not yet sent: once
on opening, and again from the save of that draft, which failed for the same reason. The save's reasons
are now said only where the window has not said them already.
