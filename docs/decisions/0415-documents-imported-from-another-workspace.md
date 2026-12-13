---
status: in progress
area: sync
---
# 0415 · Documents imported from another workspace

> Extends [0182](0182-links-between-documents.md) (links between documents) to documents of other workspaces, and
> [0191](0191-outside-data-viewed-copied-or-linked.md)'s banner over a linked document to them. Builds on
> [0393](0393-move-to-another-workspace.md) (the hub's other workspaces).

**Status: accepted; steps 1 to 3 built; steps 4 and 5 held (the owner, 2026-12-05).**

The owner:

> "I would like to have the ability to create links BETWEEN workspaces. This should work differently than internal
> links, due to the fact that only some members may have access to that external workspace. When a link to an
> external [workspace] is made, the external document should be added to the active workspace, stored in a imports
> folder in .kuraa. Use a naming scheme that will prevent clashes. The import should be fixed to a particular commit.
> Don't update it with changes from the external workspace automatically. Someone who has proper access to both
> workspaces may update the linked file, but this is a manual process. Annotations made in the linked document are
> sent back to the original in the external workspace."

Asked whether copying the document shares it with people who cannot read the other workspace:

> "The reality is that only people who can already read the external repo have the ability to share something, and
> if they share something it becomes part of the new repo permanently. This is by design and consistent with real
> life. If I email a document to everyone, they have it, and I can't take that back. It should be possible to share
> with a specific audience, just like any other document, but by default it's available to everyone."

## What is decided

### A link to another workspace's document is a link to a copy of it here

Linking to a document of another workspace **imports** it: a copy of the document as it was at one commit of that
workspace is added to this one, and the link is to the copy. Everyone in this workspace can then follow the link and
read the document, whether or not they can read the other workspace. Whoever imports it is sharing it, as sending it
by email would: what was imported stays, even if the other workspace later restricts or deletes the document there.

- **Who may import:** anyone who holds both workspaces on the device they are using, can read the document there
  (they hold it), and may add files here.
- **Pinned.** The copy is the document as the other workspace last committed it (an open room there is committed
  first, so what was typed a moment ago is in it). Nothing changes it after that on its own. Updating it to a later
  commit is a person's act (step 2).
- **Read only here.** It is the other workspace's text: here it is shown, with its own comments (step 3), not
  edited. A banner above it says where it is from and as of when.
- **Its audience.** An import is a file like any other: it is read by everyone in the workspace, until an admin
  gives it a narrower audience with **Permissions…** (0069), as for any document.
- **The word.** *Imported*, not *linked*: a link in 0191's sense is kept in step by Kuraa; an import is not.

### Where it is kept, and how it is named

```
.kuraa/imports/<workspace key>/<document id>.<extension>
.kuraa/imports/<workspace key>/<document id>.<extension>.files/…   its own files (0109), as they were
```

- **The workspace key** is the other workspace's own ID (0066, `kuraa.workspace`, the same on all its devices); for a
  workspace that has none (never shared), `root-` and the first 16 characters of its first commit. Two workspaces
  never share a key, so two documents with the same id in two workspaces never share a path here.
- **The document id** is its `kuraa-document-id` (0182). A document there that has none is given one there first, in a
  commit of its own, as a link inside a workspace gives one, where the person may change it there; where they may not,
  it is not imported, and they are told why.
- **The extension** is the document's own (`.md`, `.Rmd`, `.qmd`), so it opens as the type it is.
- One import per document: linking to it again, from any document here, links to the import there is.

### What its header says

The copy keeps the document's header, its id among it, and adds:

```yaml
kuraa-imported-from: 3f9c…          # the workspace key
kuraa-imported-workspace: Fieldwork # its name then, for people
kuraa-imported-path: notes/p01.md   # where it was in it
kuraa-imported-commit: 8e41…        # the commit it was taken at
kuraa-imported-at: 2026-12-05T14:03:00Z  # that commit's time
kuraa-imported-by: Ana Lima
kuraa-imported-by-id: EAbc…
```

### The link

A link to an import is written as any link to a document is: `[words](doc:k7f3q2)` or `[doc:k7f3q2](doc:k7f3q2)`.
It names the document by the id it carries, which the import keeps, so the link is the same Markdown everywhere,
compiles, previews and shows in *Linked from* as any other. Where a document of this workspace carries the same id
(it was moved or copied here once), a link goes to that one, not to the import.

### Making one

**Link to document…** (0182) offers, where the device holds other workspaces, a chooser above its field: *This
workspace*, then each other workspace by name. Another chosen, its documents are listed and found by title as this
one's are; the one chosen is imported (or the import there is used), and the link made to it. `[[` lists the imports
there are, as it lists the workspace's documents.

### The banner

Above an import, the banner of 0191 (0236): *Imported from Fieldwork*, the document's place there on hovering, *Read
only here*, who imported it where it was someone else, and *As of 5 Dec 2026*. It offers no **Unlink** (there is
nothing kept in step to stop).

## Steps

1. **Import and link, on one device** (*built*): `POST /hub/api/import`, the copy and its header, the chooser's other
   workspaces, the banner, read only. Contracts: feature 4.19 (`FeatureClientContext.elsewhere`, the banner's `pinned`
   state).
2. **Update by hand** (*built*): where this device holds the other workspace and the document has changed there,
   the banner says so, with **Update** for someone who may change the import: the copy taken again, as the document
   is committed there now, in one commit here. Comments on it found again in the new text, as after any edit (0082).
3. **Comments sent back** (*built*): a comment made on an import is also written into the other workspace, beside
   the document there, by the commenter's own Kuraa (in a shared workspace a person's own file is theirs alone to
   write, 0082), where they may comment there. Each keeps its id, so it is there once however often it is sent, and
   is found there by the passage it quotes, as after any edit. Comments of people who cannot reach the other
   workspace stay here, and the banner says where they go. Codings stay here: their codes are this workspace's
   codebook's.
