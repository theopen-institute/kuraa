---
status: done
area: research
changes: [0181, 0191]
---
# 0252 · A reMarkable's pages written from Kuraa: ink, highlights and a notebook's text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0277](0277-rmapi-js-15-on-its-rust-core.md), [0390](0390-folders-and-trash-on-a-tablet.md), [0392](0392-typing-on-a-notebooks-page.md) and [0519](0519-a-notebooks-document-read-by-a-markdown-reader.md).
<!-- /made -->

> Revises [0181](0181-devices.md) (its *A notebook's typed text and a document, both ways: not now*, and *Kuraa only
> adds to its own folder*) and [0191](0191-outside-data-viewed-copied-or-linked.md) (*a reMarkable notebook: from the
> tablet only*). Uses [0233](0233-the-devices-view-is-for-browsing.md)'s view of a device's library as the place to
> edit. Leaves [0251](0251-a-tablets-marks-written-to-zotero.md)'s one-way link as it is, and gives its *other
> direction, later* the writer it would need.
>
> Revised by [0392](0392-typing-on-a-notebooks-page.md): a notebook's typed text is typed on in the Devices view too
> (a text tool), not only through its link; and two faults of step 5's edit of the text fixed.

**Status: decided; steps 2 to 5 built and tried on the tablet (the owner, 2026-12-03: "it all works").** The spike was run against the owner's tablet (`spikes/remarkable/write.ts`; see
*The spike, as run*); the owner, shown what is decided below (writing switched on device by device, anywhere on the
device but only the pages edited; ink edited in the Devices view; a linked notebook's typed text both ways, its
handwriting read only there; highlights on PDFs alone): *"they stand, start step 2"*.

The owner, asked what would make a reMarkable's documents editable from Kuraa:

> "It should be possible to delete lines and draw new ones, too, as well as highlights."

