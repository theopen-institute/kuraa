---
status: done
area: research
changes: [0177, 0181]
---
# 0191 · Outside data: viewed there, copied, or linked

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0233](0233-the-devices-view-is-for-browsing.md), [0252](0252-a-tablets-pages-written-from-kuraa.md), [0465](0465-a-tablets-folder-linked-whole.md), [0873](0873-a-site-linked-whole.md) and [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md).
<!-- /made -->

*Since [0252](0252-a-tablets-pages-written-from-kuraa.md):* a linked notebook is kept in step both ways where its linker
lets Kuraa write the device's pages (Settings › Components › Devices): its typed text sent from the document, character
by character, its handwriting still the tablet's; where that is off, from the tablet only and read only here, as below.

*Since 2026-12-02:* the copy commands are both called **Copy**: **Bring in** (a notebook) and **Open in the workspace** (a note, already *Copy into the workspace*) by that one name, and a notebook copied is committed as *Copy ‹name› from ‹device›*.

*Since [0207](0207-metadata-across-formats-and-kuraas-own-fields.md):* the fields below are `kuraa-linked-by`, `kuraa-linked-by-id`, `kuraa-zotero-note` and `kuraa-<device>-notebook`; the names here are still read, and replaced whenever the link is written.

> Interprets and narrows [0177](0177-reference-libraries.md) (Zotero) and [0181](0181-devices.md)
> (reMarkable). A link's header now names who linked it. Only that person's Kuraa keeps the link in
> step. A notebook can be linked as well as brought in. Editing a Zotero note in place is off until the
> person switches it on, library by library.

**Status: built.**

The owner:

> "For both of these components, the external source is canonical, and kuraa should not directly store
> their content in the worktree in any kind of capacity. The browser accessible from the side-pane can
> read (and, if possible to do well and by opt-in, write) data directly there, but it's always sent to
> the remote source for storage."

> "As a separate layer of functionality, give kuraa the ability to declare links to specific resources
> inside zotero/remarkable as files in the git repo itself. … A linked document should display this fact
> prominently in its editor view, and kuraa should handle all two way syncing."

And then:

> "There should be two mechanisms: linking and copying. Citations are functionally an example of
> copying. That's fine. For 'one-time' copies, whether to have an explicit copy command or a
> link/unlink step is really just a question of ergonomics." On who keeps a link in step: "keep it to
> the person who created the link. Most links will be tied to individual accounts … if we need
> multi-user syncability down the line we can add that when a usecase becomes clearer."

## What is decided

What an outside source holds (a Zotero library, a reMarkable's cloud) is its own. Kuraa relates to it
in three ways, and in no other:

| | What it is | Where it is kept | Examples |
| --- | --- | --- | --- |
| **Viewed** | Read from the source and shown. Written back only where the person has said it may be. | The source. A copy on this computer, for speed, in the app's cache, never in the workspace | the Library; the Devices view; a note edited in place; marks on what was sent |
| **Copied** | Brought in once. The workspace's own from then, never changed by the source again. | The workspace, in git | a citation's entry in the bibliography; **Open in the workspace** (a note); **Bring in** (a notebook); a mark kept as an annotation |
| **Linked** | A document that names what it is linked to, kept in step with it by Kuraa | The workspace, in git, and the source | a document linked to a Zotero note; a document linked to a notebook |

Nothing of a source reaches git except by a copy or a link, each a person's own act. Unlinking makes a
linked document a copy: the document stays, as the workspace's own, and the source keeps its own.

### A link is declared in the document's header

```yaml
---
title: "Reading notes"
zotero-note: http://zotero.org/users/123/items/ABCD1234
linked-by: "Ana Lima"
linked-by-id: "EAbc…"
---
```

- **What it is linked to**: `zotero-note: <the note's address>`, or `<device>-notebook: <the notebook's
  id>` (`remarkable-notebook`).
- **Who linked it**: `linked-by` (their name, for people) and `linked-by-id` (their identity's ID, for
  Kuraa). A Kuraa with no identity of its own writes the name alone.
- Unlinking takes all three out.

The header moves with the file. It says the same to everyone in the workspace, including whoever has
no access to the source.

### Who keeps a link in step: the person who linked it

- **Only the person who linked it keeps it in step.** That means only a Kuraa whose identity is the one
  `linked-by-id` names. Anyone else's Kuraa shows the link and leaves it alone. What they change in a
  two-way document reaches the source when the linker's Kuraa next keeps it in step. The banner says
  so.
- **The linker's other computers.** For a note, what was last in step (the note's version and text, to
  merge against) stays on the computer that linked it, beside the person's key. Another of the
  linker's computers keeps it in step from there once asked: **Keep in step here**, only where the
  document and the note are the same now, as 0177 has it. Anyone else is refused, and told to unlink
  it and link it again if they want to keep it in step themselves. A link from before this decision
  names no identity. Taken over, it is written with the identity of whoever takes it.
- **A notebook needs no taking over.** The document is made from the notebook whole each time, so any
  computer of the linker's that is paired with the device keeps it in step. It keeps only the version
  last brought in, so a notebook that has not changed is not read again.
- **Why the last-in-step text is not in git**: every change sent to Zotero would then be a commit of
  its own. With one person keeping each link in step, nothing else needs it there.

### Both ways where the source takes changes, one way where it cannot

- **A Zotero note: both ways**, as built in 0177. Changes in Zotero are merged in; committed changes
  here are sent from the version last in step. A conflict is never sent, and neither is what a note
  cannot hold.
