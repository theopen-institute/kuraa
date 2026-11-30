# 0172 · Reference libraries

**Status: proposed.** Nothing is built yet. A new kind of component, **reference libraries**: a
place outside the workspace where a person keeps what they cite, reached with their own
credentials. **Zotero** (its web API, by an API key) is the first. Citing from it puts the entry in
the workspace's bibliography file, so a document stays ordinary Pandoc that anyone in the workspace
can render. Browsing a whole library comes next. Notes in Zotero come last, and only in the ways
listed under step 3.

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
| The API key | the person | this computer's app data, a file only its owner can read (`writePrivate`, as keys are). **You** in Settings |
| Which library a workspace cites from (`My Library`, or a group by its id) | the workspace | `.kuraa/references.json` in the workspace (no secret in it). **Workspace** in Settings |
| A copy of the library, for searching and browsing | the person, on this computer | the app's cache folder, never in the workspace |
| The entries cited | the workspace | its bibliography file, in git, as any file |

A workspace names a library and never holds a key. That keeps [0018](0018-untrusted-users.md)'s rule
that a workspace brings neither code nor secrets. A group library suits a shared workspace: each
co-author reaches it with their own key, and someone whose key cannot reach it, or who has none,
still has every entry already cited and renders the documents as before.

On a server seat ([0170](0170-signing-in-to-a-server-from-a-browser.md)) the key is kept on the
server, as the seat is. That server can read it, and Settings says so where the key is entered.

### Citing puts the entry in the workspace

Typing `@` offers the workspace's bibliography first, then the library's matches below a line
(*From Zotero*), searched in the copy on this computer, so it works offline and needs no request per
key typed. Taking one from the library:

1. writes its entry into the workspace's bibliography file. That is the file the document's header
   names, if it is CSL JSON or CSL YAML. If there is none, it is `references.json` at the workspace's
   top level (the workspace's setting may name another), and `bibliography:` is added to the header,
   relative to the document;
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
what was removed). It brings the copy up to date when a workspace that cites from the library opens,
when `@` is first typed in a while, and on request. It heeds Zotero's `Backoff` and `Retry-After`. Items
are given to Kuraa as CSL JSON, with a few fields of their own (key, collections, the item's type,
whether it has attachments or notes), so nothing outside the component depends on Zotero's schema.

### What the contract gives

In `@kuraa/run-kit`, beside syncs (`RunComponent.references`). In outline, to be settled while building:

```ts
export interface ReferenceLibraryKind {
  id: string;                 // 'zotero'
  label: string;              // 'Zotero'
  description?: string;
  help?: string;              // where to get a key, and which permissions to give it
  /** Check a credential and say what it reaches: who it is, which libraries, what it may do in each. */
  connect(credential: string, ctx: ReferenceContext): Promise<ReferenceAccount>;
}
export interface ReferenceAccount {
  name: string;               // the Zotero username
  libraries: LibraryInfo[];   // My Library and each group, each with { read, notes, write }
  open(library: string): ReferenceLibrary;
}
export interface ReferenceLibrary {
  update(): Promise<void>;                          // the copy brought up to date
  search(text: string, limit: number): Promise<ReferenceItem[]>;
  collections(): Promise<ReferenceCollection[]>;
  items(q: { collection?: string; text?: string; offset: number; limit: number }): Promise<ReferenceItem[]>;
  item(id: string): Promise<ReferenceItemDetail>;   // its notes too, where the key may read them
  close(): void;
}
```

`ReferenceContext` gives the component the cache folder that is its own and a `fetch`, and nothing of
the workspace. Writing into the workspace's bibliography is the core's, the same whichever library an
entry came from.

### Safety

- **The key is only ever on this computer**: never in a workspace, a commit, a log, a page or an
  error message. The page is told only whose key it is and what it allows. Removing it in **You**
  deletes the file and the copies of libraries kept with it.
- **Help asks for a read-only key** for steps 1 and 2 (*Allow library access*, with notes access only
  to see notes, and write access left off). After connecting, **You** says what this key allows, in each
  library. Kuraa never asks for more than it uses.
- **Nothing is written to Zotero** before step 3, and then only as step 3 says.

## The build order

1. **The kind and Zotero, for citing.** The contract and its tab. `@kuraa/references-zotero`: checking
   a key, the libraries it reaches, the copy kept up to date, search. The key in **You**, the library in
   **Workspace**. `@` offers Zotero's matches and writes cited entries into the workspace. Tests against a
   recorded Zotero (no network in the test run). One run against the real API, by hand.
2. **Browsing.** A feature's panel (it `uses: ['references']`): collections as a tree, search, an item's
   details, *Cite* (as `@` does), *Open in Zotero* (`zotero://select/…`), and which items this
   workspace already cites. Entries cited in the workspace that have changed in Zotero can be updated,
   when asked for (*3 cited entries changed in Zotero: Update*). Never on their own, as a change to the
   bibliography changes the rendered documents.
3. **Notes, if safe.** In this order, each a step of its own:
   - **reading** an item's notes in the panel, where the key may read notes. Zotero keeps them as
     HTML, shown as Markdown by an established converter;
   - **adding** a note to an item. It only adds and replaces nothing, so it is the safest write;
   - **changing** a note. It is sent with the version it was read at (`If-Unmodified-Since-Version`),
     so a note changed in Zotero meanwhile is refused (412) and never overwritten. Kuraa then shows
     both and keeps the text typed. Nothing is ever deleted from Zotero by Kuraa.

   Writing needs a key with write access, which **You** says plainly: *This key can change your Zotero
   library*. HTML that does not come back the same from Markdown (tables, colours, annotations' links
   into PDFs) leaves that note read-only in Kuraa rather than lose what it holds.

## Not decided

- **What "note files" means**, which shapes step 3: Zotero's own notes, changed from Kuraa and
  written back (as above), or **literature notes**, a Markdown document in the workspace for each item,
  linked to it and perhaps bringing in its PDF annotations, or both. Asked of the owner.
- Whether a person's key goes with them to their other computers (with their identity, sealed) or is
  entered on each. On each for now.
- Zotero's **local API** (the desktop app's `localhost:23119`: no key, offline, read-only until Zotero
  10's authorised writes). It could be a second component of this kind, for the same person's own
  computer. Not in step 1.
- Writing cited entries into a `.bib` file the header names (the entry as BibLaTeX, which Zotero's API
  can give), rather than a `references.json` beside it.
- Merging the bibliography file entry by entry, as a format's merge, should line-by-line merges of
  two people citing at once prove not to be enough.