And, shown the size of it (the reMarkable component and the Devices view mostly, the run contract's device section,
the host's routes, the shared PDF view, and for typed text the linked-document path): *"okay, let's do this."*

## Why now: the reason 0181 gave is gone

0181 left a notebook both ways for later: *the notebook format changes with the tablet's software, and a notebook
written wrongly is a person's notes lost.* Two things changed:

- **rmapi-js writes pages.** 14.4.3, the version already pinned, reads a page's file (`.rm` version 6, the CRDT scene)
  and writes it back byte for byte (`serializeRm`), and puts pages into a document (`putRmPage`, `putRmPages`), each
  write refused if the cloud changed since it was read (`GenerationError`), as before. So no writer of our own for the
  format: only the edits, a small layer on the library's blocks.
- **The page is a CRDT, and the tablet merges.** Every stroke, highlight and character has an id (author, counter) and
  sits after a neighbour. An edit made elsewhere is merged on the tablet with its own, so Kuraa never rewrites a page:
  it adds items as an author of its own, and deletes as the tablet deletes. The spike tried each, and the case that
  matters most, the tablet editing offline while Kuraa edits too.

## What is decided

### What can be edited from Kuraa

| | In a notebook | In a PDF (sent from a workspace, or anyone's) | In an EPUB |
| --- | --- | --- | --- |
| Draw a stroke | yes | yes | no |
| Delete a stroke (the tablet's or Kuraa's) | yes | yes | no |
| Add a highlight on the document's text | no: a notebook's text is edited, not highlighted | yes | no: the tablet lays the text out, Kuraa cannot know where it falls |
| Delete a highlight | — | yes | no |
| Typed text | yes, through a linked document (below) | — | — |

Strokes are drawn with the tablet's own pens, colours and widths, so what is drawn in Kuraa looks there as it would
have been drawn there. A stroke is deleted whole at first; erasing part of one (the tablet's eraser deletes the stroke
and adds what is left as new strokes, as the spike saw) comes later. Adding pages from Kuraa comes later too.

### Where: the device's own view, the page drawn as it is

Ink and highlights are edited where the Devices view opens a document of the device (0233), which becomes an editor:
the page drawn as the tablet draws it (the PDF page, or the notebook's template; every stroke and highlight where it
is, its typed text where it is), with a pen, an eraser and a highlighter. Each edit is written to the tablet's cloud
as it is made: the device is the source (0191's *viewed*, written back where the person has said it may be).

Not in the workspace's linked document: its drawings are images made from the notebook, and making them editable
too would be a second merge, of pictures, for nothing the device's view does not give. A linked notebook's document
follows what is edited in the view as it follows the tablet now.

Today's view lays a notebook's handwriting out after its text, a drawing at a time, and shows a PDF without its marks
(0181's *not now*). Drawing the page as the tablet does is so the first thing built.

### A notebook's typed text: both ways, through its link

A linked notebook's document (0191) is no longer read only: its text is written back to the notebook, as a linked
Zotero note's is (0177).

- **What a notebook holds**: paragraphs in the tablet's styles (plain, heading, bold, bullet, a bullet within one,
  checkbox, ticked, numbered), as 0181 reads them. A document holding more (a table, a citation, inline formats, a
  link) sends what a notebook holds and says what it left out, as a Zotero note does.
- **Merged, never replaced.** What was last in step (the page as last read) is kept beside the pairing on the
  linker's computer (0191). A change is the difference between it and the document now, written as characters
  inserted after their neighbours and characters deleted, so every character the tablet wrote keeps its id, and the
  handwriting anchored to it (0181: a group's anchor is a character) stays where it was. Changes made on the tablet
  meanwhile are merged in first.
- **The handwriting in the document stays read only.** It is the tablet's, edited in the view.
- Kept in step by the person who linked it alone, as every link (0191).

### Writing to the tablet is switched on, device by device

Off until switched on: Settings › Components › Devices, for each device, *Edit its pages from Kuraa*, kept with the
pairing on this computer (as 0191's *Edit its notes from the Library* for a Zotero library). While it is off, the
view shows and the linked document reads as now. The pairing's promise, which says Kuraa *only adds documents to a
folder named Kuraa, and changes nothing else*, says instead that it changes nothing else **unless you switch on editing
pages from Kuraa, and then only the pages you edit there**, wherever they are on the device. Typing in a linked
notebook's document is that link's own choice (0191), and needs the switch too, as it writes to the device.

### How a page is written (from the spike)

- **Kuraa writes as an author of its own.** The page names its authors (an author id, a small number, to a UUID), and
  so does the document (`.content`'s `cPages.uuids`). Kuraa's UUID is one for all Kuraa, added to both where missing,
  with the next free author number on that page.
- **Ids above every id on the page: a Lamport clock.** A new item's counter is above every counter on the page, of any
  author. Counted from Kuraa's own alone, the tablet **dropped** every stroke and highlight whose counter was below its
  left neighbour's, silently, with no error and no conflict copy (typed text it kept). The tablet does the same:
  after Kuraa's 2:140 its next was above it.
- **A deletion as the tablet makes one**: the item kept in its place, with no value and a deleted length of one. The
  tablet rewrites it as its own tombstone when it next saves the page.
- **A highlight**: the words, its colour, and its rectangles, one per line, in the page's units (229 dots to the inch
  on a Paper Pro, from the page's top centre, as 0181 found), worked out from pdf.js's text and positions: within a few
  units of the tablet's own for the same words. Its offset in the page's text is **left out**: the tablet does not
  check it (one sent with an estimate a few characters out, one exact, one with none, all three kept), and its count of
  a PDF's text is its own (line ends as two characters, and more the spike did not pin down).
- **A page the tablet has no file for** (a PDF page never marked) gets one: the skeleton the tablet writes (its
  authors, page and scene information, the root and *Layer 1*), with Kuraa's items in it.
- **Before every write**, the page as it was is kept on this computer (the app's cache, a few versions per page), so a
  write the tablet turns out to take badly can be undone. The cloud keeps no history Kuraa can reach.
- **A write refused** because the cloud changed since the page was read: read it again, apply the same edits to it
  (they are additions and deletions by id, so they apply to a newer page as they did), write again.
- **A document in the older layout** (*added on 2026-12-03, after the owner's first Zotero PDF came back with no
  marks*). A PDF Kuraa sends (rmapi-js's upload) has a `.content` in the older layout, `formatVersion` 1: its page ids
  in order (`pages`) and the PDF page each shows (`redirectionPageMap`, −1 for a page added on the tablet), no
  `cPages`. The owner's tablet kept that layout after marking the PDF, with its own authors named in each page alone.
  Kuraa reads a document's pages from either layout, and writes to one in the older layout as the tablet does there:
  Kuraa named in each page it writes, by its number in any page that names it, else one above every page's; the
  `.content` left as it is.

### The contract: two abilities a device may have

Run contract 2.1 adds, to a device, optional members (a component without them is as before):

- **`pages.read(id)`**: a document's pages as they are drawn: each page's size, its background (the PDF's page, or a
  template's name), and its marks, each with its id: strokes (pen, colour, width, points in the page's units, the
  group they are in and where that group is anchored), highlights (text, colour, rectangles), and a notebook page's
  typed text in its styles. With the version it was read at.
- **`pages.edit(id, version, edits)`**: strokes added (pen, colour, width, points, on which page, near which text where
  the page has typed text) and marks deleted by id, highlights added (words, colour, rectangles); and for a notebook's
  text, characters inserted after a character and deleted. Answers with the new version, or *changed* (nothing
  written: read again, and send again).

They are the published interface for any device's component, as all of 0181's are; the reMarkable's is the first.

## The spike, as run

Against the owner's Paper Pro (2026-12-02), on two copies the spike put in `Kuraa/Spike`: their Notebook 3 and the
field note with their marks (0181's recorded files), so no notes of theirs were touched.

1. **First round**, Kuraa's ids counted from 1. Kept: the typed paragraph (*Added from Kuraa.*), the three deletions
   (a stroke of a handwritten word, a flick of a margin note, a highlight), an oval on the PDF's first page, and on its
   second page (no page file before) a highlight and a line. Dropped by the tablet: two strokes in the notebook (one in
   *Layer 1*, one in a group anchored to the text) and the highlight on the PDF's first page: each numbered below the
   item it followed. The owner then typed into the middle of Kuraa's paragraph on the tablet; the tablet's characters
   went in after Kuraa's by id, numbered above everything on the page.
2. **Second round**, ids above every counter on the page: both strokes kept, and three highlights on the PDF's first
   page (offset estimated, exact, left out), all kept. The owner erased Kuraa's box on the tablet: it deleted the stroke
   and added the part left as a stroke of its own.
3. **Third round**, the tablet offline: the owner wrote a word and typed one; Kuraa meanwhile added a line of text and a
   stroke. Back online, the tablet merged them (the page says *merges 2*), no conflict copy: both texts whole, one after
   the other, the strokes all there.

The owner's word for what they saw in Kuraa, and why: the box *"displays right under the text on Kuraa but near the
bottom of the page on reMarkable"*, and no highlights in Kuraa: today's view, as above.

## The build order

1. *Done.* The spike.
2. *Built.* **The page drawn as it is**, in the Devices view: `pages.read`, the component's reading of a page whole (its
   groups placed by their anchors, its highlights, its template), the view drawing it over the PDF (the shared PDF view
   given a layer above each page) or the template. Nothing written yet. Tests on the recorded pages. As built:
   - **The component** (`pages.ts`): each page's strokes (pen, colour, width, points), highlights (words, a rectangle
     a line), and typed text (its block, its paragraphs in their styles, read by the same `typedText` bringing a
     notebook in reads); a group anchored to the text says which character by its paragraph and offset, so the view,
     which lays the text out, hangs it there. An eraser's strokes are not drawn; a page with no file is blank. A
     highlight's colour is its colour code's: the Paper Pro writes its packed colour as opaque black whatever the
     colour (the owner's yellow and green highlights all `ff000000`), so a packed colour is taken only where it is not
     black. Step 4 writes a highlight's code, and its packed colour as the tablet does.
   - **The contract**: run contract 2.1, `DeviceConnection.pages.read` and its `DrawnDocument`. The Devices feature's
     `GET pages`; the client's `devices.pages`, null where the device cannot say (its document shown as before).
   - **The view** (`PageInk.vue`): a page drawn in its own units, scaled to the width it has: a notebook's page on its
     template (dots, lines or squares, small, medium or large, roughly), or a layer over a PDF's page (`PdfView`'s new
     `overlay`: something of the caller's over each page as it is drawn, under its text, so the text is still
     selected). The typed text is laid out here, so a group's height is the top of its character's line as laid out
     here; the tablet's line heights are not known exactly (rmc's, an established reader of the format, are used), to
     be set by eye against the tablet.
   - **The owner, against their tablet**: *"The lines I wrote are a bit higher in kuraa than in the notebook, but
     roughly similar."* Then measured, on reMarkable's own export of the test notebook (a PDF, read by
     `spikes/remarkable/frame.ts`): the page is 1404 by 1872 units from its top centre, as read (a stroke on the page
     itself lands where its file says); plain text 32 units tall, a heading 64; baselines 69.6 apart (70.5 after a
     heading's), a heading's first 63.4 below the text block's top; a list item's words 48 in; and **a group hangs from
     its character's baseline** (the text's end: the last line's), to within two units for every group measured. The view
     had hung groups from the top of the line, so higher. Since then the view lays the typed text out itself
     (`typedLayout.ts`, its numbers tested against the export's) and draws it as SVG text at those baselines; the
     template's small dots are 42.5 units apart from the page's top left, as the export draws them. Not measured, and
     guessed: a first line that is not a heading, bold, a bullet's and a checkbox's indent, where the tablet wraps.
   - **Not yet**: a PDF's pages added on the tablet (said, not shown); a page's template as the tablet draws it (its
     own images); each point's own width (a stroke is as wide as its points on average, as 0181's drawings are).
3. *Built; tried on the tablet.* **Draw and delete** strokes, in notebooks and PDFs: `pages.edit` for strokes,
   the setting, the promise's new words, the pen, eraser and their sizes, undo of the last edit, the page kept before
   each write. Tests against the stand-in for the cloud, the edits read back by the component's own reading; then tried
   on the tablet. As built:
   - **The switch** (Settings › Components › Devices, under the pairing: *Edit its pages from Kuraa*, with what it
     means): kept with the pairing on this computer (`writes`), kept when the device is paired again, never carried to
     another computer with it. While it is off the core gives the Devices feature the device without `pages.edit`, so
     nothing of the feature can write; `GET /api/devices` says `writes` (null where the device cannot), `POST
     /api/devices/writes` sets it. The reMarkable's promise at pairing says the new words.
   - **The contract**: `DevicePages.edit(id, edits)` and `PageEdit` (a stroke drawn, a mark deleted), still 2.1 (not yet
     released). Edits apply to the document as it is when written, so a mark deleted meanwhile is let be.
   - **The component** (`edit.ts`, `KuraaFolder.edit`): as the spike found: Kuraa's one UUID as an author, named in the
     page and in `.content` by the number the document gives it; ids above every id on the page; a stroke at the end of
     the page's first layer, each point as wide as the pen (the owner, trying three widths written as the stroke's scale: *"the remarkable doesn't show line thickness differences"*; the tablet draws a stroke as wide as its points); a deletion as the tablet makes
     one; a page with no file given the skeleton of another page of the document (else one made). Each page written is
     kept first, as its bytes were (`before/<document>/<page>.<time>.rm`, the last five), and a write refused for a stale
     generation is made again from the document read anew (as many times as a read is tried).
   - **The feature**: `POST edit` (edits bounded: 500 at once, 20,000 points a stroke), refused in words while writing is
     off; `GET pages` says `editable`.
   - **The view**: *Read*, *Pen*, *Eraser* above the pages (`InkBar.vue`), the pen's kind (ballpoint, fineliner,
     marker), colour (black, grey, blue, red) and width (thin, medium, thick: 2, 4, 8 units); a stroke drawn is shown at
     once and written a moment later (`inkEdits.ts`), those drawn quickly written together, one write at a time; the
     eraser deletes each stroke it touches (the tablet's and Kuraa's, on the page or hung from the text); Undo (and ⌘Z)
     takes back the last (a stroke erased is drawn again where it was, on the page itself). A write that fails is said,
     and the pages read again. Over a PDF, the layer is above the page's text only while a pen or the eraser is held
     (`PdfView`'s `overlayActive`). Where writing is off, the view says where to switch it on.
4. *Built; tried on the tablet.* **Highlights** on PDFs: made from a selection of the PDF's text, deleted. As
   built: `PageEdit`'s `highlight` (its words, colour, a rectangle a line, in the page's units); written as the spike's
   second round found the tablet keeps them (a glyph item in the page's first layer, its colour code, no offset in the
   page's text, no packed colour); *Highlighter* beside *Pen* on a PDF, in yellow, green or pink: the words selected on
   a page, as the PDF's text layer has them, made one highlight there, a rectangle a line (the selection's boxes on one
   line joined); the eraser deletes a highlight it touches; Undo takes either back.
5. *Built; tried on the tablet.* **A linked notebook's typed text, both ways**: the merge, the document no longer
   read only, what a notebook cannot hold said. As built:
   - **The contract**: a page's typed text read with its characters and each one's id (`DrawnPage.text.chars`, `ids`);
     `PageTextEdit`: words inserted after a character (by id), characters deleted (by id), paragraphs' styles set (a
     paragraph named by the newline before it; a newline the edit inserts as `new:<insert>:<character>`).
   - **The component** (`editedText`): as the tablet writes typed text: an insert a run of its own, its left the
     character it follows and its right the one after it then; a deletion its run split around it, the character kept
     with no text and a deleted length of one (as the spike saw the tablet do when the owner typed into Kuraa's words);
     a style a value of its own, stamped later than any; every id above every id on the page.
   - **The feature** (`notebookText.ts`, `notebooks.ts`): the document's committed body read back as the notebook's
     paragraphs (as bringing it in writes them; its drawings skipped; a page a part between rules), matched with the text
     last in step by the merge's own matching (`hunksBy`, paragraphs by style and words, then a changed one's characters),
     so every character not changed keeps its id and the handwriting hung from it stays; empty paragraphs, which the
     document does not show, let be; a paragraph added put after the one before it, its newline first, so the paragraphs
     around keep their styles. What is kept of a link now has the body last in step and the notebook's text then, each
     character with its id. A round: changed here → sent (where writing is on, and the document holds only what a
     notebook can: else the banner says what, and nothing goes or comes until it is taken out, so nothing of it is lost;
     pages added or taken away here are not sent either); then, changed there or just written, the body made again from
     the notebook, both sides' changes in it, but not while something typed here is not yet committed. A commit of a
     linked notebook's document starts a round a moment after (as a Zotero note's, 0236). The link is both ways, so the
     document typed in, where it is kept here and the person lets Kuraa write the device's pages; else read only, as before.
6. Later, if wanted: erasing part of a stroke; adding pages; strokes on a page with typed text anchored to the
   character they were drawn near, as the tablet anchors its own (until then they are placed on the page, as the
   spike's box was).

## Not decided

- **Selection, moving and resizing** of strokes from Kuraa (the tablet's own selection tool): not asked for.
- **Which pens.** The tablet's are many (ballpoint, fineliner, marker, pencil, calligraphy, highlighter, each with
  widths and colours): step 3 offers the few most used, and draws all of them.
  *Settled by its step 3: the most used pens offered, all drawn.*
- **Phones** ([0221](0221-a-host-on-phones.md)): drawing with a finger or a stylus on a phone's host is
  the same view; whether it is useful there is for when it is tried.
