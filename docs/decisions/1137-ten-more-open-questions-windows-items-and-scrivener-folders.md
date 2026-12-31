---
status: done
area: interface
changes: [0147, 0214, 0268, 0375, 0607, 0687, 0784, 1016, 1036, 1114]
---
# 1137 · Ten more open questions: windows opened again, items moved by keys, and Scrivener's folders with text

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"Yes, do all ten as you recommend"*. Built but for 6, which waits for the
next protocol; untried on a phone.**

## What is decided

1. **A Scrivener document with documents in it comes in as a folder with text of its own**
   ([0147](0147-documents-in-documents.md)), where that component is on; where it is off, as before, its text the folder's
   first document. *Built.*
2. **A set's documents are read again only where their files changed**
   ([1036](1036-the-iphones-page-kept-as-its-host-starts-again.md)). *Built.*
3. **Documents in windows of their own are opened again as the desktop app starts**
   ([1016](1016-the-ways-of-opening-one-list.md)), each where it was, showing what it last showed. *Built.*
4. **Several variables of a causal diagram selected at once**
   ([0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md)): Shift-click, or a box drawn with Shift. They are
   moved, marked and deleted together. *Built.*
5. **Keys that move an item through its categories** ([0607](0607-items-and-categories-in-place.md)): ⌃⌘↑ and ⌃⌘↓ on a
   Mac, Alt+Shift+↑ and ↓ elsewhere. *Built.*
6. **A published link that ends on a date** ([0268](0268-pages-published-from-a-server.md)): wanted, with the next protocol
   (Later).
7. **Where you were in a PDF stays on the device you read it on** ([0214](0214-reading-pdfs.md)), as a document's place
   does. *Decided against; nothing to build.*
8. **Search, links and graphs go on finding the files left out of the owner's list**
   ([0687](0687-new-private-file.md)): search finds what you may read. *Decided against; nothing to build.*
9. **A document's status and label stay in the inspector** ([0375](0375-a-sets-fields-under-the-title.md)), not under its
   title too. *Decided against; nothing to build.*
10. **No putting a notification off until later** ([1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md)): the
    list stays simple. *Decided against; nothing to build.*

## How

- **Whether a file changed.** A part asks the host for a file's stamp (`stamp`, `kuraa.host` 6.12: its size and time),
  another once the file has changed, and reads the file only then. A document open in a room is as the room has it.
- **The windows.** The desktop app keeps, in its own data (`windows.json`), what each window of its own shows, as the
  window's page says it, and where it is. The address it was opened at is not kept, as that has the hub's access code. As
  the app starts, the page of the window they were opened from is given them once, when it is in sight (not started at
  login in the menu bar), and opens each. One closed before quitting is not opened again; nor are those of someone who
  signed out. One whose screen is gone opens where a new one would.
- **The keys are not ⌥⌘↑ and ⌥⌘↓**, as was first proposed: those go from pane to pane. ⌃⌘ is what a Mac's notes move a
  list's item by, and Alt+Shift what word processors move a paragraph by. An item goes past its category's end into the
  next, into one with nothing in it yet, and out to the section's own items. The keys may be changed like any other.
- **A bend between two variables moved together** goes with them.

## Later

- A published link that ends on a date (6). What publishing says is signed field by field, so a date in it would be refused
  by every device of today's protocol: it goes in with the next change of the protocol, not as one of its own.
