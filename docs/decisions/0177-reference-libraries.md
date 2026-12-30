---
status: done
area: research
---
# 0177 · Reference libraries

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0191](0191-outside-data-viewed-copied-or-linked.md), [0195](0195-the-workspaces-own-bibliography.md), [0239](0239-an-items-notes-as-rows.md) and [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md).
<!-- /made -->

*Since [0207](0207-metadata-across-formats-and-kuraas-own-fields.md):* a linked document's header names its note as `kuraa-zotero-note`; `zotero-note`, as below, is still read.

*Since [0667](0667-library-sources-listed-with-the-library.md):* the kind's broker is named *Library sources* in Settings, listed with the Library and switched with it: its panel is on the Library's page.

**Status: built** (citing from Zotero, browsing it in the sidebar, and its notes: read, copied into the workspace, added from a document, linked to documents kept in step both ways, and edited in place, images and all: see *Step 1, as built*, *Step 2, as built* and *Step 3, as built*; not built: sending an image added in Kuraa to Zotero, and co-editing a note in place live).
The owner, of the proposal: *"go ahead with step 1"*. A new kind of component, **reference libraries**: a
place outside the workspace where a person keeps what they cite, reached with their own
credentials. **Zotero** (its web API, by an API key) is the first. Citing from it puts the entry in
the workspace's bibliography file, so a document stays ordinary Pandoc that anyone in the workspace
can render. Browsing a whole library comes next. Last, Zotero's notes, in two ways: **edited in
place**, the note only in Zotero and Kuraa its editor, or a document **linked to a note** and kept in
step both ways, the note's text in Zotero and in git. Either way a note is never overwritten unseen,
and wherever Kuraa and Zotero cannot hold the same thing, Kuraa stops and says why.

> Narrowed by [0191](0191-outside-data-viewed-copied-or-linked.md): a linked document's header names who linked it, and only their Kuraa keeps it in step; editing a note in place is off until switched on, library by library.
>
> Interpreted by [0234](0234-older-zotero-notes-edited.md): a note from an older editor of Zotero's may be edited in place and linked, written back as Zotero writes notes now.
>
> Changed by [0239](0239-an-items-notes-as-rows.md): an item's notes listed as rows (title, Edit, Link, Copy), read in the note window; a new, empty note started from the item's page.

The owner:

> "New plugin type. I would like kuraa to have awareness of zotero libraries, accessed via api key.
> This would be useful for citations, but in the long run I'd also like people to be able to see and
> browse their full lists and, possibly, if safe, to edit/add note files."

## What is there now

Citations are the Pandoc format's (`format-pandoc`: `citations.ts`, `bibliography.ts`,
`editor/citations.ts`), and R Markdown has them through it ([0003](0003-pandoc-extension-point.md)).
Typing `@` offers the entries of the bibliography files the document's header names (`bibliography:`)
and of its `references:`. A citation shows as a chip naming what it cites, and a key the bibliography
lacks is marked. The editor reads those files through `EditorContext.files`. Pandoc reads them in full
when it renders. Nothing reaches outside the workspace.

## Why a kind, and not a feature

The core has kinds (formats, engines, environments, tools, syncs, renderers, features) for what many
components that know nothing of each other need. It leaves a component's own behaviour to that
component's extension points ([0146](0146-components-own-extension-points.md)). A reference library
is used by the editor's citations (a format's editor module), by a panel for browsing (a feature),
by rendering, and later perhaps by LaTeX's `\cite` and by an import. None of these owns it. So it is
the core's, a kind with a tab of its own in Settings › Components (**Reference libraries**). Zotero
is its first component (`@kuraa/references-zotero`). Others can follow under the same contract:
Zotero's local API on the same computer, a CSL JSON or BibTeX file at an address, other reference
managers. It is a published contract, as every kind is to be addable by third parties
([0091](0091-the-feature-runtime-commands-and-places.md)).

It runs on the host, as syncs do. The host holds the key and talks to the service, so the key never
reaches a page. Pages, the editor among them, ask the host through a core service, `references`
(`CoreHost`, 0091), and an editor module through `EditorContext.references`. Both are optional:
absent in a core from before them, and absent where the host has no reference library.

## What is decided

### Whose it is, and where each part is kept

| What | Whose | Kept in |
| --- | --- | --- |
| The API key | the person | this computer's app data, a file only its owner can read (`writePrivate`, as keys are). The source's subpanel under Settings › Components (You column) |
| Which libraries `@` searches: every one the key reaches, less those switched off | the person | with the key. The same subpanel |
| A copy of the library, for searching and browsing | the person, on this computer | the app's cache folder, never in the workspace |
| A note edited in place: the text last read, and what Zotero has not yet taken | the person, on this computer | the app's data, beside the copy of the library, until Zotero takes it |
| The entries cited | the workspace | its bibliography file, in git, as any file |

A workspace holds neither a key nor a choice of library: only the entries cited. That keeps
[0018](0018-untrusted-users.md)'s rule that a workspace brings neither code nor secrets. Which library
to cite from is a convenience for whoever types `@`, not something a document depends on, since
citing copies the entry into the workspace. So each co-author cites from their own libraries, with
their own key: their *My Library*, and the groups they share. Someone with no key, or whose key
reaches other libraries, still has every entry already cited and renders the documents as before.