4. **From a workspace not on this device** (*held*): imported through another device of yours, or a server, that
   holds it.
5. **Other kinds** (*held*): files with no header (a PDF, an image), whose source is kept beside them; and a list of
   the workspace's imports in Workspace settings.

**Steps 4 and 5 held** (the owner, 2026-12-05): imports are between workspaces on one device, which is simpler. A
device that holds both does all of it: imports, updates, and sends its person's comments back; for one person's own
workspaces that is any of their computers, as they sync. Not possible meanwhile: importing from a workspace held only
on a server or on someone else's computer, and importing a file with no header. Taken up again if one of those is
wanted.

## Not done, and why

- **Showing it only to those who can read the other workspace.** The owner's choice: whoever imports it shares it;
  an admin can narrow who reads it here. *Decided against: the owner's choice: whoever imports it shares it.*
- **Keeping it in step on its own.** The owner's choice: an import is pinned, and updated by hand. *Decided against: the owner's choice: an import is pinned.*
- **Links between workspaces that point there** (`doc:<workspace>/<id>`): they would lead nowhere for everyone who
  cannot read the other workspace, and would not compile. *Decided against: they would lead nowhere for those who cannot read the other workspace.*

## As built (step 1)

- `packages/host/src/imports.ts`: `importDocument(from, path, to, o)` (the workspace key, the copy at the commit, its
  own files, the header, `createFiles` as it is, byte for byte); `workspaceKey`. `Host.commitOpenRoom(path)` commits a
  document's open room first. The hub's `POST /hub/api/import { from, path, to, by }` (`Hub.importAcross`): the
  import's path and id, and whether it was there already.
- `@kuraa/kernel` `imported.ts`: the header's field names and `importOf` (an import's fields, read).
- `@kuraa/links`: the chooser's other workspaces (`ctx.elsewhere`); its host half's `outsideLinks` gives each import's
  banner (`state: 'pinned'`), from the headers it reads for ids; an id carried by a document here and by an import goes
  to the document here. `[[` and the chooser show an import as *Imported*, not by its path in `.kuraa/imports`.
