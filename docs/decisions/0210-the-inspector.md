---
status: done
area: interface
changes: [0094]
---
# 0210 · The inspector

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1131](1131-ten-more-open-questions-built-or-closed.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: built.** A column of its own beside the document, open until it is closed, made of sections
that components give it: a new place for panels in the core (`inspector`), a new component that is the
column (`@kuraa/inspector`, on by default) with an extension point of its own (`inspector.sections`), and
sections from details, sets, words and links. **Feature contract 2.5.** Changes [0094](0094-word-counts-and-document-details.md)'s
Details panel (its fields are now sections of the inspector); does what 0094 and
[0142](0142-document-sets.md) left for later: details beside a document in a column that stays, and a set's
columns shown and edited with an open document.

The owner, after a comparison with dedicated writing apps put "a persistent inspector" second among what
Kuraa still lacks (*"Side panel: synopsis card, metadata, notes per document, project notes, bookmarks,
snapshots"*): *"let's move forward with the persistent inspector, including additional metadata interfaces
that kuraa currently lacks."* Then, of what it would hold: notes per document, the workspace's own fields,
dates and words, project notes and bookmarks, and tags; a document's notes in its own files; and a column of
its own, beside the other side panels, not one more panel in their place.

## What was there

Panels beside a document shared one place, `side`: one at a time, Comments, Preview, Words, Linked from,
Details. Opening one closed the one before, and none was there after a reload. The Details panel held a
synopsis, a label, a status and keywords (0094). There were no notes on a document, no fields of the
workspace's own (a set's columns, 0142, only in the set's list), no bookmarks.

## What is decided

### A column of its own: the `inspector` place

A panel's place (`FeaturePanel.place`, 0091) may be `inspector`: a narrow column (272px) at the page's
right edge, **beside** the side panel and the history, not in their place. One at a time. It is
**open until closed** (its ×, Esc in it, its keys, the ⋯ menu's item again), whatever documents are
opened, and **remembered on the device** (`kuraa:inspector` in the browser's storage, as navigation's width
is), so it is open again after a reload and in another workspace. A `workspace` panel there is shown with or
without a document open; it is given the open one's `path()`, `header()`, `view()` and `onDocument` as a
document's panel is. Hidden with the page alone (composition mode, 0120), and below 900px as the side panel is.

### The inspector, a component of sections

`@kuraa/inspector` draws the column: sections one under another, each opened and shut by its heading and
left so on the device (`kuraa:inspector-sections`), in the order they ask for (`order`: lower first). It
offers an extension point (0146), `inspector.sections` (version 1, in `@kuraa/inspector/contract`): a
component contributes a section (`InspectorSection`: an id, a label, `about: 'document' | 'workspace'`, an
order, whether it starts shut, whether it `shows` for a document, and `mount(element, here)`). A document's
section is drawn again for each document opened, so it works on one document only; `here` gives it that
document's header, view and edits. Building on is soft: a component that contributes keeps working with
the inspector off.

Its keys are **⌥⇧⌘I** (⌥⌘I, which dedicated writing apps use, is R Markdown's *New R chunk*; ⇧⌘I opens the
browser's developer tools on Windows and Linux). The ⋯ menu's **Inspector** opens it, in place of
**Details…**.

### The sections, in order

| Order | Section | From | What |
| --- | --- | --- | --- |
| 10 | Synopsis | details | The synopsis (0094), as before |
| 20 | Details | details | Label, status; **keywords as tags**, each in its colour |
| 30 | Fields | details | The workspace's own fields |
| 35 | Document set | sets | A set's columns, for a document in a set |
| 40 | Notes | inspector | The document's notes |
| 60 | Words | words | Its words, its target with how far along, your total today |
| 70 | Bookmarks | links | The document's bookmarks |
| 80 | History | inspector | When it was made and last changed, by whom, its versions (shut at first) |
| 90 | Project notes | inspector | The workspace's notes (shut at first) |
| 95 | Project bookmarks | links | The workspace's bookmarks (shut at first) |

### Notes: a document of their own, in the document's own files

A document's notes are a file of its own (0109): `chapter.md.files/notes.md`, plain Markdown, hidden in the
file tree, moved, renamed and deleted with the document, left out of search, word counts and compiling as all
its own files are. Not a header field (long notes would fill the header, and Pandoc would carry them into
the document's metadata) and not a companion (0082), which is each person's own: notes are the document's,
for everyone who reads it.

They are **edited in the inspector with the core's own editor** (`mountEditor`, 0148), live, by everyone in
them at once, saved and kept in the history as any document is. There is no file until notes are first
written: the section offers *Write notes on this document…*, and the inspector's host half makes the file,
empty, as the person's change (`POST notes`). A draft not yet a file (0097) has its notes once it is one.
`mountEditor` takes `compact` for this (**@since 2.5**): smaller, no page margins, no title line.

The workspace's notes are the same, in one file at its top: **`.kuraa-notes.md`**, hidden as every
`.kuraa-` file is.

### The workspace's own fields

Fields every document has, kept in its header, set in Settings › Components › Document details. They have
**a set's properties' shape and kinds** (0142: checkbox, text, number, date, a choice, tags; a name, a key
made from it, a choice's choices, a default), kept in details' workspace settings (`fields`), and read by
sets' own functions, which sets now offers others through a contract (`@kuraa/sets/contract`). As in a set,
**a default is taken, never written**: shown faint until set; set, the field goes into the header as one edit
everyone sees and that can be undone; × takes it out again. A field cannot be one Kuraa or a component keeps
(`title`, the details', `target-words`, or any `kuraa-` field, 0207). A document in a set shows the set's own
columns too, in a section of sets', edited the same way (its columns from the history are shown, not edited).

One editor of a value by its kind, `FieldInput.vue` in `@kuraa/feature-ui`, is used by both, so a kind of
value is edited the same way wherever a component shows it.

### Keywords as tags

A document's keywords (pandoc's own `keywords`) are drawn as tags: added on Enter or a comma (those used in
the workspace suggested), taken away by their ×. Each has a colour: the workspace's choice, set by clicking
its dot (eight colours, or *Automatic*), kept in details' settings (`keywordColours`), else always the same one
for its name, as a label's is. Settings lists every keyword the workspace uses with its colour.

### Bookmarks, by a document's id

A bookmark is a document or a web page kept to hand. A document is bookmarked **by its id** (`doc:k7f3q2`,
0182), so a bookmark never breaks as the document is moved or renamed and never needs writing again; a
document not given one (not this person's to change) is bookmarked by its path. Added by a document's title
(the list `[[` shows) or a web address, typed in the section's field; opened by a click (⌘: a tab of its own;
⌥: beside, 0192).

- **A document's** are in its own header, `kuraa-bookmarks`, so bookmarking changes only that document (the
  owner's rule in 0182). Named with `kuraa-` as Kuraa's own field ([0207](0207-metadata-across-formats-and-kuraas-own-fields.md)):
  only Kuraa reads its `doc:` ids, and a writer's own `bookmarks` field is left alone (never read or written for
  this). Not listed among the fields in Document settings (`ownHeaderFields`).
- **The workspace's** are in one file, **`.kuraa-bookmarks.yml`**, a YAML list, which links' host half
  writes (its one declared file) and tells every page of when it changes.

### History at a glance

When the document was made and last changed, by whom, and how many versions it has, from the workspace's
history: the core's per-document history, now given to components (`host.documents.history(path)`,
**@since 2.5**), the same list the history panel shows. Asked again a moment after the document is saved.

## An older Kuraa

Nothing here is something an older Kuraa would misread ([0208](0208-what-a-kuraa-must-know.md)), so the
workspace's format names nothing new: an unknown header field (`kuraa-bookmarks`) and unknown settings (`fields`,
`keywordColours`) are kept as they are by an older Kuraa; the notes files are a document's own files (0109),
moved and deleted with it since then; `.kuraa-notes.md` and `.kuraa-bookmarks.yml` are hidden as every `.kuraa-`
file is.

## Feature contract 2.5

Additions, so the major stays 2 (2.2 to 2.4 went to other changes merged first): the `inspector` panel place; `DocumentService.history(path)` and
`DocumentVersion`; `mountEditor`'s `compact` (`EmbedOptions`).

## Not yet

- Comments, footnotes and past versions (snapshots) as sections of the inspector: they are still the side
  panel's and the history's.
  *Decided against in [1131](1131-ten-more-open-questions-built-or-closed.md): each has a place of its own. History itself is a section.*
- A floating inspector in composition mode. *Decided against in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md): the mode is for the page alone.*
- Renaming the Label and Status fields themselves ("POV" for Label), and labels' colours chosen by hand. *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).*
- Keywords' colours on the corkboard's cards and in the outline; a keyword dragged onto documents.
  *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1131](1131-ten-more-open-questions-built-or-closed.md).*
- Bookmarks dragged in from the file tree; a bookmark to a heading.
  *Done in [1106](1106-small-open-items-the-easy-ones.md) and [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).*
- Settings opened scrolled to Document details from the Fields section's *Add fields…*.
  *Done: Add fields… opens Settings at Document details.*
- The inspector's width changed by dragging its edge. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