- **A reMarkable notebook: from the tablet only.** Writing a notebook back so the tablet accepts it is
  not built (0181), so the document is the notebook's: **read only in Kuraa**. Whenever the notebook's
  version on the tablet changes, the body is made again, and so are the drawings in the document's own
  folder (`<doc>.files/`; drawings gone from the notebook are taken away too). One commit, *From
  ‹device›: ‹name›*, credited to who linked it. The header stays the document's own, except that its
  title follows a renamed notebook. A notebook moved out of the Kuraa folder is said to be gone, and
  the document is left as it is. To edit it here, unlink it.

### The banner above a linked document

> Shortened, a link to the note's item added, and **Sync now** taken out of it by [0236](0236-a-short-banner-over-a-linked-document.md).

Above the editor, beside who may change the document:

- What it is linked to: *Linked to a note in Zotero (My Library)*, or *Linked to the notebook Field
  Notebook on your reMarkable*.
- Which way it is kept in step.
- Who linked it (*You linked it.*).
- How it stands: in step since when, or why not (a conflict, what was not sent, gone, kept in step by
  someone else's Kuraa).
- **Sync now**, **Keep in step here** (a note, for its linker on another computer), and **Unlink…**,
  which asks first.

A one-way link makes the document read only, as 0066 does for someone who may not change it.

### Writing to the source from Kuraa's own views: only by opt-in

Editing a note in place (0177) writes to Zotero from the Library. It is now **off until the person
switches it on**, library by library, in Settings › Components › Reference libraries: *Edit its notes
from the Library*. The setting is kept with the key on this computer and survives the key being
replaced. While it is off, the note opens read only and says why, and nothing typed is sent. Linking a
note, or making a note from a document (which links the two), is its own choice and needs no switch:
the link is what was asked for.

### What stays as it was

- Citing copies the entry into the bibliography (0177). It is a copy: the document renders anywhere,
  with or without the library.
- **Open in the workspace** (a note) and **Bring in** (a notebook) stay as copy commands, beside
  **Link**: which to offer is a question of ergonomics, and both are wanted.
- Keeping a tablet's mark makes it an annotation (0181): a copy.

## As built

> Revised by [0233](0233-the-devices-view-is-for-browsing.md): **Link** and **Bring in** are on a notebook opened from the device's library (any notebook there, not only the Kuraa folder's), no longer in a list in the Devices view.

- **The host**: `outside-links.ts` holds what links share: who linked a document (`linkerOf`,
  `linkerFields`, `whose`), finding linked documents by header field (`linkedBy`, each header read
  again only when its file changes), and the routes. `GET /api/outside-links[?path=]` lists every link
  and how it stands (or one document's link, else null). `POST /api/outside-links/sync` keeps every
  link in step now. `POST /api/outside-links/unlink` unlinks one. Each kind registers itself
  (`addLinkKind`):
  - `reference-links.ts` (Zotero notes): `linked-by` written by **Link into the workspace**, **New note
    from this document** and **Link the open document to it**. Another person's link is never kept in
    step, and taking it over is refused (403). The library's name is given for the banner.
  - `device-links.ts` (notebooks), new: `POST /api/devices/link` brings a notebook in as a linked
    document (`bringIn`'s `link`). `startNotebookLinks` looks at linked notebooks a moment after a
    device says it changed and every two minutes. The version last brought in is kept in
    `devices/links/`, beside the key. `Host.replaceOwnFiles` writes a document's own files and takes
    away the rest. The Devices overview says which notebooks are linked (`notebooks[].linked`).
  - `Host.personId()`: the host's identity, read when asked, not as the features last read it.
  - `references.ts`: `edits` kept with the key; `editsOn` and `setEdits`; `POST /api/references/library`
    takes `edits`. The note editing routes refuse while it is off.
- **The client**: `LinkBar.vue` above a linked document, loaded as each pane's file changes and every
  ten seconds. A one-way link makes the document read only (`readOnlyIn`). In the Devices view, each
  notebook has **Link** beside **Bring in**, or **Linked** (which opens the document). The navigation
  context's `open` now asks for the file list first when the file is not in it yet; without that, a
  notebook just brought in or linked opened as an empty pane. Settings has the per-library switch.
- **Tests**: the host's (who linked it, by name and identity, in the header and in the list; another
  person's link not kept in step, its take-over refused; unlinked through the shared route; editing in
  place refused until switched on; a notebook linked, not read again while unchanged, made again with
  its drawings when changed, a drawing gone taken away, gone from the Kuraa folder said, unlinked and
  then left alone), and browser tests (the banner over a linked note; the switch off to begin with; a
  notebook linked from the Devices view, read only with its banner, editable once unlinked).

## Not decided

- **More than one person keeping a link in step** (a Zotero group library): when a use for it is
  clear. It would need the last-in-step text where every keeper can read it (git, or the source
  itself).
- **A notebook both ways**: as in 0181, writing a notebook the tablet accepts. *Done in [0252](0252-a-tablets-pages-written-from-kuraa.md).*
- **Linking something that is not a document** (a Zotero item's PDF, a reMarkable PDF with its marks). *Proposed in
  [0251](0251-a-tablets-marks-written-to-zotero.md): a PDF on the tablet linked to its attachment in Zotero, the
  tablet's marks written to Zotero as its own annotations, one way.* *Done in [0251](0251-a-tablets-marks-written-to-zotero.md).*
- **Links as a contract for third-party sources** ([0181](0181-devices.md)'s abilities): `LinkKind` is
  the host's own interface for now, not one a component offers. *Done in [0417](0417-feature-5-shell-and-surfaces.md).*