- The page: `HubApi.importAcross`; `elsewhere` from App.vue (the hub's other workspaces, open) to the features'
  context; the banner's *As of …* and no **Unlink** for a pinned link.

Tried in the app (`pnpm dev`, two workspaces): a document of the other chosen in Link to document…, imported and
committed, the link showing its title, opened read only under its banner, offered again by `[[`. Not tried: Permissions…
on an import in a shared workspace.

Tested: `packages/host/test/imports.test.ts` (a document with its own files imported at its commit, its header, its
id kept; imported again, the same; a document without an id given one there; a link and a folder refused),
`packages/links/test/imports.test.ts` (an import's banner, the lookup preferring the workspace's own document).

## As built (step 2)

- **Finding the source.** An import names its workspace by the key it was imported with (`kuraa-imported-from`); the hub
  looks for it among its open workspaces by either of their keys (`workspaceKeys`: their own ID, then `root-…`), so a
  workspace shared since it was imported is still found. The document is where it was (`kuraa-imported-path`) if it
  still carries the id there; else the document there that carries it (moved or renamed), remembered, and looked
  for at most once a minute while none does.
- **Changed?** The blobs of the document and of its own files at the imported commit and at the commit there now,
  compared: a commit that leaves the document alone is not a change. A commit not there (a history rewritten) counts
  as changed. `importStanding`: where it is now, the commit an update takes, when the document last changed there,
  whether it is newer, and whether this person may change the import.
- **Updating.** `updateImport`: the document there committed first (its open room), then taken whole, with its own
  files (those gone there gone here), its header's commit, time, place and who updated it written anew, by `editFile`
  in one commit (*Update ‹title› from ‹workspace›*); an open copy takes the new text in its room.
- **The hub:** `GET /hub/api/import?workspace=&path=` (`{ standing }`, null where it holds no workspace the import is
  from, or the document is not there now) and `POST /hub/api/import/update { workspace, path, by }`.
- **The page:** for a pinned link, `paneAccess` asks the hub how it stands as it asks for the link
  (`PaneAccessContext.imports`, from App.vue); the banner adds *Changed in ‹workspace› ‹date›* and **Update** where
  this person may change the import (the reason on hovering where they may not). No contract change: the banner and
  the hub are the core's.

Tried in the app: the document changed in the other workspace (on the disk, committed by its host), the banner over
the open import saying so, **Update** taking the new text into the open copy, one commit, the banner plain again.
Not tried: comments on an import found again after an update.

Tested: `packages/host/test/imports.test.ts` (a commit leaving the document alone not a change; the document changed,
moved and its own files changed there, said and followed; the update's text, header, own files and commit; nothing
said of a document not imported, or of one whose workspace is not on the device).

## As built (step 3)

- **What goes.** This device's person's own files beside an import (`<import>.annotations/@<their id>.jsonld`), each
  into their own file of the same name beside the document there, wherever it is now (as step 2 finds it). Their
  comments, replies and highlights go, each with its id, its passage named as the document there (`../<its name>`; a
  reply still names the comment it is on), and marked `kuraa:sentFrom` with the import's workspace's key. What else
  is in their file there (what they wrote there, or sent from another workspace's import) is left as it is; what was
  sent from this workspace and is no longer in their file here is taken away there, and their file here gone takes
  away all that was sent from it. Codings and anything else stay here.
- **Not the commit.** The record first said each comment would name the commit it was made against. It does not need
  to: a comment is found by the passage it quotes (0082), there as here, and its id keeps it from being there twice.
- **By whom, and when.** The hub, on a device that holds both workspaces: in a workspace with imports, a moment after
  each commit (a burst of them once), and as it opens, so files synced from the person's other devices are sent too.
  Only the person's own files, as only they may write theirs there. Each file there is written as the annotations
  component writes its own (`HostFeatures.sendBack`: who may change it, the document's space), and committed with a
  message saying where from (*… , from ‹workspace›*). While the document is open there its companions are its room's
  to write, so it is sent again half a minute later. What was last sent of each file is kept in memory, so an
  unchanged one is not read there again; after a restart each is compared once.
- **The contract.** Feature 4.21: `FeatureSession.sendBack(o: SendBack)`, asked of the component whose companion the
  file is, in the workspace the document is in; the annotations component (`sentBack` in its format) makes the file.
- **The banner** over an import says, on hovering, that your comments go to the document in ‹workspace› too (or, where
  this device does not hold it, from a device of yours that does), and that codings stay here.

- **Where Annotations is off** in the workspace the document is in, nothing is sent; it is tried again after the next
  commit here, so what was written meanwhile goes once it is turned on there.

- **A passage's place is not sent.** A comment's TextPositionSelector counts in the copy's text, whose header is not
  the document's: it goes without it, and is found there by its quote and the words around it (0082).
- **Comments on a passage of what may not be changed.** The import's text is read only, and a read-only editor
  could not take the focus, so a selection in it was never the editor's and Comment was never offered beside it: only
  a comment on the whole document could be made. That was so of every document a person may not change (0066, 0136),
  though 0082 has a reader comment on one. Now the editor of a document that may not be changed takes the focus
  (`tabindex`), so a selection in it offers what features offer beside it (Comment, Inline), and the features'
  shortcuts (⌥⌘M) are passed to them, which a view that may not be changed does not otherwise do. Nothing else in it
  changes: the guard of 0066 still drops every change to the document made on the page.

Tried in the app (`pnpm dev`, two workspaces): a comment on the whole of an open import, and one on a word of it
(selected with a double-click, Comment beside it), each in the person's file beside the document in the other
workspace some 30 seconds later (the host's own commit of it, then the send), named as it there, committed as *1
comment added, from ‹workspace›*. Not tried: a document open in the other workspace meanwhile.

Tested: `packages/host/test/imports.test.ts` (a comment, a reply, a comment on the whole document and a coding beside
an import: all but the coding in the person's file beside the document there, named as it, without the copy's
place, marked, committed saying where from; what they wrote there kept; the reply taken away, then their file, taken
away there); `tests/e2e/rules.spec.ts` (a reader of a document only its admin may change selects a word of it and
comments on it, in a file of their own).
