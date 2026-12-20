---
status: done
area: editor
---
# 0182 · Links between documents

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0250](0250-a-link-shown-beside-the-cursor.md) and [0983](0983-what-links-read-of-each-document-kept-between-starts.md).
<!-- /made -->

*Since [0207](0207-metadata-across-formats-and-kuraas-own-fields.md):* the id is `kuraa-document-id`, one of Kuraa's own fields; `document-id`, as below, is still read where a header has no `kuraa-document-id`, and is replaced whenever the id is written.

**Status: built** (the format; the component's lookup, drawing and following; ids given as documents
are made, when linked to where they have none, and to a copy; `[[`, Link to document… and a document
dropped with ⌥; links to a heading, a reworded one followed; Linked from; Compile, Preview and R
Markdown renders; a filter for rendering outside the app; a restore keeping the id; the id not listed
in Document settings).

A link from one document to another that never breaks and never makes anyone else's document change:
the link names the document by an id the document carries in its header (`document-id`), and
whatever may change (where the document is, what it is called) is looked up when the link is shown,
followed or compiled. A component, `@kuraa/links`.

The owner:

> "I want to introduce a way to create hyperlinks between documents. How should this work, and what
> markdown should represent it?"

## What is there now

A link to a file is a Markdown link written relative to the document (`[The Storm](the-storm.md)`).
⌘-click opens it (`openLink`, [0080](0080-tester-fixes.md)), and a rename or move made in the app
writes every relative reference to what moved again, in every document that names it, in the move's
commit ([0109](0109-a-documents-own-files.md)). Making such a link is typing the path in the link
dialog. Nothing shows which documents link to one, and Compile leaves a link to another document as
it is, dead in a book.

## How this was decided

Relative links, kept right by writing them again, were proposed first: they are plain Markdown, every
other tool follows them, and 0109 already rewrites them on a move made in the app. What that misses
(a move in Finder or by git outside the app, a rename that arrives by merge, a link added on another
device at the same time) would have been a pass after each such change, finding where a file went by
git's rename detection; link text equal to the title would have been written again when the title
changed.

The owner:

