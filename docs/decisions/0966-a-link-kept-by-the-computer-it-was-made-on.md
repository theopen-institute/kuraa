---
status: done
area: research
changes: [0191, 0465, 0873]
---
# 0966 · A link to the outside kept in step only by the computer it was made on

> Changes [0191](0191-outside-data-viewed-copied-or-linked.md) (*a notebook needs no taking over*),
> [0465](0465-a-tablets-folder-linked-whole.md) (*on any of their computers paired with the device*) and
> [0873](0873-a-site-linked-whole.md) (*kept in step by the linker's Kuraa*): a tablet's folder, a notebook and a site are
> kept in step by the computer they were linked on, as a Zotero note already was. From the security audit of
> 2026-12-20 (components-host H-1 and H-2, imports-outside F-3).

## Why

A link to the outside is declared in the workspace: a folder's `.kuraa-link` (a tablet's folder, its whole library, a
site) or a document's header naming a notebook. Any member who may write a folder can write either. Each computer kept
in step every declaration that did not name *another* person (0191's check), so one naming no one, or naming the
person whose Kuraa read it (identity IDs are known to every member), was taken as theirs:

- **A tablet (H-1, F-3).** `{"device":"remarkable","folder":""}` in a folder the member reads had every other member's
  Kuraa with a reMarkable paired bring their whole library into it at the next round, drawn pages, text, folder and
  file names, committed in their name; with *Change it from Kuraa* on, the member could then delete those documents to
  have their notebooks moved to the tablet's trash, or type into one to have the text sent to it. A document whose header
  named one of those notebooks had its pages written into it, and its text sent back, in the same way.
- **A site (H-2).** `{"kind":"ghost","site":"<the site's address>"}` had the site owner's Kuraa write every draft and
  scheduled post, and the site's settings and staff, into the member's folder. A second declaration for a site already
  linked moved the owner's linked documents to where it said.

0191 meant *the linker's Kuraa alone*; what told the linker was the declaration's own words, which anyone writes.

## What is decided

1. **A link is kept in step only by the computer it was made on.** Each computer keeps, beside the person's keys and
   never in the workspace, the links made on it: a folder link and a site link by what they link and where
   (`here` in `kept('folder-links')` and `kept('sites')`, `{ yours: true }`), a notebook by what is kept of it already
   (`kept('links')`), now with the document it is kept in. Linking (from Devices, from Sites' panel, a notebook's
   **Link into …**) and a folder link bringing a notebook in record it. Every other declaration, whatever it names, is
   shown as kept *elsewhere* (*Synced from your other computer.* where it names you, *Synced from the computer it was
   linked on.* where it names no one, the words the Library's notes have), and nothing is asked of the tablet or the
   site for it. Another person's is said as before.
2. **One declaration for one thing.** Where a tablet's folder or a site is declared twice, the one made here is kept,
   at its place; the other is elsewhere, and moves nothing. A notebook named by two documents is kept in the one it was
   last kept in.
3. **Moved, followed.** A linked folder renamed here is followed (the renames this computer makes). One moved elsewhere,
   on another computer or by someone else, is followed where it is the only declaration of what it links and its
   documents went with it, as a folder moved whole does; a declaration that moves alone, its documents left, is not. A
   notebook's document moved is followed where it is the only one naming the notebook.
4. **Links made before this.** No record said which computer made a link. At the first round after this, a folder or
   site link this computer already kept something of (what was last in step), that names this person or no one, and is
   the only declaration of what it links, is taken as made here; so a person's links go on as they were on the computer
   that kept them. A notebook's record was there already. Any other is elsewhere until linked again. (Marked
   `TRANSITION(0966, until 0.37)` in `folder-links.ts` and Sites' `links.ts`.) A forged declaration that a computer had
   already kept in step before this is carried with the rest: nothing tells it from the person's own.

## What it costs

- **A person's second computer no longer keeps their links in step.** 0191 and 0465 had any computer of the linker's
  paired with the tablet keep a notebook or a folder in step, and a site's key travels to every computer of the person's.
  Nothing a component can keep travels to the person's other computers and not to other members, so their second
  computer now shows the link as synced from their other computer. A reMarkable's pairing stays on one computer unless
  the person lets it travel (0206), so for a tablet this is mostly as it was; for a site, one computer keeping it in step
  is what 0873 wanted of one computer's Kuraas.
- **Moving the keeping to another computer** means unlinking and linking again there: the Devices view and Sites' panel
  have no *Keep in sync here* as the bar above a Library note does, and the bar shows it only for a link kept both ways.

## Not decided

- **Whether a person's other computers should keep their links in step, and how.** Either a *Keep in sync here* in the
  Devices view, Sites' panel and the bar above a notebook (one computer at a time, as the Library's notes), or a way the
  core says who made a declaration that no other member can forge (the commit that wrote it, signed by one of the
  person's devices; or a mark only the person's computers can make), so that every computer of theirs keeps it as before.
  The first is the smaller; the second keeps 0191's *any computer of the linker's*.

## Later

- A declaration another member writes still stops the person linking the same thing (*linked already*): they unlink
  it first.
- A site link made here still finds its documents by their headers anywhere in the workspace (`documentsHere`), so a
  document another member writes naming a post not yet brought in can be moved and written by it.
