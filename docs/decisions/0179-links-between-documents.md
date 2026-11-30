# 0179 · Links between documents

**Status: steps 1 to 3 built, and `[[`** (the format; the component's lookup, drawing and following;
ids given when linked to). Not yet: Link to document… with text selected, Linked from, Compile and
Preview, a copy given an id of its own.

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
- **Links to a heading**: not for now (the owner: *"no linking to headings for now"*).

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
See <doc:k7f3q2>, or the [storm chapter](doc:k7f3q2).
```

- **`<doc:k7f3q2>`**, an autolink, its text its own address: shown in Kuraa as the document's title
  as it is now. What `[[` makes. Elsewhere (GitHub, a raw export) it shows `doc:k7f3q2`: not legible,
  but something (the owner: *"print the doc:id there too, so at least something shows up in raw
  exports"*).
- **`[words](doc:k7f3q2)`**: the words written, kept as they are.

`doc:` is no address anything outside Kuraa follows, and says only that what follows is a document's
id. A link to a file without an id stays as before, a relative path.

### Ids

- **Given when linked to**, and only then: a document with none yet is given one as a link to it is
  made, where the person linking may change it, by the core's `setHeader` (on the host, one change at
  a time: the open document's edits written first, the field set, the room told, committed as a change
  of its own, once). The id it has is asked of the host first, from the document as it is now, so an id
  is never written over. Where the person may not change it, the link is a relative path, as before,
  and they are told it works until the document is moved. Only documents something links to carry one.
- **Not given in an edit.** Giving every document an id in its next edit was proposed first. Two
  people editing a document at once would each give it one, and the room would keep both lines: a
  header with a field twice is not read as fields at all (`readFields`), so the document would lose its
  title too.
- **Copies.** A copy made outside the app carries its original's id. Two documents with one id: a link
  goes to the first by path (every device holding the same files choosing the same one), and says so
  when pointed at. Giving the copy an id of its own: a later step.
- **In the header form** it shows as any other field, for now.

### Finding a document by its id

The component's host half keeps a lookup from ids to paths, with each such document's title, read
from the documents' headers this device holds (the title with the id, as the page's list of files is
not told of a change made outside the app), kept on this device (its `store`), brought up to date from what changed (`disk`,
`merge`, `commit`, `rename`); never synced, never committed. A move made anywhere (in the app, in
Finder, by git, on another device) changes nothing in any link: the id goes with the file. A
document in a private folder is found only by those who hold it; for others, the link is one to a
document they cannot see (said so, not shown as broken).

### In the editor (the Pandoc format)

`<doc:…>` is an inline element of its own in the format (`doc_link`), as a citation is: one piece,
never typed inside, written back as it was. `[words](doc:…)` is a link as any other. `doc:` is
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
- With text selected, **Link to document…** (a command) makes it the link's words: `[words](doc:…)`.
- A document dropped from the sidebar onto the text: a later step.

### Linked from

The document's details say which documents link to it, each opened by a click: worked out from the
documents this device holds (their `doc:` links, and relative links to it), never kept.

### Compile and Preview

A Pandoc filter of the component's, run wherever Kuraa renders: a `doc:` link to a document in the
book is a link to its section; to one outside it, its words (a `doc_link`, the document's title) as
plain text. Shipped as a file too, for rendering with Pandoc outside the app.

### What does not change

Relative links and images keep 0109's rewriting on a move made in the app. `doc:` links are no
paths, so 0109 passes them by.

## Steps

1. **The format**: `doc_link`, read and written back unchanged (the round trip and the fuzz test),
   `doc:` let through; the source view as it is. *Built* (`PANDOC_VERSION` 7).
2. **The component's lookup and drawing**: ids read from headers, the lookup kept up to date, links
   drawn as titles, marked when broken, followed by ⌘-click. *Built.*
3. **Ids given** when linked to. *Built.*
4. **Making links**: `[[` *(built)*, Link to document….
5. **Linked from.**
6. **Compile and Preview**: the filter.
