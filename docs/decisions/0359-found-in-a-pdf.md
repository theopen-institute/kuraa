---
status: done
area: formats
---
# 0359 · Found in a PDF

> Follows [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md), whose viewer it builds on, and [0313](0313-find-and-replace-a-feature.md)
> (find and replace in a document, a feature), whose bar it looks like. In every place a PDF is shown: a PDF of the
> workspace (0198), a library item's file (0185), a document of a device's (0181).

**Status: built.** The owner: *"keep moving forward, including the shift to pdf.js viewer"*; find in a PDF was what
0357 left next.

## Why

A PDF could be searched for from Search (0213), which opens it at a match, but not within: ⌘F in a PDF had no find
of its own, at most the browser's, which finds only in the text of the pages drawn (since 0357, the last ten or so). pdf.js's viewer comes with a find controller (Firefox's find in a PDF), which reads every page's text,
however far from the view, highlights each match in it, and brings the next into view.

## What is built

- **Find in the PDF view's bar**, and **⌘F with the focus in the PDF** (a click on its pages puts it there, as Tab
  does). ⌘F there is the PDF's, not the find of a document open beside it, nor the browser's. What is selected in the
  PDF, a line or less, is what is looked for.
- **A row under the bar** as find's in a document is: what to look for, how many matches and which (*2 of 7*;
  *None*), match case, the previous and next (⇧↩ and ↩, or ⇧⌘G and ⌘G), and close (Esc), the focus going back to
  the pages. Its buttons leave the focus in the field, so ↩ goes on finding.
- **Matches are pdf.js's**: in the PDF's text, case aside unless asked, diacritics aside (*resume* finds *résumé*),
  across a line's end; each highlighted in find's colours in a document (yellow, the one gone to darker), the page of
  the next brought into view and drawn.
- **Places are counted as before while matches are highlighted.** pdf.js puts each match of a piece of text in a span
  of its own inside the piece; a place in the piece (a selection's ends, a click, a mark's ends) is now read from
  the piece's start, whatever part of it it falls in. A passage selected across a match is highlighted, quoted and
  commented on where it is.

## What it does not do

- **No replace**: a PDF is shown, not edited (0198).
- **Whole words, and diacritics matched**, which pdf.js offers, are not in the bar: a document's find has neither.
- **⌘F with the focus outside the PDF** (on the file list, say) still goes to the open document's find, if a
  document is open, as 0313 has it; else on to the browser, as before. A PDF is not an editor the find feature knows of; telling which
  shown file ⌘F means, with a PDF beside a document, is left until it is missed.