The owner, of a first build that kept the library in the workspace's settings: *"Couldn't this be a
user-level setting?"*, and then, of where it is set: *"this is a component, isn't it? Given that,
should the configuration settings go there instead?"* So everything of a reference library is in
the source's subpanel under Settings › Components, in its You column, as a component's settings
of yours are ([0095](0095-components-in-one-table.md)). A workspace naming a group that it suggests (its
matches first, for those in the group) is left for later, if wanted.

On a server seat ([0170](0170-signing-in-to-a-server-from-a-browser.md)) the key is kept on the
server, as the seat is. That server can read it, and Settings says so where the key is entered.

### Citing puts the entry in the workspace

> **Revised by [0195](0195-the-workspaces-own-bibliography.md):** entries go into the workspace's own
> bibliography, `.kuraa/references.json`, which every document reads (given to Pandoc before the
> header's files) and no header names. Kuraa no longer writes into a file a header names, nor adds
> `bibliography:` to a header. A `references.json` at the top that Kuraa wrote is moved there.

Typing `@` offers the workspace's bibliography first, then the matches of your libraries below a line
(*From Zotero*, each saying which library it is in where more than one is searched), searched in the
copies on this computer, so it works offline and needs no request per key typed. Taking one:

1. writes its entry into the workspace's bibliography file. That is the file the document's header
   names, if it is CSL JSON or CSL YAML. If there is none, it is `references.json` at the workspace's
   top level, and `bibliography:` is added to the header, relative to the document;
2. puts the citation in the text, as now.

Because the entry is in the workspace, the document renders anywhere, for anyone, offline, with
Pandoc alone. Its history is in git. Nothing at render time calls Zotero. The file is written sorted
by key, one field to a line, so two people citing different works at once merge cleanly.

**Only what citing needs is written**: the CSL fields a style can use. An item's abstract, its notes,
its attachments, its tags and its *Extra* field are left out, because whatever is written is read by
everyone in the workspace. Each entry keeps where it came from (CSL's `custom` object:
`{"custom": {"zotero": "http://zotero.org/users/…/items/ABCD2345"}}`), so it can be brought up to date
later. A header's `.bib` file is not written to in this first step: an entry cited from Zotero then
goes into `references.json` beside it, named in the header too.

### Citation keys

A key, once written in the workspace, never changes, so no document's citations break when someone
renames a key in Zotero. The key is the item's **Citation Key** where it has one: Zotero 8's own
field, or *Citation Key:* in *Extra* as Better BibTeX pins it. Otherwise it is made as Pandoc's own
writers make keys (family name and year: `smith2020`, `smith2020a` if that key is taken). The
workspace's file already says which key each item has (through `custom.zotero`), so citing the same
item again finds its key.

### The copy on this computer

The component keeps each library it is asked for up to date by Zotero's versions: everything once,
then only what changed since the last version (`since`, `Last-Modified-Version`, and `/deleted` for
what was removed). It brings the copy up to date when its settings are looked at, when `@` is first
typed in a while, and on request. It heeds Zotero's `Backoff` and `Retry-After`. Items
are given to Kuraa as CSL JSON, with a few fields of their own (key, collections, the item's type,
whether it has attachments or notes), so nothing outside the component depends on Zotero's schema.

### What the contract gives

In `@kuraa/run-kit`, beside syncs (`RunComponent.references`), as built for step 1:

```ts
export interface ReferenceSource {
  id: string;                 // 'zotero'
  label: string;              // 'Zotero'
  description?: string;
  credential: { label: string; placeholder?: string; help?: string };  // 'API key', and how to get one
  /** Check a credential: who it is, which libraries it reaches, what it may do in each. */
  connect(credential: string, ctx: ReferenceContext): Promise<ReferenceAccount>;
  /** Open one library, kept as a copy in ctx.cacheDir. */
  open(credential: string, library: string, ctx: ReferenceContext): ReferenceLibrary;
}
export interface ReferenceAccount { name: string; libraries: ReferenceLibraryInfo[] }  // each { id, name, read, notes, write }
export interface ReferenceLibrary {
  update(): Promise<void>;                          // the copy brought up to date
  updated(): string | null;
  search(text: string, limit: number): Promise<ReferenceItem[]>;
  item(id: string): Promise<ReferenceItem | null>;
  size(): number;
  close(): void;
}
export interface ReferenceItem { id: string; citationKey: string | null; csl: CslItem }
```

Step 2 added collections and items by page (`collections()`, `items(q)`: see *Step 2, as built*), and step 3 adds an item's notes
and writing them, each as optional members, so a source written for step 1 goes on working.

`ReferenceContext` gives the component a cache folder of its own and a log, and nothing of the
workspace. Writing into the workspace's bibliography is the core's, the same whichever library an
entry came from.

### Step 1, as built

- **The kind**: `ReferenceSource` in `@kuraa/run-kit`, loaded with the other run components and
  checked as they are (`components.ts`); the host keeps the sources it was given
  (`Host.referenceSources`).
- **`@kuraa/references-zotero`**, among the standard run components: `connectZotero` (`/keys/current`,
  then the key's groups; a key that reads no library is refused), `ZoteroLibrary` (the copy in
  `references/cache/zotero/<users-123>.json`, beside the person's key, readable only by them: every
  item once, then `since` the library's version, 304 when nothing changed, `/deleted` for what was
  taken away; notes, attachments and annotations kept by version alone; search by citation key, family
  names, year, title and journal, accents not minded). Every request sends the key in a header, heeds
  `Backoff` and `Retry-After` (three tries), and fails in words. Its tests run against a Zotero of
  their own (`test/fake-zotero.ts`), with no network.
- **The host** (`references.ts`, `reference-routes.ts`): the key in `references/<source>.json`
  beside the person's key (`writePrivate`), with the account it reaches, shared by every workspace one
  process serves. Keys, searching and citing only where the host manages its person (`managePerson`,
  as their identity, [0047](0047-browser-equals-desktop.md)): on a host open to the network nobody uses
  its owner's key. The libraries switched off are kept with the key (`off`), so a group joined later is
  searched, and a key replaced keeps them. Searching asks every library switched on and takes their
  matches in turns, each library's best first; citing finds the item in whichever has it (an item's id
  is its address, the same in no two). Citing writes the entry through `Host.changeText` (as `setHeader`: an open room's
  edits written first, the room told after), or makes the file (into a space where the folder is one,
  0069), and commits it as *Cite hall2017 from Zotero*, credited. A key that is not one Pandoc reads is
  passed over for one made from the family name (`slugify`, so any script, 0158) and the year.
