---
status: done
area: research
---
# 0236 · A short banner over a linked document, its item a click away, and no Sync now

> Interprets [0191](0191-outside-data-viewed-copied-or-linked.md)'s banner above a linked document and when a link is
> kept in step, and adds to the feature contract ([0196](0196-components-from-elsewhere.md)): 2.16, a link's
> `shownAt`. No `PROTOCOL` bump.

**Status: built.** The owner found the banner over a document linked to a Zotero note too wordy, wanted a way from it
to the note's item, and asked whether **Sync now** was needed.

## The banner says little, and the rest on hovering

0191's banner said, in sentences, what the document is linked to and in which library, which way it is kept in step
and what that means, who linked it, and how it stands. Most of that is the same every time it is seen. Now it says:

- **What it is linked to**, in three words: *Linked to Zotero*, *Linked to your reMarkable*. Hovering over it says
  the rest, as the banner used to: the library or the notebook, and which way it is kept in step.
- **Where it is**: a link to the note's item, in the Library's own page for it (which has *Open in Zotero*), its words
  the item's title. Opened as any click opens (0192: here, ⌘ a tab, ⌥ beside). A note on no item, or one whose item
  this computer has not read, has none. A notebook shows its name.
- **Read only**, for a one-way link.
- **Who linked it, only where it is someone else** (*Linked by Bo*): their Kuraa keeps it in step, not this one, which
  is worth saying. *You linked it* said nothing.
- **How it stands**: *In step 8:47 AM* (a date instead, for a day before; the whole moment on hovering), or why not, as
  before.
- **Keep in step here** where it applies, and **Unlink…**.

## No Sync now: a linked document's commit keeps it in step

A change in Zotero comes in a moment after Zotero's stream tells of it. A change here went out only at the next round,
up to a minute after the room committed it (0177: only what is committed is sent), so **Sync now** was the way to send
it at once. Now the Library keeps its links in step a moment after a linked document is committed here (its room's
version, or an edit made here): about half a minute after typing rests, as rooms commit. The round every minute stays, for
what reaches neither way. With that, the banner has no **Sync now**. The Library's list of a note keeps its own, and the
host's `POST /api/outside-links/sync` stays.

## The contract: `shownAt`

The banner is the core's, the page a feature's. A link's view (`OutsideLinkView`) may say where it is shown:
`shownAt: { page, arg, label }`, a page of the feature's own, what it is shown with, and the link's words. The host
names the feature with it as it gives the banner the view, and leaves out one that is not a page with words. Feature
contract 2.16 (`@since 2.16`).

## Tests

The host's: a linked note's view names its item's page; what is typed in the document reaches the note once its room
commits it, with no round asked for and none due. The browser's: the banner's words, no **Sync now**, its item opened
from it; a notebook's banner, read only.
