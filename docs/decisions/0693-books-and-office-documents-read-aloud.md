# 0693 · Books and Office documents read aloud

**Status: step 1 built** (EPUBs: their places, so read aloud, highlights, comments, coding and quoting on books);
step 2 (Office documents read aloud, the words marked on the page) being built. Adds to
[0254](0254-read-aloud-and-voices.md) (read aloud, which read the editor's documents and PDFs),
[0460](0460-epubs-a-format-shown-as-it-is.md) (EPUBs) and [0219](0219-office-documents.md) (Office documents).

The owner: *"can we make text to speech work with pdf, epub, and office documents?"*

PDFs were read aloud already (0254, step 3). An EPUB's view and an Office document's said nothing of their text to
anything else, so nothing could read them, and nothing could mark them. Asked how far each should go, the owner chose:

- for EPUBs, **all of it**: once a book's view says where things are in its text (its places, `FilePlaces`, 0202),
  everything that works on a PDF's places works on a book too (highlights, comments, coding, quoting, read aloud), and
  it should;
- for Office documents, **the words marked on the page**, as on a PDF, rather than the text read with the sentence
  shown in the player, or Office left for later.

## Step 1: a book's places

**A book's text** is its chapters' text, one after another, in the order the book is read (its spine), each read once
as the book opens, from the chapter parsed on its own (foliate-js's `createDocument`), before the places are offered
(`places.ts`). A chapter's text is what a reader sees of its body:

- white space run together as a browser draws it;
- each block, line break and table cell ending a line;
- nothing of its scripts, styles, maths, pictures or what is hidden (`hidden`, `display: none`).

**Places are offsets in that text**, as a PDF's are in its pages' text. foliate-js draws one chapter at a time, in a
frame of the page's own origin. Each chapter it draws is walked again, as drawn, so that an offset and a point of the
drawn chapter meet: a selection's ends are offsets, an offset is a `Range` there. Where a chapter is drawn with other
text than it was read with (it should never be: the same file, parsed), nothing is marked in it, and its selection is
not said, rather than said in the wrong place.

**What it offers** (`bookPlaces.ts`), as the PDF view does:

- **The passage selected**, said once it is made (the pointer let go, a key), with where it is on the screen (the
  chapter's frame's place added), so the bar above it (Highlight, Comment, Code, Quote, Read Aloud) is drawn there.
- **Marks over the text**, drawn by foliate-js's own overlay (an SVG over the chapter, laid out with its columns): a
  highlight in its colour, a comment's passage underlined too, a coded passage lighter and underlined, as a PDF's. A
  mark clicked is foliate-js's overlay's hit, said with where it is. Marks are drawn again over each chapter as it is
  drawn.
- **A click on the text** that selected nothing: its offset (read aloud moves there).
- **A place brought into view**: its chapter drawn, and the page turned (or the column scrolled) to it.
- **The fragment**: the chapter, by its EPUB CFI (a W3C FragmentSelector conforming to EPUB CFI), what an annotation
  names of where it is besides its quote and its place in the text. A CFI to the word would need the chapter at hand,
  and `fragment` is asked without it.
- **What is read aloud**: the book's text less what a listener would not want said: notes, endnotes and the marks that
  call them (`epub:type` or `role` `noteref`, `footnote`, …), page-break numbers, `<sup>`, tables, figure captions,
  ruby's readings, and the chapters the book keeps apart from its reading order (`linear="no"`). Each stretch said is
  where it is in the text, so the word said is marked where it is.

A book laid out page by page by its maker (fixed layout) offers no places: its pages are as often pictures as text.

The view says the marks it has drawn on itself (`data-marked`, `layer:id`): foliate-js draws in closed shadow roots,
which tests cannot look into.

**Tests**: the text as drawn, white space and blocks; every character found in the chapter and found again from there;
what is not read aloud; a book's chapters, where each starts, and the chapter of a place (`format-epub`'s
`places.test.ts`). In the browser: a book read aloud from a passage selected, the word and the sentence marked, a click
moving the reading, its note never said (`read-aloud.spec.ts`); a passage of a book highlighted, kept by its chapter's
CFI, its quote and its place, drawn again once the book is opened anew (`epub-annotations.spec.ts`).

## Step 2: an Office document read aloud

LibreOffice draws an Office document in the host, as pictures (tiles): the page has none of its text, nor where any
word of it is. So the text and where its words are both come from LibreOffice, by a view of the document of reading's
own (LibreOfficeKit's views each have their own cursor and selection), which nobody sees.

*To be said as built.*
