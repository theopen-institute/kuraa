---
status: done
area: interface
changes: [0142]
---
# 0278 · A set's new document under its filters; its columns and defaults

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0388](0388-new-documents-at-a-sets-foot.md).
<!-- /made -->

**Status: built.** Four changes to a document set's list ([0142](0142-document-sets.md)): a document
added while filters are on is given what they set, each property's column is as wide as it needs, the
title taking the rest, a default stands in an empty field as its placeholder, and Enter in a choice's
field takes the option the arrows reached. This revises 0142's
*A new document's header is its title alone* and its column widths, and how a default is drawn.

The owner: *"In document sets, when a filter is on, newly created documents should take the value the
filters set. Also, […] the title should fill the remaining space. Other columns should only be as wide
as they need to be."* And: *"when a value isn't set, the data set shows the default in lightened
italics, which is good, but they're not proper placeholders. When clicking on that box, the
placeholder has to be deleted character by character. It should act like an empty field."*

## What is decided

**A new document takes what the filters set.** Added by its title at the list's foot, a document was
given its title alone, so under a filter (*Done is checked*, *Status is doing*) it vanished as it was
made. Now the host gives it, for each condition on one of the set's properties that names a value it
holds for, that value (`fieldsFor`, in `values.ts`):

- *checked* and *unchecked*: true and false;
- *is*, and a number's or date's *at least* and *at most*: the value named;
- *contains*: a tag added to those it has (its default's kept), or a text's value the words named.

A condition the new document holds to by its property's default already writes nothing, as before (a
default is taken, never written). A condition that names no one value (*is not*, *less than*, *is
empty*, *is not empty*…), one on the title or the text, or on a column from history (0166), is left:
the document may still not be shown until someone sets what it asks. Of two conditions at odds, the
first is kept and the second writes nothing. The host reads the conditions from the set's file, so
any client adding a document gets the same; the page first sends a condition still being typed, so
what is shown is what is used.

**The title takes the room left.** Each property's column is as wide as its heading or its widest value
(a field sized to its content, `field-sizing: content`, which both engines the app runs in have), a long
text's no wider than 20em; a checkbox's and a history column's as before, as wide as they need. The title
takes the rest, at least 12em. Before, every column took a share of the width (a number's 1fr, a
text's 1.4fr, the title's 3fr), so a narrow Done or Status stood in a wide empty column.

**A default is a placeholder.** A document without a field showed its property's default as the
field's text, faint and in italics: clicked, that text had to be deleted before typing. Now the field is
empty and the default its placeholder, drawn the same; typing replaces it, and leaving it empty writes
nothing. A date's field shows no placeholder (the browser draws its own), so a date's default is still
its text, faint, as before; a checkbox's default is still its box, faint.

**Enter takes a choice.** A choice's or tags' field offers its options as it is typed, and the arrows
move among them; Enter, which leaves a field keeping what was typed, was kept from the browser, so it
took the letters typed instead of the option the arrows reached (*"the arrows can move between the
options, but enter doesn't select them"*). In a field with options, Enter now goes to the browser first,
which takes the option, and the field is left a moment after, keeping it.
