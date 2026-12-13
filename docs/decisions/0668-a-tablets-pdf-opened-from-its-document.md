---
status: done
area: research
---
# 0668 · A tablet's PDF opened from its document

**Status: asked for by the owner (2026-12-12), from a tester's report; built.** It adds to
[0465](0465-a-tablets-folder-linked-whole.md)'s PDFs and EPUBs of a linked folder.

A tester opened a PDF of a reMarkable folder linked into the workspace and found only its small document: *"A PDF on
your reMarkable, kept there rather than here: open it from Devices."* The report: *"I should be able to at least view
the pdf."*

That it is kept on the tablet is as 0465 decided, and stays: a tablet's books and papers run to gigabytes, which git
would carry to every computer and phone, and things from outside are viewed where they are kept. The friction was the
way to it: the document said where to go and left the going to the person, through Devices, to the same folder on the
tablet, to the same PDF.

## Decided

- **The banner above the document opens it.** A PDF's or an EPUB's document of a linked folder has **Open the PDF**
  (**Open the EPUB**) in its banner, as a note of Zotero's has its item (`OutsideLinkView.shownAt`). It opens the
  document's page of Devices in the same pane (in another with ⌘ or ⇧, as a link does), read from the tablet's cloud
  and never copied, with what Devices shows on it: its pages, the ink on them, highlighting where the tablet may be
  changed. Where the tablet cannot be reached, the page says why, with Try again,
  as it does from Devices. Before Kuraa has read what the document is, after it starts, the link is **Open it**.
- **The document's words say so.** A new one says *A PDF on your reMarkable, kept there rather than copied here: Open
  the PDF, in the bar above, shows it from there.* Those made before keep their words: the banner is what opens it.

## Not chosen

- **Opening the PDF in place of its document, with nothing pressed.** The shell picks what draws a document by its
  type, not by its header, and the line under a title, which a component may draw on, is drawn wherever the document
  is shown; leading away from there each time would also make the document itself hard to reach again. One press, where the document is, is
  plain and leaves the document reachable (its title, its place in the folder).
- **Copying the PDF into the workspace.** 0465's reasons stand, and a copy would fall out of step with the ink on the
  tablet.