- **The editor**: `EditorContext.references` (`search`, `cite`), filled by the client from the host.
  The picker asks the library once typing rests (150 ms, two letters or more), shows its matches under
  *From Zotero*, less those the document's bibliography already has; taking one waits for the host to
  write the entry, then cites it where its key was typed if what was typed is still there, followed
  through edits meanwhile. If the header does not name the file the entry went into, `bibliography:` is
  added to it in the same change (marked deliberate, as the header is kept from what is typed in the
  page). A failure is said as a notice.
- **Settings**: a tab of its own under Components (**Reference libraries**: a row for each source,
  saying whose key is here and how many of its libraries are searched, its **Settings…** opening a
  subpanel, *for you alone, on this device*). There: your key (a password field; once added, whose it
  is, and **Remove key**), then each library it reaches with a switch, what the key may do there and
  the copy on this computer (its size and when it was brought up to date, or that it is being made,
  looked at again until it is), and **Update now**.
- **Tests**: the component's (11), the host's (`references.test.ts`: the key kept and never shown,
  every library searched, each match saying which it is in, one switched off left out and kept so,
  citing committed and credited, a key kept once written, a bibliography the document names, a broken
  one refused, no key used on a host open to the network), the header's, and a browser test
  (`references.spec.ts`, every engine) driving the subpanel and `@` against a source of its own.

### Step 2, as built

The owner: *"Okay, move on to phase 2. In another branch, I'm currently building a new sidebar
activity column. Zotero may want to use this."* So the library is browsed in a **navigation view**
([0087](0087-navigation-is-made-of-components.md)), the contract that strip shows: with its own icon
(`NavigationView.icon`, [0176](0176-the-sidebars-strip-of-views.md)) where a layout offers views as icons, its label
in a row of names where one does not. The view is set without being written into the type, so it
compiles against either.

- **The contract** (`@kuraa/run-kit`), optional members, so a source written for step 1 goes on
  working: `ReferenceLibrary.collections()` (each `{ id, name, parent, size }`) and `items(q)` (a page:
  of a collection, matching words, by author, year, title or date added, and how many in all);
  `ReferenceItem` may say its collections, its type at the source, when it was added, how many notes
  and attachments it has, and an address that shows it in the source's own app (`openIn`).
- **Zotero's copy** keeps collections too (`/collections`, by versions as items are, deletions from
  `/deleted`), and of each item its collections, type, date added and, for notes and attachments, the
  item they belong to (still not their text). A copy kept before (no `format: 2`) is made again from the
  start, once. *Open in Zotero* is `zotero://select/library/items/<key>` (a group's:
  `zotero://select/groups/<id>/items/<key>`); the desktop app lets those through to the system, and no
  other `zotero:` address.
- **The host**: `GET /api/references/collections`, `/items` (each item with the key the workspace
  cites it by), `/item` (the item whole, the abstract too, since it is the person's own library on their
  own computer; and where the workspace cites it), `/cited` (every entry in the workspace's CSL JSON
  files that says where it came from, read again only when a file changes, and whether the item says
  other than it now), and `POST /api/references/cited/update` (those entries, or every one that
  differs, made as the item is now, keys kept, committed as *Update 3 entries from Zotero*, credited).
- **The core service** `references` (`CoreHost`, for a feature that `uses: ['references']`; absent in
  a core from before it): the sources and libraries switched on, collections, items, an item, what is
  cited, updating it, and **`citeInDocument(id)`**: cite in the document last written in, at its
  cursor, as `@` does. An editor module offers that through `EditorReferences.onInsert` (with when it
  last had focus); the client asks the one last in focus, so a document drawn inside another view
  (0148) is reached too. The Pandoc editor puts `[@key]` at the cursor (in place of what was selected),
  or the key alone, after a `;`, inside brackets already open; the entry first, the header naming the
  file in the same change, as `@` does.
