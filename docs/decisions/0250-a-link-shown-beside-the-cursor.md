---
status: done
area: editor
changes: [0080, 0182]
---
# 0250 · A link shown beside the cursor, with Open

**Status: built.** Changes [0080](0080-tester-fixes.md) and [0182](0182-links-between-documents.md) in how a
link is followed. Their ⌘-click, and [0136](0136-what-a-review-of-the-whole-application-found.md)'s plain
click where the document may not be changed, stay as they were.

The owner:

> "Links are working, but it should be possible to click on a link and go to that location"

## What was there

A plain click in a link put the cursor in it so its words could be edited. Only ⌘-click (Ctrl-click
elsewhere) opened it, and nothing on the page said so. The links component's tip said it on hover (*‘The
Storm’ (⌘Click to open)*), but a link written as a web address or a path had no tip. A link to a heading of
the same document (`[the quay](#the-quay)`) did nothing even with ⌘-click: the core took `#…` as "this
document, already open".

## What is decided

Asked to choose between three ways of following a link (a plain click opening it, as Obsidian and Notion
do; ⌘-click kept and made easier to find; or a bubble beside the link), the owner chose **the bubble**, as
Google Docs has it:

- **A plain click still puts the cursor in the link**, so its words can still be edited. While the cursor
  is in a link (in its words or just after them, as ⌘K takes it) and the editor has the focus, a small bar
  sits below the link. It shows **where the link goes**, then **Open** and **Edit**. Moving the cursor out
  of the link takes the bar away.
- **Where it goes** is the address, or what a component says of the link (the title of its element). For
  the links component that is the document's title, or why it is not found (*No document here has the
  id …*). The links component's tip is now just the title (*‘The Storm’*): the hint about ⌘-click moved
  to the Open button's tooltip.
- **Open** follows the link as ⌘-click does (`openLink`): a web address beside the app, a file of the
  workspace here, a document by its id where it is now.
- **Edit** does what ⌘K does in the link (the format's own command: change its address, or empty it to
  take the link away). It is offered only for a format's link, a mark with an address. A component's link
  drawn as one piece (a `doc_link`) is selected whole when clicked; the bar shows it, without Edit.
- When what the features offer for a selection is shown below it (a `doc_link` selected whole), the bar
  goes above the line, so the two don't overlap.
- **Not where the document may not be changed**: there a plain click opens the link (0136), and there is no
  cursor to put in it.

The bar reads the link from the document and from what is drawn of it (`linkBubble.ts`), so it serves any
format's links and any component's without knowing either. It adds nothing to the component contract.

### A link to a heading of the same document

`#the-quay` is now followed to the heading, by the links component (`openLink` with the document it is in):
its headings as the document is now (`GET headings`, the live text), the identifier followed through what
it was renamed from, as `doc:…#the-quay` is (0182). Where there is no such heading, it says *No heading
#the-quay in this document now*. With the links component off, such a link does nothing, as before.

## Considered, and not done

- **A plain click opens the link** (Obsidian, Notion): the link's words could then be reached only by the
  keyboard, ⌘K, or a click just beside the link, and a link clicked by mistake would leave the page.
- **⌘-click kept, made easier to find** (a pointer and underline while ⌘ is held, a tip on hover): nothing
  for anyone who does not hover, and nothing on a touch screen, where there is no ⌘.
