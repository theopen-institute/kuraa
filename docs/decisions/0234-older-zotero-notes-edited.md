---
status: done
area: research
---
# 0234 · Notes from an older editor of Zotero's, edited and linked

**Status: built.** A note saved by Zotero's editor before Zotero 6 (no `data-schema-version`) may be
edited in place and kept in step with a document. Saving it writes it as Zotero's editor writes notes
now, as Zotero itself does once such a note is edited there. This interprets *what Kuraa and Zotero
cannot hold the same* in [0177](0177-reference-libraries.md), step 3.

The owner, whose note on a book, kept since Zotero 5 and brought in from Evernote, opened read-only in
its window: asked whether such notes should be editable in place, by writing them in Zotero's current
format on the first save (the bibliography in it losing its hanging indent), or kept read-only and
said more clearly: *"Make them editable"*.

## What is decided

**An older editor's note is no reason by itself not to edit it.** 0177 took a note from an older
editor of Zotero's as one Kuraa cannot hold the same, so it could be read and copied, not edited in
place or linked. What it lost was its form, not what it says: such a note is HTML of Zotero 5's own
(TinyMCE's, or Evernote's where it was brought in), and Zotero's current editor reads it into its own
form and saves it so once it is edited, dropping what that form does not have. Kuraa does the same.
`@kuraa/references-zotero` still says it among what the note loses (`lost`), but no longer among why
it cannot go both ways (`why`): its round trip is checked as any note's, the document it makes written
back and read again, so a note whose text would not come back the same still stays read-only, saying
why; and so does one that holds anything else on 0177's list.

**The window says what goes.** Where such a note may be edited, the note window says, under its
title: *A note written by an older editor of Zotero's: saving writes it as Zotero
writes notes now, as Zotero does once it is edited there, so its own layout may not all stay.* What is
in `lost` and not in `why` is what the Library says so: a source's own words for what only changes the
note's form. The page has it as `ReferenceNoteEditing.rewritten`, feature contract 2.17; nothing is
added to the run contract.

**Linking too.** `why` is also what keeps a note from being linked to a document (kept in step both
ways), so an older note may be linked now as well: the first change written back from the document
writes it in the current form. The owner was asked about editing in place; linking follows from the
same reason, and is said here so it can be taken back on its own.

**Bold given by a style is bold.** Older notes, Evernote's especially, set bold by a span's style
(`font-weight: bold`) where Zotero's editor writes `<strong>`. The note was read without it, so the
bold went, unseen by the round trip (it was lost in reading, not in writing back). Read as bold now,
as Zotero's editor reads it: `bold`, `bolder` or a weight of 600 to 900. Italic by its style already
was.

## What goes, and what does not

From the owner's note: the paragraphs (divs) become paragraphs, the empty ones kept; bold and italic,
lists and links stay; the bibliography Zotero once inserted stays as its entries, paragraph by
paragraph, without its hanging indent. Anything 0177 lists as not held the same (aligned or indented
paragraphs, text set right to left, merged or coloured table cells, an image not its own, a citation
of an item none of your libraries has, maths over lines) still keeps a note read-only, an older
editor's or not, as Zotero's current editor would keep it.

## Tests

The conversion's: an older note read (bold by its style, italic, a list, a bibliography), said to be
from an older editor, going both ways, written back with a schema version, its bold kept; a weight
below bold not bold. In the browser: such a note edited in place, the window saying its form goes,
what is typed saved to Zotero as its editor writes notes now, its bold kept; a note Kuraa cannot edit
(from a later Zotero) read-only, saying why.

## Found on the way

The window went back to the desktop app's starting page when Backspace was pressed in the read-only
note: WebKit goes back a page on Backspace where nothing editable has focus, and the starting page is
the window's first. The page now prevents Backspace where text is not being typed (`backspaceGoesBack`,
`@kuraa/client`'s keys), reaching the app as its code; the shell's own guard and its recovery from the
starting page are on a branch of their own.