- **The Library** (`@kuraa/library`, a feature on by default, its client half alone): one library at a
  time (chosen at the top where more than one is switched on, kept in this browser), searched as you
  type, its collections as a tree (folded under the name of the one shown), its items fifty at a time
  in the order chosen, each marked `@key` where the workspace cites it. An item chosen opens below
  itself: its authors, editors, where it was published, its DOI or address, its collections, its notes
  and attachments counted, when it was added, the abstract folded, where the workspace cites it (and
  **Update** where that entry differs), **Cite** and **Open in Zotero**. Cited entries that differ from
  the library now are counted at the foot, with **Update**: never on their own, as a changed entry
  changes the rendered documents. Without a key, or with every library switched off, it says where to
  go: Settings › Components › Reference libraries.
- **Tests**: the component's browsing (collections as a tree, followed through changes and deletions;
  pages in each order; an item's details; an old copy made again), the host's (collections, a page
  marked where cited, an item whole, an entry that differs said and updated only when asked, its key
  kept), and a browser test in every engine (a collection chosen, an item's details, Cite at the cursor
  of the document last written in, an entry changed in the library updated from the foot).
- **Drag and drop**, asked for after: an item dragged from the Library into a document is cited where it
  lands (`REFERENCE_DRAG_TYPE` in `@kuraa/editor-kit`, the item's address; the Pandoc editor's drop
  takes it as Cite takes the cursor); dropped anywhere else, it is its citation where the workspace has
  one, else how it reads.

### Step 3, as built

The owner: *"add drag and drop from the panel, then move on to step 3"*. Built in the order below,
each its own commit: the conversion, reading, a copy, and the first writing to Zotero, which only adds.
Editing a note in place and linking, which change what is in Zotero, came after: linking built (below), editing in place still to come.

- **The conversion** (`@kuraa/references-zotero/note`): a note read into the Pandoc schema by
  ProseMirror's own DOM parser on a DOM of linkedom's, with rules for what Zotero's editor writes
  (`span.math` and `pre.math`, `span.citation` by the workspace's keys, `span.highlight` and
  `span.underline` with their `data-annotation`, `u`, colours, its `pre` without `code`, strikethrough
  as a style), and written out by the format's serializer. Nested inline elements become one span
  with everything they say (`[red]{.highlight data-annotation="…" style="color: #ff2020"}`). Back, the
  format's parse is written as the HTML Zotero's editor saves (checked against its source: schema
  version 10, saved as 9 without an underline annotation and as 8 without maths; `data-citation` and
  `data-citation-items` as URI-encoded JSON, the latter with each cited item's CSL JSON, so Zotero shows
  the citation). What one side cannot hold is said, never written as the nearest thing: a note's
  aligned, indented or right-to-left paragraphs, merged or coloured cells, images, citations of items
  none of your libraries has, a note from before Zotero kept versions or from a version unknown
  (`lost`); a document's footnotes, divs, definition lists, raw text, citations in the running text or
  of items not from your libraries, a code block's language, task boxes, other spans (`cannot`).
  `roundTrip` says whether a note goes to a document and back unchanged: the check linking makes.
  A span holds only plain text in the format's parser, so a highlight with markup, `$`, `&` or `@` in it
  comes back as raw text: such a note can be copied, not linked.
- **Reading**: the copy keeps each note's text (format 3; a copy of format 2 fetches its notes alone
  again). `ReferenceLibrary.notes(item)` and `note(id, keyOf)`; the note given as Markdown and as
  HTML drawn from the Markdown's own schema (`shown`: nothing of Zotero's HTML, so nothing that runs).
  In the Library, an item's notes are listed in its details, each read below it on a click.
- **Open in the workspace** (`POST /api/references/note/copy`): a document of its own in the folder of
  the one open, a copy, not linked. What the note cites is put in the bibliography first, so its
  citations are the workspace's own keys; its first line is the title in the header (and not again as
  a heading); one commit, *Copy a note from Zotero: ‹title›*. What it leaves out is said.
- **A new note** (`POST /api/references/note/new`, `ReferenceLibrary.addNote`): on an item, made from
  the document open (**New note from this document** in its details). It only adds: nothing in Zotero
  is changed. Its title is the note's first line; its citations are named by the workspace's
  bibliography and carry their items' data. Where the document holds what a note cannot, nothing is sent
  and the panel says what. Sent with a `Zotero-Write-Token`, so a request sent again after a lost answer
  adds nothing twice. A key that may not write in that library is refused before anything is sent,
  saying how to allow it. The key's help now says write access is needed only for this.
- **Tests**: the conversion's (every kind of thing a note holds, both ways unchanged; nesting; what is
  lost and what cannot be written; empty notes; versions), the copy's notes (kept, listed, read, drawn
  safely, fetched again from an old copy), a new note (written as Zotero saves notes with a write token,
  refused where a note cannot hold it or the key may not write), the host's (notes listed and read,
  copied with their citations put in the bibliography, a new note from a document), and a browser test
  in every engine (a note read in the Library, opened in the workspace, and the document made a new
  note on its item).

**Then linking, before editing in place.** The owner, after trying the above with their own key:
*"It all seems to be working. Keep going forward"*. The build order put editing in place first, as
building every part of writing to Zotero with no git. Built, it would be the riskier: a room that is
not a file is a change to the host's rooms (3,600 lines, every one of them a file's: loaded from it,
flushed to it, committed, led by one device), while a linked document is a file like any other. So
linking came first, its writing (`updateNote`, the version precondition, the merge) the part editing
in place will share.