> "Isn't this design a problem, though, for permissions? If I change one document's title or
> location, that may force a change in another document (possibly one I don't have access to).
>
> Additionally, if a file is linked in a dozen places, changing its title or location will trigger a
> change in all those other files that will appear in a commit somewhere, which is messy.
>
> There's got to be another approach."

Both come of the link holding what changes (a path, a title), which must then be copied into every
document that links. So a link holds only what never changes, and the rest is looked up.

Also considered, and not done:

- **An index of ids and paths, kept in the workspace**: a second record of where things are, which a
  move outside the app leaves wrong just as it leaves a link, which two devices change at once, and
  which a person who cannot read a private folder cannot keep. The lookup here is worked out, never
  kept (as 0109's references are).
- **Wikilinks** (`[[The Storm]]`): found by title, which changes and need not be unique; and outside
  Pandoc's own Markdown.
- **The path with the id beside it** (`[The Storm](the-storm.md){doc=…}`): the path is wrong after the
  first move anyway, since nothing writes it again, and other tools show `{doc=…}` as text.
- **Links to a heading**: not at first (the owner: *"no linking to headings for now"*), then asked for
  with the rest (*"do all those"*): see *Links to a heading*.

## What is decided

### In the file

A document's id is a field of its header:

```yaml
---
title: The Storm
document-id: k7f3q2
---
```

`document-id`, not `id`, which people and other tools (Dendron, a Zettelkasten's timestamps) already
use for their own; hyphenated, as Pandoc's and Quarto's fields are (`link-citations`). Random, short
(lowercase letters and digits), unique in the workspace in practice.

A link to it is one of two kinds:

```markdown
See [doc:k7f3q2](doc:k7f3q2), or the [storm chapter](doc:k7f3q2).
```

- **`[doc:k7f3q2](doc:k7f3q2)`**, a link whose words are its address: shown in Kuraa as the document's
  title as it is now. What `[[` makes. Elsewhere, in every Markdown, a link reading `doc:k7f3q2`: not
  legible, but something (the owner: *"print the doc:id there too, so at least something shows up in
  raw exports"*). First written `<doc:k7f3q2>`, an autolink, until plain Pandoc was found to read that
  as raw HTML, which a page shows as nothing (*Pandoc and `<doc:…>`*); what was written so is read as
  the same link, and written back as it was.
- **`[words](doc:k7f3q2)`**: the words written, kept as they are.

`doc:` is no address anything outside Kuraa follows, and says only that what follows is a document's
id. A link to a file without an id stays as before, a relative path.

### Ids

- **Given as a document is made.** Every document made in Kuraa carries one from its first version,
  in the commit that adds it: no change of anyone's later, and nothing to give when it is linked to.
  The owner: *"I feel like they should get it when they're added, again to avoid the messy commit
  problem. If a document doesn't have an id for whatever reason, then obviously it needs to be added
  later."* The core asks the components in use for a new document's header fields
  (`FeatureSession.newDocument`, new in the contract) wherever it makes a file (`makeFiles`: New
  file…, an import, a split, a note copied in from Zotero, a component's `create`). Links gives a new
  id; a document that comes with one keeps it, unless a document here has it already (a copy brought
  in), which is given its own.
  - **Only into a header there is.** A file made without one (a plain README) is not given a header for
    an id: GitHub and others show a header as a table at the top. It is given one when first linked to.
  - **A draft** ([0097](0097-starting-to-write.md): ＋, its file made when something is first typed)
    begins with its id: its room starts as a header holding only the id, then an empty paragraph, so the
    id is in its first version and nothing changes under the cursor as its title is typed (the title is
    written first in that header). Putting the id in as the draft's file was first written was tried,
    and changing the header under someone typing their title moved what they typed (into the id's line,
    at the header's end; at its start, the page's title lost its cursor). Untouched, a draft still leaves
    nothing behind: nothing is written until something is typed.
- **Given when linked to, where it has none** (made outside Kuraa, or before this): as a link to it is
  made, where the person linking may change it, by the core's `setHeader` (on the host, one change at
  a time: the open document's edits written first, the field set, the room told, committed as a change
  of its own, once). The id it has is asked of the host first, from the document as it is now, so an id
  is never written over. Where the person may not change it, the link is a relative path, as before,
  and they are told it works until the document is moved.
- **Not given in an edit**, nor to every document at once. Giving a document an id in its next edit
  was proposed: two people editing a document at once would each give it one, and the room would keep
  both lines, and a header with a field twice is not read as fields at all (`readFields`), so the
  document would lose its title too. Giving every document one at once would be the commit across the
  workspace that ids are there to avoid, of documents not everyone may change.
- **A past version restored** is restored whole, its header too (restoring was refused, saying it was
  done, wherever the header differed: it is an edit made on purpose now, `DELIBERATE_EDIT`), **but its
  id**: a version from before the document had one (or with another, a copy's) would take it away, and
  links to it would no longer find it. The owner, asked whether to keep the id the document has now
  through a restore: *"yes, do that"*. A component says which header fields a restore keeps as they are
  now (`ClientFeature.restoreKeeps`, new in the contract; Links: `document-id`), and the core restores
  the version with them (`keepingFields`): only a field the document has now, the rest of the version
  as it was, even a version with no header (given one holding the id alone).
- **Copies.** A copy made outside the app carries its original's id. One made on this device (Finder,
  an editor's Save As: a new file on the disk carrying an id its original, still there, carries) is
  given an id of its own by this device, as a change of its own (*Give … an id of its own: it was a
  copy of …*), through a new call of the host contract, `FeatureContext.setHeader` (a document's header
  fields set as the core sets them, any document this person may change). The original is checked to
  be still there, as a move outside the app is a new file and a file gone, which may come one at a
  time. A copy that comes by a merge, or was made while the app was closed, keeps the id: two devices
  would each give it another. Two documents with one id: a link goes to the first by path (every
  device holding the same files choosing the same one), and says so when pointed at.
- **Not in the header form**: Document settings does not list it among the document's fields (a
  component says which header fields it keeps for itself, `ClientFeature.ownHeaderFields`); the YAML
  shows it, as it shows all, and a change to another field leaves it as it is.

### Finding a document by its id

The component's host half keeps a lookup from ids to paths, with each such document's title, read
from the documents' headers this device holds (the title with the id, as the page's list of files is
not told of a change made outside the app), kept on this device (its `store`), brought up to date from what changed (`disk`,
`merge`, `commit`, `rename`); never synced, never committed. A move made anywhere (in the app, in
Finder, by git, on another device) changes nothing in any link: the id goes with the file. A
document in a private folder is found only by those who hold it; for others, the link is one to a
document they cannot see (said so, not shown as broken).

### In the editor (the Pandoc format)

`[doc:…](doc:…)` (and `<doc:…>`) is an inline element of its own in the format (`doc_link`, its
`form` the way it was written), as a citation is: one piece, never typed inside, written back as it
was; one made in the editor is written `[doc:…](doc:…)` (`PANDOC_VERSION` 8). `[words](doc:…)` is a link as any other. `doc:` is
let through as a link's address (`safeUrl`). The format knows the syntax only: with `@kuraa/links`
off, `<doc:k7f3q2>` shows as its text, and no file changes.

The component draws, in the rich view:

- a `doc_link` as the document's title now; a link to a document marked as one (not a web link);
- a link whose document is not found, marked as broken: *No document here has the id …*, which may
  mean deleted, or in a folder this person cannot read (the two are not told apart);
- ⌘-click (a click where the document may not be changed: [0136](0136-what-a-review-of-the-whole-application-found.md))
  opening the document.

### Making a link

- **`[[`** typed in the rich view opens a list of the workspace's documents by title (not the one
  open), narrowed as one types: titles that begin with what is typed first, then those with a word that
  does, then any that hold it, then paths. ↑ ↓ choose, Enter or Tab puts `<doc:…>` in place of the
  `[[…` typed, Escape closes it (not opened there again until that `[[` is gone). Where the document
  must first be given an id, the link's place is kept through what is typed meanwhile.
- **Link to document…** (⇧⌘L, in the shortcuts sheet; not offered beside every selection, which would put a bar there for everyone): a field to find a document by its
  title, its own (typing in the document would replace the selection), and the list as `[[` shows it;
  the one chosen makes the selected words a link to it, `[words](doc:…)`, or, with nothing selected,
  puts `<doc:…>` at the cursor. Both give a document with no id one alike (`idFor`).
- **Where the link goes is kept** while an id is given or a document found: mapped through what is
  typed here, and found again by the words it held and was among, as a room's edits arrive as the
  whole document put in again (y-prosemirror's), which a mapped place does not survive.
- **A document dragged from the sidebar and dropped on the text with ⌥ held** is linked there.
  Without ⌥ a file dropped on a pane opens there, as before ([0178](0178-panes-and-tabs.md)): the
  editor takes the drop only with it held, and a pane acts on a drop only as its innermost target, as
  its tabs and strip do. Firefox gives drag events no ⌥ (as Playwright drives it, at least): there the
  drop is the pane's.

### Linked from

A panel beside the document (**Linked from…** in its ⋯ menu) lists the documents that link to it,
each opened by a click: worked out by the host (`GET linked-from`) from the documents this device holds
as they are now, each parsed, its `doc:` links by the id the document carries and relative links to
its path, not what only looks like one (in code); never kept in the workspace. Each document's own
links are kept on the host while its text is the same (by a digest of it), so asking again parses
only what changed. Asked again as another document is opened, and as the workspace's texts change (a
commit, a merge: the host half tells its client halves).

### Links to a heading

`[doc:k7f3q2#the-harbour](doc:k7f3q2#the-harbour)`, or `[words](doc:k7f3q2#the-harbour)`: a heading by
its identifier as pandoc gives it, its own (`# The Harbour {#harbour}`) or one made from its words, as
pandoc's `auto_identifiers` makes it (checked against pandoc's own, a second of a name numbered).
`[[Storm#qua` lists the headings of the document that best matches what is before the `#` (asked of
the host, `GET headings`), Link to document…'s field too; one chosen is given its document's id as
any link is. Shown as *Storm › The Quay*, followed to its line; one not found there now is marked,
and opens the document, saying so.

**A heading reworded keeps its links.** An identifier made from its words changes with them, and a
link is never written again. So the host half keeps, for each document, what its headings were called:
as a document changes (saved, committed, merged, on the disk) with as many headings, each at its level,
one whose made identifier is now another is taken for reworded, the old name kept as another name for
the new (aliases, followed through more than one). Worked out on each device from the versions it sees,
kept in the feature's store on that device, never written into any document; a device that never saw
the old version does not know it. A heading's own identifier (`{#…}`) never changes with its words.

### Compile and Preview

A render is given the links the components in use resolve (`RenderRequest.links` in run-kit,
`FeatureSession.renderLinks` in the host contract), and pandoc.wasm's render applies them to the
document's tree (`resolveLinks`), where nothing in code is a link:

- **In a book** (Compile), a `doc:` link to a document in it goes to its section: Compile gives each
  document an anchor and says which (`CompiledFolder.anchors`): on its heading (`# Arrival
  {#kuraa-document-1}`); a folder's own text, on its folder's heading; one untitled, on its first
  heading, or at the start of its first words, else an anchor of its own before it (`anchored`). A
  link to a heading in it goes to the heading (as pandoc names it in the book: the same words twice in
  a book are numbered there, which this does not follow).
- **Otherwise** (a document's Preview and Export, a document outside the book), its words alone; an
  autolink, its document's title as it is now; one whose document is not found, as written.

- **Where code runs** (R Markdown through rmarkdown; Markdown where the host renders it there), the
  same, as a Lua filter rmarkdown's pandoc runs (`linksLuaFilter`, in run-kit), written beside the
  render's script.
- **Outside Kuraa**: a filter of its own, `kuraa-links.lua`, saved from Settings › Components (Links:
  *Outside Kuraa*). Given to pandoc or Quarto, it finds the workspace the document is in (up to the
  folder holding `.git` or `.kuraa`), its documents' ids and titles from their headers, and makes each
  `doc:` link a link to that document's file, relative to the one rendered (Quarto takes it to the page
  it makes), its heading after `#`, titled where its words were its id.

### Pandoc and `<doc:…>`

Pandoc reads an autolink only for schemes it knows, and `doc:` is not one: plain Pandoc reads
`<doc:k7f3q2>` as raw HTML, which a page shows as nothing. So a link whose words are its address is
written `[doc:k7f3q2](doc:k7f3q2)`, which every Markdown reads as a link (the owner, offered it at the
cost of a longer form: *"yes, switch"*). Kuraa's own renders take a `<doc:…>` written before as the
link it is (`resolveLinks`, a raw `<…>` the host resolved).

### What does not change

Relative links and images keep 0109's rewriting on a move made in the app. `doc:` links are no
paths, so 0109 passes them by.

## Steps

1. **The format**: `doc_link`, read and written back unchanged (the round trip and the fuzz test),
   `doc:` let through; the source view as it is. *Built* (`PANDOC_VERSION` 7).
2. **The component's lookup and drawing**: ids read from headers, the lookup kept up to date, links
   drawn as titles, marked when broken, followed by ⌘-click. *Built.*
3. **Ids given** as documents are made (the contract's `newDocument`), and when linked to where they have none. *Built.*
4. **Making links**: `[[`, Link to document…. *Built.*
5. **Linked from.** *Built.*
6. **Compile and Preview**: links resolved for a render, a book's documents anchored. *Built.*
7. **Copies** given an id of their own, on the device they are made on. *Built.*
8. **Then**: the id not listed in Document settings; every document in a book anchored; Linked from
   parsing only what changed; a document dropped with ⌥; R Markdown renders; the filter for outside
   Kuraa; links to a heading. *Built.*

Tested: the format's round trip; the lookup, `[[`'s list, places kept, what links to what, links
resolved, on a host (ids as made, drafts, copies, moves, Linked from), a real render; in the browser,
in every engine, `[[` by id and to a document given one, the title as it is now, ⌘-click after a move,
Linked from, Link to document…, Preview, and a restore keeping the id; then the id hidden in Document
settings, a document dropped with ⌥ (Chromium and WebKit), saving the filter, a heading linked and
reworded; the R render in Podman; both filters with pandoc itself.
