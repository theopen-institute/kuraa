# 0178 · A document beside

**Status: built.** A second document can be shown **beside** the one open, or beside a folder's view, in a pane of
its own sharing the main area, both written in. A component, **Side by side** (`@kuraa/beside`, on by default), and
one addition to the contract: a panel place, `beside`, the core's second pane.

The owner, of the gap analysis against dedicated writing apps, which put a split editor first among what Kuraa
still lacks: *"Do the split editor next."* The gap, as that analysis put it: *"Two documents side by side, up to four
panes, floating reference windows, a pane locked in place. Kuraa: one editor pane."*

Kuraa already had the hard part. Since [0148](0148-a-folder-as-one-text.md) a component can draw the core's own editor
for any document (`mountEditor`), and a page may be in many rooms at once. What it lacked was a place to put a second
one: panels went beside the document one at a time, narrow (the Details, the Preview), or over it.

## What is decided

**A place for a second pane, in the core** (`PanelPlace` gains `beside`; `FEATURE_API_VERSION` stays 2: a client that
does not know a place draws the panel beside the document, as the contract has always said). The main area and the
pane share a row, a divider between them:

- **One at a time**, all of it the panel's own (no heading of the client's), open beside a `side` panel (the Details
  and the pane beside are seen together). A `workspace` panel stays as documents are opened and folders shown.
- **The divider** is dragged to share the row, from a fifth to four fifths; ← and → move it while it has the focus
  (an ARIA window splitter); a double click puts it back at half. Where it was left is kept for you in this browser
  (`kuraa:beside-share`, 0173).
- **Short of room**, the pane beside gives way first: the main area keeps 320px, or half the row. Below 900px wide
  (as side panels do) the pane is not shown, and the page alone (0120) shows neither.

It is a place, not a split editor in the core, so other components can use it: a PDF or a web page beside the
writing (the gap analysis's *research files*) is a viewer drawn in this place.

**Side by side, the component** (`beside:pane`, ⌥⌘B, Ctrl+Alt+B elsewhere, shows it or puts it away):

- **A document beside**, written in as the open one is: the core's own editor, its own room, saved to its own
  file, everything the open document has (its format's editing, comments, who may change it).
- **Put there** by **Open beside** on a file's menu in the file tree, or on the open document's ⋯ menu (the same
  document in both panes: two places in one long text); by dragging a row of the file tree onto the pane (the
  tree's own drag, `{ kind: DRAGGED, path }`, now in `@kuraa/files/contract`); or chosen in the pane by a few letters
  of its title, as Go to file matches them (`find` and `parts`, now in `@kuraa/quickopen/contract`).
- **Its head**: the document's icon and title (clicked: choose another), **⇄** to swap it with the document open,
  and **×** to put the pane away.
- **Shown again** with the document it last showed, in this page; with none, the chooser, the cursor in it.
- **Followed**: renamed or moved, the pane shows it where it went; deleted, the pane is empty, and says so.

Its host half only names it, as One text's does.

### Naming

Not **split**: **Split at cursor** (0147) already splits a document in two, and the two would be confused. *Beside*
says where the second document is, and *Side by side* what the component does. No name of another product's is
used.

## Why this way

- **A place in the core, the pane a component's** (0087, 0146): the core arranges the page and owns the editor; what
  is shown beside is a component's, and a third party can put something else there.
- **The core's editor, not a copy** (as 0148): the document beside is the same editor as the open one, and stays so.
- **The open document stays the one the menus and panels are about.** The ⋯ menu, the Details, the word count are
  the main area's document's; the pane beside is a reference that is also written in. **⇄** makes it the open one.
- **Not kept across reloads**: a pane beside is a way of working now, as a panel's being open is.

## Not yet

- Clicks in the file tree going to whichever pane has the focus, and a pane locked so they never do.
- Two panes one over the other, and more than two; floating reference windows.
- The ⋯ menu, the word count and the panels for the document beside (⇄ makes it the open one for them).
- **⌥↩ in Go to file** to open a file beside (an extension point of Quick open's for other ways to open).
- A folder's view (a corkboard, an outline) in the pane beside, and research files (PDFs, web pages, images).
- The pane beside remembered across reloads.