And the owner, of a note they had sent to Zotero: *"my "Hi there" note … is now there twice"*. Zotero
had it once; the workspace had the document twice, the second the copy **Open in the workspace** made
of the note the first had become. So that button is now **Copy into the workspace**, and **New note
from this document** links the document to the note it makes: the Library then shows the note
linked, and opens that document rather than offering a copy.

- **Linking** (`reference-links.ts`): a document's header names its note (`zotero-note: <address>`).
  **Link into the workspace** on a note makes a document of it (its first heading the title, in the
  header; what it cites put in the bibliography first), only where the note goes both ways unchanged
  (`ReferenceNoteRead.why`, from `roundTrip`; else the panel says why, and offers a copy). Linked
  again, it is the document already linked that opens. **New note from this document** links the
  document too. **Unlink** takes the field out of the header; the note and the document both stay.
- **Kept in step** (`syncLinks`) every minute while the host runs (where it manages its person and has
  a reference source), and on **Sync now**: the libraries brought up to date, then each linked
  document. A change in the note is merged into the document by the Pandoc format's own three-way
  merge, against the text last in step, written as an outside change (an open room is told) and
  committed as *From Zotero: ‹title›*, credited to who linked it. A committed change in the document
  (only what is committed: what is being typed goes once it is) is sent with the version last in step
  (`ReferenceLibrary.updateNote`, Zotero's `If-Unmodified-Since-Version`; 412, *changed meanwhile*,
  is merged at the next round). Nothing is sent that would change nothing (the note's HTML compared),
  nor what a note cannot hold (the link says what: *It holds a footnote, which a note cannot*), nor a
  conflict (resolved in the document, then sent). How each link stands is shown on the note in the
  Library: in step, changes not sent, a conflict, kept in step from another computer, the note gone.
- **Where the text last in step is kept: on this computer, not in git.** The record says each sync's
  commit carries a trailer (`Kuraa-Zotero: <note> <version>`), and a change from Zotero is a commit on
  a branch of its own, merged. That needs commits made by hand with git's plumbing, beside the host's
  own (signed, permitted, credited, 0174's rules), and empty commits for each send. Built instead: the
  version and text last in step kept beside the person's key (`references/links/<workspace>.json`,
  readable only by them), so the computer that linked it keeps it in step, and another says so
  (*kept in step from another computer*). The same three-way merge, the same precondition, nothing
  overwritten unseen; what is lost is that another computer cannot take a link over. The trailers stay
  the way to that, if wanted.
- **Tests**: a note changed (sent from the version read at, refused and nothing written from one gone
  by, nothing sent that changes nothing or that a note cannot hold, why a note cannot be linked), the
  host's (linked with its citations, linked again opening the same; a change in Zotero merged in and
  committed as from it, credited; one in the document sent from the version last in step; both changed
  in different places, merged and sent; a footnote not sent, saying why; unlinked), and a browser test
  in every engine (a note linked into the workspace; a change in Zotero in the document once synced;
  what is typed here sent once committed).

**Then editing in place, and the rest.** The owner: *"Great, keep going with whatever remains"*.

