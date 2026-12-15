---
status: done
area: research
---
# 0693 · Books and Office documents read aloud

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0792](0792-a-shown-files-right-click-menu.md).
<!-- /made -->

**Status: built.** Step 1: EPUBs' places, so read aloud, highlights, comments, coding and quoting on books. Step 2:
text documents of Word and OpenDocument read aloud, the words marked on the page; spreadsheets and presentations not. Adds to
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

**What LibreOffice was found to do** (a probe against its build, 26.8.3.1, before anything was built):

- **Select All**, then the selection as plain text, gives the document's body, a paragraph a line; headers, footers
  and frames are not in it.
- **The cursor moved by a count of characters** (`.uno:GoRight` with `Count`, and `Select`), a paragraph's end one of
  them, selects a stretch of that text by its offsets, from the start: its rectangles come in the view's
  `TEXT_SELECTION`, in twips, exactly where the tiles draw it, a stretch across a paragraph's end too. About 20 ms each.
- **A click** in the view puts its cursor there, and the text from the document's start to it
  (`.uno:StartOfDocumentSel`) is its offset: about 20 ms. A click in a view made after the first went to the
  document's end, wherever it was, until the view was readied for rendering as the first one is
  (`initializeForRendering`): the engine now readies every view it makes, which mends the same for a second person, or
  a second tab, on one document.
- Nothing the reading view does reaches the person's view: their cursor and selection stay where they were.
- LibreOffice does each of these after the call asking for it returns: what it did is known by its callback, waited
  for.
- **Searching** (`.uno:ExecuteSearch`) gives a passage's rectangles too, but goes round past the document's end without
  saying so, and in a presentation found its words on the first slide alone; and **Select All on a slide** gives no
  text. So counts, not searching; and text documents only.

**As built**: the host's office service gives each viewer of a text document, when first asked, a view of reading's own
(`reading.ts`), one request at a time, let go with the viewer:

- `read-text`: the document's text;
- `read-stretches`: where stretches of it are (each one's rectangles, and the text LibreOffice selected for it);
- `read-offset`: where in the text a point of the page is.

Spreadsheets and presentations are refused (409): they are not read.

**The page's places** (`officePlaces.ts`), offered once the text is had:

- **`live`**: the document is edited as it is shown, so its text is asked for again as it is read (`speech()`), where
  a stretch is is asked for again after each edit (or each time LibreOffice paints again), and a mark's rectangles too.
  What keeps a passage (an annotation: a highlight, a comment, a code) does not open on places that are live, since its
  text moves under what it would keep; Word has its own comments. Read aloud reads it as it is.
- **The passage selected** is the person's LibreOffice selection, once it settles: its start (the top line's leftmost
  rectangle) a click in the reading view, its end that plus the length of the text selected.
- **Marks** are drawn over the pages where LibreOffice says their stretch is, under the selection and the cursor; a
  stretch LibreOffice selected with other text than the text says (a field or a table, where a count of cursor steps is
  not a count of characters) is not marked, rather than marked in the wrong place.
- **An ⌥-click** is said as a place in the text only while something is marked (the document read aloud), and is not
  passed to LibreOffice: as in the editor (0692), a document written in keeps a plain click for its cursor, so the
  person can write while it reads, and ⌥-click moves the reading. An ordinary click asks the host nothing more.
- **A place brought into view** scrolls the pages to its line.
- What is said is the text whole: LibreOffice's text has no running heads, page numbers or notes in it.

**The format contract's 4.8**: `FilePlaces.live`.

**Tests**: in the browser, where LibreOffice is on the computer (as the other Office specs): a Word document read aloud
from a passage selected with the keys, the sentence and the word marked over its page, an ⌥-click on its third paragraph
moving the reading there, the marks gone once it stops (`read-aloud.spec.ts`). The reading view's requests, and that
nothing of them reaches the person's view, were tried against LibreOffice itself in the probe.

**Not yet**: presentations (LibreOffice's search and Select All give too little of a slide's text; each slide's text
boxes would have to be read another way); a stretch whose count of cursor steps is not its count of characters
(fields, tables, footnote marks) is left unmarked rather than found another way; Kuraa's own view of an Office
document in the page (0219's later engine) would answer the same requests.
