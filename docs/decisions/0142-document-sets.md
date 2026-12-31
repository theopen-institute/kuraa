---
status: done
area: interface
---
# 0142 · Document sets

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0144](0144-a-sets-title-among-its-columns.md), [0149](0149-a-set-is-one-row.md), [0156](0156-the-sidebars-header.md), [0164](0164-a-set-only-in-its-list.md), [0278](0278-a-sets-new-document-under-its-filters.md), [0388](0388-new-documents-at-a-sets-foot.md), [0437](0437-a-sets-columns-as-a-short-list.md), [0493](0493-a-sets-title-opens-its-document.md), [0535](0535-a-sets-toolbar-drops-down.md), [0546](0546-a-set-that-does-not-fit-is-a-list.md), [0681](0681-a-sets-new-document-box-at-the-top.md), [1087](1087-a-sets-file-merged-by-its-settings.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md).
<!-- /made -->

*Since [0546](0546-a-set-that-does-not-fit-is-a-list.md):* where its columns do not fit the width there is, the list is a list of documents, not a table: the first checkbox before each title, its values after it as they read, pressed for a sheet of its fields.

*Since [0210](0210-the-inspector.md):* a document of a set shows the set's columns in the inspector, edited there; the workspace's own fields have a set's properties' shape.

*Since [0156](0156-the-sidebars-header.md):* no **New document set…** in the top level's menu (＋'s): a set is made from a folder's menu, **Make a document set**.

*Since [0164](0164-a-set-only-in-its-list.md):* a set is shown only as its list: the corkboard, the outline and the text are no longer offered for it.

**Status: built (the list).** A component, `@kuraa/sets` (on by default), and two additions to the
client contract: a folder view offered only for some folders, and two calls every feature may make
(`showFolder`, `filesChanged`).

The owner: *"A document set is just a folder of documents that kuraa knows to view as a single unit
rather than as a bunch of individual files. Eventually, I would like to have a number of different
views, but to start I want to view them as a list. Each document set would impute a set of metadata
properties (YAML headers), with a default value (only write the value to the header when it is set
deliberately)."* The use given as an example: a to-do list, each to-do a title, a body and a checkbox,
which is a set with one column, not a kind of set Kuraa knows (*revised*: at first it was a template,
**Make a to-do list**; the owner: *"Don't hardcode 'Make a todo list'. That was just an example."*). Sets are to be
filtered, and their columns added and removed, *"don't change metadata unless explicitly done by the
user. rely on defaults instead and leave deleted columns intact."* Not called databases: SQLite may
back a set later.

## What is decided

**A set is a folder with a file in it.** `.kuraa-set.yml`, plain YAML, committed, moving with its
folder, hidden from the file tree as every `.kuraa-*` file is (as Compile's `.kuraa-compile.yml`,
0093). Its documents are those directly in the folder whose type has header fields (0123): not those
in folders inside it, not files kept beside a document (0109), not files of other kinds. The file:

```yaml
properties:               # fields of each document's header, shown as columns, in this order
  - key: done             # the header field
    name: Done            # its column's name (the key, if not said)
    type: checkbox        # checkbox, text, number, date, select or tags
    default: false        # what a document without the field is taken to have
views:
  - type: list            # the first list is the one shown; any other view is kept as written
    body: true            # each document's text below its title
    filter:               # only the documents every condition holds for
      - { key: done, op: unchecked }
    sort: { key: due, order: ascending }   # none: the folder's order, as arranged
```

`views` is a list, though only a list is drawn today, so that a board or a table later sits beside it
without moving anything. What the file says that Kuraa does not read (another view, a key of its own,
a comment) is kept when Kuraa writes it: only what changed is changed, as Compile's file is (0136). A
property or condition that makes no sense is passed over, not refused.

**The title and the text are each document's own.** The title is the header's `title` (0055), else
the file's name; the text is what its type says a reader reads (`prose`, 0123), its first 400
characters, Markdown's marks taken away. Neither is a property: `title` and `body` cannot be keys,
and both can be filtered on.