- **Editing in place, without a room.** The record has the note a room on this computer's host,
  written to Zotero in place of a file. It also says the note is *one person's editor*, never co-edited
  live: and a room is what co-editing needs. So it has none. The core gives components an editor of
  text that is not a file (`FeatureClientContext.mountTextEditor`, the client's `textEditor.ts`): the
  type's own editor module, its node views and keys, as a document's editor has them, with
  ProseMirror's own undo in place of a room's. The Library opens it in a window over the page (its
  panel `note`, `dialog`): **Edit in place** on a note; the note's title, *In Zotero*, its item and
  library at the top, how it stands at the top right (*In Zotero*, *Not yet in Zotero*, *Saving…*, *A
  conflict to resolve*, *Not sent to Zotero*). The core's host changes nothing for it.
- **Saved** three seconds after typing stops, and as the window closes (`POST /api/references/note/
  save`): what is typed is kept on this computer first (`references/drafts/`, beside the person's
  key), then sent from the version it was read at. Changed in Zotero meanwhile: merged by the format's
  three-way merge against the text last read, the merge sent (and shown); a conflict shown in the
  editor, as a document's, and never sent until resolved. Taken by Zotero, the draft goes; not, it is
  found again on opening (*Not yet in Zotero*) and sent. Nothing a note cannot hold is sent, and the
  window says why.
- **Its citations** are given keys for the editor, without writing anything into the workspace: the
  workspace's key for the item where it cites it, else the item's own, else one made as Pandoc makes
  them, kept while the host runs (`noteKeys`) to name the items again when the note is sent. `@` in the
  note searches every library switched on, and cites by such a key: no workspace bibliography is
  involved, as the record has it.
- **Who may edit it**: where the key may write in its library and the note goes both ways unchanged;
  else it opens to read, saying why (a key that may not write; what the editor cannot keep the same).
- **Keep in the workspace too…** in the window links a document of the workspace to the note (as
  **Link into the workspace** does), and opens it.
- **A document linked to a note there is already** (**Link the open document to it**, on a note in the
  Library, asked first): the document takes the note's text, and its own stays in its history. The
  note is never overwritten by linking. That is how a document made a note before linking was built
  (*Hi there*) is linked to it.
- **Tests**: the host's (a note's citations keyed with nothing written into the workspace; sent from
  the version read at; changed meanwhile, merged and the merge sent; a conflict not sent, even sent
  again, and sent once resolved; what a note cannot hold not sent, and kept; a document linked to a
  note there is already, the note unchanged, the document's own text in its history), and a browser
  test in every engine (a note edited in place in its window: typed, saved once typing rests, in
  Zotero, nothing in the workspace).

**And what was still open.** The owner: *"Once that's done, merge"*, of the list that stood here.

- **Images.** A note's own image (`img data-attachment-key`) is read as an image carrying that key
  and its size (`![the river](…){data-attachment-key="IMG00001" width=300}`) and written back as the
  same attachment, so a note with its images is copied, linked and edited in place whole. Brought into
  a document, each is fetched from Zotero (`ReferenceLibrary.image`: only an image the note names;
  Zotero's answer a redirect to where it keeps files, fetched without the key, which goes to Zotero
  alone), kept in the document's own folder (`<doc>.md.files/<key>.<ext>`, as the app keeps a
  document's images) and committed; the document shows it from there. Edited in place, it is shown by
  its alt text and kept. An image added in Kuraa is still not sent (Zotero's file uploads: not built),
  and the document says so where it is linked.
- **Notes on their own** (a library's, not an item's): an entry of the Library's collections tree
  (*Notes on their own*), listing them in the items' place, each as an item's notes are
  (`ReferenceLibrary.notes(null)`; a note's row a component of its own, `NoteList`).
- **Zotero's streaming API**: `ReferenceSource.watch`, Zotero's a websocket to its stream subscribed
  with the key (sent there alone), telling of each library's new version, made again when it drops
  (after Zotero's `retry`, longer each time, at most five minutes). While the workspace has linked
  documents, the host watches with the person's key, and keeps them in step a moment after a change;
  the minute goes on meanwhile (`startLinks`).
- **Taking a link over** (**Keep in step here**, on a link kept in step from another computer): only
  where the document and the note are the same now, since nothing here tells which side changed since
  they last were; else it says so (keep it in step from the computer that linked it, or link it again,
  the note's text then the document's). From then on this computer keeps it in step.
- **Link to a Zotero note…** in a Markdown document's ⋯ menu: a window over the page, an item found by
  a few words, then one of its notes (the document takes its text, asked first) or **A new note, made
  from this document**, which the document is then linked to. (No longer: [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md).)
- **Tests**: the conversion's images (read with their keys and sizes, written back the same, one added
  here not sent), an image fetched through the redirect without the key and only one the note names,
  notes on their own listed apart, the stream (subscribed with the key, a library's new version told, made
  again when dropped and longer each time, stopped), the host's (a copy with its image beside it; a link
  taken over only where both are the same, then kept in step from here), and a browser test in every
  engine (Link to a Zotero note… from the ⋯ menu, a new note made from the document, the two linked).

**Not built**: sending an image added in Kuraa to Zotero (Zotero's file uploads), and co-editing a
note in place live (a note to co-edit live is linked into a workspace, as the record has it).

### Zotero's notes, in two ways

The owner, asked what "note files" meant:

> "Zotero allows creating note files inside items. I would like to be able to link a document to a
> zotero note file and (if it can be done well) allow two-way sync (so the file is in both zotero and
> git)"

and then:

> "I'd like to be able to *both* link documents (note exists in both zotero and git) and edit in place
> (note exists only on zotero, with only an editing interface)."

| | Edited in place | A linked document |
| --- | --- | --- |
| Where the note is | in Zotero only | in Zotero, and a file in the workspace |
| History | Zotero's | git's, as any file's |
| Who can see it | whoever the library is shared with | that, and everyone in the workspace |
| What it may hold | only what a note can: the editor offers nothing else | anything; changes not sent to Zotero while it holds what a note cannot |
| Comments, Preview, Compile, sets | no: they work on files | yes |
| Saved | to Zotero, a few seconds after typing stops | to the file as any document, then to Zotero after each commit |

One can become the other. A note edited in place gets **Keep in the workspace too…**, which makes a
document linked to it. A linked document's ⋯ menu has **Unlink**, which leaves the document in the
workspace and the note in Zotero, each on its own. Both ways share the conversion, the version
precondition and the merge below. Only the linked document involves git.

### Editing a note in place

From the browsing panel, an item's note → **Edit**, or **New note** on an item. The note opens in the
main pane in Kuraa's editor, as a document does, but it is not a file. It is not in the file tree. Its
heading names the note and its item, marked *In Zotero*. Search, comments, history, Preview and
Compile, which work on the workspace's files, are not offered for it. Opening it needs no workspace
to cite from: any library the key reaches will do.

**It is edited as what a note can hold.** It is a document kind of its own, a Zotero note, made from
the Pandoc type with its schema narrowed to what Zotero's note editor saves (the extension point R
Markdown uses, [0003](0003-pandoc-extension-point.md)). The editor offers no footnotes, fenced divs,
definition lists or raw code, and what is pasted is brought into what a note can hold. So nothing typed
can fail to reach Zotero, which a linked document cannot promise. Images already in the note are shown,
read from Zotero. Adding images waits for uploads, as for linked documents. `@` cites from the note's
own library, as Zotero's citations of its items: no workspace bibliography is involved.

**It runs on the host as a document does.** It has a room on this computer's host (its editor, undo
and redo, the room's state, as any document's: [0077](0077-one-leader-per-room.md)). The room's text is
written to Zotero in place of a file, a few seconds after typing stops, and again when it is closed.
Writing works as for a linked document: sent with the version it was read at, and if the note changed
in Zotero meanwhile, fetched and merged against the text last read, by the same merge as files. A real
conflict shows in the editor, and is sent once resolved. The text last read from Zotero, and anything
typed that Zotero has not yet taken, are kept on this computer (the app's data, beside the copy of
the library). So going offline or closing the window loses nothing: it is sent when Zotero can next be
reached, and the heading says so meanwhile (*Not yet in Zotero*).

**It is one person's editor.** Two people with Kuraa editing the same note in place, each on their own
computer, meet at Zotero by the merge above, as with someone typing in Zotero's own editor. They do not
co-edit live: the note has no room both can join. A note to co-edit live is a linked document's.

A key with notes access but no write access opens a note to read, not to edit, and says why.

### A document linked to a Zotero note, kept in step both ways

A Markdown document in the workspace may be **linked** to a note in Zotero, one of an item's notes or
a standalone one. The note's text is then the document's text, in both places: edited in Kuraa, it
reaches Zotero; edited in Zotero, it comes into the document and into git, merged with whatever was
written meanwhile.

**The link is in the document's header**, as the note's address (no secret):

```yaml
zotero-note: http://zotero.org/groups/123456/items/NOTE2345
```

So it goes with the document when it is renamed or moved, merges with it, and every device knows of
it. The header is not part of the note: only the body goes to Zotero. Pandoc ignores the field when it
renders. Only Pandoc Markdown documents (`.md`) may be linked. An R Markdown document's chunks have no
place in a note.

**Linking.** From a document's ⋯ menu, **Link to a Zotero note…**: an item is chosen, then one of its
notes, or **A new note**, made from the document (no longer in the menu: [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md)). From the browsing panel (step 2), an item's note →
**Open in the workspace** makes a document linked to it, in the folder chosen. What linking shows
before it is done:

- a note from someone's own *My Library* linked into a shared workspace: *Everyone in this workspace
  will read this note*;
- a document linked to a note in a group library: *Everyone in the group ‹name› will read this
  document*. Only its current text goes to Zotero, never its history.

Unlinking keeps both: the document stays in the workspace and the note stays in Zotero.

**Who keeps it in step.** The person who linked it, from any of their computers whose key may write
notes in that library. Document settings says so (*Kept in step with Zotero by Ana*). Someone else with
such a key may take it over there. Everyone else edits the document as they edit any other, and their
changes reach Zotero through the person who keeps it in step. In a workspace with permissions
([0066](0066-permissions-without-a-centre.md)), a change from Zotero comes in only if that person may
change the document.

**When.** Kuraa to Zotero: after the document's changes are committed (the host's idle commit, 30
seconds by default), never at each key. Zotero to Kuraa: while the host runs, Zotero's streaming API (a
websocket telling of each new version of a library the key reaches), and a check on starting and every
few minutes in case it drops. **It is not live co-editing**: someone typing in Zotero's own editor
while someone types in Kuraa has their changes merged at the next sync, not as they type. That is said
in Document settings.

