<!-- Made by `node dev/scripts/decisions.mjs --write` from the records' own sections: change those, not this. -->

# Not decided, and left for later

What the decision records leave open: questions not yet decided, and work put off, gathered from each record's
sections for them (*Not decided* and *Later*, or an older name: *Questions for the owner*, *Not yet*, *Not done*,
*What is left*…). An item leaves this list when its record marks it, at the item's end: *Settled by [NNNN](…)*,
*Done in [NNNN](…)*, *Decided against: why* or *Dropped: why*. A replaced record's items are not listed. See the
[index](README.md) for the records themselves.

364 not decided and 601 left for later, in 441 records.

- [Writing in the editor](#writing-in-the-editor): 41
- [Formats and files](#formats-and-files): 63
- [Reading and research](#reading-and-research): 113
- [The window](#the-window): 158
- [Rendering, export and publishing](#rendering-export-and-publishing): 14
- [Running code](#running-code): 8
- [Sync, history and backups](#sync-history-and-backups): 149
- [Identity, keys and permissions](#identity-keys-and-permissions): 197
- [Hosts, hubs and servers](#hosts-hubs-and-servers): 43
- [Components and the core](#components-and-the-core): 70
- [The desktop and phone apps](#the-desktop-and-phone-apps): 74
- [How Kuraa is made](#how-kuraa-is-made): 35

## Writing in the editor

### [0094](0094-word-counts-and-document-details.md) Word counts and document details

*Later* ([Not yet](0094-word-counts-and-document-details.md#not-yet)):

- The corkboard and the outliner (folders' documents as cards or rows, with their synopses, statuses and words, reordered as the tree is); collections and saved searches by status or keyword; Compile choosing by status…

### [0120](0120-composition-mode.md) Composition mode

*Later* ([Not yet](0120-composition-mode.md#not-yet)):

- Its own background and page width.
- The page alone for a past version or a source view.

### [0147](0147-documents-in-documents.md) Documents in documents

*Later* ([Not yet](0147-documents-in-documents.md#not-yet)):

- Comments following a split (0146's `subdocuments.split`, its step 3).
- A document's images in its own folder (`report.md.files/`) copied to the new document's when split: its text still points to the old document's.
- Renaming a folder's text's title renaming the folder too (Rename… on its row renames the folder alone; the title is typed in the page); Delete on its row; Enter on its row opening its text.
- Merging several chosen documents at once (the tree chooses one at a time), or with a folder after.
- A Scrivener project's documents with documents in them imported as folders with text (0116 makes their text the folder's first, untitled document).
- The top level's own text; a document set's (0142) folder text left out of its list.

### [0439](0439-text-colour-and-alignment-by-named-classes.md) Text colour, background and alignment: named classes on Pandoc's spans and divs

*Later* ([Not now](0439-text-colour-and-alignment-by-named-classes.md#not-now)):

- Any colour (a picker), names by purpose, sizes or fonts for a passage, Notion's block colours, a key for either menu.

### [0490](0490-peeks-over-the-page.md) Peeks over the page: a side peek and a centre peek

*Later* ([Not yet](0490-peeks-over-the-page.md#not-yet)):

- A peek's width dragged, as Notion's side peek can be.
- Peeks offered from other views (the corkboard, the outline, search) and by keys.

### [0495](0495-math-typeset-in-the-editor.md) Math typeset in the editor

*Later* ([Not done](0495-math-typeset-in-the-editor.md#not-done)):

- A formula in the line is changed in a dialog, not in place with its formula shown as it is typed.
- TeX that KaTeX does not read (some of `amsmath`'s environments, packages) is shown as TeX in the editor, though the render, through LaTeX, may typeset it.

### [0498](0498-callouts-theorems-proofs-and-epigraphs.md) Callouts, theorems, proofs and epigraphs

*Later* ([4. Not done](0498-callouts-theorems-proofs-and-epigraphs.md#4-not-done)):

- No collapsing callouts, no `appearance="minimal"`: the file keeps them for Quarto.
- No remark, solution or exercise-answer blocks, Quarto's other proof-like kinds; `::: {.remark}` and the like stay plain divs.
- A theorem named by a heading: shows the heading on its own line in the editor; the renders run it into the number as Quarto does.

### [0499](0499-references-contents-and-glossary-where-written.md) References, contents, lists and a glossary where they are written

*Later* ([4. Not done](0499-references-contents-and-glossary-where-written.md#4-not-done)):

- No index: of terms with pages: a glossary lists meanings, not where words are used.
- No glossary built from terms marked in the text: the glossary is written, and referred to.

### [0501](0501-numbered-figures-tables-and-equations.md) Numbered figures, tables and equations, and references to them

*Later* ([Not done](0501-numbered-figures-tables-and-equations.md#not-done)):

- Numbers per chapter in a book (Figure 2.3): a book is numbered through, as one document.
- R Markdown rendered by R (`engine-r`) numbers as rmarkdown does (bookdown's `\@ref(fig:x)`), not by this.
- Quarto's prefixes for other kinds (`lst-` listings, `sol-`, `rem-`), and its options (`crossref:` titles, `fig-prefix`).

### [0510](0510-a-blocks-kind-cued.md) A block's kind cued

*Not decided* ([Not decided](0510-a-blocks-kind-cued.md#not-decided)):

- Choices as the fence is typed: after ```` ``` ````, the kinds this document knows offered, each filling in its fence.

### [0537](0537-an-edit-undone-alone.md) An edit undone alone

*Later* ([Not done](0537-an-edit-undone-alone.md#not-done)):

- The editor for text that is no document (`textEditor.ts`, ProseMirror's own history) takes no notice of `UNDO_STEP`.

### [0652](0652-a-space-typed-at-a-lines-end-is-seen.md) A space typed at a line's end is seen

*Not decided* ([Not decided](0652-a-space-typed-at-a-lines-end-is-seen.md#not-decided)):

- A line may show a space at its start while the cursor is just after it: the one place 0274's column holds one, and the cursor beside it.

### [0653](0653-typed-in-as-it-opens.md) Typed in as it opens

*Later* ([Not done](0653-typed-in-as-it-opens.md#not-done)):

- One WebSocket for all of a page's rooms (Hocuspocus multiplexes): it would cut the wait for the live editor by the new connection's round trips (two or three over TLS).
- A document opened again under the person (its room replaced, 0307) has no preview: the keys typed meanwhile are still held and typed in as it opens.
- The test host lets go of a room one second after it is asked for if no one has joined (`dropMs` 1000, for the tests' speed): through a delay of 300 ms each way it never opens, asked again forever.

### [0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md) A causal diagram drawn as other drawing apps draw

*Not decided* ([Not decided](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md#not-decided)):

- Code and drawing side by side (Both, in the proposal): the block's header switches between them (0475 §3); showing both at once is the core's to do, for every renderer that edits.

*Later* ([Later](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md#later)):

- An arrow's bend dragged: a bend the text gives (`a -> b [pos="…"]`) is drawn, but cannot yet be changed in the drawing.
- Several variables selected at once (a box dragged round them, Shift-click), to move or mark together.

### [0791](0791-the-texts-right-click-menu.md) The text's right-click menu, and no bar beside a selection

*Not decided* ([Not decided](0791-the-texts-right-click-menu.md#not-decided)):

- Whether the text's menu should offer formatting (a Format submenu) for whoever hides the formatting bar: the system's pop-up menus have no submenus yet.

### [0882](0882-a-picture-not-here-yet-shown-on-its-way.md) A picture not here yet, shown on its way

*Not decided* ([Not decided](0882-a-picture-not-here-yet-shown-on-its-way.md#not-decided)):

- Whether other kinds of file a document shows (a linked PDF, a data file a block reads) should be told the same way.

*Later* ([Later](0882-a-picture-not-here-yet-shown-on-its-way.md#later)):

- A document opened on a device after the picture's session ended, before its file comes, says Image not found until it arrives: the host could say which files a commit names that are not yet here, so the frame shows…

### [0904](0904-a-testers-fifth-round-the-editor-group.md) A tester's fifth round: the editor group

*Not decided* ([Not decided](0904-a-testers-fifth-round-the-editor-group.md#not-decided)):

- Whether a rename in a folder kept by name should arrange the folder (above).

### [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md) The cursor at the end on opening; folders a drag opened, shut again

*Not decided* ([Not decided](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md#not-decided)):

- Folders' open state for each device: The owner chose to keep it for each device, on being told that it already was.

### [0987](0987-codes-on-a-phone-as-comments-are.md) Codes on a phone as comments are, and a selection that leaves the margin alone

*Not decided* ([Not decided](0987-codes-on-a-phone-as-comments-are.md#not-decided)):

- The same on a wide touch screen (an iPad): tags have their names there, but a passage is still shown only while pointed at.
- Codes and comments together in one card at a passage that has both.

### [1016](1016-the-ways-of-opening-one-list.md) The ways of opening a document as one list, a window of its own among them; one peek on a phone; a set's new document opened as Return is pressed

*Later* ([Later](1016-the-ways-of-opening-one-list.md#later)):

- Tried in the desktop app by hand: two windows writing in one document, ⌘W, signing out with one open.
- Such windows opened again at the next start.

### [1019](1019-documents-open-as-formatted-text-or-source.md) Documents open as formatted text, or as source

*Later* ([Later](1019-documents-open-as-formatted-text-or-source.md#later)):

- The cursor kept at the same words when a document is switched between its text and its source.

## Formats and files

### [0106](0106-a-books-own-settings-and-epub.md) A book's own settings, and EPUB

*Later* ([Not yet](0106-a-books-own-settings-and-epub.md#not-yet)):

- Front matter other than the title page, such as a dedication or an epigraph kept apart from the chapters.
- A top level as real parts in a LaTeX PDF (`--top-level-division=part`).
- Numbers written as words (Chapter One), or a chapter's number and title on separate lines.

### [0108](0108-images-in-git.md) Images and other binary files: in git, cleaned on the way in, shown before they are kept

*Later* ([Not done](0108-images-in-git.md#not-done)):

- Images already in a workspace: are not cleaned: only those added from now on.
- Adding an image checks no permission: of the folder it goes to, as before this: the write gate on the other devices keeps a change by someone who may not make it out.

### [0109](0109-a-documents-own-files.md) A document's own files: `report.md.files/`, kept, moved and read with it; references that follow

*Later* ([Not done](0109-a-documents-own-files.md#not-done)):

- Including other documents (Quarto's `{{< include _methods.qmd >}}`), and the other kinds of embedded file (PDF, data, video) with their own handling in the editor: later, each through `references` and the folder.
- References in the header (`bibliography: refs.bib`) and in code (`read.csv("data.csv")`) are not written again.
- Seeing a document's files: in the app: they are hidden, with nowhere yet to list or remove them (a document's ⋯ menu could).
- Files nothing names any more: stay in the folder (and in history); removing an image from the text does not remove its file, so undo brings it back whole.
- Existing `images/` folders: are left where they are, and still shown.

### [0116](0116-importing.md) Importing Word documents and Scrivener projects

*Later* ([Not yet](0116-importing.md#not-yet)):

- Scrivener's inline annotations and inline footnotes (kept in the text itself, as coloured or marked text), which come as their words.
- Collections (saved searches and lists), custom metadata, and document targets.
- Scrivener 1 projects (`.scriv` without a `.scrivx`), and Word's old `.doc` files (save as `.docx`).

### [0185](0185-an-items-pdf-in-a-tab-of-its-own.md) An item's PDF in a tab of its own, fetched only when asked for

*Not decided* ([Not decided](0185-an-items-pdf-in-a-tab-of-its-own.md#not-decided)):

- Opening a PDF from the Library's list without the item's page.

### [0194](0194-importing-from-notion.md) Importing from Notion

*Later* ([Not yet](0194-importing-from-notion.md#not-yet)):

- PDF exports.
- Toggles keep their contents but not their folding: a toggle's title is a paragraph.
- Text colours, page icons and covers, comments, and Notion's database views (only a list is made).
- A relation as links rather than titles, and people as more than names.

### [0197](0197-importing-from-obsidian.md) Importing from Obsidian

*Later* ([Not yet](0197-importing-from-obsidian.md#not-yet)):

- Notes shown inside notes (transclusion), and links to blocks.
- Folding of callouts.
- Dataview queries and other plugins' blocks, which stay as code blocks.
- A shared attachments folder kept as one: each note's files are its own.
- Ulysses' and Bear's exports.

### [0199](0199-word-comments-imported.md) A Word document's comments imported

*Later* ([Not yet](0199-word-comments-imported.md#not-yet)):

- Replies in a comment's thread, which come as comments of their own on the same words.
- A comment marked resolved in Word, which comes as any other.
- Tracked changes kept as suggestions, rather than accepted: Kuraa has no suggestions yet.
- Comments in OpenDocument files.

### [0200](0200-notion-markdown-and-csv.md) Notion's Markdown & CSV export imported

*Later* ([Not yet](0200-notion-markdown-and-csv.md#not-yet)):

- Toggles, which this export writes as lists, and callouts' colours.
- A date that is a range (`January 5, 2024 → January 8, 2024`), kept as text.
- Notion's views of a database, beyond the set's one list.

### [0209](0209-images-a-format-shown-as-they-are.md) Images: a format shown as they are, added to a folder, opened from a document

*Not decided* ([Not decided](0209-images-a-format-shown-as-they-are.md#not-decided)):

- SVGs as pictures (above): shown, with their code one step away, or kept as Text has them.
- Comments on a place in an image: A PDF's passages have them since 0202, through places its view names (`FilePlaces`, `FormatViewContext.offer`).
- An image changed while shown (written by another program, or pulled) is shown as it was until it is opened again, as 0198 has it for a PDF.

### [0213](0213-search-finds-text-in-pdfs.md) Search finds text in PDFs

*Not decided* ([Not decided](0213-search-finds-text-in-pdfs.md#not-decided)):

- Reading on a thread of its own: pdf.js reads on the host's thread; one page of a heavy PDF can hold it for a moment.
- Scanned PDFs, whose pages are pictures: no text without recognising it (OCR).
- What the client bundle carries: The web page's build includes the PDF format's reading (pdf.js for Node) as a chunk it never loads.
- Other shown types, and a PDF's text anywhere else (words counted, links to a passage).

### [0215](0215-quoting-a-pdf.md) Quoting a PDF

*Not decided* ([Not decided](0215-quoting-a-pdf.md#not-decided)):

- Quoting from a PDF of the Library (a Zotero item's, 0185), whose item is known: its page draws the PDF itself, not as a file shown as it is, so it has no bar yet.

### [0219](0219-office-documents.md) Office documents, opened and edited by LibreOffice

*Not decided* ([Not decided](0219-office-documents.md#not-decided)):

- Which formats beyond these (`.doc`, `.xls`, `.ppt`, `.rtf`: LibreOffice opens them, but saving back into them loses more); a spreadsheet's sheets added, renamed and moved from their tabs; a presentation's slides…
- Comments (0082) on an office document, and its text in Search.
- The engine in the page, and choosing where it runs.
- An office document's own versions in History.

### [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) PDFs shown by pdf.js's own viewer

*Later* ([Left](0357-pdfs-shown-by-pdf-js-s-own-viewer.md#left)):

- The outline (a PDF's bookmarks) and thumbnails: pdf.js has both; not asked for.

### [0460](0460-epubs-a-format-shown-as-it-is.md) EPUBs: a format shown as it is, read as a book

*Not decided* ([Not decided](0460-epubs-a-format-shown-as-it-is.md#not-decided)):

- Search in books: a shown type may give its text (`ShownType.text`, 0213), read on the host.
- Search within the open book (foliate-js has one) and reading aloud a book (0254, foliate-js's TTS).
- The devices' and library's EPUBs (0181, 0233), which Kuraa does not show but saves: this view could show them.
- Themes for the book itself (sepia, a font of its own, line width) beyond the app's colour and a size.
- The app's colour followed as the theme changes: while a book is open: it is taken as the book opens.

### [0543](0543-an-image-copied.md) An image copied

*Not decided* ([Not decided](0543-an-image-copied.md#not-decided)):

- Text and images copied together: a selection of text holding images still gives the editor's HTML, the images by the document's addresses, pasted into another folder pointing at nothing.
- Copy image: on the image's bar or a right-click menu.
- Dragging an image out: of the text to another app (0469 drags workspace files from the file list).
- Tried in a browser's tests only (Chromium, WebKit, Firefox, the clipboard stood in for), not yet in the desktop app against other apps.
- Whether the desktop app's Edit › Copy clicked with the pointer counts as the person's gesture for WebKit's Clipboard API as ⌘C does: if it does not, it puts the HTML and Markdown on the clipboard, not the picture.

### [0683](0683-word-files-in-fixed-colours-and-drawn-as-typed.md) Word files in fixed colours, drawn as typed, their layout tables read

*Later* ([Not done](0683-word-files-in-fixed-colours-and-drawn-as-typed.md#not-done)):

- A table with joined cells kept as a table: the editor's tables have no spans (0159).

### [0765](0765-office-documents-drawn-as-printed-in-their-own-fonts.md) Office documents drawn as printed, in their own fonts

*Not decided* ([Not decided](0765-office-documents-drawn-as-printed-in-their-own-fonts.md#not-decided)):

- Whether a person may turn the fetching from Google Fonts off.
- Fonts embedded in a Word file itself (`w:embedRegular`) are LibreOffice's to read, as it does; not tried here.

### [0766](0766-fields-and-settings-for-every-file.md) Fields and settings for every file

*Not decided* ([Not decided](0766-fields-and-settings-for-every-file.md#not-decided)):

- An Office file's built-in properties (its title, author, subject, keywords: `docProps/core.xml`, `meta.xml`'s Dublin Core) as the fields that mean the same everywhere: shown and set with its custom ones, or left to Word.

*Later* ([Later](0766-fields-and-settings-for-every-file.md#later)):

- Fields of a file without a header read by what reads a document's: the workspace's index (sets' columns, a status in the outline, a link to a PDF by its id) reads a document's header alone; a PDF's fields are kept…
- A PDF's or an image's title from its fields, shown in the file list in place of its file's name, as a document's is.
- Undo for a file's fields: set from Document settings, as a header's change is undone in its document (0063).

### [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md) A notes workspace's .txt notes read as Markdown

*Later* ([Later](0888-a-notes-workspaces-txt-notes-read-as-markdown.md#later)):

- Settings › Workspace to set it, with 0878's others (0878 step 2).

### [0946](0946-file-names-in-the-titles-own-script.md) File names in the title's own script

*Not decided* ([Not decided](0946-file-names-in-the-titles-own-script.md#not-decided)):

- Whether citation keys should keep their script too where Pandoc can read them (`müller2020`, `толстой1869`), any-ascii then only for names with marks, or a key with none (`ref1936`) where it would go.

*Later* ([Later](0946-file-names-in-the-titles-own-script.md#later)):

- `core.quotepath=false` in the repositories Kuraa makes, so that `git status` in a terminal shows such names as they are, not as octal escapes.

## Reading and research

### [0082](0082-annotations.md) Annotations: coding and comments, kept beside the documents, as a feature (proposed)

*Not decided* ([Open questions](0082-annotations.md#open-questions)):

- Media: Annotating parts of images, audio or video (a region, a time span) fits the same format (`FragmentSelector`, media fragments) and is left for later.

*Not decided* ([Not decided here](0082-annotations.md#not-decided-here)):

- Resolving comments, mentioning people, and suggested changes; codes on code chunks' outputs; annotations in rendered documents (a coded report; comments in Word: since 0216); a codebook per folder rather than per…

### [0133](0133-inline-comments.md) Inline comments: a discussion in the text, after its block

*Not decided* ([Not decided here](0133-inline-comments.md#not-decided-here)):

- Turning a margin comment into an inline one or back; resolving a thread; an inline comment on the document as a whole.

### [0177](0177-reference-libraries.md) Reference libraries

*Not decided* ([Not decided](0177-reference-libraries.md#not-decided)):

- Images added to a linked document in Kuraa, uploaded to Zotero as the note's attachments (Zotero's file uploads, which need the key's file access).
- Live co-editing of a note edited in place, a room people reach by the note's address rather than by a workspace.
- Who keeps a note in step once that person leaves the workspace: for now someone takes it over by hand, as Document settings offers.
- Zotero's local API (the desktop app's `localhost:23119`: no key, offline, read-only until Zotero 10's authorised writes).
- Merging the bibliography file entry by entry, as a format's merge, should line-by-line merges of two people citing at once prove not to be enough.

### [0179](0179-an-item-whole-in-the-main-area.md) An item of a reference library, whole, in the main area

*Not decided* ([Not decided](0179-an-item-whole-in-the-main-area.md#not-decided)):

- Zotero's annotations on a PDF (its highlights and notes, items of their own): not shown over it.
- Snapshots (web pages kept as HTML): saved, not shown, as anything else not a PDF or an image.
- A page for a note on its own (not an item's): such notes are read in the sidebar as before.

### [0181](0181-devices.md) Devices: what a person carries, reached with their own pairing; reMarkable the first

*Not decided* ([Not decided](0181-devices.md#not-decided)):

- Reference libraries as one ability of a connection, sharing this kind's connection rather than only its way of keeping a credential.
- Devices reached without a cloud: over USB (an e-reader's highlight file) or the local network.
- Reading handwriting as text: a recogniser on this computer, or none.
- Moving superseded sends: into `Kuraa/<workspace>/Older` on the tablet.

### [0191](0191-outside-data-viewed-copied-or-linked.md) Outside data: viewed there, copied, or linked

*Not decided* ([Not decided](0191-outside-data-viewed-copied-or-linked.md#not-decided)):

- More than one person keeping a link in step (a Zotero group library): when a use for it is clear.

### [0195](0195-the-workspaces-own-bibliography.md) The workspace's own bibliography

*Later* ([Left for later](0195-the-workspaces-own-bibliography.md#left-for-later)):

- Saying in Document settings, for someone who renders by hand, the flag that gives Pandoc the workspace's bibliography, or offering to name it in the header.
- A bibliography of its own for a folder or a book, should one workspace hold several projects that must not share keys.

### [0202](0202-highlights-and-comments-on-pdfs.md) Highlights and comments on PDFs

*Not decided* ([Not decided](0202-highlights-and-comments-on-pdfs.md#not-decided)):

- Comments' Markdown: shown as typed, as the inline thread shows it.
- PDFs with no text (scans): nothing to select.

### [0214](0214-reading-pdfs.md) Reading PDFs: where you were, and their comments in the panel

*Not decided* ([Not decided](0214-reading-pdfs.md#not-decided)):

- Where you were in a PDF on another device: As a document's place, it is kept in this browser only.
- A PDF's comments in Recent comments' order, and replying from the panel: The panel lists; the thread, opened from it, is where to reply.

### [0216](0216-comments-exported-to-word.md) Comments exported to Word

*Later* ([Not yet](0216-comments-exported-to-word.md#not-yet)):

- Word's own threads (replies under the comment they answer), which pandoc does not write.
- Resolved comments marked resolved; comments' dates.
- An option in Export for it, beside the panel's button.

### [0233](0233-the-devices-view-is-for-browsing.md) The Devices view is for browsing; copy or link from there; handwriting where it was written

*Not decided* ([Not decided](0233-the-devices-view-is-for-browsing.md#not-decided)):

- Where handwriting sits across the page: A drawing keeps its share of the page's width (0181), but not its distance from the page's left edge.

### [0251](0251-a-tablets-marks-written-to-zotero.md) A tablet's marks on a Zotero PDF, written to Zotero as its own annotations

*Not decided* ([Not decided](0251-a-tablets-marks-written-to-zotero.md#not-decided)):

- Zotero to the tablet: Zotero's annotations drawn into the PDF when sent (seen, not erasable there), the PDF replaced in place with them (marks keep their places, as pages do not move; untried), or written into the…
- Opening the item from a PDF's bar: in the Devices view: it names the item, but the Library's page for it is another feature's (0236's `shownAt` is a linked document's banner's, the core's).
- Always on: a server: A seat (0170) can hold its person's key and pairing (0206), and is one of their computers; but a seat stops 15 minutes after it was last used, so a server would need a keeper per seat that runs…
- Text typed on a page: on the tablet: whether it can be read on a PDF, and whether Zotero takes a text annotation from its API.
- Exact to Zotero's own drawing on every PDF (Step 5): its fork's reading of some fonts' ascents, a line's end in two PDFs, and the order it gives a page's characters.
- Writing to the owner's library from their tablet, on real papers: theirs to try (step 5).
- Pages with no text (scans): the tablet's boxes, as they are; whether to say more.
- EPUBs: the tablet lays them out in pages of its own, so a place on one is not a place in Zotero's.
- Linked files (an attachment Zotero keeps only on the person's computer): its web API cannot reach them; the desktop app's local API could (0177).
- Group libraries: only where the key may write.

### [0252](0252-a-tablets-pages-written-from-kuraa.md) A reMarkable's pages written from Kuraa: ink, highlights and a notebook's text

*Not decided* ([Not decided](0252-a-tablets-pages-written-from-kuraa.md#not-decided)):

- Selection, moving and resizing: of strokes from Kuraa (the tablet's own selection tool): not asked for.
- Phones (0221): drawing with a finger or a stylus on a phone's host is the same view; whether it is useful there is for when it is tried.

### [0254](0254-read-aloud-and-voices.md) Read aloud, and voices as a kind of component

*Not decided* ([Not decided](0254-read-aloud-and-voices.md#not-decided)):

- Scanned PDFs (no text, or OCR that reads badly): later, by the system's OCR (Vision on a Mac) giving text in pdf.js's shape, so the map is unchanged.

### [0277](0277-rmapi-js-15-on-its-rust-core.md) rmapi-js 15: the reMarkable component on the library's new core

*Not decided* ([Not decided](0277-rmapi-js-15-on-its-rust-core.md#not-decided)):

- The library's page editor, once its counters keep below the text's end and a page it wrote has been opened on a tablet (above).
- The offline `Library`: whether a copy of the account kept here is worth it (the listing across restarts, changes as they come), measured once step 4 says how long a listing from nothing takes.
- Phones: whether a phone's host (Bare) runs the WebAssembly core, or Android takes `rmapi-kt`; for 0221.
- Telling upstream: Kuraa's measure of a Paper Pro's units (229, against the 227 its types call unverified), with the owner's leave.

### [0287](0287-easing-off-when-remarkable-asks.md) Easing off when reMarkable asks

*Later* ([Not done](0287-easing-off-when-remarkable-asks.md#not-done)):

- Rounds are not shared between workspaces, nor between processes: Each workspace's notebooks keep their own round, and each host its PDF links' keeper: two hosts on one computer keep the same links in step twice.

### [0299](0299-comments-and-coding-on-one-base.md) Comments and coding: two components on one annotations base

*Not decided* ([Not decided here](0299-comments-and-coding-on-one-base.md#not-decided-here)):

- What any type adds next (resolving a comment, mentions, suggestions; agreement between coders, 0082's step 5).

### [0390](0390-folders-and-trash-on-a-tablet.md) Folders made and things moved to the trash on a tablet, from Kuraa

*Later* ([Later, if wanted](0390-folders-and-trash-on-a-tablet.md#later-if-wanted)):

- Renaming and moving between folders (the library has both, just as cheap); taking something out of the trash from Kuraa.

### [0392](0392-typing-on-a-notebooks-page.md) Typing on a notebook's page in the Devices view

*Not decided* ([Not decided](0392-typing-on-a-notebooks-page.md#not-decided)):

- Typing on a PDF's pages (the tablet's text boxes there): not read yet.
- Where the tablet wraps: the editor wraps in the font it draws in, as the page view does (0252 step 2): near the tablet, not the same.
- A character outside the Basic Multilingual Plane (an emoji) before an edit's place: the tablet counts ids by UTF-16 unit, the edit's character diff by code point; as for a linked notebook, untried.

### [0429](0429-yours-beside-the-workspaces.md) Yours beside the workspaces: the Library and Devices are the person's places

*Later* ([Later](0429-yours-beside-the-workspaces.md#later)):

- Your views with no workspace open: It needs what they browse served by their person parts: Devices' library, its folders, trash, documents, pages and edits; the Library's listing, collections and items, with what a…

### [0511](0511-coding-pdfs.md) Coding PDFs

*Not decided* ([Not decided](0511-coding-pdfs.md#not-decided)):

- Scans read as text (OCR), so that their passages are selected and coded as words: an engine of its own, offered in the languages it reads; areas (step 3) code a scan meanwhile.
- Exchange with other coding programs (REFI-QDA's project format), for documents and PDFs alike: not asked for.
- Coding in a PDF on a phone: the bar above a selection is there on a phone; whether the code box fits beside it there is seen when built, as for comments.

### [0570](0570-kuraa-khaani.md) Kuraa Khaani: a research method's six kinds of writing, and its dashboard

*Later* ([Steps to come](0570-kuraa-khaani.md#steps-to-come)):

- (Built above.) Still to come of it: a map's Observations offered from the passages coded with its code, in its categories.
- Reading responses from Zotero and PDFs: (Begun: a reading response from an item of the person's library, its note linked; Quick start, above.) A reading response made from a Zotero item or its notes (References'…
- A sidebar of the method's own (the owner: "may also require a specialized sidebar format"): the six kinds and their next steps beside the page, for a document open as for the project.
- Observation data's own shape: what an observational engagement records (when, where, who), as the owner's teaching settles it.

### [0597](0597-khaani-type.md) A document's Khaani kind in `khaani-type:`, so Khaani's fields can be `khaani-…`

*Not decided* ([Not decided](0597-khaani-type.md#not-decided)):

- Which of Khaani's other fields take the prefix: `from:`, `argument:`, `source:` and `code:` are bare as 0570 named them.

### [0598](0598-an-observations-date-and-location.md) An observation's date and location

*Not decided* ([Not decided](0598-an-observations-date-and-location.md#not-decided)):

- The rest of step 5 (who was there, …), as the owner's teaching settles it.

### [0599](0599-khaani-keeps-each-kind-in-its-folder.md) Khaani keeps each kind in its folder

*Not decided* ([Not decided](0599-khaani-keeps-each-kind-in-its-folder.md#not-decided)):

- A project that keeps its own arrangement: no switch to turn the moves off yet; a writer's arrangement inside a kind's folder is kept, which may be enough.
- One commit for many: each document moved is a commit of its own (the host's `rename` moves one), so a project made of a large import is put in order in as many commits.
- Making the six folders at once: when a project is made: they are made as their first documents arrive.

### [0600](0600-a-khaani-projects-zotero-group.md) A Khaani project's Zotero group

*Not decided* ([Not decided](0600-a-khaani-projects-zotero-group.md#not-decided)):

- Reading responses already linked to items outside the group: are left as they are, and not marked.
- The `source:` field typed by hand: under a reading response's title is not checked against the group.
- Several groups for a project (a class's group and a writer's own library): one for now, as asked.

### [0602](0602-an-observations-date-from-another-field.md) An observation's date from another field

*Not decided* ([Not decided](0602-an-observations-date-from-another-field.md#not-decided)):

- Whether the field the date came from should be taken away once copied (it is left; it is the import's).
- Whether other kinds want a date of their own (a reading response's when read).

### [0604](0604-observations-by-day-and-a-field-memo-copied.md) Observations by day, and a field memo begun as a copy

*Not decided* ([Not decided](0604-observations-by-day-and-a-field-memo-copied.md#not-decided)):

- Whether ＋ on a day of the calendar makes an observation dated that day.
- Whether the calendar shows field memos too, on the day of the observation they were written from.

### [0605](0605-into-keeps-what-you-read.md) Into keeps what you read

*Not decided* ([Not decided](0605-into-keeps-what-you-read.md#not-decided)):

- Carrying every tab of yours that is open, not only the one in front of you.

### [0606](0606-khaani-dashboard-pared-back.md) Khaani's dashboard pared back, a page of its own for each line

*Not decided* ([Not decided](0606-khaani-dashboard-pared-back.md#not-decided)):

- Whether the calendar's List view, now beside the Field page's By day, is still wanted.
- Whether Words over time comes back somewhere (a figure that opens it, say).
- How many of each line the dashboard shows (eight, five, five) and whether a person sets it.

### [0607](0607-items-and-categories-in-place.md) A shape's items and their categories, managed in place

*Not decided* ([Not decided](0607-items-and-categories-in-place.md#not-decided)):

- Dragging a category (its menu moves it up and down) and an item to another map.
- Keys: for moving an item between categories (⌥⌘↑/↓ move a block in many editors).
- The Concepts page: could show a map's categories as well as its claims; it shows its claims, as before.

### [0609](0609-a-khaani-projects-codes-managed.md) A Khaani project's codes managed

*Later* ([Not done](0609-a-khaani-projects-codes-managed.md#not-done)):

- Density (ATLAS.ti's links between codes): Kuraa's codes have no relations to each other but their tree yet.
- Renamed in tandem only where a Khaani view sees it: A map renamed with no Khaani view open (on another device, or with every view closed) is not followed by its code: the Codes page then says the map is named…
- Others' codings moved, and codings in a document open here, or open on another device (its room led there): the room would need a way to be given changed annotations from outside it.

### [0692](0692-the-cursor-and-the-reading-apart.md) The cursor and the reading apart

*Not decided* ([Not decided](0692-the-cursor-and-the-reading-apart.md#not-decided)):

- One touch to move the reading on a phone, for those who mostly listen: say, a tap moving the reading while the keyboard is down and the cursor while it is up.
- A key for Read from the cursor: None yet: the player's button and ⌥-click.

### [0695](0695-reading-on-in-the-background.md) Reading on in the background

*Not decided* ([Not decided](0695-reading-on-in-the-background.md#not-decided)):

- Android: a foreground service of the media-playback kind (a notification shown while it reads, and the Play Store's declaration), the system's `TextToSpeech` rendering, MediaSession; this contract unchanged.
- Windows and Linux: the page's player, as before.
- The lock screen's progress bar: no length is given, as a reading's is not known until it is rendered.

### [0720](0720-files-dropped-on-a-tablets-folder.md) PDFs and EPUBs dropped on a tablet's folder in the Devices view

*Not decided* ([Not decided](0720-files-dropped-on-a-tablets-folder.md#not-decided)):

- Kuraa's own folder without the switch: Kuraa adds to its own folder with the switch off when it sends (0181); a drop there could too, through the device's `send`, but a drop anywhere is one rule for now.
- A ＋ menu item to pick files, for a touch screen with no drag from a file manager (a phone): not asked for yet.

*Later* ([Later](0720-files-dropped-on-a-tablets-folder.md#later)):

- Larger files: sent in parts, as Import sends a large file, were 64 MB too little.

### [0798](0798-codes-that-come-with-a-move.md) Codes that come with a move, and codes found elsewhere

*Later* ([Later](0798-codes-that-come-with-a-move.md#later)):

- A coding naming its code's name and colour too, so a coding copied anywhere (by git, by Finder, by an import) can make its code again with no other workspace at hand.

### [0811](0811-cloud-voices-on-an-iphone.md) Cloud voices on an iPhone

*Not decided* ([Not decided](0811-cloud-voices-on-an-iphone.md#not-decided)):

- A reading gone on from the lock screen after a long pause, the app suspended by the system meanwhile: iOS may have taken the host's listening socket (TN2277).

### [0812](0812-kokoro-on-an-iphone.md) Kokoro on an iPhone

*Not decided* ([Not decided](0812-kokoro-on-an-iphone.md#not-decided)):

- Other languages on an iPhone: a pronouncer that is not GPL, or the system's voices for them as now.
- The same renderer on a Mac: Kokoro read in the background with no page, which the Mac does not need today.

*Later* ([Later](0812-kokoro-on-an-iphone.md#later)):

- A build of ONNX Runtime with only Kokoro's operators (about 3–6 MB, against the 23.5 MB the whole of it adds), which needs the model in ONNX Runtime's own format, hosted by Kuraa.
- The Neural Engine (Core ML provider, or a Core ML port in place of the engine) if the battery asks for it.

### [0843](0843-codes-arranged-safely-merges-asked-and-undone.md) A Khaani project's codes arranged safely, a merge asked first and undone

*Not decided* ([Not decided](0843-codes-arranged-safely-merges-asked-and-undone.md#not-decided)):

- Code groups (ATLAS.ti's, MAXQDA's code sets): codes bundled without a hierarchy, one code in several.
- An order of one's own: among codes under the same parent: they are in order of their names, as NVivo keeps them; a drop beside a code puts it under the same parent, not at that place.

*Later* ([Later](0843-codes-arranged-safely-merges-asked-and-undone.md#later)):

- The undo list kept: past the page: it goes when the page is closed (the codebook's history keeps every change).
- Dragging on a touch screen: the boxes, the selection's buttons and the ⋯ menu do all of it there.

### [0873](0873-a-site-linked-whole.md) A site linked whole: Sites, and Ghost

*Not decided* ([Not decided](0873-a-site-linked-whole.md#not-decided)):

- Whether a document of a linked place should be read only in the editor, as its banner says, rather than written over at the next change there.
- Whether drafts belong in a backup by default, or only on the person's word.
- Members: whether at all, and where (step 3).
- Images at the site's public address where Ghost Admin is on another host and redirects there: refused as a redirect elsewhere, so shown from the site.
- Images a writer embedded from any other site: whether a feature may fetch an image (and only an image) from any host, without the page's word, for a backup to be whole.
- Several sites of one kind for one person: the credential is one per kind now.

*Later* ([Later](0873-a-site-linked-whole.md#later)):

- Devices' links do not yet know what Sites' claim: a tablet's folder may be linked inside Posts/.
- One Kuraa on a computer keeping a site's link at a time, as 0581 does for a tablet's.
- Sites in a server device (a browser signed in to a server).
- A Sites view beside Devices, and linking from a folder's menu.
- A site made again from a workspace that holds it.

### [0881](0881-kokoros-model-a-choice-for-the-device.md) Kokoro's model, a choice for the device

*Not decided* ([Not decided](0881-kokoros-model-a-choice-for-the-device.md#not-decided)):

- Whether the 16-bit should become a computer's default: once an ONNX Runtime runs it without NaN: the owner's, after reading with it for a while.

*Later* ([Later](0881-kokoros-model-a-choice-for-the-device.md#later)):

- Kokoro's own speed input (the model speaking faster, sounds shortened as a speaker would) in place of, or before, the player's stretch for the ordinary 1.25–1.5× range: unused today; worth a listen against the stretch.

### [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md) A link to the outside kept in step only by the computer it was made on

*Later* ([Later](0967-a-link-kept-by-the-computer-it-was-made-on.md#later)):

- A comprehensive review of the `.kuraa-link` architecture, settling in one design what this record only closed.

### [0999](0999-a-books-comments-in-word.md) A book's comments in Word

*Later* ([Later](0999-a-books-comments-in-word.md#later)):

- A book's comments by one person only (Only yours).

### [1082](1082-a-list-waits-five-seconds.md) A list from outside waits five seconds

*Later* ([Later](1082-a-list-waits-five-seconds.md#later)):

- The Devices view's overview reads the same cloud with no limit on the whole: it is asked for by opening that view, and says it is loading.

## The window

### [0096](0096-corkboard-and-outline.md) The corkboard and the outline

*Later* ([Not yet](0096-corkboard-and-outline.md#not-yet)):

- Several cards chosen and moved at once; cards in a freeform arrangement; the outline's columns chosen, sorted, or widened; a document's own target and words beside its sections (an outline of its headings); the view…

### [0141](0141-the-app-icon.md) The app icon

*Later* ([Not done](0141-the-app-icon.md#not-done)):

- Windows and Linux show the tile as macOS does, its margin included, rather than an icon drawn to their own grids.
- No dark or tinted variant (macOS 26) is given; the system makes its own.

### [0142](0142-document-sets.md) Document sets

*Later* ([Not yet](0142-document-sets.md#not-yet)):

- Other views (a board grouped by a choice, a table, a calendar by a date), and more than one list with filters of its own; a set's properties shown and edited with an open document (its header is in Document settings…

### [0144](0144-a-sets-title-among-its-columns.md) A set's title among its columns, in one grid

*Later* ([Not yet](0144-a-sets-title-among-its-columns.md#not-yet)):

- Columns arranged by dragging their headings in the list.

### [0148](0148-a-folder-as-one-text.md) A folder as one text

*Later* ([Not yet](0148-a-folder-as-one-text.md#not-yet)):

- Selecting across documents, and find and replace across them (each document finds in itself).
- Undo across documents: ⌘Z undoes in the document the cursor is in.
- The ⋯ menu, the word count and the panels for the document the cursor is in (they are the open document's; ↗ opens it on its own for them); Composition mode over the Text view.
- A selection of documents (a search's results, a collection) as one text, not only a folder's.
- Rooms taken down again as they are scrolled far away; features turned on or off while the view is open reaching the editors already made (they are made with the features as they are then).

### [0149](0149-a-set-is-one-row.md) A document set is one row in the file tree

*Later* ([Not yet](0149-a-set-is-one-row.md#not-yet)):

- A set's documents reached in the tree some other way (searching finds them; the list opens them).
- Folders inside a set (not in its list, 0142) are now out of sight in the tree too: reached by moving them out, or Stop being a document set….

### [0150](0150-files-chosen-together.md) Files chosen together, as one text

*Later* ([Not yet](0150-files-chosen-together.md#not-yet)):

- The corkboard and outline offering selections.
- Choosing in other navigation views, or from a search's results.

### [0154](0154-search-by-words.md) Search by words, in any language

*Later* ([Not yet](0154-search-by-words.md#not-yet)):

- Meaning, not words: semantic search by local embeddings (a small multilingual model).
- A language for each paragraph: a document in two languages is stemmed in one.

### [0156](0156-the-sidebars-header.md) The sidebar's header, search in the sidebar, and a key for a new document

*Not decided* ([What is not decided here](0156-the-sidebars-header.md#what-is-not-decided-here)):

- Where the sidebar's other views (the row of their names under the header) go while searching: they are hidden with the file tree.

### [0157](0157-quick-open.md) Quick open: a file by a few letters of its title

*Later* ([Not yet](0157-quick-open.md#not-yet)):

- Going to a heading: inside a document (`#` then the heading).

### [0164](0164-a-set-only-in-its-list.md) A document set is shown only as its list

*Later* ([Not yet](0164-a-set-only-in-its-list.md#not-yet)):

- A set's documents on a corkboard or in an outline: when a set has views of its own beyond the list (a board, a table, 0142's Not yet), they are offered here, being the set's.

### [0165](0165-finished-documents-in-a-set.md) Finished documents in a set

*Later* ([Not yet](0165-finished-documents-in-a-set.md#not-yet)):

- Fading rows by any condition (a date passed, a choice Archived), with Filter's conditions: the general case of this, once one is wanted.

### [0166](0166-a-sets-columns-from-history.md) A set's columns from each document's history

*Later* ([Not yet](0166-a-sets-columns-from-history.md#not-yet)):

- A file's own times (on disk) for a document never committed.
- A move not counted as a change (git says how alike the two are; the history's `changes` does not pass it on yet).
- Renaming an innate column.

### [0168](0168-the-sidebar-put-away.md) The sidebar put away

*Later* ([Not yet](0168-the-sidebar-put-away.md#not-yet)):

- An item in the desktop app's View menu (Hide Sidebar ⌘\\).
- Putting it away by dragging its edge, or a width of its own.

### [0178](0178-panes-and-tabs.md) Panes and tabs

*Later* ([Not yet](0178-panes-and-tabs.md#not-yet)):

- A tab kept open when the file is opened in another pane too (as editors pin tabs); tabs moved by the keyboard.
- Floating windows; a pane locked so the file tree's clicks never go to it.
- Research files of the workspace's own (PDFs, web pages, images) as tabs: a component's page (0179) can be one now.
- The Source view's place, and where a document was in a past version shown in its tab.

### [0183](0183-settings-opened-at-a-place.md) Settings opened at a place

*Later* ([Not now](0183-settings-opened-at-a-place.md#not-now)):

- The refusals reach a person as a notice (`notify`), which a component gives as words alone.

### [0186](0186-settings-in-the-strip-and-the-sidebars-width.md) Settings in the strip, and the sidebar's width

*Not decided* ([What is not decided here](0186-settings-in-the-strip-and-the-sidebars-width.md#what-is-not-decided-here)):

- Whether the width should be kept per workspace, or with your settings so it follows you to other devices.

### [0190](0190-the-sidebar-without-its-strip.md) The sidebar without its strip

*Not decided* ([What is not decided here](0190-the-sidebar-without-its-strip.md#what-is-not-decided-here)):

- Whether the magnifier should be above the other views too, searching what they show.

### [0192](0192-one-page-tabs-and-beside.md) One page, tabs by ⌘, two side by side, and each command where it belongs

*Later* ([Not yet](0192-one-page-tabs-and-beside.md#not-yet)):

- Merging several documents chosen together at once (Merge N documents), and New document after on a document's menu.
- Split at the cursor offered at a place in the Text view (its keys work there), and on a right-click in the text: a menu of our own there would hide the system's spelling suggestions (native spell check).

### [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) Settings: the host's, the workspace's and yours, overridden on a device

*Not decided* ([Left open](0201-settings-the-hosts-the-workspaces-and-yours.md#left-open)):

- Layout by screen size or by device: Two browsers signed in to one seat share its settings; a layout chosen for narrow and wide screens, kept in You, may serve the phone-and-laptop case better than an override on each…

### [0205](0205-your-settings-kept-in-step.md) Your settings kept in step: a workspace of your own

*Not decided* ([Left open](0205-your-settings-kept-in-step.md#left-open)):

- Layout by screen size, from 0201: when layout settings come, a narrow and a wide layout kept in You may serve better than an override on each device.
- A setting a workspace suggests (0201): none now.

### [0210](0210-the-inspector.md) The inspector

*Later* ([Not yet](0210-the-inspector.md#not-yet)):

- Comments, footnotes and past versions (snapshots) as sections of the inspector: they are still the side panel's and the history's.
- A floating inspector in composition mode.
- Renaming the Label and Status fields themselves ("POV" for Label), and labels' colours chosen by hand.
- Keywords' colours on the corkboard's cards and in the outline; a keyword dragged onto documents.
- Bookmarks dragged in from the file tree; a bookmark to a heading.
- The inspector's width changed by dragging its edge.

### [0220](0220-saved-searches.md) Saved searches

*Not decided* ([Not decided](0220-saved-searches.md#not-decided)):

- Your own saved searches, kept in your settings (0205) rather than the workspace's.
- Editing in the list, as a set's list does, through `documents.setHeader`.
- Saved searches in the file list, beside the folders, as a set's folder is.

### [0232](0232-the-views-under-the-files-name.md) The sidebar's views under the files' name

*Not decided* ([What is not decided here](0232-the-views-under-the-files-name.md#what-is-not-decided-here)):

- Whether the menu should show each view's icon and keys.

### [0274](0274-typography-for-writing.md) Typography for writing

*Not decided* ([Not decided here](0274-typography-for-writing.md#not-decided-here)):

- A PDF's or a Word file's faces.

### [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md) Folders dropped, large files asked about, other kinds opened in their own apps

*Not decided* ([Not decided](0301-folders-dropped-large-files-asked-other-kinds-opened.md#not-decided)):

- Opening from the file list's menu (Open in its app) for kinds Kuraa does show too (a PDF in Preview).
- A dropped folder merged into one of its name: where the person means to add to it.

### [0312](0312-move-to.md) Move to…

*Not decided* ([Not decided here](0312-move-to.md#not-decided-here)):

- A whole folder (0149, a folder whose contents are one document) is offered like any other folder.

### [0315](0315-a-formatting-bar-on-touch-screens.md) A formatting bar on touch screens

*Later* ([Not done](0315-a-formatting-bar-on-touch-screens.md#not-done)):

- Subscript and superscript, tasks, images, math and citations have no buttons: typed as before, or added later.

### [0343](0343-small-screens-and-touch.md) Small screens and touch: menus, tabs, a page that never scrolls sideways

*Later* ([Not done](0343-small-screens-and-touch.md#not-done)):

- A long press on a link in the text selects a word, as anywhere in the text (0342); a tap in a link already shows where it goes, with Open and Edit (0316).
- iOS's own menus (UIMenu) and selection bar for Kuraa's actions: for an iOS component, later.

### [0347](0347-held-then-moved-a-drag.md) Held and then moved, a drag

*Later* ([Not done](0347-held-then-moved-a-drag.md#not-done)):

- A drag from the drawer to a pane: at a phone's width the drawer covers the panes, and the page dimmed beside it takes no drop.
- A corkboard's cards keep WebKit's drag: they have no menu, so nothing turned it away.

### [0372](0372-in-and-out-of-a-set-by-dragging.md) In and out of a document set by dragging

*Later* ([Not yet](0372-in-and-out-of-a-set-by-dragging.md#not-yet)):

- Files that are not documents (an image, a PDF) dropped onto a set: taken into its folder and shown nowhere, as before.

### [0375](0375-a-sets-fields-under-the-title.md) A set's fields under each document's title

*Later* ([Not done](0375-a-sets-fields-under-the-title.md#not-done)):

- Other components' fields under the title (details' status and label are the obvious next ones): the place is there for them.
- Moving between the title and the line with the keyboard: ↓ and Tab from the title go to the text, as before; the line is reached by Tab from the browser's order or by clicking.

### [0378](0378-a-new-document-where-you-are.md) A new document where you are

*Later* ([Not done](0378-a-new-document-where-you-are.md#not-done)):

- The tabs' ＋ by its own pane: it takes the active pane's place, which at the width it is shown (0343) is the pane whose tabs are seen.

### [0379](0379-folds-follow-you.md) The folders you closed follow you

*Not decided* ([Left open](0379-folds-follow-you.md#left-open)):

- Workspaces left: a workspace you leave keeps its folds in your settings until the 64 KB makes room.

### [0393](0393-move-to-another-workspace.md) Move to another workspace

*Not decided* ([Not decided here](0393-move-to-another-workspace.md#not-decided-here)):

- A drag from the file list onto another workspace in the workspace menu; a move between two devices' workspaces.

### [0395](0395-the-browsers-back-through-places-seen.md) The browser's Back goes through the places seen

*Later* ([Not done](0395-the-browsers-back-through-places-seen.md#not-done)):

- An address for each document, to bookmark or send: links to Kuraa are their own decision, held by the owner.
- A list of recent files of its own: a browser's long press on Back lists the steps, by the window's title as it was.

### [0396](0396-a-formatting-bar-over-the-text.md) A formatting bar over the text

*Later* ([Not done](0396-a-formatting-bar-over-the-text.md#not-done)):

- A part of a page of several (a composition's) has no bar, here as on a touch screen.
- Images, tasks, math and citations have no buttons: pasted, dropped or typed, as before.

### [0413](0413-a-documents-icon.md) A document's icon

*Later* ([Not done](0413-a-documents-icon.md#not-done)):

- An uploaded picture as an icon (Notion's Custom): asked about and left out for now.
- The icon elsewhere a document is named: the links picker, breadcrumbs.
- Emoji searched in the app's language (emoji-picker-element-data has 28 languages; English alone is bundled), and Lucide's tags (not in the `lucide` package) for finding an icon by meaning.
- Icons for folders without text, and for files that are not documents.

### [0414](0414-header-art.md) Header art

*Later* ([Not done](0414-header-art.md#not-done)):

- Unsplash with Kuraa's own key, for no setup: an app registered with Unsplash, once the owner wants one.
- A server's browser seat: no person part there, so no Unsplash search; uploads and pictures in the workspace work, and covers chosen elsewhere show.
- Untried as built: a search with a real access key (Unsplash's answers are tested with a fake), and the phone's host (Bare, which the component says it runs on, as its fetch and files are the host's).

### [0419](0419-an-icon-and-a-cover-by-chance.md) An icon and a cover by chance

*Later* ([Not done](0419-an-icon-and-a-cover-by-chance.md#not-done)):

- A Lucide icon by chance: the emoji alone, as Notion does.
- Documents' own files (0109, `trip.md.files/…`) are not among the workspace's pictures, here or in the picker's In the workspace: the file list counts them as part of their document.

### [0438](0438-a-set-loading.md) A set while it loads, and loading it sooner

*Later* ([Not done](0438-a-set-loading.md#not-done)):

- Drawing only the rows in view (a virtual list): drawing the 222 rows shown of the 552 took about 140 ms of the page's time, so it would save little at this size, and the list's columns are as wide as their widest…

### [0463](0463-workspaces-in-the-order-you-give-them.md) Workspaces in the order you give them, beside their keys

*Later* ([Not done](0463-workspaces-in-the-order-you-give-them.md#not-done)):

- The order of the hub's own list, which the first workspace opened with nothing else to go by still follows: a computer's, not yours.

### [0469](0469-files-dragged-out-to-other-apps.md) Files dragged out of the sidebar into other apps

*Later* ([Not now](0469-files-dragged-out-to-other-apps.md#not-now)):

- A browser (a seat, a server's page): Chromium's `DownloadURL` drag takes a file from an address, but the host's file routes need its token in a header, which a download cannot send; and Safari and Firefox have…
- Windows and Linux: WebView2 and WebKitGTK have drags of their own; each needs its own way in.
- Several chosen rows at once: the tree drags one row; the service already takes several paths.

### [0481](0481-a-list-number-takes-its-items-look.md) A list's number takes its item's look

*Not decided* ([Not decided](0481-a-list-number-takes-its-items-look.md#not-decided)):

- Exports: Pandoc's HTML, PDF and Word draw the number plain still.

### [0482](0482-files-and-folders-pasted.md) Files and folders pasted

*Not decided* ([Not decided](0482-files-and-folders-pasted.md#not-decided)):

- Copy within the app: ⌘C on a row of the file list, then ⌘V on a folder, to make a copy of a document or folder in the workspace (or another workspace); and ⌘C on a row putting the file on the computer's clipboard,…
- A file pasted in a document's text (not a picture) added beside the document and linked from the text.
- Paste: in a folder's menu: a page can read only text and pictures from the clipboard when asked, not files, so it would need the desktop app to read them for it.

### [0489](0489-panes-of-any-shape.md) Panes of any shape, with little to see

*Later* ([Not yet](0489-panes-of-any-shape.md#not-yet)):

- Keys to move between panes (to the one left, right, above, below), and to move a pane by the keyboard alone, other than its menu's edges.
- A pane dragged onto a pane's tab strip (its tabs into that pane).

### [0493](0493-a-sets-title-opens-its-document.md) A set's title opens its document

*Later* ([Not yet](0493-a-sets-title-opens-its-document.md#not-yet)):

- ↗ is now a second way to do what the title does; it is kept for now, as the one mark on the row saying it opens.

### [0502](0502-links-to-settings-and-documents-by-id.md) Links to Settings, and to documents by their id

*Later* ([Not now](0502-links-to-settings-and-documents-by-id.md#not-now)):

- Open With in Finder or Explorer (a file outside any workspace opened by the app, its kinds declared to the system): a mechanism of its own, and a question of where such a file opens; not asked for yet.
- Untried on the devices, as 0391's links were: the parsing and following are tested, the parts of Settings opened have been built and type-checked.

### [0512](0512-the-file-tree-on-reka-ui.md) The file tree on reka-ui's Tree

*Later* ([Rows drawn only where seen, later](0512-the-file-tree-on-reka-ui.md#rows-drawn-only-where-seen-later)):

- Not now: no workspace is large enough to need it.

### [0514](0514-the-windows-row.md) The window's row

*Later* ([Left for later](0514-the-windows-row.md#left-for-later)):

- The other things that wait for you, in the sign's place.
- The window's buttons drawn by the page on Windows and Linux, if they are wanted there too.

### [0526](0526-your-shortcuts.md) Your shortcuts

*Later* ([Not done](0526-your-shortcuts.md#not-done)):

- Keys of the source editor (CodeMirror), whose modules list none.
- More than one key for a slot beyond its defaults (a module's line keeps one slot for each key it lists).
- Importing or exporting a keymap, or presets (another editor's keys).

### [0527](0527-open-in-another-app.md) Open in another app

*Not decided* ([Not decided](0527-open-in-another-app.md#not-decided)):

- Other app…: on a Mac and Linux (an app the system does not list for the kind, chosen from Applications).
- The desktop app at a server's workspace: the file is not on this computer.
- The file list's menu (0301's Open in its app): the same dialog for a file not open.
- Office documents (0219: a Word file, a spreadsheet, edited by LibreOffice in the host): no button yet.
- A library item's PDF (shown inside a component): the component could offer it with a service of its own.
- Tests: the host's (`open-files.test.ts`: the list's shape on whatever computer runs it, an app not listed refused, `tidy`, `gio mime` read, an open text written before another app has it).

### [0538](0538-search-shows-properties-by-name.md) Search shows a property by its name

*Later* ([Not yet](0538-search-shows-properties-by-name.md#not-yet)):

- Step 2: conditions as tokens in the field (would reverse 0217's no chips in the field): a finished condition drawn as one token (Importance to Mateo: high), Backspace making it text again, copied and saved as…
- A built-in typed by its translated word, once Search's words are translated.

### [0540](0540-a-changed-row-stays-put.md) A changed row stays where it is; quick changes in one commit

*Later* ([Not done](0540-a-changed-row-stays-put.md#not-done)):

- A row changed from elsewhere (its document's line under the title, the inspector, another person) moves as its values say: only what is changed in the list is held there.
- The set read again for each change, its Modified read from the whole history each time: slow on a long history, but not what moved the rows.

### [0545](0545-a-workspace-deleted.md) A workspace deleted, and a folder put in the Trash

*Not decided* ([Not decided here](0545-a-workspace-deleted.md#not-decided-here)):

- Taking one back from Kuraa's own kept folder: is by hand (move it back, Open a folder…).

### [0546](0546-a-set-that-does-not-fit-is-a-list.md) A set whose columns do not fit is a list of its documents

*Later* ([Not done](0546-a-set-that-does-not-fit-is-a-list.md#not-done)):

- A setting for a set's narrow form (which columns show there, or a choice of the table and its scroll): none was needed for any set tried.

### [0552](0552-another-workspace-from-settings.md) Another workspace opened from Settings, Settings staying open

*Later* ([Not done](0552-another-workspace-from-settings.md#not-done)):

- Changing several workspaces at once (one setting set in all of them): each is changed in turn.

### [0574](0574-the-way-back-from-a-document-in-a-document.md) The way back from a document in a document

*Later* ([Not done](0574-the-way-back-from-a-document-in-a-document.md#not-done)):

- The documents' icons (0413) beside their titles in the crumbs.

### [0593](0593-search-by-regular-expressions-kept-live.md) Search by regular expressions, and what it finds kept live

*Not decided* ([Not decided](0593-search-by-regular-expressions-kept-live.md#not-decided)):

- Flags after the closing slash (`/x/s`, so `.` takes a line's end): not asked for.
- Replacing across files by a pattern.
- Telling a page only where what it shows could change (the files it lists, the words it searched for): each page searches again now at each change, which costs the host one search per open panel per half second while…

### [0595](0595-a-match-shown-marked-in-the-middle.md) A search's match shown marked, in the middle of the page

*Not decided* ([Not decided](0595-a-match-shown-marked-in-the-middle.md#not-decided)):

- A PDF's match (0213) is shown by its viewer as before.

### [0608](0608-a-folder-of-a-kind-offered-its-way-back.md) A folder of a kind is offered only its way back

*Not decided* ([Not decided](0608-a-folder-of-a-kind-offered-its-way-back.md#not-decided)):

- A folder inside a templates folder is a templates folder too (its documents templates): Templates offers it nothing, but Sets and Khaani still offer theirs there.

### [0678](0678-a-testers-small-frictions.md) A tester's small frictions

*Later* ([Not done](0678-a-testers-small-frictions.md#not-done)):

- Undo and redo over each other: A report of the formatting bar's undo and redo overlapping other buttons was not reproduced: in the browser, at widths from 1200 to 560 px, with the sidebar put away and with tabs, they…

### [0685](0685-sections.md) Sections: folders grouped under headings

*Later* ([Not done](0685-sections.md#not-done)):

- A section's colour or icon, starting folded for everyone: the file has room for them when they are asked for.
- Other surfaces drawing headings: a folder's view (corkboard, outline) draws a section as the folder it is, until one of them has a reason to draw headings.

### [0717](0717-the-phones-bar-keyboard-and-page.md) The phone's bar, its keyboard, and its page on coming back

*Later* ([Later](0717-the-phones-bar-keyboard-and-page.md#later)):

- Tried on a phone: the bar under the keyboard, and the blank page on coming back, as the tester saw them.

### [0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md) A shown file's bar where the formatting bar is

*Not decided* ([Not decided](0764-a-shown-files-bar-where-the-formatting-bar-is.md#not-decided)):

- Whether a shown file's bar fades while typing in it (an office document), as the formatting bar does where the person keeps it so (0525): that setting is the editor's own, which the shell does not read.
- The features' entries in a shown file's ⋯ menu (Read aloud's panel beside a PDF, 0254): `shell.menus` gives an entry a document's context; a file's would be an addition to that point.
- The way back to a set or a folder (0167, 0574) over a shown file, as a document has it.

### [0847](0847-a-folder-called-by-its-workspaces-name.md) A folder called by its workspace's name

*Not decided* ([Not decided](0847-a-folder-called-by-its-workspaces-name.md#not-decided)):

- Whether the id a workspace is joined under (`shared-workspace`), which stays on the list and in the page's addresses, should be its name too.

### [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md) The iPhone's keyboard, and its folders as the app starts

*Not decided* ([Not decided](0857-the-iphones-keyboard-and-folds-as-it-starts.md#not-decided)):

- Whether a phone's early file list should say it is not whole (`/api/tree`), so that a view can tell.

*Later* ([Later](0857-the-iphones-keyboard-and-folds-as-it-starts.md#later)):

- Tried on an iPhone: the gap gone, the caret where it is left, the folders closed from the start.

### [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) A tester's fourth round: syncing's words, a table's columns, pastes and folders

*Later* ([Later](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md#later)):

- A column's width dragged at its edge, as well as by the menu: the same dashes, set by a handle.

### [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md) A notes workspace shown as the notes app shows it

*Not decided* ([Not decided](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md#not-decided)):

- Whether a notes workspace's files should be listed newest first, as the notes app lists them, in place of the order by title (0270).
- Whether Return in the built-in field, with no note found, should make a note of that title, as the notes app's box does.

### [0878](0878-workspace-parameters.md) Workspace parameters

*Not decided* ([Not decided](0878-workspace-parameters.md#not-decided)):

- Whether a kind should be more than a preset: a component could declare one (a manifest's `kind`), with its types, features and parameters, where the core's table holds only the notes kind now.
- Whether a parameter set in the file may contradict the kind's preset (it may now: the file wins), or a kind should fix some of its parameters.

### [0879](0879-settings-on-a-phone-a-list-then-a-section.md) Settings on a phone: the list of sections, then a section

*Not decided* ([Not decided](0879-settings-on-a-phone-a-list-then-a-section.md#not-decided)):

- Whether the phone's back gesture (the browser's back, the Android back button) should take the list back before it closes the window, as the browser trail does for a page opened in a section.

### [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) Workspaces hidden from the menu, and those on your other devices in Settings › You alone

*Not decided* ([Not decided](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md#not-decided)):

- Hiding the open workspace: leaves it in the menu until another is opened.

### [0900](0900-a-testers-fifth-round-second-quick-batch.md) A tester's fifth round: the second quick batch

*Not decided* ([Not decided](0900-a-testers-fifth-round-second-quick-batch.md#not-decided)):

- What the rest of the tester's 814 MB is (item 7), on their Mac: the kept folder and the people's histories measured there.

### [0902](0902-a-testers-fifth-round-third-quick-batch.md) A tester's fifth round: the third quick batch

*Not decided* ([Not decided](0902-a-testers-fifth-round-third-quick-batch.md#not-decided)):

- What was off-centre in the tester's picture of a caret beside "Surf".

### [0910](0910-the-first-screen-loads-less.md) The first screen loads less: what it does not draw comes when first used

*Later* ([Later](0910-the-first-screen-loads-less.md#later)):

- YAML's parser is in the page twice (the app's, 94 kB, and format-pandoc's contract's), as format-pandoc's page half carries its own copy of the modules its contract has; and zod (94 kB) is read for the components'…
- The components' `styles`, 0.37 MB of the first script, are all put on the page as it starts, a component's with it whether its views are shown or not.

### [0930](0930-fewer-words-everywhere.md) Fewer words everywhere: a budget for each place, plain words, and the rest behind (?) or said with the error

*Not decided* ([Not decided](0930-fewer-words-everywhere.md#not-decided)):

- Whether a (?) on a phone, where nothing is pointed at, should open as a sheet.

*Later* ([Later](0930-fewer-words-everywhere.md#later)):

- The host's refusals of under a dozen words, and those it was not plain a page shows, were not gone through one by one.
- The components have no (?) of their own (HelpTip is the core client's): what was cut from them was shortened or dropped, not moved.
- The wiki's running text still says kept in step where it describes syncing in its own words.

### [0955](0955-recent-files-first-in-go-to-file.md) Recent files first in Go to file

*Later* ([Later](0955-recent-files-first-in-go-to-file.md#later)):

- Going to a heading inside a document (`#` then the heading), as 0157 leaves it.

### [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) The page and the app hold what they are given: books scrubbed, diagrams fetching nothing, the page never framed

*Later* ([Later](0972-the-page-and-the-app-hold-what-they-are-given.md#later)):

- Other zips read whole, by the person's own choice rather than a member's: a Notion export's parts (`components/import-notion/src/recognize.ts`), a zip offered to Import (`components/import/src/choose.ts`), and a…
- A diagram's label that is CSS text (`url(https://…)` written as words) is refused with the rest; and a Mermaid of a later version may bring other ways to load a picture.

### [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) A document's room asked for at once, and a first screen before the page's code has run

*Later* ([Later](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md#later)):

- The words before the app is drawn are English, and in the system's light or dark, not the person's language, theme or own choice of light or dark: those are read by the page's code.
- A document's tab still waits for the file list before its editor is mounted (its type is the list's to say): the type kept with the tab would let the asking start with the page.

### [1008](1008-the-main-panels-drawn-by-the-core.md) You, Document, Workspace and Host are drawn by the core; components give them choices and fields

*Not decided* ([Not decided](1008-the-main-panels-drawn-by-the-core.md#not-decided)):

- A header whose text is not YAML: the form's Edit as YAML, and a structured value, are YAML's.

### [1009](1009-components-settings-by-topic.md) Components' settings by topic, in the Settings sidebar

*Not decided* ([The question](1009-components-settings-by-topic.md#the-question)):

- Settings has two kinds of thing in it.
- Most components are only a switch.

*Not decided* ([Not decided](1009-components-settings-by-topic.md#not-decided)):

- Whether Connections is the right word: it holds your library's sources, your devices, your sites and your backups, and not the servers a workspace syncs with.
- Whether Read aloud is looked for in Settings enough to be a topic of its own.

### [1023](1023-a-testers-reports-of-24-december.md) A tester's reports of 24 December: a link within its sentence on a phone, a document opened from Document settings, a document being made in its place

*Not decided* ([Not decided](1023-a-testers-reports-of-24-december.md#not-decided)):

- What makes the iPhone's app "unbearably and unusually laggy" for the tester, on an older phone.
- The sidebar on a phone opening behind the page, the page slid aside, in place of over it (0294): the tester asked twice.

### [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md) The iPhone's page kept as its host starts again, and a new document written in at once

*Later* ([Later](1036-the-iphones-page-kept-as-its-host-starts-again.md#later)):

- Tried on an iPhone: left and come back to, with a document open and something half typed; and a document made from a set, the keyboard staying up.
- A set's documents read again only where they changed: the host reads each of them for every answer, one to two seconds for four hundred on a phone, and up to ten as the app starts.
- A set's last rows kept from one start of the app to the next.
- What makes typing slow on an older iPhone: its log is needed.

### [1086](1086-connections-a-line-each.md) Connections a line each, a workspace's own links with the workspace, Tablets, and a site given a workspace

*Later* ([Later](1086-connections-a-line-each.md#later)):

- A tablet's folders linked to a workspace, among its settings as its sites are: they are seen and unlinked in Tablets.

### [1093](1093-a-change-to-your-settings-as-its-steps.md) A change to your settings is what was changed, not the list it is in

*Later* ([Later](1093-a-change-to-your-settings-as-its-steps.md#later)):

- Two devices that each change your shortcuts (or another setting dated whole) while apart still keep only the later one's when their settings meet: the file dates the list, not each entry.
- What the audit found that costs time and loses nothing: a look at every loose object each time housekeeping is asked for, and many packs gathered at once in a single call.

## Rendering, export and publishing

### [0093](0093-order-and-compile-over-folders.md) Order and Compile over folders

*Later* ([Not yet](0093-order-and-compile-over-folders.md#not-yet)):

- A folder's top level as real parts in a LaTeX PDF (`--top-level-division=part`); a heading other than the folder's name; R Markdown's chunks run when compiled; a book's other settings (later: author, a table of…

### [0107](0107-rendering-without-podman.md) Rendering Markdown without Podman

*Later* ([Not yet](0107-rendering-without-podman.md#not-yet)):

- A native pandoc instead of the WebAssembly build, for speed or a version of one's own.
- LaTeX without Podman.
- `.qmd` rendered at all.

### [0113](0113-typst-sealed-in-webassembly.md) Typst sealed in WebAssembly

*Later* ([Not yet](0113-typst-sealed-in-webassembly.md#not-yet)):

- typst.ts 0.8.0, when released.

### [0268](0268-pages-published-from-a-server.md) Pages published from a server, for anyone with the link

*Later* ([Not yet](0268-pages-published-from-a-server.md#not-yet)):

- A setting of the owner's: turning publishing off for the workspace, or keeping it to admins: an operation of its own, under later rules.
- R Markdown: A server runs no code.
- Review before a comment is shown (`reviewed`): a member's `moderating` annotation approving it.
- Search engines, a publication's own address (`/p/my-essay`), a link that ends on a date, a book compiled from a folder (0093) published as one.
- Copying a visitor's comment into the workspace: for good, as a member's, so it outlives the server.

### [0471](0471-export-styles.md) Export styles: how a document looks to its readers, in every format

*Not decided* ([Not decided here](0471-export-styles.md#not-decided-here)):

- Whether an export with no style keeps pandoc's look or takes a Kuraa look of its own (IBM Plex): it keeps pandoc's until the owner says otherwise; the starting styles (step 3) offer Kuraa's.
- Kuraa's bundled faces in a PDF: they are WOFF2 split by script, which Typst cannot read; a PDF takes them once they are fetched as OpenType, as Typst's own fonts are (0135).
- R Markdown, rendered by R's own script (0041): styles reach it later.
- LaTeX PDFs, made where code runs: with R Markdown.

## Running code

### [0081](0081-what-outputs-were-made-from.md) What an output was made from

*Later* ([Not yet](0081-what-outputs-were-made-from.md#not-yet)):

- Runs have the record, but nothing in the app offers their files yet.
- Making an output again from the zip is by hand: unzip, open, render.

### [0842](0842-a-sessions-state-named-and-kept.md) A session's state named, and kept

*Not decided* ([Not decided](0842-a-sessions-state-named-and-kept.md#not-decided)):

- Whether a chunk's own option should keep or not keep its state (knitr's `cache = TRUE` is close), beside the budget.
- Whether "ran out of order" should be quieter where the only runs since were of the chunk itself or below it (editing a plot and running it again, where the state above it was not kept): exact now, it may be too loud.

*Later* ([Later](0842-a-sessions-state-named-and-kept.md#later)):

- Kept states saved to disk, as knitr's cache does, so they outlive a restart.
- Which chunks use what another defines (knitr's `autodep`), to say "probably unaffected" of a chunk below a change.

### [0978](0978-whose-device-on-a-shelf.md) Whose device on a shelf: a clearing counts where its person may change, a run shown as by them

*Later* ([Later](0978-whose-device-on-a-shelf.md#later)):

- A run made on a device for another person (asked of another device, or a server's that runs for others) is shown as by the device's person, or by the server's name, no longer by the person who asked.
- Which clearings count is weighed again as outputs come; a change of permissions alone is seen at the next one.

## Sync, history and backups

### [0028](0028-peers.md) Devices of one workspace sync with each other, without a server

*Later* ([Not yet](0028-peers.md#not-yet)):

- The DHT's bootstrap nodes are Hyperswarm's public ones unless `--bootstrap host:port` names others.

### [0048](0048-shared-workspaces-always-sync.md) A shared workspace always syncs; syncing is not a setting

*Later* ([Not done](0048-shared-workspaces-always-sync.md#not-done)):

- A switch the other way, pausing syncing for a shared workspace (on a metered connection, say), would be a real setting.

### [0049](0049-joining-on-slow-networks.md) Joining keeps its connection, devices find each other again by events, and joining says how it is going

*Later* ([Not done](0049-joining-on-slow-networks.md#not-done)):

- Saying why a device is offline: in Devices (the last error, the kind of network), and keeping the desktop app's log in a file.
- Fewer connections than every device to every other,: for workspaces of many devices: git and rooms already pass work on through devices in between.

### [0050](0050-networking-review.md) Devices connect through each other's relays, on the local network, and on one DHT node per computer; links carry no secret, which is made anew on a removal; membership is what the records say

*Later* ([Not done](0050-networking-review.md#not-done)):

- Fewer connections than every device to every other,: for workspaces of many devices: not needed at this size (Hyperswarm allows 64 connections to a node by default).
- A relay offered by a member is only as reachable as that member's network; there is no choice by measured speed.

### [0053](0053-reaching-each-other.md) Devices reach each other through each other, over TCP to a server, and over one link per pair of computers; and say how they are connected

*Later* ([Not done](0053-reaching-each-other.md#not-done)):

- Telling a relayed connection from a direct one: in Devices: HyperDHT does not say.
- Choosing a relay or a device to go through by how fast it is
- Joining through a tunnel: a device joining reaches a member directly, by a relay, or over TCP; not yet through another device.

### [0077](0077-one-leader-per-room.md) A room is one session, with one leader

*Later* ([Not done](0077-one-leader-per-room.md#not-done)):

- Edits not yet committed when the network parts are in both sides' rooms, and both sides commit them.
- A device that does not lead a room renders its file as last committed, not as being typed.

### [0115](0115-a-personal-backup.md) The online copy is a personal backup

*Later* ([Not done here](0115-a-personal-backup.md#not-done-here)):

- A branch new to this device: is still taken as it comes, from a backup as from a device (`Host.bringBranch`: no history of it here to judge against).

### [0208](0208-what-a-kuraa-must-know.md) What a Kuraa must know to change a workspace

*Not decided* ([Not decided](0208-what-a-kuraa-must-know.md#not-decided)):

- A person bringing a workspace up to date ("Bring this workspace up to date" in Settings): one commit, by them, rewriting what is still written in a form from before (0207's old field names), offered once the file…
- Saying which version to update to: The file names what is needed, not which release brought it.

### [0222](0222-kuraa-makes-its-own-merges.md) Kuraa makes its own merges (merge version 8)

*Later* ([Not done](0222-kuraa-makes-its-own-merges.md#not-done)):

- A file renamed and changed outside Kuraa (in a terminal, another git program) is not followed: the other side's change to it is kept under the old name, beside the renamed file.
- A folder renamed outside Kuraa: files the other side added in it stay in the old folder.

### [0227](0227-libgit2-in-the-host.md) libgit2 in the host

*Later* ([Not yet](0227-libgit2-in-the-host.md#not-yet)):

- Upstream: Not offered yet; until it is, and taken, Kuraa builds its own.
- Negotiation: is simpler than git's: a device says the tips of its refs, not every commit it has, so a commit it got from a third device may be sent again.

### [0247](0247-merge-version-9.md) Merge version 9: what both started from, blocks moved, prose rewrapped

*Later* ([Not done](0247-merge-version-9.md#not-done)):

- A block moved and changed on the same side, then changed on the other: not followed (its text is not the same), merged as before.
- A paragraph split or joined: on one side and changed on the other: the blocks do not line up, so most often a conflict.
- Conflicts the size of a paragraph: one word both changed differently makes the whole block a conflict.
- Moves and renames outside Kuraa, of files (0222) and of folders: as before.

### [0263](0263-devices-sync-with-a-phone.md) Devices sync with a host under Bare, as on a phone

*Later* ([Not yet](0263-devices-sync-with-a-phone.md#not-yet)):

- Joining when the inviting device is a server, and seats, under Bare: not tried.

### [0281](0281-libgit2-carried-by-the-app-and-the-server.md) libgit2 carried by the desktop app and the server

*Later* ([Not yet](0281-libgit2-carried-by-the-app-and-the-server.md#not-yet)):

- The host's whole suite on a Mac and on Windows, with either git.

### [0283](0283-libgit2-and-packs-the-default.md) libgit2 and packs the default; devices from 0.20 on

*Later* ([Not yet](0283-libgit2-and-packs-the-default.md#not-yet)):

- 0248's remaining gaps without a git program: credentials for online copies, GPG signing, serving `/git`, pruning.

### [0286](0286-kuraa-serving-clones.md) Kuraa serving clones without the git program

*Not decided* ([The question](0286-kuraa-serving-clones.md#the-question)):

- A host serves a workspace to git itself at `/w/<id>/git` (`git clone`, `git fetch`, `git push`), through the git program's `http-backend` (0248).

### [0327](0327-a-phone-syncs-in-the-background.md) A phone syncs in the background, and how fast its host is

*Later* ([Not yet](0327-a-phone-syncs-in-the-background.md#not-yet)):

- A round tried on the iPhone by the system's own schedule, over days: how often iOS gives one, and whether 25 seconds suffice for a workspace that has changed a lot.
- A commit's index and tree, the rest of a new file's time in a large workspace: libgit2 writes the whole index for each commit.

### [0373](0373-files-changed-outside-committed.md) Files changed outside the app are committed, and so synced

*Later* ([Not done](0373-files-changed-outside-committed.md#not-done)):

- An empty folder made in the file browser: is not synced: git keeps files, not folders.

### [0383](0383-a-phone-keeps-a-personal-backup.md) A phone keeps a personal backup

*Later* ([Not done here](0383-a-phone-keeps-a-personal-backup.md#not-done-here)):

- A key the phone makes (way 4), for someone who wants no token.

### [0400](0400-waking-a-phone-to-sync.md) Waking a phone to sync

*Later* ([D · Later, on top of B: notifications by push](0400-waking-a-phone-to-sync.md#d--later-on-top-of-b-notifications-by-push)):

- A visible push for 0391's notices (a comment on yours) while the phone sleeps, its words sealed for the phone (a notification service extension opens them on the phone; the relay and Apple see only sealed bytes).

### [0404](0404-status-lists-freed-at-once.md) libgit2's status lists freed at once

*Later* ([Left](0404-status-lists-freed-at-once.md#left)):

- Why the host asks for status about every few seconds while nothing is edited: measured, it may be asked less.

### [0421](0421-one-object-database-per-repository.md) One object database per repository opened

*Later* ([Left](0421-one-object-database-per-repository.md#left)):

- Why `odb()` is never collected is es-git's, as 0404's was; another of its methods returning a wrapper per call (`index()`, `config()`, `revwalk()`) may hold memory alike.

### [0461](0461-your-workspaces-say-how-far-heard.md) Your workspaces offered where one is added, saying how far this device has heard

*Not decided* ([Not decided](0461-your-workspaces-say-how-far-heard.md#not-decided)):

- Noting sooner: The computer holding a workspace notes it as it opens, as your settings change and every five minutes.

### [0464](0464-offered-from-devices-still-about.md) Your workspaces offered from the devices still about, said as a copy from them

*Not decided* ([Not decided](0464-offered-from-devices-still-about.md#not-decided)):

- Telling an app installed again from the device it was before (the same phone): nothing both keep is known to this design; two weeks, or Remove…, settle it.
- Whether a device not heard from in a long while should be offered for removal in Settings › You.

### [0534](0534-adding-a-workspace-says-how-it-goes.md) Adding a workspace says how it goes

*Not decided* ([Not decided](0534-adding-a-workspace-says-how-it-goes.md#not-decided)):

- A copy's failure after its request was cut (a proxy's timeout on a long request) is still said only by its disappearing from the menu.

### [0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md) A repository Kuraa made, deleted with its backup where you tick it

*Not decided* ([Not decided here](0544-a-repository-kuraa-made-deleted-with-its-backup.md#not-decided-here)):

- Removing a workspace: from your list offers no deletion: it leaves its folder on this computer, and your other computers keep it and its backup.

### [0651](0651-sync-noticed-again-once-back-online.md) Back online, sync is reached at once and its warnings taken away

*Not decided* ([Not decided](0651-sync-noticed-again-once-back-online.md#not-decided)):

- Whether other kinds (a comment answered, an update installed) should be taken away too: none is "over" as sync trouble is.

### [0666](0666-the-light-says-how-it-syncs.md) The light says how the workspace syncs

*Not decided* ([Not decided](0666-the-light-says-how-it-syncs.md#not-decided)):

- Whether a red light that lasts should also be said in the app, not only by the system's notification.

### [0724](0724-thin-packs.md) Thin packs: a changed file sent as its change

*Later* ([Later](0724-thin-packs.md#later)):

- Deltas against the same path in the first parent only.

### [0739](0739-libgit2-on-a-few-workers.md) libgit2 on a few workers, each folder on one

*Later* ([Later](0739-libgit2-on-a-few-workers.md#later)):

- What remains of a workspace's opening is mostly starting to sync (1.0–1.6 s), little of it git.

### [0741](0741-the-workspace-shown-opened-first.md) The workspace shown opened first, and read from disk as it opens

*Later* ([Later](0741-the-workspace-shown-opened-first.md#later)):

- The half second before the page is drawn: the app's start and the host's (not yet measured), the page's own code.

### [0744](0744-a-workspaces-health-in-settings-workspace.md) A workspace's health in Settings › Workspace

*Not decided* ([Not decided](0744-a-workspaces-health-in-settings-workspace.md#not-decided)):

- Whether the thresholds hold: three `base` records a day, and 50 records a day more than the week before, are a start, to be set again once the owner's workspaces have been counted.

*Later* ([Later](0744-a-workspaces-health-in-settings-workspace.md#later)):

- Health and How it is kept for everyone in the workspace, not its owner and admins alone.
- Removals waiting on someone's confirmation, said in Health, once the page knows who must still confirm.
- How much each device has sent and taken while syncing: nothing counts it now.
- The sync light warning of records growing unusually fast, as it warns of a sync failing.
- Which files make a large history large, and a way to make it smaller (0742's Later).
- The same for each workspace a server holds, in the server's settings, for its owner (0638).

### [0745](0745-what-kuraa-writes-by-itself.md) What Kuraa writes by itself, held to one set of rules

*Later* ([Later](0745-what-kuraa-writes-by-itself.md#later)):

- A test of two devices that disagree (one pinned where the other is not, one counted out where the other counts it in), failing where either keeps writing: the two-device test of 0731 is one such case.

### [0756](0756-past-versions-of-large-files-fetched-when-opened.md) Past versions of large files fetched when opened

*Not decided* ([Not decided](0756-past-versions-of-large-files-fetched-when-opened.md#not-decided)):

- A computer as a whole copy, and the last one kept by the policy: Set aside by the owner for now: a choice of each device's in the policy, signed by its person, would name computers that keep everything, and let the…
- Marking the repository as git's own partial clone, so the git program's housekeeping and serving work on a device that let go.
- Current files fetched when opened too: Not now (What is decided).

*Later* ([Later](0756-past-versions-of-large-files-fetched-when-opened.md#later)):

- Fetching ahead: past versions likely to be opened (a document's history being read back) fetched before they are asked for.

### [0769](0769-packs-that-leave-past-versions-out.md) Packs that leave past versions out

*Later* ([Later](0769-packs-that-leave-past-versions-out.md#later)):

- How long fetched versions are kept, as a setting, if asked for: 30 days for now.

### [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md) What a copy and a backup say of how they stand

*Not decided* ([Not decided](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md#not-decided)):

- A phone back from the background shows its links as they were until they time out (15 seconds without word).

### [0788](0788-a-workspace-from-a-repository.md) A workspace from a repository

*Not decided* ([Not decided](0788-a-workspace-from-a-repository.md#not-decided)):

- Offering, once it is copied, to keep the repository as the workspace's personal backup (with a token that may push).

### [0789](0789-one-of-your-workspaces-from-its-server.md) One of your workspaces from its server

*Not decided* ([Not decided](0789-one-of-your-workspaces-from-its-server.md#not-decided)):

- Offering a workspace in your list that no computer of yours holds any more and no backup keeps, where a server may hold it: the list does not know which servers hold what without opening the entry's records, and an…

### [0800](0800-a-move-made-in-the-file-browser.md) A move made in the file browser is a move: what is kept beside a document goes with it

*Not decided* ([Not decided](0800-a-move-made-in-the-file-browser.md#not-decided)):

- Putting what was left with a document, by hand: A person may rename their own annotation file and a document's own files' folder in the app; others' annotation files are taken by the gate only with their document's…

*Later* ([Later](0800-a-move-made-in-the-file-browser.md#later)):

- By a document's id (0182's `kuraa-document-id`): a document edited and renamed at once, matched by the id in its header where it has one.

### [0807](0807-edits-signed-by-their-device-and-what-links-hold.md) Edits in a room signed by their device; what a node's links hold, together and while joining

*Not decided* ([Not decided](0807-edits-signed-by-their-device-and-what-links-hold.md#not-decided)):

- A device joining lets more links wait to be let in than `MAX_UNACCEPTED` (node.ts skips the count while joining), each now bounded: a bound on how many is the open question.

### [0829](0829-carrying-apart-from-past-versions.md) Carrying apart from past versions

*Not decided* ([Not decided](0829-carrying-apart-from-past-versions.md#not-decided)):

- Whether a person may still choose that a device carry nothing for others (a phone short of room), as a setting of its own, named for what it does, and shown to the workspace's owner in Health as a device that carries…

### [0832](0832-no-step-taken-on-a-guess.md) No step taken on a guess

*Not decided* ([Not decided](0832-no-step-taken-on-a-guess.md#not-decided)):

- Whether a folder set aside by a server's start is said anywhere but its log (`server list`, the status page).

### [0834](0834-what-differs-between-two-trees-by-libgit2s-diff.md) What differs between two trees, by libgit2's diff

*Later* ([Later](0834-what-differs-between-two-trees-by-libgit2s-diff.md#later)):

- libgit2's cache of trees (`GIT_OPT_SET_CACHE_OBJECT_LIMIT`, 4 KiB for trees by default) raised, so that a large folder is not inflated again at each read: what both ways of reading spent most of their time on.

### [0846](0846-a-copy-holds-the-workspaces-history.md) A copy holds the workspace's history, or waits for it

*Later* ([Later](0846-a-copy-holds-the-workspaces-history.md#later)):

- Why the local network did not carry the first copy: The case above was two computers on one network; the first fetches between them failed (the stream ended before its frame), and an earlier pairing by words found no…

### [0850](0850-joining-through-the-workspaces-server.md) Joining through the workspace's server

*Not decided* ([Not decided](0850-joining-through-the-workspaces-server.md#not-decided)):

- A relay known to the app (the owner's servers, named by default), for workspaces with no server and for the words of a workspace with none.
- A waiting room: a joining device leaves its request at the workspace's server, and an admin's device lets it in the next time it is online, so that the two need not be online at once.

*Later* ([Later](0850-joining-through-the-workspaces-server.md#later)):

- The relay's limit of 128 connections at once, for a server with many members, once it is seen to be reached.

### [0859](0859-a-rotated-key-packs-in-a-new-log.md) A rotated key packs in a new log

*Later* ([Later](0859-a-rotated-key-packs-in-a-new-log.md#later)):

- The old log stays in the device's own store, and on its carriers, while its person reads the space.

### [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md) Damaged commits, trees and packs mended from the whole history

*Not decided* ([Not decided](0860-damaged-commits-and-packs-mended-from-the-whole-history.md#not-decided)):

- Whether a device should say "I have these" for the commits whose whole reach it has just read whole, so that the pack is smaller than the whole history.

### [0861](0861-a-phones-round-syncs-with-its-backup.md) A phone's round in the background syncs with its backup too

*Not decided* ([Not decided](0861-a-phones-round-syncs-with-its-backup.md#not-decided)):

- Whether a round should reach the backup before the devices where none of them has been seen for a long while (the laptop shut for the weekend): the devices are waited on until the last eight seconds now.

*Later* ([Later](0861-a-phones-round-syncs-with-its-backup.md#later)):

- Tried on the iPhone over days: how often a round reaches the backup in its time, from the round lines.

### [0864](0864-repositories-let-go-of-are-collected.md) Repositories let go of are collected

*Not decided* ([Not decided](0864-repositories-let-go-of-are-collected.md#not-decided)):

- Whether es-git should tell V8 what each repository holds (napi's external memory), so V8 collects them by itself, or free a walk at once (as 0404 did for status lists): either is a new libgit2 build (0281), and…
- The same on phones: Bare has no `gc()` to call.

### [0865](0865-a-device-whose-git-is-busy-leads-no-session.md) A device whose git is busy leads no session

*Later* ([Later](0865-a-device-whose-git-is-busy-leads-no-session.md#later)):

- A lead handed on that no device takes: Handing the lead on at a busy git's first look (After a review) left seed 33's session with no leader in 2 of 7 runs: found why, and fixed, the first look can come.
- One say of whether a device can lead: Three now say it, apart: `cannotSave` (room-sessions.ts), a led room's `paused` and the host's `gitPaused` (rooms.ts).

### [0866](0866-a-merger-that-merges-nothing-is-passed-over.md) A merger that merges nothing is passed over

*Not decided* ([Not decided](0866-a-merger-that-merges-nothing-is-passed-over.md#not-decided)):

- A merger that merges differently (another version of kuraa, 0071) is passed over too, after the same wait.

### [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) Pairing words of your own go through your relays, and a link with no server says so

*Not decided* ([Not decided](0867-pairing-words-of-your-own-go-through-your-relays.md#not-decided)):

- A relay known to the app (0850's open item) for someone with no server at all: words of their own, and workspaces with none, still go direct only.

### [0868](0868-sealed-packs-on-refs-of-their-own.md) Sealed packs on refs of their own

*Not decided* ([Not decided](0868-sealed-packs-on-refs-of-their-own.md#not-decided)):

- Whether a reader keeps the chains of spaces it reads, which it holds plain too, or only its own, leaving the rest to carriers.
- What, in the trial, says sealed refs are ready to be the one way: weeks of use in a workspace with a phone, a computer and a server, nothing a carrier said it held missing, and step 1's measures borne out.
- Whether a git host that is no one's device (a personal backup's kind of server) could carry sealed refs for a whole workspace, unable to check signatures, readers judging all as they take it in.
- What becomes of work in a log that nothing merges (part 6: a history begun apart by a device that was joining), before part 7 takes out the code that reads it.
- Whether the chain of a device whose key was cut goes once a base holds it, its person reading the space still.

*Later* ([Later](0868-sealed-packs-on-refs-of-their-own.md#later)):

- A let-go version fetched back from the sealed copies: A device that let a past version go (0756) finds its copy by the envelopes it opened (`sealed-copies.json`) and fetches that copy's parts from any device holding…
- A `git clone kuraa::…` remote helper that opens a sealed repository with a device's keys (0073, Elsewhere).

### [0892](0892-merge-version-12-fewer-conflicts-kept.md) Merge version 12: fewer conflicts kept for nothing

*Not decided* ([Not decided](0892-merge-version-12-fewer-conflicts-kept.md#not-decided)):

- Where both sides put in blocks at one place, the two sides' own come in the order of their text.

### [0896](0896-behind-since-the-oldest-work-it-lacks.md) Behind since the oldest work it lacks

*Not decided* ([Not decided](0896-behind-since-the-oldest-work-it-lacks.md#not-decided)):

- Folds that did not follow the tester: Folds follow you with your settings (0379), seats included (0384).

### [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md) A fetch waits to be let in, and a refusal says why

*Later* ([Later](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md#later)):

- Whether links are replaced often (a phone waking, a device reached by two routes): the log now says.

### [0927](0927-a-first-copy-shows-how-far-it-has-come.md) A first copy shows how far it has come

*Not decided* ([Not decided](0927-a-first-copy-shows-how-far-it-has-come.md#not-decided)):

- How fast: A rate and the time left could be said from the same count; left out until a copy shows whether the bytes come evenly enough for a time left to be true.

*Later* ([Later](0927-a-first-copy-shows-how-far-it-has-come.md#later)):

- The sealed pack logs: A workspace sealed before sealed refs (0073) has its history replicated as pack logs, whose blocks are not counted: its copy shows the band as before, without a bar.

### [0961](0961-a-copy-that-cannot-fill-says-why.md) A copy that cannot fill says why, and sealed refs wait to be let in

*Not decided* ([Not decided](0961-a-copy-that-cannot-fill-says-why.md#not-decided)):

- Why the laptop held the server back after letting it in, which needs the laptop's log of 19–20 Dec.
- Whether a joining server, which has a public address, should announce the link's topic as well, so that members' devices dial it rather than it them.

### [0962](0962-health-says-a-device-not-in-step.md) Health says a device not in step: no history in common

*Later* ([Later](0962-health-says-a-device-not-in-step.md#later)):

- Kept across a restart: The fact is known from what a device sent since Kuraa started.

### [0966](0966-names-from-other-devices-taken-one-way.md) Names from other devices taken one way everywhere

*Later* ([Later](0966-names-from-other-devices-taken-one-way.md#later)):

- Other places that turn a backslash into a slash in a path (commit-files.ts and repositoryLibgit.ts `workspacePath`, worktree-paths.ts) are reached only by paths the host has already resolved, so no longer by one with…

### [0968](0968-the-git-program-runs-nothing-a-repository-names.md) The git program runs nothing a repository names, and a site's token goes to that site alone

*Not decided* ([Not decided](0968-the-git-program-runs-nothing-a-repository-names.md#not-decided)):

- Whether a commit made where the person's own settings ask for signing should be signed by the program (`-S`).

*Later* ([Later](0968-the-git-program-runs-nothing-a-repository-names.md#later)):

- The git program's `http.<url>.sslVerify`, `http.<url>.proxy`, `http.<url>.extraHeader`, `http.<url>.cookieFile` and `http.<url>.curloptResolve` are still read from a repository's settings when it fetches or pushes:…
- A push to the host's `/git` (the owner's alone, with the host's access code) checks the files out in place (`receive.denyCurrentBranch=updateInstead`), with the repository's filters (`filter.<driver>.smudge`).
- A repository's `url.<x>.insteadOf` still rewrites a backup's address, for both gits: nothing it can rewrite to runs a program now, and the token goes only to its site, but the backup may go elsewhere than the address…
- `git commit-tree` has not signed by `commit.gpgSign` since git 2.9 (2016), so a host with the git program has never signed its commits by the person's git settings, though 0248 and the wiki say it does.

### [0970](0970-what-a-device-serves-and-what-it-takes-first.md) What a device serves, and what it takes first

*Not decided* ([Not decided](0970-what-a-device-serves-and-what-it-takes-first.md#not-decided)):

- Which first history a device prefers where two members offer different ones that both pass: the first that passes, as a join's sources have always been taken in turn.

*Later* ([Later](0970-what-a-device-serves-and-what-it-takes-first.md#later)):

- A whole first history judged where there is no tip to judge from (a member's, by a link that says none) costs a walk of every commit; measured nowhere yet.

### [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) The gate and commits: a commit bound to its workspace, a merge judged against each side, the format file its admins', a session's views from writers

*Not decided* ([Not decided](0975-the-gate-and-commits-bound-to-their-workspace.md#not-decided)):

- Commits from before this release, judged whole or naming no policy: Someone in two workspaces with Bo can still bring Bo's older commits of the other into a history judged whole here (a space they make, whose first…
- Older history judged commit by commit: A commit from before this release naming operations no device holds (from before the fresh start, or a claim) that a device takes in for the first time onto history it holds (an…
- A workspace claimed (0753) keeps its ID: A commit made in the copy left behind, after the claim, names the same workspace: caught by the policy it names (the old one's, never held in the claim), unless the history is…

*Later* ([Later](0975-the-gate-and-commits-bound-to-their-workspace.md#later)):

- A name taken out of `.kuraa/format.json` comes back: from any copy that still has it, as the file merges as the union of its sides' names (0208).
- A name its admins' hosts have not written yet: Where someone not an admin turns a component on, or updates to a Kuraa with a new name of the core's before any admin does, their host no longer writes the name into the…
- A history judged whole that holds an older change to the file by someone not an admin (a copy taken by a link from before links said their tip; a merge of the file made by another version of merging, by a member) is…

### [0977](0977-this-computer-not-dialled-at-another-devices-word.md) This computer not dialled at another device's word

*Later* ([Later](0977-this-computer-not-dialled-at-another-devices-word.md#later)):

- A server and a desktop on one computer, the server with `--public-address localhost` (or this computer's own address): the desktop no longer dials the server at that address, and finds it by the local network or the…
- A server device, after its copy, keeps the server's own `127.0.0.1` address only while its node runs; once the server's hello names its public address (where the server has one), and after a restart, it holds that…

### [0985](0985-a-lost-device-looked-for-in-a-moment.md) A lost device looked for in a moment, a network change acted on, and a page that asks in airplane mode

*Not decided* ([Not decided](0985-a-lost-device-looked-for-in-a-moment.md#not-decided)):

- A time limit on what the page asks of its host.
- Whether libudx's watch of the interfaces says anything on iOS; step 2's word from the app does not wait on it.

*Later* ([Later](0985-a-lost-device-looked-for-in-a-moment.md#later)):

- "Connection lost" shown where the host is busy, not gone.
- A phone on cellular whose only other device is a computer at home has no relay to go through.
- A room that forks while its devices are apart and moves over when they meet: the document opened again.
- The network sim's steps 3 and 4 (0921), where steps 2 and 3 here could be tried end to end.

### [0995](0995-warnings-the-colour-says-what-it-does.md) Warnings: the colour says what it does, the words what to do

*Later* ([Later](0995-warnings-the-colour-says-what-it-does.md#later)):

- A button on the light's lines where the warning has one (Update Kuraa, Your servers), as Health has.

### [1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md) A lost device's sealed chain read after a recovery; no second store of your settings where the first copy fails

*Later* ([Later](1018-a-cut-keys-chain-read-and-no-second-settings-store.md#later)):

- Each try copies from the one device that vouched (or the server a recovery found).
- A try looks for two minutes of every three while none is open.

### [1032](1032-a-device-turned-away-waits-and-says-so.md) A device turned away is met less and less often, and the one that turned it away says so

*Not decided* ([Not decided](1032-a-device-turned-away-waits-and-says-so.md#not-decided)):

- A device whose records say a member knows it, where that member lost those records (its folder put back from before, say): it shows the link it joined by without the link's key's word, and is told to go before it can…

### [1035](1035-reconnect-answered-before-syncing-starts-again.md) A device reconnected by its words says so before its syncing starts again

*Not decided* ([Not decided](1035-reconnect-answered-before-syncing-starts-again.md#not-decided)):

- What your settings' syncing waited for as it closed on the iPhone: its log says, the next time (4).

### [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) Joining, leaving and coming back on one set of rules

*Not decided* ([Not decided](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md#not-decided)):

- Whether a workspace's primary device follows its owner's devices by itself, now that it names a device that lasts, or a policy that needs none (step 5).
- A device with no internet on a local network finds the others there by the workspace's secret still (the local network's key): one that missed two secrets is not found there until it has been online once.
- Whether a second device of yours may add and remove devices, so that the one keeping your identity is not the only one that can.

*Later* ([Later](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md#later)):

- Two folders of one workspace on a device (a folder duplicated and opened as a device of its own), or a workspace and its fork, are under the device's one key and give the same tag: the first is answered for, the…
- A device removed while it had no link for a workspace, its connection held by another workspace, stays carried that workspace's sealed pack logs (ciphertext of later packs only) until the connection closes.
- Killed after a join finished and before it is listed, the folder is removed and joined again, which needs a member on though the device is in: with the journal.
- Step 1's rest, now that the folders of before are under the device's one key (3b).
- One connection for TCP and the local network too, and the `also` tunnels deleted.
- The limits before a device is let in (what it may send, how many wait) counted for a connection, not for each workspace on it.
- From a review of the branch (2026-12-25), proposed and not built: - One journal for a way in.
- An act that gives a device a new key of its own, for someone who needs to be rid of a person removed (what a key that lasts gives away, above).
- Before 1041 is built on it (the owner, 2026-12-26): the transport half as it stands tried as a build that is not published, on copies of the owner's and Mateo's real state, with a server among them; and the trial on…
- The trial on a copy of real state: `dev/scripts/trial-on-copy/` (its README says how the copy is made and kept apart, and how the Keychain is asked).
- A computer restored from a backup, or moved to a new one (found by the trial on a copy, 2026-12-26; older than this record): the logs sealed packs travel in (hypercore's, in each repository's `kuraa/pack-logs`) carry…
- No merge and no release (the owner, 2026-12-26) until the trials have run as tests against the branch, and the owner's and Mateo's devices have been carried once from a copy of their real state, with a server among them.

### [1066](1066-the-state-folder-sorted.md) What Kuraa keeps of a workspace on a device, sorted by what may be done with it

*Later* ([Later](1066-the-state-folder-sorted.md#later)):

- At 0.41, the carry and the reading of git's config in its place dropped.

### [1079](1079-a-phone-open-for-seconds-still-syncs.md) A phone open for seconds still syncs: a sealed part gone on with, keys left in their files, a report's refusal said as it is

*Later* ([Later](1079-a-phone-open-for-seconds-still-syncs.md#later)):

- Steps 1–3 tried on the owner's iPhone and server, once both run a build that has them.

### [1081](1081-history-read-through-a-little-at-a-time.md) A device's history read through a little at a time, and all at once only where its disk is in doubt

*Not decided* ([Not decided](1081-history-read-through-a-little-at-a-time.md#not-decided)):

- Whether a phone's host, run in the background while it charges (0400, A), should take steps one after another then, without the ten minutes between.

*Later* ([Later](1081-history-read-through-a-little-at-a-time.md#later)):

- A device leaving out what another has read: Devices already say which chains they hold; saying too "read through, sound, at this commit" would let a phone skip what a server or a computer read lately, and read in…
- A read that fails elsewhere in the host (a version opened, a pack made for another device) putting the history in doubt too: today it is found by the next day's light check, or the pass.
- A damaged object that no history reaches (left by a merge given up, say) is found by each pass, and each pass then checks in full, which finds nothing to mend: such objects taken out instead.

### [1087](1087-a-sets-file-merged-by-its-settings.md) A set's file merged by its settings, the later choice kept

*Not decided* ([Not decided](1087-a-sets-file-merged-by-its-settings.md#not-decided)):

- Who merges it: the Sets component, by a merge of its own for its file, or the core, by a rule for any file of settings a component keeps in a folder.
- What becomes of a property's options where both sides added some: both kept, or the later list whole.
- A device whose clock is wrong: its change may win or lose wrongly.

### [1088](1088-settings-written-as-something-changes.md) Your settings smaller, and written as something changes, not by the clock

*Later* ([Later](1088-settings-written-as-something-changes.md#later)):

- Loose objects beside large packs: stay until they weigh as much: 20 MB beside App Testing's 70.
- The old entries in the history: stay in it, as every past version does.

### [1089](1089-only-what-is-checked-is-deleted.md) Only what is checked is deleted, and in one way

*Later* ([Later](1089-only-what-is-checked-is-deleted.md#later)):

- A chain no device can mend, and no base here holds, keeps the sealed repository from being collected: it grows until then.
- What a kept pack still has, read back by Kuraa itself: libgit2 does not go on to a sound copy where the one in the pack is damaged, as git does, so it takes a step of its own.

## Identity, keys and permissions

### [0066](0066-permissions-without-a-centre.md) Who may read and change what, without a centre

*Not decided* ([Open](0066-permissions-without-a-centre.md#open)):

- Whether people working outside the app accept seeing only the public layer, or Kuraa should offer a command that shows all a person's spaces to plain git.

### [0110](0110-the-owner-reads-everything.md) The owner, and the workspace's servers, read everything

*Later* ([Not yet](0110-the-owner-reads-everything.md#not-yet)):

- Later models of who controls a workspace: owned by a server, several owners, federated.

### [0111](0111-people-first.md) People, each with a view of their own

*Later* ([Not yet](0111-people-first.md#not-yet)):

- Folding away computers not seen for months, in a person's view.

### [0292](0292-your-name-is-your-identitys.md) Your name is your identity's

*Later* ([Not done](0292-your-name-is-your-identitys.md#not-done)):

- A name is still not unique, nor checked against anyone's: two people may call themselves the same, told apart only by the tag.
- Commits keep the name their author went by then: someone who changes their name for good cannot take the old one out of a workspace's history.

### [0508](0508-people-who-only-read.md) People who only read, from a group and the Default permission

*Later* ([Not yet](0508-people-who-only-read.md#not-yet)):

- A person's own view (People) does not say whether they change things; Permissions does.

### [0578](0578-you-confirm-it-is-you-before-your-identity-signs.md) You confirm it is you before your identity signs

*Later* ([The secure chip, later](0578-you-confirm-it-is-you-before-your-identity-signs.md#the-secure-chip-later)):

- A P-256 key made in the Secure Enclave (`kSecAttrTokenIDSecureEnclave`, its access control `.privateKeyUsage` and `.userPresence`) signs inside the chip and asks for Touch ID itself, and cannot be copied.

*Later* ([Left](0578-you-confirm-it-is-you-before-your-identity-signs.md#left)):

- Trying the dialogs by hand, on a Mac, an iPhone and Windows (below).
- The vouch said with the identity in an act, rather than this device's own, is not needed for anything shown; the cutoff of keys a recovery dropped, in workspaces not reached in it (item 4).

### [0643](0643-passkeys-not-passwords.md) Passkeys, not passwords: an account approved on its server's page; no vaults

*Not decided* ([Not decided](0643-passkeys-not-passwords.md#not-decided)):

- A link back reaching the wrong window: on a device where several people are signed in, an ask for no identity (signing in) goes to the main window; elsewhere the code is typed.

### [0686](0686-a-new-identity-takes-a-lost-ones-place.md) A new identity takes the place of a lost one

*Not decided* ([Not decided](0686-a-new-identity-takes-a-lost-ones-place.md#not-decided)):

- The mark elsewhere: History, comments and authorship still show the old identity's name alone.

### [0687](0687-new-private-file.md) New private file, and the owner's list by audience

*Not decided* ([Not decided](0687-new-private-file.md#not-decided)):

- Search, links and graph views may still find the owner's not-listed files: only the file list (and what is chosen from it, as quick open) leaves them out.
- A New private folder: a folder's Permissions… may now leave its maker alone, but ＋ offers no such item.

### [0689](0689-continuity-carried-further.md) Continuity carried further

*Not decided* ([Not decided](0689-continuity-carried-further.md#not-decided)):

- History: Versions name their authors by the commits' author and co-author strings, which carry no identity: a lost identity's commits show the name it went by.

### [0694](0694-six-digit-codes.md) Six-digit codes, wrong passcodes counted for each address

*Not decided* ([Not decided](0694-six-digit-codes.md#not-decided)):

- Counting wrong passcodes across addresses (someone trying many), which the server's own limits on requests answer for now.

### [0709](0709-a-servers-keys-open-only-while-you-are-there.md) A server's keys open only while you are there

*Later* ([Later](0709-a-servers-keys-open-only-while-you-are-there.md#later)):

- Setting up accounts from the app asking for the server's recovery key, rather than saying it is missing.

### [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md) A device stated once and bound by number; server devices, one store each

*Later* ([Later](0713-a-device-stated-once-and-bound-by-number-server-devices.md#later)):

- Account calls over the DHT link the app has to that server (Not now, the owner, 2026-12-13): its handshake proves the device, and the time-and-once guard would go; the page and passkeys stay on HTTPS.

### [0719](0719-a-person-made-with-their-file.md) A person made with their file: one class for a person's keys, handed down

*Later* ([Later](0719-a-person-made-with-their-file.md#later)):

- The free functions' default (`file = personFile()`, about 55 of them): the command line and some 240 calls in the tests rely on it, and `SettingsKeys`' `person?`, whose tests switch `KURAA_PERSON` between two…
- The files beside a person's, one list: `signingFile`, `revokedFile`, `vouchedFile`, `recoveryFile`, `boxFile`, `sealKeyFile`, `anewFile`, `signedFile`, `takenFile`, `movesMadeFile`, `movedWithoutFile`,…
- A server device's hub has no person's file of its own: it is given its signing key, vouch and revoked keys apart (`signing`, `vouched`, `revokedFile`), and its `personFile` falls back on the server process's, so its…
- What tests give in memory (`person`, `signing`): `Self` and `Members` still branch on a person given (`followLog`, `ownVouchFound`, adopting a log, `revokeOwn`); tests could give a `PersonKeys` whose file holds them.
- The person as a device reads it: `personOf` for the hub and your settings; `Self.person()` (cached by the file's time) and the hub's `copyMadeOurs` (a vouch in its place) still their own.
- The server's side (`Accounts`, `ServerDevices`): files of their own, named by hand.
- http.ts' `personKeys`: spreads person.ts, holder.ts and the host's `PersonKeys` into one object; the routes could take the class and the modules apart.

### [0730](0730-join-again-from-people.md) Join again from People

*Later* ([Later](0730-join-again-from-people.md#later)):

- Joining again in the same folder, with a new device key there, and what was written after the removal offered back.

### [0732](0732-this-device-added-before-signs-in-again.md) This device, added before, signs in again

*Not decided* ([Not decided](0732-this-device-added-before-signs-in-again.md#not-decided)):

- Whether the server-held sign-in again should ask the server by the identity (an ask naming the person), so that the wrong account is never offered on its page, rather than refused after.

### [0743](0743-the-keys-in-a-signer-of-their-own.md) The keys in a signer of their own

*Later* ([Later](0743-the-keys-in-a-signer-of-their-own.md#later)):

- A rule for the device's asks: a burst of an unusual kind asking the person first, once the log shows what one looks like (Decided, 3).
- The settings keys and credentials in the signer, the host asking it to open each as it needs it.
- The workspaces' device keys in the signer: a handshake that waits for the signer's answer, a change to Hyperswarm's secret stream.
- The identity's key in the secure chip (0454's P-256, not yet signed with on any device), which the signer then asks in its turn.

### [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md) A new identity made in the place of a lost one, and the ways back laid out by where you stand

*Not decided* ([Not decided](0752-a-new-identity-made-in-place-of-a-lost-one.md#not-decided)):

- A device that no longer has the lost identity (all lost) carries nothing: there is nothing to carry from.

### [0757](0757-the-workspaces-own-history-sealed.md) The workspace's own history sealed: servers that are no one's device read nothing but the policy

*Later* ([What is left as it was](0757-the-workspaces-own-history-sealed.md#what-is-left-as-it-was)):

- The policy and its records: stay readable by servers (0073, Decided 4): who is in the workspace, their names and devices, groups and audiences.
- Members keep their copies plain: on their own devices, and sync plain among themselves, as readers of any space do.
- The link stays X25519 (0755, What it does not do).

*Later* ([Later](0757-the-workspaces-own-history-sealed.md#later)):

- The logs a full-history device carries, on its person's backup (What it decides 7).
- The partial clones thread's refinements (0756), for its record, not this one: places in the everyone-space's logs for past versions let go of; carriers never trimming a log below a device's places; and what a device…

### [0761](0761-a-recovery-key-of-fixed-length.md) A recovery key of fixed length, and invite links written compactly

*Later* ([Later](0761-a-recovery-key-of-fixed-length.md#later)):

- Devices keeping the log only from the last rotation on: What came before a rotation is settled; a device that has followed it could keep the identity's state there and the events after.

### [0806](0806-the-recovery-key-opens-and-finds.md) The recovery key: it rotates, it opens, and it finds

*Not decided* ([Not decided](0806-the-recovery-key-opens-and-finds.md#not-decided)):

- How long a server keeps answering for an identity none of whose devices it has heard from: it holds your log and your workspaces as long as it holds them now.

### [0828](0828-one-recovery-pushed-or-pulled.md) One recovery, pushed or pulled

*Not decided* ([Not decided](0828-one-recovery-pushed-or-pulled.md#not-decided)):

- Whether members' devices also wait at the meeting points of the people in their workspaces' (by their backup keys), so that even pulling needs no link: one topic more on each device for each person it works with.

### [0830](0830-your-servers-carry-your-settings-sealed.md) Your servers carry your settings, sealed

*Not decided* ([Not decided](0830-your-servers-carry-your-settings-sealed.md#not-decided)):

- Whether a server's list shows a settings' store as whose settings it is, rather than as a workspace of no name.

### [0836](0836-pairing-failures-say-what-was-seen.md) Pairing that failed says what it saw of the network

*Later* ([Later](0836-pairing-failures-say-what-was-seen.md#later)):

- When this computer's public address and the other's are the same (one network), HyperDHT tries their local addresses; whether it did, and which, is inside its connect and not said.

### [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md) An owner who lost everything, and what comes back

*Not decided* ([Not decided](0862-an-owner-who-lost-everything-and-what-comes-back.md#not-decided)):

- Whether a claim handed back should say so to those who stay (the `founded` record still shows it as made in the owner's place, contesting it).

*Later* ([Later](0862-an-owner-who-lost-everything-and-what-comes-back.md#later)):

- Your settings for someone with no server: carried sealed by members' devices too (each device then holds each colleague's), or pushed to a personal backup and taken from it at the recovery door by its address.
- The hand-back link tried in the app end to end (the claim dialog's step, People), not only by the host's test.

### [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md) A recovered copy waits for the spaces you read

*Later* ([Later](0863-a-recovered-copy-waits-for-the-spaces-you-read.md#later)):

- A space no one holds a history of (made, nothing written in it) is waited for too, to the limit: the policy does not say whether a space has any.

### [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md) A server you sign in to is trusted as your device; what it changes is shown; X25519 sealing goes at 0.33

*Later* ([Not done](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md#not-done)):

- Keeping such changes off servers altogether (0137's keys held in the browser, 0174's guards again): changes to a workspace itself refused where a server-held key signs them, so a server run against its people could…
- Keys kept in the browser, the passkey's secret never sent: the server could no longer work for you while you are away (0710), and the page it serves could still misuse them unless something it does not control checks…

### [0871](0871-nothing-sealed-to-a-box-key.md) Nothing sealed to a box key, now: X-Wing alone, and devices signed in with an account name theirs

*Later* ([Not done](0871-nothing-sealed-to-a-box-key.md#not-done)):

- Naming the X-Wing key of a device signed in before, without asking: The device could hand the server its key with its word for it, and the server name it the next time its person's passkey unlocks the identity there;…
- Dropping box keys: They still name a device (a statement's box, a lockbox's `for`, your settings' entries), and open what was sealed to them before inside the signer.

### [0876](0876-the-invite-and-move-pages-say-less.md) The invite dialog, the identity key's pages, Permissions and Health say less, and what helps when it is needed

*Not decided* ([Not decided](0876-the-invite-and-move-pages-say-less.md#not-decided)):

- Whether the joiner's dialog should know the link names no server, and say the network's part only then.

### [0883](0883-a-device-in-already-let-in-by-a-link.md) A device in already, let in by a link

*Not decided* ([Not decided](0883-a-device-in-already-let-in-by-a-link.md#not-decided)):

- Whether a member showing the link it came in by (`joinedProof`, 0136), to a device that has not heard its join, should be let in by it there too, as a stranger is.

### [0903](0903-the-policy-settled-by-checkpoints.md) The policy settled by checkpoints

*Later* ([Later](0903-the-policy-settled-by-checkpoints.md#later)):

- A server as an opt-in settler, for an owner away for weeks: a `checkpoint` from a server the owner named so, read as the owner's.
- The checkpoint as the place a commit's policy line points into (0897): a commit naming the checkpoint its maker held, and a device waiting only until its chain is as long.

### [0912](0912-a-browser-on-a-server-made-from-your-devices.md) A browser on a server, made from Your devices alone

*Not decided* ([Not decided](0912-a-browser-on-a-server-made-from-your-devices.md#not-decided)):

- Choosing the server for Another browser… itself: a server device's row says not which of your servers it is, so the choice is made again in Add a device….

### [0914](0914-a-workspace-unsealed-by-its-owners-choice.md) A workspace unsealed: founded so unless its owner chose sealed, unsealed by their word later

*Not decided* ([Not decided](0914-a-workspace-unsealed-by-its-owners-choice.md#not-decided)):

- The Aging Project itself: Whether it is unsealed by (2), when that is built, or founded again unsealed by (1) and everyone invited again, which keeps the files, the codebook and the codings, as they are in the…
- A server device's copy (0170) of an unsealed workspace made from the server's plain copy again, as before 0757, or kept as it is made now: for (2).

### [0915](0915-the-genesis-carries-its-state.md) The genesis carries its state

*Later* ([Later](0915-the-genesis-carries-its-state.md#later)):

- The transition (the old forms read, the carry, the first checkpoint reaching the start) goes at 0.36.

### [0916](0916-the-removal-carries-the-secret.md) The removal carries the secret

*Not decided* ([Not decided](0916-the-removal-carries-the-secret.md#not-decided)):

- Whether the leaver's and the raced device's knowledge of the secret (above) is worth a secret made by another device after the fact, as 0670 and 0659 had it, or a removal of their key by an admin.

*Later* ([Later](0916-the-removal-carries-the-secret.md#later)):

- The transition (the `secret` and `rekey` kinds read, the old marks placed) goes at 0.36.

### [0918](0918-an-operation-names-its-person.md) An operation names its person

*Not decided* ([Not decided](0918-an-operation-names-its-person.md#not-decided)):

- Whether an operation by a key stated with no number should refuse to be made until the statement is numbered (every device since 0713 numbers its statement as it syncs its person; none unnumbered is known).

### [0919](0919-the-reactions-in-one-place.md) The reactions in one place

*Not decided* ([Not decided](0919-the-reactions-in-one-place.md#not-decided)):

- Whether the transport's reactions (`refresh`, `secretChanged`, the checkpoint) should join the module, one order for all: left in the node for now; they are read-only or the transport's, and run first.

### [0929](0929-the-policy-read-checked.md) The policy's reading checked

*Later* ([Later](0929-the-policy-read-checked.md#later)):

- The rest of weakness 1: one `wordOf(key)` for every place asking whether a key counts (the gate's personOf, the intake's judge, cutKeysOf, statementFor in policyMaking.ts, leavingBehind, droppedKeys), each moved to…
- In a dispute, a key its person revoked earlier is neither in nor cut (whoOf's `once` reads no disputed identity), so its past word goes; reading it would also give it all its commits (cutKeysOf), so it waits for the…
- The genesis-from-start carry (0915) follows the start a device held when it ran; a start of a lower ID arriving later is never followed.
- passedOver in Health beside the clashes, and in policy-replay's comparison.

*Not decided* ([Not decided](0929-the-policy-read-checked.md#not-decided)):

- Whether a reread should ask the owner to confirm before it takes effect, rather than be said afterwards.

### [0931](0931-three-holes-in-the-policys-reading-mended.md) Three holes in the policy's reading mended

*Later* ([Later](0931-three-holes-in-the-policys-reading-mended.md#later)):

- Junk kept out of the limits (finding 5): heads only of operations judged; those passed over let go of first; an allowance apart for keys that are no one's.

### [0937](0937-a-testers-seventh-round.md) A tester's seventh round: a server's name, and changes that had no effect

*Later* ([Later](0937-a-testers-seventh-round.md#later)):

- Dismissed lines kept per person, across their devices, if one device's choice proves not enough.

### [0938](0938-private-files-sealed-in-an-unsealed-workspace.md) Private files sealed in an unsealed workspace: sealing a space's, not the workspace's

*Not decided* ([Not decided](0938-private-files-sealed-in-an-unsealed-workspace.md#not-decided)):

- Sealed workspaces after this: Whether a workspace sealed as a whole (0073, 0778) stays a choice of its own, or becomes this setting with the base sealed too.

*Later* ([Later](0938-private-files-sealed-in-an-unsealed-workspace.md#later)):

- On for new workspaces, once it has been used by a second person's devices, with a server, for a while.
- A private file's place in an arranged folder everyone reads, kept where only its readers read it (1b: it shows at the folder's top).

### [0939](0939-a-keys-first-claim-stands.md) A key's first claim stands

*Later* ([Later](0939-a-keys-first-claim-stands.md#later)):

- The owner's device writing by the chain's own word of whose its key is (`holds`), so it places its own claim where a second one came before any was placed.

### [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md) Junk kept out of the heads and of the members' share

*Later* ([Later](0941-junk-kept-out-of-the-heads-and-the-members-share.md#later)):

- What a device keeps (the third limit): known, and left as it is for now (the owner, 2026-12-19).

### [0945](0945-a-handover-placed-with-its-keys-revocation.md) A handover placed with its key's revocation, and a lost one said

*Later* ([Later](0945-a-handover-placed-with-its-keys-revocation.md#later)):

- The handover first in the tail, and its revocation more than 500 records after it: placed without it still, as waiting would never mend it.

### [0949](0949-a-recovery-key-not-saved-waits-for-you.md) A recovery key not saved waits for you, in the window

*Later* ([Later](0949-a-recovery-key-not-saved-waits-for-you.md#later)):

- A phone, where the window draws no such sign at its width (nor an update's): what waits for you there, in a place of its own, for both.
- A system notification after some days for someone who does not open Kuraa's window often (0577's other suggestion), should the sign prove not to be enough.

### [0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md) Cutoffs for spaces the remover cannot read

*Not decided* ([Not decided](0959-cutoffs-for-spaces-the-remover-cannot-read.md#not-decided)):

- A space no reader held when the removal came (its only other reader added after, say): no cutoff for it comes, and after the wait the removed person's work there is refused, as before, so a new reader may not bring it.

*Later* ([Later](0959-cutoffs-for-spaces-the-remover-cannot-read.md#later)):

- A key revoked by its own person (`revoke-key` records, passed on by their devices with their tips): its heads cover only the spaces that device holds, as removals did.
- A workspace founded again: carries each cutoff's heads (genesis `cutoffs`, `dropped`) with the readers' heads of the spaces folded in, and no wait: a space still waiting then is judged as before.

### [0960](0960-links-to-private-files.md) Links to private files: kept, shown as not available, and the base's commits naming none

*Not decided* ([Not decided](0960-links-to-private-files.md#not-decided)):

- Whether a link's words should say less: A link to a private file keeps the words its writer gave it, in a document everyone reads, and for a link by path its path: the owner's choice (1).

### [0969](0969-the-servers-limits-against-strangers.md) The server's limits against strangers: a guess never checked uncounted, a waiting passkey nowhere, reports on the disk

*Not decided* ([Not decided](0969-the-servers-limits-against-strangers.md#not-decided)):

- Whether to drop the transitions of 0709 now (`TRANSITION(0709, until 0.31)` in `serverDevices.ts`, a server device made before 0709 sealed by the first passkey with a PRF; and in `accounts.ts`, an account's key kept…

*Later* ([Later](0969-the-servers-limits-against-strangers.md#later)):

- The global passcode limit counted by the domain of the address mailed as well (the audit's suggestion), so that mail to one domain does not use up another's.
- A report's upload given a time of its own, shorter than Node's five minutes for a request, so that slow senders hold the eight places less long.

### [0971](0971-the-keys-boundary-closed.md) The keys' boundary closed: the app's key store, the signer's own keys, the settings key made anew

*Not decided* ([Not decided](0971-the-keys-boundary-closed.md#not-decided)):

- Removing an identity's or a device's key from the store with the person's word: `remove` still takes any name: a host that is not what it should be can delete the identity's key from this computer (the person then…
- The server-device act vouches for any key (apps-native U-4, crypto-keys' unconfirmed note): make <server> one of your devices names the server in the host's words and vouches for whatever key comes, for the act's 15…

### [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md) A handover final whoever reads, and junk kept from the policy's records

*Not decided* ([Not decided](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md#not-decided)):

- A giver who hands the workspace over on two branches (to Bo on one, and on a branch of their own to someone else, an accomplice or an identity of their own making): the two branches are alike in the records, and no…

*Later* ([Later](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md#later)):

- The plain reference proves nothing about the rules yet: `test/policyPlain.ts` calls the same `evaluateInOrder` (judging.ts) as the code it is compared with, so `policy-plain.test.ts` compares only who is who, never…
- A member can still make a junk secret by removing a device of their own: with a secret of noise: the revocation counts, the key was theirs, and only they hold the device.
- Someone who could own the workspace (a former owner, an admin still) can still write checkpoints of their own: each placing another set of records held is judged once, up to 100,000 a key.
- Which checkpoints a device keeps past a key's share: depends on the chain it reads, so on the handover it follows: two devices following different ones may keep different checkpoints of a key that wrote too many.

### [0979](0979-a-handover-the-identitys-own-act.md) A handover the identity's own act

*Not decided* ([Not decided](0979-a-handover-the-identitys-own-act.md#not-decided)):

- When the transition goes (0.37), a handover by a device's key alone counts for nothing, and a workspace whose owner's role was handed on so is its giver's again, until they hand it on anew, by their identity.

### [1004](1004-a-device-listed-once-and-told-it-was-removed.md) A device listed once, and told it was removed

*Later* ([Later](1004-a-device-listed-once-and-told-it-was-removed.md#later)):

- Why the iPhone's You found no key of its cut, when its workspaces said it was out: the log line of step 3 should say, the next time.
- Copies left behind by joining again could go from the records themselves, not only from the list: a copy deleted on its device could say so as it goes.

### [1005](1005-unsent-work-put-back-by-a-device-signed-in-again.md) Unsent work put back by a device signed in again

*Later* ([Later](1005-unsent-work-put-back-by-a-device-signed-in-again.md#later)):

- A device removed as lost or stolen (0916) joins again as a new copy: work it had not sent stays in the copy before, and is not brought over.

### [1010](1010-an-identity-retired-without-a-new-rule.md) An identity retired without a new rule

*Not decided* ([Not decided](1010-an-identity-retired-without-a-new-rule.md#not-decided)):

- Whether an admin's place should pass in two parts: as a member at once, by themselves, with the owner asked for the admin's role alone.
- Whether the old identity should say of itself that it is retired, as a note that decides nothing, so that someone who invites it by mistake is told who to invite instead.

### [1012](1012-the-policy-reviewed-settled-work-judged-once.md) The policy reviewed: mends, and settled work judged once

*Not decided* ([Not decided](1012-the-policy-reviewed-settled-work-judged-once.md#not-decided)):

- Whether 2 is built before 0.37, whose protocol is raised anyway, or 0.37 goes out without it.
- Whether a server may settle while the owner is away (0903, Later): it would choose the order, and nothing else.

### [1013](1013-one-log-read-from-the-top.md) One log, read from the top

*Not decided* ([Not decided](1013-one-log-read-from-the-top.md#not-decided)):

- Whether the owner may make a server of theirs the writer (always on: what is not placed would last seconds).
- Whether an appointment made with the recovery key outranks one made without, which would keep a recovery over a thief who signs the owner's devices out, for one more rule.
- The kinds left in step 5, each the owner's.
- Whether the app offers, as a key is revoked, to undo what it did since

*Later* ([Later](1013-one-log-read-from-the-top.md#later)):

- Health saying when what a device had read as settled is settled no more (the seventh audit): the sign that another branch was read over the one it knew, which would also show the two-key case left above.
- Changes made without knowing of each other, in the order of their makers' dates: where no other rule orders them (they go by ID now): closer to what people expect, and a wrong clock would reach only what is not placed.
- A test that opens a data folder really written by 0.36 (the audit of 23 December): there is none; records made by 0.36.4's code are read (`histories-0.36.4`).
- The limits on records as they arrive, and the chain reader's "could this key ever be an owner's", made simpler: they are each device's own, and need no change of protocol.

### [1020](1020-the-log-begun-again-in-place.md) The log begun again in place: tidied by the owner's device, and no one's share of it counted

*Not decided* ([Not decided](1020-the-log-begun-again-in-place.md#not-decided)):

- Whether the logs kept beside (`logs-before/`) are ever pruned while the device stays in the workspace (they go as it lets go of it).
- Two beginnings apart, and one of them begun again before the two meet: the lesser of two is followed only by a device pinned to one of the two, so a device already under a third that goes on from the greater does not…

*Later* ([Later](1020-the-log-begun-again-in-place.md#later)):

- The limits on the records of who people are (peopleQuota.ts), looked at as the shares were: which are met by use over years.

### [1021](1021-the-writer-is-the-device-its-owner-says.md) The writer is the device its owner says

*Not decided* ([Not decided](1021-the-writer-is-the-device-its-owner-says.md#not-decided)):

- Whether a server of the owner's may be chosen as the writer (1013's open item, as before).

### [1029](1029-a-workspaces-new-secret-from-your-list.md) A workspace's new secret taken from your list, by a device signed in again

*Later* ([Later](1029-a-workspaces-new-secret-from-your-list.md#later)):

- To be tried on devices: a phone removed and signed in again, with a workspace whose secret changed meanwhile.
- Beside a device on 0.37.0, not tried: it reads a removal the old way.

### [1039](1039-the-policy-of-protocol-34-reviewed.md) The policy of protocol 34 reviewed: three faults shown, and what the gate loses

*Not decided* ([Not decided](1039-the-policy-of-protocol-34-reviewed.md#not-decided)):

- Whether a beginning of the log needs the owner there to sign it (finding 1), which ends tidying by itself at 5,000 operations and makes it a thing the owner is asked for.
- Whether "the owner reads everything" binds a space's maker, or its words change.

*Later* ([Later](1039-the-policy-of-protocol-34-reviewed.md#later)):

- A drop of a key no one has claimed refused.
- The taken-out mark and `effect`'s second checks removed.
- The wiki saying that work is judged by the policy as it stands when it comes.

### [1041](1041-a-persons-key-and-three-acts.md) A person's key, and three acts: a device joins a person, a person or a server joins a workspace

*Not decided* ([Not decided](1041-a-persons-key-and-three-acts.md#not-decided)):

- What a reader who was removed and holds a person's key of before can still open in a workspace that nobody has opened since: as today, until someone in it is online; whether that needs saying in the app.
- Where the person's key is kept on a device: with the device's own keys (the key store), unless the audit says otherwise.
- Whether `kuraa-person-key` is signed only in the acts that need it (first naming, removing a device, a recovery, a move).
- A removal signed by a server whose answer is lost: the server has forgotten the device and named the new key, and the device asking holds neither.
- A recovery names the key more than once (at once, then as the keys it dropped are revoked): each naming begins a new epoch in every sealed space.

*Later* ([Later](1041-a-persons-key-and-three-acts.md#later)):

- A policy that needs no single confirming device (1021: the primary device, which alone settles the order of changes).
- Any device of yours asking the holder to sign (the narrow form of "any device may add a device"): the holder's signing asked for over the link from any device of yours, with you present (0578), and no second signer.

### [1042](1042-readers-a-beginning-named-given-nothing-unagreed.md) Readers a beginning of the log named are given nothing of a sealed space until agreed to here

*Not decided* ([Not decided](1042-readers-a-beginning-named-given-nothing-unagreed.md#not-decided)):

- Whether a beginning should carry the readers' signed agreements themselves, checked by every device, which would cover a device that comes to read a space after (a change of protocol; with 1039's finding 1).

*Later* ([Later](1042-readers-a-beginning-named-given-nothing-unagreed.md#later)):

- A space this device first learns of from a beginning: everyone it names is noted, and only this person's Yes ends it, as the device knew no reader of it.
- A workspace that is not sealed is as it was: its owner reads everything, so whoever a beginning makes its owner does.
- With Owner can read everything on, a space made after a beginning names whoever the beginning made owner.
- Run on a real host too (`peers-sealed-readers.test.ts`: a sealed workspace, the beginning made by hand on its owner's device and handed to a reader's device that was away; no key sealed, no access, no ref shown, no…

### [1044](1044-a-primary-device-left-behind-by-a-sign-in.md) A primary device left behind by its own device signing in again is said, and ended in one step

*Later* ([Later](1044-a-primary-device-left-behind-by-a-sign-in.md#later)):

- The other keys such sign-ins left (the workspace knows three more of the phone's) stay listed in Settings › You until removed there one by one.

### [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md) Mends to joining and leaving, each from a test that failed first

*Later* ([Later](1045-mends-to-joining-and-leaving-from-failing-tests.md#later)):

- The ten-minute list (7) taken away, once a join carries its own letting-in.

### [1047](1047-a-removal-undone-by-a-beginning-said.md) Someone taken out who is in again as the log begins again is said

*Not decided* ([Not decided](1047-a-removal-undone-by-a-beginning-said.md#not-decided)):

- Whether the device gives such a person nothing meanwhile, as it withholds from a reader a beginning named (1042).

*Later* ([Later](1047-a-removal-undone-by-a-beginning-said.md#later)):

- Someone let in under the beginning left, who is out under the new one: their device says it cannot follow (`missed`); the others say nothing of them.
- A role changed, or a device signed out, under the beginning left.

### [1048](1048-a-beginning-beside-by-a-writer-put-out.md) Devices left under a beginning by a writer since signed out are brought back

*Not decided* ([Not decided](1048-a-beginning-beside-by-a-writer-put-out.md#not-decided)):

- A split this does not mend (a review's replay of the random histories): the primary device ends its term, a device already signed out takes it up and begins the log again, and the first follows, letting go of the…

*Later* ([Later](1048-a-beginning-beside-by-a-writer-put-out.md#later)):

- A writer put out that began the log again twice: the devices two beginnings down do not cross (`goOnIfBegun` looks one beginning back).
- The random histories weighted so that these orders of events come by the dozen, as the acceptance of this mend.

### [1050](1050-a-change-of-owner-is-a-new-beginning.md) A change of owner is a new beginning of the log

*Not decided* ([Not decided](1050-a-change-of-owner-is-a-new-beginning.md#not-decided)):

- What a copy's notice may show: It names the other copy's owner from the beginning held, whose record lists that copy's members.

*Later* ([Later](1050-a-change-of-owner-is-a-new-beginning.md#later)):

- The interface for handovers, restarts and forks: asking the people in a workspace before it is handed on or begun again, and letting someone on one copy see the other and join it.
- The meeting secret after a removal: made on one copy: the copies may stop finding each other, and so stop hearing of each other.
- A handover by a link whose writer never begins again: is not picked up by the new owner's device (8).

### [1052](1052-a-persons-devices-are-the-persons-to-say.md) A person's devices are the person's to say

*Not decided* ([Not decided](1052-a-persons-devices-are-the-persons-to-say.md#not-decided)):

- Whether a person's identity events need any order against the log at all: 3 and 6 say not.

*Later* ([Later](1052-a-persons-devices-are-the-persons-to-say.md#later)):

- The person's own record as one signed list, in place of a statement for each key, so that a new device is told all its person's devices at once.
- A key left behind and signed for again: out for good in the reading of who is in too, as rule 1 says.
- With the transitions (0.41): the `owner` operation's reading, its rank in the log, a checkpoint's handovers made final, and the beginning made from one placed.

### [1053](1053-the-primary-device-passed-on-by-itself.md) The primary device passed on by itself

*Later* ([Later](1053-the-primary-device-passed-on-by-itself.md#later)):

- Asked from the device taking over, with the primary device answering while both are connected, so the owner need not go to the primary device.
- The term ended with no one named (5, with several devices) made to name one too, once removing a workspace can ask which.

### [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) The word that lets someone in, carried in their join

*Later* ([Later](1054-the-word-that-lets-someone-in-carried-in-their-join.md#later)):

- The ten minutes for which a device let in counts as in before its join has come (`admission.ts`, `letIn`).
- A link closed one way: A link is closed by `unlink` in the policy and by a `revoke-link` record beside it.
- One journal for a way in (1040, Later).
- A live ask to join without an admin's device on, where there is no server: weighed as (b) in "Authority one way" and not taken, as it loosens 0711.

### [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md) What an admin had taken stands when they restrict

*Later* ([Later](1055-what-an-admin-had-taken-stands-when-they-restrict.md#later)):

- The set pruned at a beginning.
- A restriction made by a device that held nothing of a space (a server, a device with a part of the workspace) says no line there, and work in that space is judged as before this record.

### [1056](1056-a-workspaces-secret-that-stays.md) A workspace's secret that stays

*Later* ([Later](1056-a-workspaces-secret-that-stays.md#later)):

- A device not known says who it is first: Before a device answers `belongs` from a key it does not know with its name and proof, that key shows a proof or a link.
- Your settings' key sealed to your own key, once, as the proposal has it: not traced.
- What reads a removal's secret of before, dropped at 0.41 with its marker; the fields stay in the operations' form.

### [1057](1057-the-reviews-of-27-december.md) The reviews of 27 December

*Later* ([Later](1057-the-reviews-of-27-december.md#later)):

- The server sign-in and Kuraa Notes still offer a kept key from a device that knows it was removed; the Settings door and the CLI's recovery hold no backup key before the settings key is made anew.
- Other files a sign-out leaves (`move-in.json`, `moves-made.json`, `moved-without.json`, `settings-taken.json`, `backup-xwing.json`): read which hold secrets.
- An appointment over a signed-out primary device is read by the records a device holds (`checkpoints.ts`): two devices holding different records can read it differently until they meet.
- The architecture the third review asks for: facts the log rests on that only grow; one function for "was this ever this identity's key" (`keysEver` is used by the log; `handedBy`, `who.ts` and `workspaceSecret.ts`…

### [1058](1058-what-only-fraud-asked-for-taken-out.md) What only fraud asked for, taken out

*Later* ([Later](1058-what-only-fraud-asked-for-taken-out.md#later)):

- One placed change whose maker's statement is not held stops the reading of the log there.
- "This device of mine is out" is kept in several places still; "this link lets no one in" in four; a join under way in three files.
- The two ways settings are signed (0661, 0673) made one; the "signed since" times, which gate nothing, removed.
- The box key, to which nothing is sealed since 0871, still made and stored; a statement as a device told by it.
- A term ended with no one named folded into passing the role on (1053's Later).
- Old forms read with no marker, or past theirs: `node dev/scripts/transitions.mjs --due`.

### [1059](1059-nothing-lost-at-a-beginning.md) Nothing lost at a beginning

*Later* ([Later](1059-nothing-lost-at-a-beginning.md#later)):

- A device that cannot tell a beginning's maker is the primary device (`missed`: it was away while the role changed) still joins again by a link.

### [1061](1061-out-without-a-word-said.md) Out, or back in, without a word: said

*Later* ([Later](1061-out-without-a-word-said.md#later)):

- A recovery made knowingly over a removal is said on your other devices too, until the device is removed or you recover there: the choice is kept only where it was made.

### [1062](1062-authority-one-way.md) Authority one way: an owner for each beginning, a writer its owner's identity names, a person's devices in their own log

*Not decided* ([Not decided, then](1062-authority-one-way.md#not-decided-then)):

- How a link for one person ends at its date: The owner chose, as put to them: only once a device of its maker's or an admin's has been on since, the join needing no admit.
- Whether a device counts as behind by the chain's last checkpoint and what it places, not by two devices holding the same records.
- Whether a key's revocations are counted against their maker's share.

*Later* ([Later, then](1062-authority-one-way.md#later-then)):

- What the workspace's secret does on the local network and for a tunnel asked on another workspace's link, and that operations of before that carry a secret stay read: to be traced before part 6 is built.
- What a claim of ownership makes today (`founded`, `joined`) folded into part 2's one beginning: not read.
- A server as the writer: possible under part 1 as the owner's own choice, as a writer can no longer begin the log again on its own word.
- What a lost device signs beside its signing out (1039, finding 2's second case): not closed here.

### [1063](1063-the-writers-rules-on-random-histories.md) The writer's rules on random histories, and "Authority one way" tried on a model

*Not decided* ([Not decided, then](1063-the-writers-rules-on-random-histories.md#not-decided-then)):

- Whether the writer begins again by itself: where it holds a beginning it does not follow: both reviews propose it, at once where nothing was settled under the other beginning, by asking the owner otherwise, never…
- Whether a device offering a beginning also offers the chain up to where it goes on from (1039's first finding), which would mend the fourth split.
- Parts 1 and 2 as a protocol: shelved in both reviews' view, twice: for their cost, and as the handover can be undone through the giver's log.
- The identity's signature on today's appointing checkpoint, inside the chain: one review's way to keep "the identity says who the writer is" with operations rooted as they are and no state on trust.

*Later* ([Later, then](1063-the-writers-rules-on-random-histories.md#later-then)):

- The random histories weighted to begin, sign out and end more often, counting what is lost across beginnings and anyone removed who is in at the end; the four splits as set tests.
- The model with a handover and a claim (a beginning by another owner), and two copies of one identity.
- Part 3 (devices in the identity's own log), a record of its own, as its review asked.

### [1064](1064-one-answer-each.md) One answer each: a key of yours that is out, a link's state, a join under way

*Later* ([Later](1064-one-answer-each.md#later)):

- One kept record of a join and how far it has got, read by every way in: the hub's notes of a join it started (`hub-joins.ts`) and the node's own are still apart.
- A third answer, not known: a device no key of the identity's now vouches for is neither in nor out, and is told nothing on its own page.
- Admission asking the policy whether the join it is about to allow would be refused, so who may join is written once: it changes the path every join takes.
- `identity.ts` in parts (beginning again, handovers, the checks on a beginning), once the forms read until 0.41 are gone.

### [1065](1065-let-in-before-leaving.md) Let in before leaving, and nothing lost on the way

*Later* ([Later](1065-let-in-before-leaving.md#later)):

- A beginning not heard of here is still asked about in a claim's words before the copy is let in, though nothing is left if it proves the same workspace.
- What a server's join, a link, a page published, or a reader's yes lost at a beginning is still only said.

### [1067](1067-a-change-names-its-person-alone.md) A change names its person alone

*Later* ([Later](1067-a-change-names-its-person-alone.md#later)):

- The number read no more (`TRANSITION(1067, until 0.41)`).

### [1069](1069-a-fork-is-a-workspace-of-its-own.md) A fork is a workspace of its own, which says where it came from

*Later* ([Later](1069-a-fork-is-a-workspace-of-its-own.md#later)):

- Places are offered back by themselves only until a fork's log is first begun again; after that an admin gives them.

### [1070](1070-forks-made-beside-and-known-of.md) A fork made beside the workspace, and forks known of each other

*Later* ([Later](1070-forks-made-beside-and-known-of.md#later)):

- Asking, from a fork that is shown and not held here, to be let into it.
- Bringing work from a fork back into the workspace it was made of, or the other way.

### [1074](1074-a-workspaces-separate-copies-shown.md) A workspace's separate copies shown

*Later* ([Later](1074-a-workspaces-separate-copies-shown.md#later)):

- A copy someone else deleted is still listed for those who had heard of it: only its maker's own settings say it is gone.

### [1077](1077-a-backup-of-its-own-for-each-copy.md) A backup of its own for each copy

*Later* ([Later](1077-a-backup-of-its-own-for-each-copy.md#later)):

- An address emptied of its backup in Kuraa still holds what was there.
- Two computers of yours moving to the same fork at the same moment, before either hears of the other, each make a repository.

### [1084](1084-changes-not-kept-said-wherever-you-are.md) Changes of yours not kept, said wherever you are

*Later* ([Later](1084-changes-not-kept-said-wherever-you-are.md#later)):

- Seen on one of your devices, seen on them all: each browser keeps what it has shown.
- Kuraa Notes says nothing of them.

## Hosts, hubs and servers

### [0052](0052-the-server-updates-itself.md) The server, released on its own, updates itself

*Later* ([Not done](0052-the-server-updates-itself.md#not-done)):

- A service for Windows (run it under whatever restarts it), and a container image.

### [0099](0099-servers.md) Servers: always-on devices with no person

*Later* ([Not yet (after the audit)](0099-servers.md#not-yet-after-the-audit)):

- One presence on the network for the whole server (above).
- Each operation's past held whole (the policy's): fine at hundreds of operations, heavy at many thousands.

*Later* ([Not yet](0099-servers.md#not-yet)):

- Many workspaces on one server: each still keeps its topic on the DHT and its timers (a server watches no folder).

### [0112](0112-server-hardening.md) Servers, hardened: what a review found, and how each is fixed

*Later* ([Not done](0112-server-hardening.md#not-done)):

- Third-party document types on a server: A server merges with the standard features; a document type members have and it lacks would be merged wrongly, its merges refused, and that work held up.
- Measuring scale (many workspaces, many members, the reconnecting after a nightly restart).
- A server's key shut out everywhere without it (a key lost with its computer): owners block it one workspace at a time; `new-key --force` starts the server afresh.

### [0121](0121-server-review.md) Servers, reviewed again: links bound to their holders, rules the owner moves to, and running one

*Later* ([Not done](0121-server-review.md#not-done)):

- Who a commit is by still depends on the route it came by: where no one known signed it (the bringing device's), and the server role is still a flag on the whole hub process.
- Removal's quarantine is by time, not "until members hold everything it had": a member cannot yet tell that of a server's copy.
- Scale: each workspace on a server has its own swarm and a full host.
- One server for many owners: and third-party document types on a server (0112): as before.

### [0170](0170-signing-in-to-a-server-from-a-browser.md) Signing in to a server from a browser

*Not decided* ([Open](0170-signing-in-to-a-server-from-a-browser.md#open)):

- Live editing with people on their own computers: A seat finds members' devices as any device does (the DHT, as its server is told to); a room between a seat and a laptop is not yet tested.
- A server taken out of a workspace: its seats there lose the copy they sync from.
- How many seats at once: a small server holds, and whether copies have a limit on disk.

### [0173](0173-each-person-their-own-storage-in-a-browser.md) Each person their own storage in a browser, and shared computers

*Later* ([Room for switching between people later](0173-each-person-their-own-storage-in-a-browser.md#room-for-switching-between-people-later)):

- Not built: one browser with several people signed in at once, switching between them.

### [0385](0385-a-seat-keeps-its-persons-devices.md) A seat keeps its person's devices

*Later* ([Not done here](0385-a-seat-keeps-its-persons-devices.md#not-done-here)):

- Reference libraries in a seat: The same shape would serve (a key kept in the seat's folder); left until asked.

### [0442](0442-your-servers-take-your-new-workspaces.md) Your servers: paired once, they take your new workspaces with nothing typed on them

*Not decided* ([Not decided](0442-your-servers-take-your-new-workspaces.md#not-decided)):

- Servers on networks that block UDP: A computer reaches a server here by the DHT alone, as pairing words do.
- A browser making a workspace: A seat still makes none (0170).

### [0491](0491-server-pair-reached-and-said.md) Pairing with a server: its listener announced afresh, and *paired* said once the role is given

*Not decided* ([Not decided](0491-server-pair-reached-and-said.md#not-decided)):

- Why the listener's announcement went stale.

### [0528](0528-server-people-shown-at-once.md) A server's people shown at once

*Not decided* ([Not decided](0528-server-people-shown-at-once.md#not-decided)):

- The server's address in its line, so a cold node could dial it without looking it up: a change to the line read by old apps and servers, useful only for a server on a fixed public address, and a stale address costs a…

### [0539](0539-a-browser-on-a-server-says-what-is-sealed.md) A browser on a server says what is sealed, and that it is not here

*Not decided* ([Not decided](0539-a-browser-on-a-server-says-what-is-sealed.md#not-decided)):

- Your other servers' names, asked of your computers as 0467 asks for your workspaces' (confirmed with your passkey).

### [0638](0638-a-servers-settings-from-the-app.md) A server's settings from the app: shown to its owner and admins, changed by its owner, the command line winning

*Not decided* ([Not decided](0638-a-servers-settings-from-the-app.md#not-decided)):

- Settings applied without a restart (its name, seats' options): each would need its part to take a change while running.

### [0642](0642-people-added-by-a-servers-owner.md) People added by a server's owner, and mail whose links open Kuraa filled in

*Not decided* ([Not decided](0642-people-added-by-a-servers-owner.md#not-decided)):

- Removing an account by its owner: deleting an account the server made deletes that identity, with all its devices; for later, with a way to warn and a time to take it back.

### [0647](0647-your-servers-as-people-are-listed.md) Your servers listed as a workspace's people are, each opening a view of its own

*Not decided* ([Not decided](0647-your-servers-as-people-are-listed.md#not-decided)):

- Opening a server's view by a link (0502), as You's other subpanels are not either.

### [0649](0649-a-seat-keeps-your-workspaces-listed.md) A seat keeps your workspaces listed

*Not decided* ([Not decided](0649-a-seat-keeps-your-workspaces-listed.md#not-decided)):

- Opening the list again on its own once your passkey has been used lately (0174's five minutes), so a kept list follows your devices without Ask again….

### [0697](0697-a-server-keeps-its-accounts-workspaces.md) A server keeps the workspaces of the people whose identities it keeps

*Not decided* ([Not decided](0697-a-server-keeps-its-accounts-workspaces.md#not-decided)):

- A limit for each account: on what the server keeps, and a way for its owner to see which workspaces came from accounts (its workspaces are listed under its Settings…, not by whose they are).

### [0698](0698-workspaces-a-server-gives.md) Workspaces a server gives the people whose identities it keeps

*Not decided* ([Not decided](0698-workspaces-a-server-gives.md#not-decided)):

- Whom a workspace is given to by role or group (a workspace's groups), not only as a member.

### [0699](0699-what-a-server-sets-for-its-people.md) What a server sets for the people whose identities it keeps

*Not decided* ([Not decided](0699-what-a-server-sets-for-its-people.md#not-decided)):

- Settings beyond components: the theme, the formatting bar, a component's own settings (a spell-check language, a read-aloud voice).
- Servers paired for them: and a help link in Kuraa: 0697's fourth item.
- A component a server sets that their Kuraa does not have: said nowhere; it could be offered for them to add.
- Limits per person, not the same for all; and a limit on what is given (0698), not only what they hand it.

### [0726](0726-workspaces-opened-in-turn.md) Workspaces opened in turn, the one asked for first

*Not decided* ([Not decided](0726-workspaces-opened-in-turn.md#not-decided)):

- Whether a workspace is served before it starts syncing with its devices (the 1.1 s), which a document opened meanwhile would then join live editing without: to measure on the phone with the steps' times first.

### [0742](0742-disk-use-in-settings-host.md) Disk use in Settings › Host

*Not decided* ([Not decided](0742-disk-use-in-settings-host.md#not-decided)):

- What else Kuraa keeps on the computer besides its workspaces (the packages and tools folder, a person's folder in `~/.kuraa`, caches) is not counted here.

*Later* ([Later](0742-disk-use-in-settings-host.md#later)):

- A way to make a large history smaller from here (git's own tidying), or to say which files make it large.

### [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md) A server holds a workspace once, and says why one is not in

*Not decided* ([Not decided](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md#not-decided)):

- Two copies of one workspace both open and in (no way known to make them now): which to keep.

### [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md) The web app loads sooner, and says it is loading

*Later* ([Later](0911-the-web-app-loads-sooner-and-says-it-is-loading.md#later)):

- A name in the invite link itself, so that a joined workspace is named as it is from the start.

### [0933](0933-a-server-taken-out-joins-again-as-a-new-device.md) A server taken out joins again as a new device

*Later* ([Later](0933-a-server-taken-out-joins-again-as-a-new-device.md#later)):

- A server whose copy was deleted before this was built still keeps the old key, and fails to join again in the same way.
- A server device (a person's, 0170) keeps device keys the same way, sealed in its store, and is not given `forgetDeviceKey`: whether one taken out by others can come back is not looked at here.

### [0950](0950-who-uses-a-server-from-a-browser.md) Who uses a server from a browser, and its components set for them all

*Not decided* ([Not decided](0950-who-uses-a-server-from-a-browser.md#not-decided)):

- A flag for who can use it (`--devices-for`), as its other settings have: for later, if an operator asks.

### [0951](0951-a-newer-server-said-and-taken-from-the-app.md) A newer server said, and taken, from the app

*Later* ([Later](0951-a-newer-server-said-and-taken-from-the-app.md#later)):

- Servers from before this say nothing newer: they need this release, by hand or by updating themselves, first.
- Release notes beside update available, as the desktop app's update shows them (0143).

### [0973](0973-the-rest-of-the-audit-closed.md) The rest of the audit closed: kept edits in their space, release workflows held to this repository, lesser gaps

*Not decided* ([Not decided](0973-the-rest-of-the-audit-closed.md#not-decided)):

- F-5's further step: asking Windows whether a kind is dangerous (`AssocIsDangerous`), and a Mark of the Web on files from other devices, need a native call; the list is what is built.

*Later* ([Later](0973-the-rest-of-the-audit-closed.md#later)):

- The desktop app's own `--join --token` (`desktop.rs`) takes its access code on the command line too: the same `--token-file` there.

## Components and the core

### [0204](0204-a-change-feed-for-every-page.md) A change feed for every page

*Not decided* ([Not decided](0204-a-change-feed-for-every-page.md#not-decided)):

- What else could follow the feed: a component's page or a folder's view that shows what files hold (the Library's item, the corkboard's synopses) is told through the file list's change (`onFilesChange`), which says…
- Changes on a branch not checked out, or another person's work still in their room, are not files here yet, and are not told.

### [0211](0211-templates.md) Templates

*Later* ([Not yet](0211-templates.md#not-yet)):

- Placeholders: in a template filled as a document is made from it (today's date, the person's name, the folder's name): which words to use, and whether they are kept in the text or only filled in once, is to be decided.
- Templates of other kinds of file (a data file, a script): a template is a document with a title.
- A templates folder left out of a whole workspace's word counts and targets, and out of Compile where a book takes in the folder that holds it (it is a folder like any other there: a document left out of a book is…
- New from template from the document's ⋯ menu or a command with keys (0192: what makes documents is in the tree's menus).
- A template's companions (comments, its images folder) copied with it.
- A folder's template for new documents taken by the folders inside it, or New document making a document of the template's kind (an R Markdown template for an R Markdown document).
- Template for new documents… in ＋'s menu, which is for making: the top level's menu and ＋'s are one list for features today.

### [0218](0218-search-properties-from-other-components.md) Search's properties from other components

*Not decided* ([Not decided](0218-search-properties-from-other-components.md#not-decided)):

- Caching: Annotations reads its files at each search that asks.

### [0403](0403-one-manifest-versioned-points.md) A component said by its manifest alone; everything it meets a point with a version

*Later* ([Left for later](0403-one-manifest-versioned-points.md#left-for-later)):

- Publishing as `@kuraa-writer/`, and the rename with it.
- Outside components on phones: `runtimes` is said from step 2, so they can be loaded later without asking anything more of their authors.

### [0424](0424-the-sidebar-a-component-its-point-the-shells.md) The sidebar a component like any other, its point the shell's

*Later* ([Left](0424-the-sidebar-a-component-its-point-the-shells.md#left)):

- The light's colours (connected, connecting, off) are the sidebar's own: the theme has no values for them.

### [0474](0474-what-the-core-still-held-of-components.md) What the core still held of components, after 0426

*Later* ([4. Later, when something else is there first](0474-what-the-core-still-held-of-components.md#4-later-when-something-else-is-there-first)):

- The frame for files shown as they are (`shownFiles.ts`, `featureHost.ts`'s `shownFile`, `shown.places` and `shown.view` declared in `editor/contract` until then): with format 4.0's contract for shown views, a surface…
- The formatting bar's setting, ProseMirror's view typed into the shell, and the margin drawing of others (0436) in the session layer's plugins: the text editor's, accepted by 0423 §5 and §7; moved when a second…

### [0586](0586-shapes.md) Shapes: what a kind of document must hold, said over what its parts mean

*Not decided* ([Not decided](0586-shapes.md#not-decided)):

- Links to less than a document: For now a `doclink` names a whole document (the owner: "For now, we can just link to whole docs.
- Fields in a table's cells (a grid of questions, a rating scale): a table is a part (§3), its cells not yet; left until a shape needs them.

### [0591](0591-templates-and-shapes-joined.md) Templates and shapes joined: a draft begun from its shape, a shape chosen as a template is, templates set aside

*Later* ([Not yet](0591-templates-and-shapes-joined.md#not-yet)):

- A template refreshed for its shape: a template's text brought up to a shape that changed, by the shape's repairs applied there, from the shapes page.
- A component's shapes offered in New from template…, where a component wants it.

### [0594](0594-a-documents-kind-under-its-title.md) A document's kind under its title, changed there; no count of what to put right

*Not decided* ([Not decided](0594-a-documents-kind-under-its-title.md#not-decided)):

- Giving a kind to a document of a Khaani project that has none, from under its title (its dashboard lists those, with a choice of kind): Shapes does not know projects, so it would be Khaani's own line.

### [0614](0614-components-in-tabs-by-level.md) Settings › Components in tabs by level, each group a card

*Not decided* ([Not decided](0614-components-in-tabs-by-level.md#not-decided)):

- Whether the tab shown should be remembered between openings of Settings.
- Whether Components from elsewhere belongs under Device or, as an owner's tool, apart from the tabs.

### [0627](0627-the-session-engine-neutral.md) The session engine-neutral: ProseMirror's binding its own, runs the run broker's words

*Later* ([Not done](0627-the-session-engine-neutral.md#not-done)):

- Awareness in source positions (0423 step 1's "not given") still waits for a reader that wants it; the cursors stay the binding's plugins'.
- The run broker's routes (`/api/runs…`) and engine settings are still the core's (0613 §4.11's other blockers).

### [0629](0629-the-persons-workspaces-a-service.md) The person's workspaces, a service

*Not decided* ([Not decided](0629-the-persons-workspaces-a-service.md#not-decided)):

- Person part or the hub's point: 0628 (notices out of the core, on `main` beside this) moved notices out as a device's feature contributing to a point the hub reads; this moves system search out as a person's part…

### [0632](0632-the-workspaces-files-a-port-of-their-own.md) The workspace's files, a port of their own

*Not decided* ([Not decided](0632-the-workspaces-files-a-port-of-their-own.md#not-decided)):

- A component's delete undone: Subdocuments' join (a document joined to the one before it) deletes the second through `files.delete`; the delete is held, but its undo is dropped, so Edit › Undo cannot put it back.

### [0669](0669-your-component-settings-set-otherwise.md) A component's settings for you set otherwise in a workspace or on this device

*Not decided* ([Not decided](0669-your-component-settings-set-otherwise.md#not-decided)):

- A feature's part for you on the host (`PersonContext.settings`, 0417 §4) reads your default alone: it is not of one workspace, and this device's settings do not reach the host.
- Settings › You's own settings (your name, email, colour, theme…) set otherwise for a workspace: your email per workspace (one for work, one for yourself) is the case for it; not done here.

### [0841](0841-kuraas-own-components-made-from-their-manifests.md) Kuraa's own components made from their manifests

*Not decided* ([Not decided](0841-kuraas-own-components-made-from-their-manifests.md#not-decided)):

- Whether a server device should take the voices and the block renderers.
- Whether a component in `packages/` that is not ready should be able to say so (`"carried": false`), now that every one with code is carried.
- Whether what is shown in an order should say its place in its contribution (a menu item's, a Settings section's, a view's), rather than follow when its component was loaded; then `order.ts` could go, and a component…

### [0906](0906-callout-kinds-components-add.md) Callout kinds components add

*Later* ([Later](0906-callout-kinds-components-add.md#later)):

- A kind's label in other languages: a component gives one label, in its own words, for now.
- What the editor and the bar show is read when a box is drawn and when the editor is opened.
- The page reads formats' own points from the manifests it is passed: Kuraa's own formats.
- The importers (Obsidian, Notion) still map their callouts to Quarto's five.

### [0907](0907-part-of-a-document-replaced-and-replies-streamed.md) Part of a document replaced, and replies streamed

*Not decided* ([Not decided](0907-part-of-a-document-replaced-and-replies-streamed.md#not-decided)):

- Whether a body may stream too (a recording sent as it is made).

*Later* ([Later](0907-part-of-a-document-replaced-and-replies-streamed.md#later)):

- An outside surface (not Kuraa's editor) that gives `replaceRange` of its own: none exists yet; `replaceInDocument` covers those that don't.

### [0925](0925-your-components-from-a-git-repository-or-a-zip.md) Your components, from a git repository or a zip file

*Later* ([Later](0925-your-components-from-a-git-repository-or-a-zip.md#later)):

- Updated without a restart: Taking out what one component brought, and putting in its new version's, while the host runs (as a component an author is making is loaded again, 0196 step 11) needs the host to keep, for…
- A tag followed instead of a branch, and a version chosen from the repository's tags.
- Told without opening Settings: an update offered said where the person will see it, and checked for in the background.
- The `kuraa` command: adding, checking and updating components, for a server with no page open on it.

### [0926](0926-the-kits-from-kuraas-source.md) The kits from Kuraa's source, until they are on npm

*Later* ([Later](0926-the-kits-from-kuraas-source.md#later)):

- Publishing to npm, as 0196 step 3 has it, when the owner says.

### [0944](0944-components-released-on-their-own.md) Components released on their own, from a signed catalogue

*Not decided* ([Not decided](0944-components-released-on-their-own.md#not-decided)):

- Whether a workspace should, beyond names (§7), also be able to hold its devices on one version of a component (an owner's choice for a course, say), and how a device that cannot reach that version is told.
- How a version of another's is looked at before Kuraa lists it, by whom, and how long it may take.
- What the phone does for a component whose host half it may not run: its page half against the person's server's or desktop's host half, or nothing.
- Whether a server's operator may keep a catalogue of their own for their members' desktops (never for an iPhone).

*Later* ([Later](0944-components-released-on-their-own.md#later)):

- The first real release: Khaani's version raised and merged, `main` pushed and passed, `pnpm component-release khaani`; then a desktop seen to fetch it, say so in Settings › Components, and run it after Restart.
- The host started again by itself at a quiet moment (§5): no key pressed for 30 seconds, nothing running, no sync under way, or the window in the background; at most once a day; said once, quietly (Updated Khaani to 1.4).
- A feature a newer version no longer gives: its page part built into the page still drawn; taken out with the rest of the component's.
- Servers (§5): a Components folder of their own, the catalogue's versions fetched and chosen as the desktop's are, and the host started again at the hour the operator sets (04:00 by default), or now from the server's…
- Step 5: a component not carried, fetched when it is first turned on, what it does and may do shown first.
- Step 6: workspaces kept together by names (`alike`, `writes`, the fetch on an unknown name).
- Step 8: listed components of others, by hash, then by their own key off the iPhone.
- Step 7: the iPhone under 4.7, then TestFlight's external review.
- A ruleset for the app's own `v` tags, as `component/` has (Component releases): none is there yet.
- A component replaced inside a running host, without starting it again: the host keeping what each component brought (its routes, services, points' providers, rounds, formats), and taking it out.
- A server starting its host again without its members noticing: a new process taking the listening socket from the old before it stops.
- Downloads of a component's changed files only, not its whole archive.

### [0983](0983-what-links-read-of-each-document-kept-between-starts.md) What Links read of each document kept between starts, and a header's YAML read once

*Not decided* ([Not decided](0983-what-links-read-of-each-document-kept-between-starts.md#not-decided)):

- Whether a reading kept is ever checked against its text again.

*Later* ([Later](0983-what-links-read-of-each-document-kept-between-starts.md#later)):

- The headers' readings kept between starts too (the file list's titles, the details): each header is still read once at every start.
- The workspace's index (0196 §7) parses every document on its first asking, kept in memory alone.

### [0990](0990-search-by-links-and-citations.md) Search by links and citations

*Later* ([Later](0990-search-by-links-and-citations.md#later)):

- A document's own files: The pictures and files a document shows.
- Citations in the index: `cites:` parses each document with an `@` at each search that asks.

### [1001](1001-a-server-takes-components.md) A server takes components

*Not decided* ([Not decided](1001-a-server-takes-components.md#not-decided)):

- A component's commands.
- Whether a component from elsewhere may ever name a path at the top, or only under `/c/<id>/`.

*Later* ([Later](1001-a-server-takes-components.md#later)):

- A server's components' settings on that server's page in the app, for its owner alone (Not decided's second item, settled).
- A server's other small parts as components, where there is a reason: TLS issuance (`tls.ts`), mail (`mail.ts`), the meeting point (`meeting.ts`).
- A server part's contributions to what a person's server device does (none today: the two are apart by design).

### [1033](1033-a-khaanis-favorites.md) A Khaani's favorites, first in each list

*Not decided* ([Not decided](1033-a-khaanis-favorites.md#not-decided)):

- Favorites of one's own, beside the project's.
- A star in the calendar, and under an open document's title.

## The desktop and phone apps

### [0051](0051-the-app-updates-itself.md) The desktop app updates itself from signed releases; devices say which protocol they speak

*Later* ([Not done](0051-the-app-updates-itself.md#not-done)):

- Holding a release back: to try it first (a required reviewer on the `release` environment approves each build; or publish by hand, without the publish job), for when the app has more users.
- Updating only the app's code, and updates passed between devices (above).

### [0127](0127-a-tauri-shell.md) A Tauri shell

*Later* ([Not yet](0127-a-tauri-shell.md#not-yet)):

- Windows: is built and tested by CI only (all the tests pass there, and its installer is made), never yet run by a person.
- Spell suggestions on Windows and Linux: in the editor's own menus (the system's spell checker there: ISpellChecker, Enchant).

### [0135](0135-a-smaller-desktop-download.md) A smaller desktop download: pandoc and Typst when first needed, and a Node of our own

*Later* ([Not done](0135-a-smaller-desktop-download.md#not-done)):

- Typst's fonts are fetched with Typst, not one by one as documents use them.

### [0140](0140-the-tauri-app-is-the-desktop-app.md) The Tauri app is the desktop app, and installed copies of the Electron app become it

*Later* ([Not done](0140-the-tauri-app-is-the-desktop-app.md#not-done)):

- Windows signing (Azure Trusted Signing, through `KURAA_WINDOWS_SIGN_COMMAND`).
- Spell suggestions on Windows and Linux in the editor's own menus; an icon (0127).

### [0221](0221-a-host-on-phones.md) A host on phones

*Not decided* ([Not decided](0221-a-host-on-phones.md#not-decided)):

- How App Review treats components' page halves loaded at run time (0196).

### [0244](0244-kept-in-the-menu-bar.md) Kept in the menu bar

*Later* ([Not done](0244-kept-in-the-menu-bar.md#not-done)):

- The window closed, not hidden: A hidden window keeps its webview, and the page in it stays connected: memory, and the person present in the workspace that is open, as with a minimized window.
- A tray-only app (no window at all), or the hub as a service with the tray as its controller: `kuraa-host install --service` already runs a host without any app.
- Other hosts in the menu: The icon's menu is about this computer's hub, as Open in Browser opens it even while the window shows a host joined (0127).

### [0275](0275-kuraa-on-ios-a-first-app.md) Kuraa on iOS, a first app

*Later* ([Not yet](0275-kuraa-on-ios-a-first-app.md#not-yet)):

- Going to the background saves and commits; coming back connects again; keys under iOS's data protection: built in 0291.

### [0294](0294-the-page-at-a-phones-width.md) The page at a phone's width

*Not decided* ([What is not decided here](0294-the-page-at-a-phones-width.md#what-is-not-decided-here)):

- The rest of 0221's step 6: a long press for a right-click, targets of 44px throughout, Move to… beside each drag, a formatting bar above the keyboard, the on-screen keyboard (`visualViewport`) and safe areas minded…

### [0360](0360-every-transport-let-go-in-the-background.md) Every transport let go of in the background

*Later* ([Left](0360-every-transport-let-go-in-the-background.md#left)):

- Dialling through a transport: the interface 0249 sketched had `dial` too.
- Tried on the phone: by the owner, with another device on the same network and the DHT out of reach.

### [0412](0412-closing-shows-it-is-at-work.md) Closing shows it is at work

*Later* ([Not done](0412-closing-shows-it-is-at-work.md#not-done)):

- The words in the language packs: The closing page is one of the shell's own pages, whose words 0269 leaves for later (its step 5); they stay English, as they were.

### [0492](0492-smaller-downloads.md) Smaller downloads: a server for each platform, no source map, Mermaid fetched

*Later* ([Not done](0492-smaller-downloads.md#not-done)):

- Mermaid's served files are not kept by the browser (`no-cache`, as every download's): each page loads what it uses again from the host.

### [0774](0774-quitting-leaves-the-dht-at-once.md) Quitting leaves the DHT at once, and says what it waited for

*Later* ([Later](0774-quitting-leaves-the-dht-at-once.md#later)):

- The shell waits up to a second for the closing page to load before it tells the host to stop (shell.rs).

### [0827](0827-the-host-started-again.md) The desktop app starts its host again when it stops of itself

*Later* ([Later](0827-the-host-started-again.md#later)):

- Tried in a built app: a host killed while a document is open (its edits typed, a moment offline, then the page back).

### [0845](0845-a-browser-too-old-says-so.md) A browser too old says so

*Later* ([Later](0845-a-browser-too-old-says-so.md#later)):

- Should the page's code come to need a newer engine than Safari 16.4 (a regular expression's `v` flag, a library calling what Safari 16.4 lacks), the test in `unsupported.js` and its words, or `polyfills.ts`, move…

### [0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md) Open Kuraa in your browser when the system's engine is too old

*Not decided* ([Not decided](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md#not-decided)):

- The same for a person's window beside the first (0479): their hub's address and code would be opened instead.

*Later* ([Later](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md#later)):

- Browsers drop old systems too (Chromium plans to drop macOS 12): where none here runs, this way out goes with it, and only updating is left.

### [0852](0852-a-releases-files-named-one-way.md) A release's files named one way, and only those something reads

*Not decided* ([Not decided](0852-a-releases-files-named-one-way.md#not-decided)):

- Whether servers are worth releasing for Macs and Windows (8 of the 34 files): none has been downloaded but by the release itself.

### [0872](0872-kuraa-notes-for-mac-updates-itself.md) Kuraa Notes for Mac updates itself

*Not decided* ([Not decided](0872-kuraa-notes-for-mac-updates-itself.md#not-decided)):

- Delta updates (Sparkle's `BinaryDelta`): the whole zip is 26 MB, mostly BareKit and the host, which change seldom.
- Sparkle's dialogs in its 38 languages (a few hundred kilobytes) are carried; English alone, if that ever matters.

### [0875](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md) Kuraa Notes shows its Markdown, and keeps its split

*Later* ([Later](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md#later)):

- Styling only the lines an edit touched, if a note ever grows long enough for the whole to be felt.

### [0936](0936-reports-of-what-went-wrong.md) Reports of what went wrong: a device's logs sent, sealed, to a server that takes them

*Not decided* ([Not decided](0936-reports-of-what-went-wrong.md#not-decided)):

- Whether the key should be kept off the server, so that only the developer's computer opens reports (the server keeping sealed copies it cannot read).

*Later* ([Later](0936-reports-of-what-went-wrong.md#later)):

- The workspaces' Health (0744) in a report: their facts, not only their names.
- The `kuraa` host run from a terminal keeps no log file: its reports hold the page's console alone.

### [0943](0943-the-page-reconnects-as-it-comes-back.md) The page reconnects as it comes back to the front

*Later* ([Later](0943-the-page-reconnects-as-it-comes-back.md#later)):

- Not yet tried on a phone: a suspension long enough to show it, then the page connected again within a second or two.

### [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md) Looking for updates can be turned off, and Kuraa's source is linked

*Later* ([Later](0964-looking-for-updates-turned-off-and-the-source-linked.md#later)):

- A server's own looking (0951: every six hours, whether or not it updates itself) cannot be turned off.
- A changed Kuraa run for others must offer its source: the link is Kuraa's repository, with no setting for another address.

### [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) A browser opened by a code good once, and phones' photos kept without where they were taken

*Later* ([Later](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md#later)):

- The code handed to the browser without a command line: An account watching the processes as the browser starts can still trade the code first (above).
- Bytes in a HEIF's `mdat` that no item names (left over by an editor that rewrote a file) are not looked at: only what the file says is a detail, and free space, is blanked.
- TIFF cleaned (its directories rewritten without EXIF, GPS and XMP), so that a scan or a camera's raw file can be added; until then it is left out.

### [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) A start timed in the log, and the iPhone's host started as the app begins

*Later* ([Later](0981-a-start-timed-and-the-iphones-host-started-first.md#later)):

- Measured on an iPhone: what steps 2–4 gave, by step 1's lines.
- What each start reads and verifies again kept between starts: the workspace's index of its documents, the links and details, the policy's records and their signatures, whose device this is.
- The desktop app: its host started before its window is made; the choice of downloaded code, and the removal of old versions, off the main thread; a compile cache for the host's code.
- The text's place kept as the editor takes the preview's place.

### [0984](0984-back-from-the-background-without-a-wait.md) Back from the background: a slow host waited for, nothing synced into the freeze, a moment away kept short

*Not decided* ([Not decided](0984-back-from-the-background-without-a-wait.md#not-decided)):

- What a second host does where the first had not ended in ten seconds: it may find the app's port still held and serve at another, where the page has kept nothing.
- Whether Bare tells the host it is back where the app returns within its 25 s of lingering.

*Later* ([Later](0984-back-from-the-background-without-a-wait.md#later)):

- A leave on a network that does not answer at all, which the four seconds are for, did not come up while it was tried: the first ordinary use says.
- The slow DHT said once, not once for each workspace that shares the node.
- A sync with a backup begun by a token given, or by a workspace that opens while the app is away, is not put off; one put off is done on coming back whatever the data budget says.
- Tried in the Simulator (the app left and brought back, a memory warning, the page's process ended) and on an iPhone.
- Memory let go of as the app leaves: a voice's model stays loaded, its timer frozen with the host.
- The render page looked at on coming back, as the app's page is.
- The offline line shown 3.5 s after a connection is made anew, whatever the host is doing.
- `Hub.suspend` and `resume` given a limit: a save or a device's connection that never ends holds the next.

### [0986](0986-the-starts-other-work-after-the-first-screen.md) The start's other work after the first screen is answered

*Not decided* ([Not decided](0986-the-starts-other-work-after-the-first-screen.md#not-decided)):

- Whether your settings' workspace's start (its look outside the app, its signing again of what is sealed in it, up to 10 s of its queue on the phone) waits for the first screen as well; the page reads your settings…

*Later* ([Later](0986-the-starts-other-work-after-the-first-screen.md#later)):

- Tried on an iPhone: the first screen's requests and the other workspaces' readiness, by 0981's lines and the new step.
- What each workspace's opening reads and checks again at every start (saying whose this device is, the policy's records): 0981's Later.
- The look outside the app made cheaper: a whole workspace's status and its spaces' files hashed at every start, where the index's times would say most are as they were.

### [0992](0992-back-in-settings-by-a-swipe.md) Back in Settings by a swipe

*Later* ([Later](0992-back-in-settings-by-a-swipe.md#later)):

- Untried on an iPhone, beside iOS's own swipe back from the edge, which the app's web view does not take.

### [0994](0994-the-drawers-button-at-the-pages-top.md) The drawer's button at the page's top, and a grip at the edge

*Later* ([Later](0994-the-drawers-button-at-the-pages-top.md#later)):

- Untried on an iPhone: the button's place under the clock with the page reaching up there, and the grip beside iOS's own swipe back from the left edge.

### [0998](0998-a-report-holds-its-persons-lines-alone.md) A report holds its person's lines alone, on a device several people use

*Not decided* ([Not decided](0998-a-report-holds-its-persons-lines-alone.md#not-decided)):

- A workspace another person has let go of (or failed to join) is on no one's list, so its lines, still in the log, are not told apart.

### [1015](1015-the-iphones-reports-of-23-december.md) The iPhone's reports of 23 December: no word of a lost connection while the app starts its own host, a peek's buttons at the right, a set's field seen

*Later* ([Later](1015-the-iphones-reports-of-23-december.md#later)):

- Tried on the iPhone: away for some minutes, with and without a network, then its log's started again by the app lines.

### [1017](1017-the-iphones-own-menus.md) The iPhone's own menus: a long press's, and ⋯

*Later* ([Later](1017-the-iphones-own-menus.md#later)):

- Tried on the iPhone: a long press in the file tree let go, held and moved; ⋯ with the keyboard up; a menu near each edge.
- The desktop app's ⋯ as the system's, once its menus draw headings and notes (macOS has them since 14).

### [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md) The sidebar beneath the page on a phone

*Later* ([Later](1037-the-sidebar-beneath-the-page-on-a-phone.md#later)):

- Tried on an iPhone, the older one too.

### [1049](1049-the-signer-is-the-shells.md) The signer is the shell's: what is compiled into the app from outside its folder is in its fingerprint

*Later* ([Later](1049-the-signer-is-the-shells.md#later)):

- The apps already so: the next release differs in its shell, so they take it whole, and their signer with it.
- Whether code should say which signer it needs and the shell refuse code it cannot answer, apart from the fingerprint.

### [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) Where the host listens let go of as the app leaves, and listened at again as it returns

*Later* ([Later](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md#later)):

- Tried on the owner's iPhone over days: how often its log still says the host was started again, and why.
- The error that ended the host three times on 28 December (`Cannot read properties of null (reading 'byteLength')`, from a TCP socket's close while suspended) is another fault, not looked into here.

### [1094](1094-the-last-screen-shown-as-the-app-starts.md) The last screen shown as the iPhone app starts, and its page loaded while the host gets ready

*Later* ([What was tried and is not done](1094-the-last-screen-shown-as-the-app-starts.md#what-was-tried-and-is-not-done)):

- Less of the host's code at the start: The libraries for PDFs and fonts (6.7 MB) kept out of what is read, and the code packed so that Bare does not look through it for imports: 434, 432 and 434 ms to read it on a…
- The carries' questions asked without git: The wait only moved to the next to ask, as every workspace needs git's thread to open.
- Your settings opened after the first screen: They cost a healthy start little, and since 1090 the page waits for them.

*Later* ([Later](1094-the-last-screen-shown-as-the-app-starts.md#later)):

- The desktop app's page loaded while its hub gets ready, as the hub now allows.
- The page's files served by the app itself, before the host's code is read: a second or more on the iPhone.
- Bare's TCP tells that a server has closed before it has let go of it, and refuses a new one made at the same place in memory meanwhile: its authors to be told.

### [1096](1096-no-picture-of-the-last-screen.md) No picture of the last screen as the iPhone app starts

*Later* ([Later](1096-no-picture-of-the-last-screen.md#later)):

- The second or more from the files shown to the editor ready: what the components ask meanwhile (`details/documents`, `shapes/shapes`) takes the host over a second.

### [1100](1100-the-page-starts-as-it-was-left.md) The page starts as it was left, and is typed in before its host answers

*Not decided* ([Not decided](1100-the-page-starts-as-it-was-left.md#not-decided)):

- What is typed before the host answers is only in the page until the room is there.
- A document that someone else has made read-only for this person since the page was left: what is typed before the host says so is let go of, and nothing says it was.

*Later* ([Later](1100-the-page-starts-as-it-was-left.md#later)):

- The page itself sooner: its files served by the app, before the host's code is read (0.65 s on the owner's iPhone).

## How Kuraa is made

### [0136](0136-what-a-review-of-the-whole-application-found.md) What a review of the whole application found, and what changed

*Later* ([Not done yet](0136-what-a-review-of-the-whole-application-found.md#not-done-yet)):

- `--max-sessions` and a build's time limit are not in Settings; a room's `base` message keeps a state vector of any size; where every secret on record is by devices now out, what counts depends on what arrived first;…

### [0249](0249-what-the-audit-leaves-open.md) What the audit of the core leaves open

*Later* ([From the core to components, later](0249-what-the-audit-leaves-open.md#from-the-core-to-components-later)):

- Engine settings as a declared schema: an engine or environment says its settings and Preferences draws a form.
- `GET /api/companions` (core code serving the annotations' history) as a feature route over `ctx.history`.

### [0265](0265-the-host-under-bare-in-the-tests.md) The host under Bare, in the tests

*Later* ([Not yet](0265-the-host-under-bare-in-the-tests.md#not-yet)):

- The host's own tests under Bare: These ask the host from outside, as a phone is asked; what the host's tests look into inside it, under Node, they do not.

### [0472](0472-stale-specs-checked-by-lint.md) Browser specs checked by lint for names the app no longer has

*Not decided* ([Not decided](0472-stale-specs-checked-by-lint.md#not-decided)):

- Wording a merge of `main` into a branch brings stale against the branch's own new spec (merge-to-main's exit 3) is read against the branch's change alone: the ids and classes are caught there, the wording on CI…

### [0582](0582-pnpm-dev-reads-your-settings.md) `pnpm dev` reads your settings

*Not decided* ([Not decided](0582-pnpm-dev-reads-your-settings.md#not-decided)):

- Whether a change made in `pnpm dev` should be offered to the app (sent through it, as the keeper).

### [0613](0613-what-the-core-review-of-10-december-found.md) What the core review of 10 December found

*Later* ([What is left to split](0613-what-the-core-review-of-10-december-found.md#what-is-left-to-split)):

- `hub.ts` (about 2,340 lines): joining and copying workspaces (`join`, `copyHere`, `copyFromDevices`, `copyFrom`, `heldWorkspace`, `joinStatus`, with their maps), the natural next one but the most tangled with the…
- `features.ts` (`HostFeatures`, about 1,250): the answers the core asks of features (`compileFolder`, `renderLinks`, `outsideLinks`, `sendBack`, `newDocumentFields`, `draftText`, `backupKinds`, `folderText`,…
- `peers.ts` (804): about 230 lines of one-line delegators to the modules split out; callers reaching `peers.paths.`, `peers.members.` directly instead would take them away, at about 60 call sites in files other chats…
- `identity.ts` (about 1,180): a stranger's proof (`devicesIn`, `proof`, `proven`, `mayProve`, `MAX_PROOF`); the policy read (`managers`, `mayRemove`, `whoIs`, `isServerDevice`, `everServers`, `serverNames`, `servers`,…
- `App.vue` (about 1,940): your settings carried (`useYou` and its `apply`, the theme followed, features hidden before 0592 carried over, `setPersonFeature`, `setFormatBar`, `setEditorsOff`, `useSettings`; about 80…

### [0636](0636-kuraa-notes-released-with-kuraa.md) Kuraa Notes released with Kuraa, as a release of its own

*Not decided* ([Not decided](0636-kuraa-notes-released-with-kuraa.md#not-decided)):

- Whether it is on the Mac App Store, in place of the Developer ID download.

### [0703](0703-the-decisions-index-made-from-the-records.md) The decisions index, made from the records

*Later* ([Not done](0703-the-decisions-index-made-from-the-records.md#not-done)):

- Code comments that 0702 made untrue (`hubApi.ts`'s `askYours`, `hub-routes.ts`: as you confirm with your passkey) were noticed, not changed.
- Left in the wiki for want of certainty: the kept only here prompt for an identity copied before (0702 ends copies; the client still asks); the lower key makes the merges (against 0222, 0229); 0702's Said plainly, not…

### [0704](0704-what-the-records-leave-open.md) What the records leave open, in one list

*Not decided* ([Not decided](0704-what-the-records-leave-open.md#not-decided)):

- Items that are known differences or limits, kept in Not done sections (0227's and 0253's libgit2 differences, some of 0701), are listed as later where they gave no reason; whether such a section should be called…

### [0707](0707-kuraa-under-the-agpl.md) Kuraa under the GNU AGPL, with a permission for app stores

*Not decided* ([Not decided](0707-kuraa-under-the-agpl.md#not-decided)):

- The wording, by a lawyer: The permission and the contributing terms are written as plainly as they can be, not checked by one; so is whether code written by Claude, under the owner's direction, is covered by…

*Later* ([Later](0707-kuraa-under-the-agpl.md#later)):

- Windows signing: by SignPath Foundation's free programme for open-source projects, which this licence makes Kuraa eligible for (0140's open item).

### [0889](0889-fewer-merges-stopped-for-nothing.md) Fewer merges stopped for nothing

*Not decided* ([Not decided](0889-fewer-merges-stopped-for-nothing.md#not-decided)):

- Whether conflicts in code that are as plain (both sides adding at one place in `hub.ts`, the strings) want a driver of their own, or only the files split further, as is going on.

### [0921](0921-a-network-sim.md) A network sim: devices on networks of their own, joining

*Later* ([Later](0921-a-network-sim.md#later)):

- Scenarios for what the sim does not have yet: a router that maps endpoint-dependently but keeps the port (some carriers), a workspace's server offline, the joiner's address changing mid-join, a router with hairpin NAT.
- The desktop app's own host under Bare (0265), and the phone's, in the sim beside Node's: Bare runs on Linux.

### [0965](0965-each-copy-carries-its-licences.md) Each copy of Kuraa carries its licences

*Not decided* ([Not decided](0965-each-copy-carries-its-licences.md#not-decided)):

- Whether a licence not known to go with the AGPL should stop a merge (a check in `pnpm lint`, for the packages from npm: half a second) or a release, rather than be said.
- BareKit is carried as its makers built it, and its release has no notices of what is in it (V8, libuv): the list names them and their licences, without their texts.

*Later* ([Later](0965-each-copy-carries-its-licences.md#later)):

- Kuraa Notes (the Mac's and the iPhone's apps, 0601) carries no list yet: its host's packages, Bare, libgit2.
- The standard text for a package that carries no licence file, from SPDX's, where its licence is one of those.
- Only what a copy holds: the bundlers' own accounts (esbuild's metafile, as the Bare host already keeps; Vite's) would list the packages bundled, not all that are depended on.
- What a copy fetches when asked (Mermaid, LibreOffice, Kokoro's model and ONNX Runtime on a computer, DAGitty; pandoc and Typst's fonts in the desktop app) is not in the copy, so not in its list: each comes with its…

### [1000](1000-what-the-review-of-21-december-found.md) What the review of 21 December found

*Not decided* ([Not decided](1000-what-the-review-of-21-december-found.md#not-decided)):

- When a server's entry in your settings is split into a key for each field (R5's rest).

*Later* ([Later](1000-what-the-review-of-21-december-found.md#later)):

- A first copy refused for want of a commit that says whether a removed person's work still counts (A1) stays refused if that commit never comes; it could be taken as its sender holds it.
- What the readers did not reach: the identity's move (`peers/holder.ts`) and a space's keyring's epochs, `signerPipe.ts`, `sealing.ts`, `boxKey.ts` and most of `core/signer`; the transports (relay, TCP, LAN, tunnels,…
- History synced by tips alone (0227's): the tracking refs of every remote said as haves, which mends two devices that each synced through a server and never with each other.
- No check of a page's version against its host's: a browser tab kept open across a server's update.
- A table of which release speaks which protocol, and whether its floor moved, in a file a person and `serversLeftBehind` both read; the prose of `peers/link.ts:56-153` in the records.
- `core/editor`'s contract holds points of two owners (the editor component's and the core's): with that contract's next break.
- run-kit as the shape of what exists: outputs are knitr's (a closed union), an environment a container runner, the engine handed the environment and the operator's options untyped.

### [1031](1031-a-release-sooner.md) A release sooner: the Intel app on Apple silicon, the host's tests in four, main left to its candidate

*Not decided* ([Not decided](1031-a-release-sooner.md#not-decided)):

- The signed builds made while CI runs, and published once it passes: It would take about 20 minutes off every release, the most of anything here: a release would take as long as the longer of its tests and its builds.