**A default is taken, never written.** A document without a property's field shows the property's
default, drawn faint (its title saying it is the set's default). A field is written into the
document's header only when someone sets it in the list, through the core's `documents.setHeader`
(0096), credited and committed, open or not; nothing else in the header changes. A value set to what
the default is stays written (it was set). **×** beside a set value clears it: the field is taken out
of the header and the default shows again. Clearing a text field does the same.

**Columns taken away leave the documents alone.** Taking a property away changes only the set's file:
every document keeps its field. **Columns** offers the fields the documents' headers have that the set
does not show (with how many documents have each, its kind guessed from their values), so a column
taken away comes back with one click and shows the values again. A column's key is fixed once made
(its name, kind, default and a choice's options can change); changing its kind changes how values are
read, never the values. A column taken away takes its filters and its sort with it, since they could
then do nothing and their heading, to undo them from, is gone.

**The list.** A row for each document: its title, then its columns in the set's order (as
**Columns** arranges them; *revised* in 0144: the title among them, where **Columns** puts it, in
one grid), then ↗ to open it; its text on a second line (click: opened). Nothing in
how it is drawn takes any column to mean something (a checkbox does not strike its title through, nor
come first): what a set is for is its own. Every value is edited in place: a checkbox at once, a field on Enter or on
leaving it, Escape putting back what it was. A new document is added at the foot by its title: a file
named from it as a new document's is (`pathForTitle`), with the extension most of the set's documents
have (else `.md`), its header the title alone. Right-click a row for the file's own menu (Rename…,
Delete…). Rows are dragged, or moved by **Alt+↑/↓**, to arrange the folder (its `.kuraa-order`,
0093; the file tree follows), while no sort is chosen.

**Filters and sorting.** **Filter** shows the conditions, all of which must hold: on a property, or
the title or text. The comparisons are by kind: a checkbox's *is checked / is not checked*; a number's
*is, is not, less than, at most, more than, at least*; a date's *is, before, after, on or before, on or
after*; a choice's *is, is not*; tags' *has, does not have*; text's *contains, does not contain, is,
is not*; every kind's *is empty / is not empty*. A condition waiting for its value keeps every
document, so the list never empties while one is being made. A column's heading sorts by it, again
the other way, and a third time back to the folder's order (as does × on the sort shown). Documents
without a value come last either way. Filters and sort are the set's, in its file, for everyone in
the workspace, as the set's columns are: a set is one thing for everyone, as a folder's order is.

**Where it is made.** A folder's menu: **Make a document set**; a set's own: **Stop being a document
set…**, which removes only its file once the person says so. The top level's menu: **New document
set…**, asking a name, the folder made with the file. A set starts with no columns; made, it is shown
at once with **Columns** open, to choose them (as whenever a set with none is shown). There are no
templates: a to-do list is a set with a checkbox column whose default is unchecked.

**Shown when clicked.** A set's folder is marked in the file tree (a list's icon; *revised* in 0149:
the list's icon in place of the folder's, and the folder never opened in the tree) and, clicked, shows
as its list, whichever view was shown last for other folders; the corkboard and the outline are
still a click away in the views' switch. Its folders above it head the list, as the corkboard's do.

## What the core gives for it

- **`FolderView.offers(folder)`** and **`FolderView.first(folder)`** (`@kuraa/feature-kit/client`):
  a folder view offered only for some folders (a set's list, only for sets), and one a folder clicked
  in navigation is shown in before the view last shown. A view chosen because it is a folder's first
  is not remembered as the one last shown, so other folders keep the corkboard or the outline as
  before. Both are optional: every view without them is offered for every folder, as before.
- **`FeatureClientContext.showFolder(folder, view?)`**: navigation's, given to every feature, so a
  menu item can show what it made. **`FeatureClientContext.filesChanged()`**: the file list asked for
  again, for files a feature's host half made (`create`) when no document is open to hear of them.
  Both optional (absent in a core from before them).

These are additions, so no version changes: `FEATURE_API_VERSION` stays 2.

The host half's routes: `GET sets` (the folders that are sets), `GET set?folder=` (a set and its
documents: each one's path, title, every header field as YAML has it, and the start of its text),
`POST set` (a set made, with no columns or those the body names, or its columns and list changed; `new` refuses a folder that is
there already), `DELETE set?folder=`, and `POST item` (a document added by its title, through
`create`). Its values, filters and sorts are plain functions over records (`./values.ts`), the same on
the host and in the page, knowing nothing of folders: what a set backed by SQLite would reuse.

## Not yet

Other views (a board grouped by a choice, a table, a calendar by a date), and more than one list with
filters of its own; a set's properties shown and edited with an open document (its header is in
Document settings meanwhile); a document's text edited in the list; filters of one's own, not the
set's; any of several conditions holding (*or*); documents in folders inside the set; a column's key
renamed through every document; a set backed by something other than a folder (SQLite).
*Partly built in [0375](0375-a-sets-fields-under-the-title.md) (a set's fields beside an open document),
[1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) (a board) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) (a
calendar); left: the rest.*