### How the two sides are merged: Zotero as a branch of one file

A merge needs the text both sides started from. Kuraa keeps it in git, nowhere else:

- **Each sync's commit carries a trailer**, `Kuraa-Zotero: <note address> <note version>`: the
  document's text in that commit is the note at that version.
- **A change in Zotero** is made a commit whose parent is the last commit with the note's trailer, its
  file the note as Markdown. It is then merged into the workspace as any change from elsewhere: by the
  same merge, paragraph by paragraph, and taken into a live room as an outside change is
  ([0077](0077-one-leader-per-room.md)).
- **Both changed the same sentence**: a conflict in the document, shown as any other. Zotero is sent
  the text only once it is resolved, so a conflict never reaches Zotero.
- **The merged text is sent with the version it was merged against** (`If-Unmodified-Since-Version`).
  If the note changed meanwhile, Zotero refuses it (412), and Kuraa fetches the note and merges again.
  Nothing in Zotero is ever overwritten unseen.
- **Nothing is sent that would change nothing.** Each side is compared with the other after converting
  both the same way, so the two never send the same text back and forth.

Because the starting text is found in the history, any device can sync, and so can someone who takes
the link over, with nothing kept on one computer. Changes from Zotero are committed as the work of the
person keeping the note in step (*From Zotero*), with Zotero's name for whoever made them in a trailer
(group libraries say who last changed a note).

### Converting, and what makes it done well

Zotero's note editor is built on ProseMirror, as Kuraa's editor is, and saves a small, fixed HTML (a
`div` with `data-schema-version`). The note is read into the Pandoc format's own schema, with rules for
Zotero's HTML, and written out by its serializer. Going back, it is the schema's own document written
as Zotero's HTML. On the host, the DOM it needs is a library's (linkedom, say). It is two established
pieces, ProseMirror's parsing and the format's serializer, with none of our own parsing of HTML.

| In Zotero's note | In the document |
| --- | --- |
| paragraphs, headings 1–6, lists, quotes, code blocks, rules, tables, links; bold, italic, strikethrough, sub- and superscript, code | the same |
| math (`span.math`, `pre.math`) | Pandoc math |
| citations (`span.citation`, naming items by their address) | Pandoc citations, the items put in the workspace's bibliography as citing does; back as Zotero's citations, by the same addresses |
| highlights and underlines from PDF annotations, their links into the PDF, text and background colours, underline | bracketed spans with their attributes (`[text]{.highlight data-annotation="…"}`), shown as such in the editor and returned exactly |
| images (attachments of the note, `img data-attachment-key`) | files in `images/` beside the document, each with its key as an attribute |

**What only one side can hold stops that side's changes, and says so.** Kuraa has things a note has
not: footnotes, fenced divs, definition lists, citations of items not in the library, images added in
Kuraa (until uploading them is built). While a linked document holds one, its changes are **not sent to
Zotero**. The editor marks the part, and Document settings says why (*Not sent to Zotero: a footnote,
which a Zotero note cannot hold*). Changes from Zotero still come in. They are never sent as the
nearest thing a note has, which would come back changed and undo the document's text. The other way, a
note holding something Kuraa cannot write back the same is not linked: Kuraa offers to open it as a
copy, saying what it holds.

**Each link is checked when it is made**: the note is converted to Markdown and back, and linked only
if it comes back the same. A note in a `data-schema-version` the component does not know (Zotero
changing its editor) stops being synced, saying so, and goes on being read.

**Nothing is deleted.** A document deleted or unlinked leaves the note in Zotero. A note trashed or
deleted in Zotero leaves the document, its link marked, and syncing stops, saying so.

**Done well, then, means**: text, headings, lists, tables, math, citations and annotations' highlights
go both ways without loss; nothing in Zotero is ever overwritten unseen; a conflict is a conflict in the
document, never a lost change; and where the two cannot agree, the sync stops for that document and
says why, rather than guessing.

### Safety

- **The key is only ever on this computer**: never in a workspace, a commit, a log, a page or an
  error message. The page is told only whose key it is and what it allows. Removing it in its subpanel
  deletes the file and the copies of libraries kept with it.
- **Help asks for a read-only key** for steps 1 and 2 (*Allow library access*, with notes access only
  to see notes, and write access left off). After connecting, its subpanel says what this key allows, in each
  library. Kuraa never asks for more than it uses.
- **Nothing is written to Zotero** before step 3, and then only as step 3 says: notes added or changed
  under a version precondition, never deleted, never items or collections.

## The build order

1. *Built.* **The kind and Zotero, for citing.** The contract and its tab. `@kuraa/references-zotero`: checking
   a key, the libraries it reaches, the copies kept up to date, search. The key and which libraries are
   searched in the source's subpanel under Components. `@` offers their matches and writes cited entries into the workspace. Tests against a
   Zotero of their own (no network in the test run). A run against the real API, by hand, waits for a
   key: it was not made while building.
2. *Built.* **Browsing.** A navigation view (it `uses: ['references']`): collections as a tree, search, an item's
   details, *Cite* (as `@` does), *Open in Zotero* (`zotero://select/…`), and which items this
   workspace already cites. Entries cited in the workspace that have changed in Zotero can be updated,
   when asked for (*3 cited entries changed in Zotero: Update*). Never on their own, as a change to the
   bibliography changes the rendered documents.
3. **Notes and linked documents**, each a step of its own:
   - *Built.* **the conversion**, both ways, with its tests: Zotero's notes as they are saved (recorded from
     each schema version), converted to Markdown and back unchanged, and the Pandoc format's documents
     the same the other way;
   - *Built.* **reading** an item's notes in the panel, where the key may read notes;
   - *Built* (without a room: the core's editor of text that is not a file, in a window; see *Step 3, as built*). **editing in place**: the Zotero note kind, its room written to Zotero, the version precondition,
     the merge against the text last read, and what Zotero has not yet taken kept on this computer.
     **New note** first (it only adds: *built*, made from a document, see *Step 3, as built*),
     then editing an existing note. It builds every part of writing to Zotero that linking needs, with
     no git;
   - *Built.* **Open in the workspace**, one way, as a copy (no link);
   - *Built* (before editing in place, the text last in step kept on this computer: see *Step 3, as built*). **linking**, both ways, as above (Zotero as a branch of one file), with **Keep in the workspace
     too…** and **Unlink** between the two ways.

   Writing needs a key with write access, which the subpanel says plainly: *This key can change your Zotero
   library*. Kuraa asks for it only when a note is first edited or linked.

## Not decided

- Images added to a linked document in Kuraa, uploaded to Zotero as the note's attachments (Zotero's
  file uploads, which need the key's file access). Until then such a document's changes are not sent.
- Live co-editing of a note edited in place, a room people reach by the note's address rather than
  by a workspace. For now, a note to co-edit live is linked into a workspace.
- Who keeps a note in step once that person leaves the workspace: for now someone takes it over by
  hand, as Document settings offers.
- Whether a person's key goes with them to their other computers (with their identity, sealed) or is
  entered on each. On each for now. *Settled by [0440](0440-credentials-on-all-your-computers-by-default.md).*
- Zotero's **local API** (the desktop app's `localhost:23119`: no key, offline, read-only until Zotero
  10's authorised writes). It could be a second component of this kind, for the same person's own
  computer. Not in step 1.
- Writing cited entries into a `.bib` file the header names (the entry as BibLaTeX, which Zotero's API
  can give), rather than a `references.json` beside it. *Decided against: Kuraa never writes into a bibliography a header names (0195).*
- Merging the bibliography file entry by entry, as a format's merge, should line-by-line merges of
  two people citing at once prove not to be enough. *Known limit.*
