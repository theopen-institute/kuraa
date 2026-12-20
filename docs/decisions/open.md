<!-- Made by `node dev/scripts/decisions.mjs --write` from the records' own sections: change those, not this. -->

# Not decided, and left for later

What the decision records leave open: questions not yet decided, and work put off, gathered from each record's
sections for them (*Not decided* and *Later*, or an older name: *Questions for the owner*, *Not yet*, *Not done*,
*What is left*…). An item leaves this list when its record marks it, at the item's end: *Settled by [NNNN](…)*,
*Done in [NNNN](…)*, *Decided against: why* or *Dropped: why*. A replaced record's items are not listed. See the
[index](README.md) for the records themselves.

352 not decided and 468 left for later, in 383 records.

- [Writing in the editor](#writing-in-the-editor): 38
- [Formats and files](#formats-and-files): 70
- [Reading and research](#reading-and-research): 116
- [The window](#the-window): 157
- [Rendering, export and publishing](#rendering-export-and-publishing): 17
- [Running code](#running-code): 6
- [Sync, history and backups](#sync-history-and-backups): 110
- [Identity, keys and permissions](#identity-keys-and-permissions): 104
- [Hosts, hubs and servers](#hosts-hubs-and-servers): 47
- [Components and the core](#components-and-the-core): 78
- [The desktop and phone apps](#the-desktop-and-phone-apps): 42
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
- The analysis for direct effects and instruments, which DAGitty's library also works out.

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

- Where the cursor is when a document opens: "Keep the cursor at the end of the document, but start scrolled to the very top." A document opens at the start of its text (0641); this asks for the cursor at the end with…
- Whether a rename in a folder kept by name should arrange the folder (above).

### [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md) The cursor at the end on opening; folders a drag opened, shut again

*Not decided* ([Not decided](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md#not-decided)):

- Folders' open state for each device: The owner chose to keep it for each device, on being told that it already was.

## Formats and files

### [0106](0106-a-books-own-settings-and-epub.md) A book's own settings, and EPUB

*Later* ([Not yet](0106-a-books-own-settings-and-epub.md#not-yet)):

- Front matter other than the title page, such as a dedication or an epigraph kept apart from the chapters.
- A top level as real parts in a LaTeX PDF (`--top-level-division=part`).
- Numbers written as words (Chapter One), or a chapter's number and title on separate lines.

### [0108](0108-images-in-git.md) Images and other binary files: in git, cleaned on the way in, shown before they are kept

*Later* ([Not done](0108-images-in-git.md#not-done)):

- Images already in a workspace: are not cleaned: only those added from now on.
- HEIC and AVIF: cannot be added (not every browser shows them), as before.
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

- A PDF's tab restored after a reload fetches it again: from this computer, where it is kept, and from Zotero only where it is not (it changed there meanwhile, or the copy's files were cleared).
- Opening a PDF from the Library's list without the item's page.

### [0194](0194-importing-from-notion.md) Importing from Notion

*Later* ([Not yet](0194-importing-from-notion.md#not-yet)):

- PDF exports.
- Toggles keep their contents but not their folding: a toggle's title is a paragraph.
- Text colours, page icons and covers, comments, and Notion's database views (only a list is made).
- A relation as links rather than titles, and people as more than names.
- Dates written day first (`05/01/2024`) are read month first, as JavaScript reads them.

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
- Words broken across lines (`salt-` `marsh`): joined with a space, as written, since a hyphen at a line's end may be the word's own.
- Choosing inline or block: each time: decided by length alone.

### [0219](0219-office-documents.md) Office documents, opened and edited by LibreOffice

*Not decided* ([Not decided](0219-office-documents.md#not-decided)):

- Which formats beyond these (`.doc`, `.xls`, `.ppt`, `.rtf`: LibreOffice opens them, but saving back into them loses more); a spreadsheet's sheets added, renamed and moved from their tabs; a presentation's slides…
- Two devices editing the same file: each its own LibreOffice, and a file changed on both kept as two.
- Comments (0082) on an office document, and its text in Search.
- The engine in the page, and choosing where it runs.
- An office document's own versions in History.

### [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) PDFs shown by pdf.js's own viewer

*Later* ([Left](0357-pdfs-shown-by-pdf-js-s-own-viewer.md#left)):

- The outline (a PDF's bookmarks) and thumbnails: pdf.js has both; not asked for.

### [0460](0460-epubs-a-format-shown-as-it-is.md) EPUBs: a format shown as it is, read as a book

*Not decided* ([Not decided](0460-epubs-a-format-shown-as-it-is.md#not-decided)):

- Search in books: a shown type may give its text (`ShownType.text`, 0213), read on the host.
- Highlights and comments: on a book's passages, as on a PDF's (0202): foliate-js has an overlay for them, and places as EPUB CFIs, which `FilePlaces` would name.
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

- A compiled book's documents' comments, each on its document's words.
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
- Which pens: The tablet's are many (ballpoint, fineliner, marker, pencil, calligraphy, highlighter, each with widths and colours): step 3 offers the few most used, and draws all of them.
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
- When the move step goes: once the owner's workspaces have no `khaani:` left.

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

### [0603](0603-khaani-shown-at-once.md) Khaani shown at once

*Not decided* ([Not decided](0603-khaani-shown-at-once.md#not-decided)):

- What each commit changed is not kept between runs of the host: the first reading, in the background, is redone each time the app starts (2.6 s above).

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
- Kokoro on an iPhone (0254's step 5): the player takes any voice's passages, so it would read in the background once the phone's host has it.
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

- Whether to go on after the spike: the owner's, on its figures above.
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

- Dragging or deleting the rows chosen together (each is done one at a time).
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

- Keys to close a tab and to move between panes and tabs: a browser keeps ⌘W, ⌘1… and ⌃Tab for its own tabs.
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
- Several people on one login: each person is one login (0035); a shared login shares a store, as it shares an identity.

### [0210](0210-the-inspector.md) The inspector

*Later* ([Not yet](0210-the-inspector.md#not-yet)):

- Comments, footnotes and past versions (snapshots) as sections of the inspector: they are still the side panel's and the history's.
- A floating inspector in composition mode.
- Renaming the Label and Status fields themselves ("POV" for Label), and labels' colours chosen by hand.
- Keywords' colours on the corkboard's cards and in the outline; a keyword dragged onto documents.
- Bookmarks dragged in from the file tree; a bookmark to a heading.
- Settings opened scrolled to Document details from the Fields section's Add fields….
- The inspector's width changed by dragging its edge.

### [0220](0220-saved-searches.md) Saved searches

*Not decided* ([Not decided](0220-saved-searches.md#not-decided)):

- Your own saved searches, kept in your settings (0205) rather than the workspace's.
- Editing in the list, as a set's list does, through `documents.setHeader`.
- Saved searches in the file list, beside the folders, as a set's folder is.

### [0232](0232-the-views-under-the-files-name.md) The sidebar's views under the files' name

*Not decided* ([What is not decided here](0232-the-views-under-the-files-name.md#what-is-not-decided-here)):

- Whether the menu should show each view's icon and keys.

### [0267](0267-acknowledgments-in-settings.md) Acknowledgments in Settings

*Not decided* ([Not decided here](0267-acknowledgments-in-settings.md#not-decided-here)):

- The full list of every package and its licence text, as a distribution may need to ship.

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

- In a page of several documents (a composition's parts, `embedded`), whose foot is not the window's, no bar yet.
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
- No key to show or hide the bar.

### [0413](0413-a-documents-icon.md) A document's icon

*Later* ([Not done](0413-a-documents-icon.md#not-done)):

- An uploaded picture as an icon (Notion's Custom): asked about and left out for now.
- The icon elsewhere a document is named: the links picker, breadcrumbs.
- Emoji searched in the app's language (emoji-picker-element-data has 28 languages; English alone is bundled), and Lucide's tags (not in the `lucide` package) for finding an icon by meaning.
- Icons for folders without text, and for files that are not documents.

### [0414](0414-header-art.md) Header art

*Later* ([Not done](0414-header-art.md#not-done)):

- Covers made in the app (colours, gradients, patterns), as Notion's gallery has.
- Unsplash with Kuraa's own key, for no setup: an app registered with Unsplash, once the owner wants one.
- A server's browser seat: no person part there, so no Unsplash search; uploads and pictures in the workspace work, and covers chosen elsewhere show.
- Untried as built: a search with a real access key (Unsplash's answers are tested with a fake), and the phone's host (Bare, which the component says it runs on, as its fetch and files are the host's).

### [0419](0419-an-icon-and-a-cover-by-chance.md) An icon and a cover by chance

*Later* ([Not done](0419-an-icon-and-a-cover-by-chance.md#not-done)):

- Covers made in the app (0414's Not done), which would give everyone a cover by chance with no key and no pictures in the workspace, as Notion's gallery does.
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
- The document's ⋯ menu stays the pane's, at its top right; it could be the row's while there is one pane.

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

### [0542](0542-several-moved-together.md) Several moved together

*Not decided* ([Not decided here](0542-several-moved-together.md#not-decided-here)):

- Dragging several chosen together; deleting them together (0150's Not yet).

### [0545](0545-a-workspace-deleted.md) A workspace deleted, and a folder put in the Trash

*Not decided* ([Not decided here](0545-a-workspace-deleted.md#not-decided-here)):

- Taking one back from Kuraa's own kept folder: is by hand (move it back, Open a folder…).
- A workspace that could not be opened: cannot be deleted (its people cannot be read): remove it from each computer with its folder.
- Others in it: ending a workspace for everyone is not this.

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

### [0714](0714-a-testers-second-round.md) A tester's second round

*Later* ([Not done here](0714-a-testers-second-round.md#not-done-here)):

- From the same round, each for a change of its own: the phone's formatting bar with the preview (0653's bar is a computer's alone: the phone's waits for the live editor), the keyboard over the bar (the keyboard's…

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
- A note named `untitled-…` by an older Kuraa, or made by hand: it is shown by that name, where the notes app shows the same; nothing is renamed.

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

### [0890](0890-a-testers-fifth-round-the-quick-ones.md) A tester's fifth round: the quick ones

*Later* ([Later](0890-a-testers-fifth-round-the-quick-ones.md#later)):

- The server's missing your work since time moves on as it takes in more of yours: the oldest change of yours it lacks, not when it was first seen behind (peers.ts `behindSince`).

### [0900](0900-a-testers-fifth-round-second-quick-batch.md) A tester's fifth round: the second quick batch

*Not decided* ([Not decided](0900-a-testers-fifth-round-second-quick-batch.md#not-decided)):

- What the rest of the tester's 814 MB is (item 7), on their Mac: the kept folder and the people's histories measured there.

### [0902](0902-a-testers-fifth-round-third-quick-batch.md) A tester's fifth round: the third quick batch

*Not decided* ([Not decided](0902-a-testers-fifth-round-third-quick-batch.md#not-decided)):

- What was off-centre in the tester's picture of a caret beside "Surf".

### [0910](0910-the-first-screen-loads-less.md) The first screen loads less: what it does not draw comes when first used

*Later* ([Later](0910-the-first-screen-loads-less.md#later)):

- The shared modules are all read before the files show: CodeMirror's (0.3 MB with Lezer's), used by the text editor's code blocks, built as the document is, and format-pandoc's and annotations' contracts.
- YAML's parser is in the page twice (the app's, 94 kB, and format-pandoc's contract's), as format-pandoc's page half carries its own copy of the modules its contract has; and zod (94 kB) is read for the components'…
- The components' `styles`, 0.37 MB of the first script, are all put on the page as it starts, a component's with it whether its views are shown or not.

### [0930](0930-fewer-words-everywhere.md) Fewer words everywhere: a budget for each place, plain words, and the rest behind (?) or said with the error

*Not decided* ([Not decided](0930-fewer-words-everywhere.md#not-decided)):

- Whether a (?) on a phone, where nothing is pointed at, should open as a sheet.

*Later* ([Later](0930-fewer-words-everywhere.md#later)):

- The host's refusals of under a dozen words, and those it was not plain a page shows, were not gone through one by one.
- The components have no (?) of their own (HelpTip is the core client's): what was cut from them was shortened or dropped, not moved.
- The wiki's running text still says kept in step where it describes syncing in its own words.

### [0953](0953-recent-files-first-in-go-to-file.md) Recent files first in Go to file

*Later* ([Later](0953-recent-files-first-in-go-to-file.md#later)):

- Going to a heading inside a document (`#` then the heading), as 0157 leaves it.

## Rendering, export and publishing

### [0093](0093-order-and-compile-over-folders.md) Order and Compile over folders

*Later* ([Not yet](0093-order-and-compile-over-folders.md#not-yet)):

- A folder's top level as real parts in a LaTeX PDF (`--top-level-division=part`); a heading other than the folder's name; R Markdown's chunks run when compiled; a book's other settings (later: author, a table of…

### [0107](0107-rendering-without-podman.md) Rendering Markdown without Podman

*Later* ([Not yet](0107-rendering-without-podman.md#not-yet)):

- A native pandoc instead of the WebAssembly build, for speed or a version of one's own.
- LaTeX without Podman.
- Renderers in Settings' Components, with a switch of their own.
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

### [0458](0458-your-name-in-files-you-export.md) Your name in the files you export

*Not decided* ([Left open](0458-your-name-in-files-you-export.md#left-open)):

- A PDF's XMP metadata: is left as Typst wrote it; readers that prefer XMP (Acrobat) fall back to the document information where XMP names no creator.
- Kept renders: keep the name of whoever rendered them: a render made with Update when saved and downloaded later by someone else names the first.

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

## Sync, history and backups

### [0028](0028-peers.md) Devices of one workspace sync with each other, without a server

*Later* ([Not yet](0028-peers.md#not-yet)):

- The DHT's bootstrap nodes are Hyperswarm's public ones unless `--bootstrap host:port` names others.
- Membership without an upstream is a convention every device follows: a removal reaches a device only through devices that know of it, and so does a revoked link.
- A subscription link has no limit on how many times it is used: the devices that check it do not count uses together.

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
- The trust model (0038): a link holder is a full member, a removed member who still holds a link for anyone can join again with a new device, concurrent removals can split the workspace, and a copied folder is the…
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

- What a backup holds is as before: the workspace's own branches (`refs/heads/`).
- A branch new to this device: is still taken as it comes, from a backup as from a device (`Host.bringBranch`: no history of it here to judge against).

### [0208](0208-what-a-kuraa-must-know.md) What a Kuraa must know to change a workspace

*Not decided* ([Not decided](0208-what-a-kuraa-must-know.md#not-decided)):

- A person bringing a workspace up to date ("Bring this workspace up to date" in Settings): one commit, by them, rewriting what is still written in a form from before (0207's old field names), offered once the file…
- Saying which version to update to: The file names what is needed, not which release brought it.
- A page-wide notice: where no document is open: the pause is said in each open document's saving status, and in the refusal of anything that would write.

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

### [0256](0256-housekeeping-without-git.md) Housekeeping without the git program

*Later* ([Not yet](0256-housekeeping-without-git.md#not-yet)):

- The pack is made whole in memory, as packs served to devices are (0227); streamed with them.

### [0263](0263-devices-sync-with-a-phone.md) Devices sync with a host under Bare, as on a phone

*Later* ([Not yet](0263-devices-sync-with-a-phone.md#not-yet)):

- Joining when the inviting device is a server, and seats, under Bare: not tried.

### [0281](0281-libgit2-carried-by-the-app-and-the-server.md) libgit2 carried by the desktop app and the server

*Later* ([Not yet](0281-libgit2-carried-by-the-app-and-the-server.md#not-yet)):

- The host's whole suite on a Mac and on Windows, with either git.
- iOS's build: carries no licences yet (`build-es-git.mjs --target aarch64-apple-ios`).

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
- The file list does not hide the system's files: it does not commit (`.DS_Store`): it lists what git leaves, as before.

### [0376](0376-your-workspaces-on-all-your-computers.md) Your workspaces on all your computers

*Not decided* ([Not decided](0376-your-workspaces-on-all-your-computers.md#not-decided)):

- Hiding one: A workspace taken off this computer is offered again.
- Records in the entry: signed, every member's to hold, and growing with the workspace's membership.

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

### [0496](0496-yours-offered-by-name.md) Your workspaces elsewhere offered by name

*Not decided* ([Not decided](0496-yours-offered-by-name.md#not-decided)):

- On Windows the name is not told apart from the workspaces here; its dialog still says it is not on this device.

### [0534](0534-adding-a-workspace-says-how-it-goes.md) Adding a workspace says how it goes

*Not decided* ([Not decided](0534-adding-a-workspace-says-how-it-goes.md#not-decided)):

- Why the owner's last copy stayed opening: A copy cannot wait forever in any step known here: being let in has two minutes, each fetch an idle limit, opening none but its host's start.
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

### [0733](0733-begun-again-by-itself-not-on-and-on.md) Begun again by itself, not on and on

*Later* ([Later](0733-begun-again-by-itself-not-on-and-on.md#later)):

- Telling the owner on their other devices, not only on the one holding back.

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
- The online copy as a whole copy: A git server cannot confirm a version or answer a challenge, and whether libgit2 can fetch one blob by id from it was not tried.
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

### [0822](0822-deletions-from-other-devices-put-away.md) Deletions from other devices put away, never removed outright

*Later* ([Later](0822-deletions-from-other-devices-put-away.md#later)):

- A button beside the bar, Put them back for everyone: a commit that undoes another person's deletion, for whoever may change those files (the write rules decide), and a word in it that says it is an undo.

### [0829](0829-carrying-apart-from-past-versions.md) Carrying apart from past versions

*Not decided* ([Not decided](0829-carrying-apart-from-past-versions.md#not-decided)):

- Whether a person may still choose that a device carry nothing for others (a phone short of room), as a setting of its own, named for what it does, and shown to the workspace's owner in Health as a device that carries…

### [0832](0832-no-step-taken-on-a-guess.md) No step taken on a guess

*Not decided* ([Not decided](0832-no-step-taken-on-a-guess.md#not-decided)):

- Whether a folder set aside by a server's start is said anywhere but its log (`server list`, the status page).

### [0834](0834-what-differs-between-two-trees-by-libgit2s-diff.md) What differs between two trees, by libgit2's diff

*Not decided* ([Not decided](0834-what-differs-between-two-trees-by-libgit2s-diff.md#not-decided)):

- Whether the zero before a mode (What changes) is worth `MERGE_VERSION` 11, so that devices on each side of it do not make each other's merges again; or left, as no history Kuraa made can hold one.

*Later* ([Later](0834-what-differs-between-two-trees-by-libgit2s-diff.md#later)):

- libgit2's cache of trees (`GIT_OPT_SET_CACHE_OBJECT_LIMIT`, 4 KiB for trees by default) raised, so that a large folder is not inflated again at each read: what both ways of reading spent most of their time on.

### [0846](0846-a-copy-holds-the-workspaces-history.md) A copy holds the workspace's history, or waits for it

*Later* ([Later](0846-a-copy-holds-the-workspaces-history.md#later)):

- Health says it: A device whose history is the workspace's, waiting on another that began one of its own, says so in its log alone: the workspace's Health (0744) could say not in step with that device: no history in…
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

*Not decided* ([Not decided](0865-a-device-whose-git-is-busy-leads-no-session.md#not-decided)):

- Devices of an older version: do not say `paused`, nor hear it.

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
- Whether the sealed repository is served on the link as a second service or as a field of the first.
- What, in the trial, says sealed refs are ready to be the one way: weeks of use in a workspace with a phone, a computer and a server, nothing a carrier said it held missing, and step 1's measures borne out.
- Whether a git host that is no one's device (a personal backup's kind of server) could carry sealed refs for a whole workspace, unable to check signatures, readers judging all as they take it in.

*Later* ([Later](0868-sealed-packs-on-refs-of-their-own.md#later)):

- A let-go version fetched back from the sealed copies: A device that let a past version go (0756) finds its copy by the envelopes it opened (`sealed-copies.json`) and fetches that copy's parts from any device holding…
- A chain that keeps too much of others': A quiet device's chain keeps what it built on until a whole pack it never comes to (step 1: about 1.7 times the history where 17 devices write).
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

### [0917](0917-the-other-workspaces-ready-as-they-open.md) The other workspaces shown ready as they open

*Later* ([Later](0917-the-other-workspaces-ready-as-they-open.md#later)):

- The shown workspace's first page requests take 5–7.5 s on the phone (`/api/features/links/ids`, `/api/features/details/documents`, `/api/features/shapes/shapes`, `/api/outside-links`), on a thread shared with the…

### [0927](0927-a-first-copy-shows-how-far-it-has-come.md) A first copy shows how far it has come

*Not decided* ([Not decided](0927-a-first-copy-shows-how-far-it-has-come.md#not-decided)):

- How fast: A rate and the time left could be said from the same count; left out until a copy shows whether the bytes come evenly enough for a time left to be true.

*Later* ([Later](0927-a-first-copy-shows-how-far-it-has-come.md#later)):

- The sealed pack logs: A workspace sealed before sealed refs (0073) has its history replicated as pack logs, whose blocks are not counted: its copy shows the band as before, without a bar.

## Identity, keys and permissions

### [0066](0066-permissions-without-a-centre.md) Who may read and change what, without a centre

*Not decided* ([Open](0066-permissions-without-a-centre.md#open)):

- Cutoffs for spaces the remover cannot read (above).
- Whether people working outside the app accept seeing only the public layer, or Kuraa should offer a command that shows all a person's spaces to plain git.

### [0072](0072-ranks-devices-and-changes-not-kept.md) Ranks, devices that follow their people, folders that hold their space, removals confirmed, and changes not kept

*Later* ([Not yet](0072-ranks-devices-and-changes-not-kept.md#not-yet)):

- A server that puts changes in order (no timestamps yet).
- Cutoffs for spaces the remover cannot read (0066).

### [0078](0078-restrictive-wins.md) Restrictive wins, clashes shown, workspaces from before founded again, and four features gone

*Later* ([Not done](0078-restrictive-wins.md#not-done)):

- Clashes list the latest twenty, with nothing saying when one was made again: an old one stays listed.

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

### [0386](0386-welcome-signs-you-in-from-another-device.md) Welcome to Kuraa signs you in from another device

*Later* ([What is left](0386-welcome-signs-you-in-from-another-device.md#what-is-left)):

- Recovery: from the welcome (a lost device, only the recovery key left) is still in Settings › You › Account recovery.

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

### [0705](0705-every-person-in-a-folder-of-their-own.md) Every person in a folder of their own, their history with them

*Not decided* ([Not decided](0705-every-person-in-a-folder-of-their-own.md#not-decided)):

- Folders on a phone named by the app (the log, the bench, a signed-out person's workspaces out of the Files app's sight) stay where they are: they are the app's, not a person's.
- An older Kuraa, started after the move, finds the people where this one put them (0402's list), and the first person listed with an empty folder beside them, which it does not let go of.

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

### [0748](0748-pairing-words-found-when-typed.md) Pairing words found when typed, and where your identity is said once

*Not decided* ([Not decided](0748-pairing-words-found-when-typed.md#not-decided)):

- Whether a device that no longer has the identity's key should rewrite `identityHolder` itself (to none) where your settings still name it, so that your other devices stop naming it too.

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

### [0781](0781-a-server-devices-own-keys.md) A server device's own keys

*Not decided* ([Not decided](0781-a-server-devices-own-keys.md#not-decided)):

- The server's own hub: reads the server process's default person file too: a server is no one's device, and holds no key a reader seals to, so nothing is known to depend on it.

### [0806](0806-the-recovery-key-opens-and-finds.md) The recovery key: it rotates, it opens, and it finds

*Not decided* ([Not decided](0806-the-recovery-key-opens-and-finds.md#not-decided)):

- How long a server keeps answering for an identity none of whose devices it has heard from: it holds your log and your workspaces as long as it holds them now.

### [0828](0828-one-recovery-pushed-or-pulled.md) One recovery, pushed or pulled

*Not decided* ([Not decided](0828-one-recovery-pushed-or-pulled.md#not-decided)):

- Whether members' devices also wait at the meeting points of the people in their workspaces' (by their backup keys), so that even pulling needs no link: one topic more on each device for each person it works with.

### [0830](0830-your-servers-carry-your-settings-sealed.md) Your servers carry your settings, sealed

*Not decided* ([Not decided](0830-your-servers-carry-your-settings-sealed.md#not-decided)):

- Whether a server's list shows a settings' store as whose settings it is, rather than as a workspace of no name.
- A server unpaired keeps carrying your settings, sealed, until you take it out of the store (no way in the app yet).

### [0836](0836-pairing-failures-say-what-was-seen.md) Pairing that failed says what it saw of the network

*Later* ([Later](0836-pairing-failures-say-what-was-seen.md#later)):

- When this computer's public address and the other's are the same (one network), HyperDHT tries their local addresses; whether it did, and which, is inside its connect and not said.

### [0837](0837-pairing-words-sooner-and-seen-coming.md) Pairing words sooner, and seen coming

*Not decided* ([Not decided](0837-pairing-words-sooner-and-seen-coming.md#not-decided)):

- Whether to show the words before the topic is announced, now that the taker looks again every three seconds for a minute (0748 step 1): they would come at once, at the risk of words typed faster than a slow network…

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

### [0897](0897-commits-point-into-the-policys-log.md) Commits point into the policy's log

*Not decided* ([Not decided](0897-commits-point-into-the-policys-log.md#not-decided)):

- Whether the settled length alone is enough: work made under an operation not settled yet names that operation by id (step 1); how often that is, and whether a maker should wait for settling before it commits, is not…
- Whether the line should name the log by its key or by the start that began it.
- Whether this belongs with the wider review of the policy's design, and waits for it.

### [0899](0899-what-the-policy-audit-of-18-december-found.md) What the policy audit of 18 December found

*Not decided* ([Not decided](0899-what-the-policy-audit-of-18-december-found.md#not-decided)):

- Whether R4, R5 and R7 go out as one protocol bump (0.34), with 0754's carries, or two.

*Later* ([Later](0899-what-the-policy-audit-of-18-december-found.md#later)):

- B6's smaller half: `membersOf` and `baseRecord` memoised by the policy memo's key rather than evaluated again; only if R6 keeps the base.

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

*Later* ([Later](0914-a-workspace-unsealed-by-its-owners-choice.md#later)):

- 0778's step 4, when the owner says sealing's ways are trusted on real devices: the unsealed way goes, with this record's (1) and (3), and the tests that try it.

### [0915](0915-the-genesis-carries-its-state.md) The genesis carries its state

*Not decided* ([Not decided](0915-the-genesis-carries-its-state.md#not-decided)):

- Whether a workspace never started, read now from its old genesis with its owner alone, should rather be begun again by its owner as 0712 step 5 had it.

*Later* ([Later](0915-the-genesis-carries-its-state.md#later)):

- The transition (the old forms read, the carry, the first checkpoint reaching the start) goes at 0.36.

### [0916](0916-the-removal-carries-the-secret.md) The removal carries the secret

*Not decided* ([Not decided](0916-the-removal-carries-the-secret.md#not-decided)):

- Whether the leaver's and the raced device's knowledge of the secret (above) is worth a secret made by another device after the fact, as 0670 and 0659 had it, or a removal of their key by an admin.
- Whether a retired device's revocation should carry no secret in the person's other workspaces too (it does, by default: only the asking workspace knows it was retired).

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
- leavingBehind (policyOrder.ts) counts a key left behind by a change's `keep` alone, where vouchCounts lets a later recovery keep it (0801): such a recovery's changes go last for good.
- The genesis-from-start carry (0915) follows the start a device held when it ran; a start of a lower ID arriving later is never followed.
- statementFor (policyMaking.ts) takes the highest number of any vouch naming the person, where judging reads only those by a key ever their identity's.
- An admit whose statement has not come yet is judged as the bare key and refused (a clash), where it could wait.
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

- The UI, which the owner would think about: where the setting is, what it is called, whether a file's own choice (3) is offered beside it, and how a sealed file is shown in the tree and in Permissions….
- When it is the default: On for new workspaces at once, as the owner proposes, or offered as experimental first and made the default once sealing's ways have been used by a second person's devices for a while: the…
- Files for some people only, or for one person too: Whether private means every audience narrower than everyone, or only files for their maker alone.
- The owner's reading, (5): on by default in an unsealed workspace, as proposed, or off, so that private means private from the owner as well.
- Sealed workspaces after this: Whether a workspace sealed as a whole (0073, 0778) stays a choice of its own, or becomes this setting with the base sealed too.

*Later* ([Later](0938-private-files-sealed-in-an-unsealed-workspace.md#later)):

- A private file's place in an arranged folder everyone reads, kept where only its readers read it (1b: it shows at the folder's top).
- Commit messages on the workspace's own branch naming a path in a space: a rename's references rewritten in base documents (Rename … to …), a narrowing (Move … to a narrower audience).

### [0939](0939-a-keys-first-claim-stands.md) A key's first claim stands

*Not decided* ([Not decided](0939-a-keys-first-claim-stands.md#not-decided)):

- Its protocol number: with 0931's, one bump for the plan's steps, as the owner settled there.

*Later* ([Later](0939-a-keys-first-claim-stands.md#later)):

- The owner's device writing by the chain's own word of whose its key is (`holds`), so it places its own claim where a second one came before any was placed.

### [0940](0940-a-checkpoint-is-its-signing-keys.md) A checkpoint is its signing key's

*Not decided* ([Not decided](0940-a-checkpoint-is-its-signing-keys.md#not-decided)):

- Its protocol number: with 0931's, one bump for the plan's steps, as the owner settled there.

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

### [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md) A browser on a server asks your computers for your workspaces

*Not decided* ([Not decided](0467-a-seat-asks-your-computers-for-your-workspaces.md#not-decided)):

- Copying from a backup (0445) on a seat: only from your computers.

### [0491](0491-server-pair-reached-and-said.md) Pairing with a server: its listener announced afresh, and *paired* said once the role is given

*Not decided* ([Not decided](0491-server-pair-reached-and-said.md#not-decided)):

- Why the listener's announcement went stale.

### [0520](0520-your-servers-said-reached.md) Your servers said reached, or not

*Not decided* ([Not decided](0520-your-servers-said-reached.md#not-decided)):

- Whether the server is connected as a peer of a workspace (Workspace settings › People's dot) is another question: this one says whether it can be asked things, over the DHT, from this device.

### [0528](0528-server-people-shown-at-once.md) A server's people shown at once

*Not decided* ([Not decided](0528-server-people-shown-at-once.md#not-decided)):

- The server's address in its line, so a cold node could dial it without looking it up: a change to the line read by old apps and servers, useful only for a server on a fixed public address, and a stale address costs a…

### [0539](0539-a-browser-on-a-server-says-what-is-sealed.md) A browser on a server says what is sealed, and that it is not here

*Not decided* ([Not decided](0539-a-browser-on-a-server-says-what-is-sealed.md#not-decided)):

- Your other servers' names, asked of your computers as 0467 asks for your workspaces' (confirmed with your passkey).

### [0633](0633-the-servers-own-code-out-of-the-hub.md) The server's own code out of the hub, and the command line out of the host

*Later* ([What remains of 0474 §5](0633-the-servers-own-code-out-of-the-hub.md#what-remains-of-0474-5)):

- The host still falls back to `@kuraa-writer/formats` (and `formats/host`) where whoever starts it gives no types.

### [0638](0638-a-servers-settings-from-the-app.md) A server's settings from the app: shown to its owner and admins, changed by its owner, the command line winning

*Not decided* ([Not decided](0638-a-servers-settings-from-the-app.md#not-decided)):

- Admins changing some settings: none for now.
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

*Not decided* ([Not decided](0911-the-web-app-loads-sooner-and-says-it-is-loading.md#not-decided)):

- The copy in the tester's menu that waits: why its history has not come.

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

### [0952](0952-accounts-by-who-and-new-accounts.md) Accounts said by who can make one, what each starts with apart, and a new computer always by email

*Not decided* ([Not decided](0952-accounts-by-who-and-new-accounts.md#not-decided)):

- A person's own way to refuse the emailed code, for someone careful: decided against for now, as it was what left people locked out; for later, if one asks.

## Components and the core

### [0146](0146-components-own-extension-points.md) Components' own extension points

*Not decided* ([Not decided](0146-components-own-extension-points.md#not-decided)):

- The order of contributions from components loaded from elsewhere, once they can be (0091): after the standard list's, by id, until loading is designed.
- Whether a point may be offered by more than one component (a second tree offering `files.rows`): not for now, as a point's id is its component's.
- Contributions to points of components that are not loaded: passed over, said in Settings, as for a version not offered.

### [0204](0204-a-change-feed-for-every-page.md) A change feed for every page

*Not decided* ([Not decided](0204-a-change-feed-for-every-page.md#not-decided)):

- Where the view is when a PDF is drawn again: It is drawn afresh, at its first page and its zoom as it starts.
- What else could follow the feed: a component's page or a folder's view that shows what files hold (the Library's item, the corkboard's synopses) is told through the file list's change (`onFilesChange`), which says…
- A host that does not watch its folder (a server's, 0099, which serves no pages) hears of edits on its disk only when they are committed.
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

- Other contributors: Links (`links-to:`, `linked-from:`), references (`cites:`), a document's own files.
- Caching: Annotations reads its files at each search that asks.

### [0311](0311-small-moves-out-of-the-core.md) Small moves out of the core

*Later* ([What is left of section 2](0311-small-moves-out-of-the-core.md#what-is-left-of-section-2)):

- The medium moves (find and replace; the link bubble, with `FeatureEditorContext.openLink`; history, past versions and compare), run-output sharing (a decision first: a per-device namespace of signed, synced refs),…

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
- Export styles' point (0471, `kuraa.export-style`): Preview is its only user, so by 0418 §9 its point would be Preview's; the loader stays the core's (only the core reads data out of manifests).

### [0586](0586-shapes.md) Shapes: what a kind of document must hold, said over what its parts mean

*Not decided* ([Not decided](0586-shapes.md#not-decided)):

- Links to less than a document: For now a `doclink` names a whole document (the owner: "For now, we can just link to whole docs.
- Several shapes disagreeing: on one document (two that each want the body their own way): checked each, both findings shown, for now; whether one may say it excludes others is left until a second component ships shapes.
- Fields in a table's cells (a grid of questions, a rating scale): a table is a part (§3), its cells not yet; left until a shape needs them.

### [0591](0591-templates-and-shapes-joined.md) Templates and shapes joined: a draft begun from its shape, a shape chosen as a template is, templates set aside

*Later* ([Not yet](0591-templates-and-shapes-joined.md#not-yet)):

- A template refreshed for its shape: a template's text brought up to a shape that changed, by the shape's repairs applied there, from the shapes page.
- Several shapes applying to one draft by where it is: the first that requires anything begins it; the others' findings say what is missing.
- A component's shapes offered in New from template…, where a component wants it.

### [0594](0594-a-documents-kind-under-its-title.md) A document's kind under its title, changed there; no count of what to put right

*Not decided* ([Not decided](0594-a-documents-kind-under-its-title.md#not-decided)):

- Giving a kind to a document of a Khaani project that has none, from under its title (its dashboard lists those, with a choice of kind): Shapes does not know projects, so it would be Khaani's own line.

### [0610](0610-components-list-in-cards-and-groups.md) Settings › Components in cards, every part grouped

*Not decided* ([Not decided](0610-components-list-in-cards-and-groups.md#not-decided)):

- Whether a group could say what it is for in a line under its heading, as each part does.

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

- System search's switch: As a component it has a switch (Settings › Components, the You tab), where 0391 said the system's own setting decides whether Kuraa is found.
- Person part or the hub's point: 0628 (notices out of the core, on `main` beside this) moved notices out as a device's feature contributing to a point the hub reads; this moves system search out as a person's part…

### [0632](0632-the-workspaces-files-a-port-of-their-own.md) The workspace's files, a port of their own

*Not decided* ([Not decided](0632-the-workspaces-files-a-port-of-their-own.md#not-decided)):

- A component's delete undone: Subdocuments' join (a document joined to the one before it) deletes the second through `files.delete`; the delete is held, but its undo is dropped, so Edit › Undo cannot put it back.

### [0635](0635-the-windows-shared-state-shellstate.md) The window's shared state, `ShellState`, taken by composables one at a time

*Later* ([What is left (as of this record)](0635-the-windows-shared-state-shellstate.md#what-is-left-as-of-this-record)):

- `useFeatureHost`: its options made from the state by `makeFeatureApp` (featureApp.ts, 0831 R9), but `person` (the features' `Person` has its colour always); the runtime itself takes options, as its tests make it…
- `usePageAlone`: whether a document is shown, open and of a type the page opens: the open document's `path` with its type, which the state does not hold, read as one.

### [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) A person's feature set otherwise on its page; Settings' explanations behind (?)

*Not decided* ([Not decided](0657-a-persons-feature-set-otherwise-on-its-page.md#not-decided)):

- Exceptions set for a workspace this device does not hold are kept but not listed here (they are given up by the list's switch, like the rest).
- The host's other uses of your default (which backups a new workspace is offered, which a backup is copied from) read the default alone: they are not of one open workspace.

### [0669](0669-your-component-settings-set-otherwise.md) A component's settings for you set otherwise in a workspace or on this device

*Not decided* ([Not decided](0669-your-component-settings-set-otherwise.md#not-decided)):

- A feature's part for you on the host (`PersonContext.settings`, 0417 §4) reads your default alone: it is not of one workspace, and this device's settings do not reach the host.
- Settings › You's own settings (your name, email, colour, theme…) set otherwise for a workspace: your email per workspace (one for work, one for yourself) is the case for it; not done here.
- Settings set otherwise for a workspace this device does not hold are kept but not listed, as 0657's are.

### [0841](0841-kuraas-own-components-made-from-their-manifests.md) Kuraa's own components made from their manifests

*Not decided* ([Not decided](0841-kuraas-own-components-made-from-their-manifests.md#not-decided)):

- Whether a server device should take the voices and the block renderers.
- Whether a component in `packages/` that is not ready should be able to say so (`"carried": false`), now that every one with code is carried.
- Whether what is shown in an order should say its place in its contribution (a menu item's, a Settings section's, a view's), rather than follow when its component was loaded; then `order.ts` could go, and a component…

### [0874](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md) Components with no workspace open, and Podman off until wanted

*Not decided* ([Not decided](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md#not-decided)):

- Whether Run code, the host's switch on Running code's page, should be off by default too, as it does nothing without an environment.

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

- The packed kits attached to each GitHub release, so that an author needs no clone: the same files, made by the release.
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
- Downloads paced by the device's budget (0389): none on a metered connection or low battery.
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

## The desktop and phone apps

### [0051](0051-the-app-updates-itself.md) The desktop app updates itself from signed releases; devices say which protocol they speak

*Later* ([Not done](0051-the-app-updates-itself.md#not-done)):

- Holding a release back: to try it first (a required reviewer on the `release` environment approves each build; or publish by hand, without the publish job), for when the app has more users.
- A setting to stop looking for updates (each look asks GitHub, or the host named, which sees the computer's address).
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

- When servers move to Bare, if ever: once its TLS, certificates and passkeys are proven.
- How App Review treats components' page halves loaded at run time (0196).

### [0244](0244-kept-in-the-menu-bar.md) Kept in the menu bar

*Later* ([Not done](0244-kept-in-the-menu-bar.md#not-done)):

- The window closed, not hidden: A hidden window keeps its webview, and the page in it stays connected: memory, and the person present in the workspace that is open, as with a minimized window.
- A tray-only app (no window at all), or the hub as a service with the tray as its controller: `kuraa-host install --service` already runs a host without any app.
- Other hosts in the menu: The icon's menu is about this computer's hub, as Open in Browser opens it even while the window shows a host joined (0127).

### [0275](0275-kuraa-on-ios-a-first-app.md) Kuraa on iOS, a first app

*Later* ([Not yet](0275-kuraa-on-ios-a-first-app.md#not-yet)):

- Going to the background saves and commits; coming back connects again; keys under iOS's data protection: built in 0291.
- A page for touch and small screens (step 6).

### [0294](0294-the-page-at-a-phones-width.md) The page at a phone's width

*Not decided* ([What is not decided here](0294-the-page-at-a-phones-width.md#what-is-not-decided-here)):

- The rest of 0221's step 6: a long press for a right-click, targets of 44px throughout, Move to… beside each drag, a formatting bar above the keyboard, the on-screen keyboard (`visualViewport`) and safe areas minded…

### [0360](0360-every-transport-let-go-in-the-background.md) Every transport let go of in the background

*Later* ([Left](0360-every-transport-let-go-in-the-background.md#left)):

- Dialling through a transport: the interface 0249 sketched had `dial` too.
- Tried on the phone: by the owner, with another device on the same network and the DHT out of reach.

### [0364](0364-a-host-half-loaded-under-bare.md) A component's host half loaded under Bare

*Later* ([Not done here](0364-a-host-half-loaded-under-bare.md#not-done-here)):

- The desktop under Bare (0358's gap 5) would set Bare's way in its own entry, as main.ts does.

### [0365](0365-brotli-under-bare.md) Brotli under Bare

*Later* ([Not done here](0365-brotli-under-bare.md#not-done-here)):

- The downloads themselves under Bare (fetch, `Readable.fromWeb`, the components' counting stream) are tried only when a desktop runs Bare (0358's gap 5): their code is Node's, which Bare's modules mostly take, untried…

### [0366](0366-programs-under-bare-on-a-computer.md) Programs started under Bare on a computer

*Later* ([Not done here](0366-programs-under-bare-on-a-computer.md#not-done-here)):

- Podman under Bare: end to end: env-podman's calls are each in the probe, but Podman itself has not run on this Mac since it went down; tried when a desktop runs Bare (0358's gap 5).

### [0367](0367-kokoro-under-bare.md) Kokoro's voices under Bare

*Later* ([Not done here](0367-kokoro-under-bare.md#not-done-here)):

- Signing: A signed app's Bare needs the entitlements Node has on a Mac (`allow-jit`, `allow-unsigned-executable-memory`), and loading the fetched runtime, signed by another team, is to be checked then: the desktop's…
- Linux and Windows: The test runs only where Kokoro's model is, which CI has not; tried on macOS (arm64) alone.

### [0412](0412-closing-shows-it-is-at-work.md) Closing shows it is at work

*Later* ([Not done](0412-closing-shows-it-is-at-work.md#not-done)):

- The words in the language packs: The closing page is one of the shell's own pages, whose words 0269 leaves for later (its step 5); they stay English, as they were.

### [0492](0492-smaller-downloads.md) Smaller downloads: a server for each platform, no source map, Mermaid fetched

*Later* ([Not done](0492-smaller-downloads.md#not-done)):

- Node is still most of every desktop download; the desktop's move to Bare (0323) is what would change that.
- Mermaid's served files are not kept by the browser (`no-cache`, as every download's): each page loads what it uses again from the host.

### [0644](0644-older-kuraa-says-the-data-is-newer.md) An older Kuraa says the data is newer, and finds its update

*Not decided* ([Not decided](0644-older-kuraa-says-the-data-is-newer.md#not-decided)):

- Files in a workspace's own `.kuraa` and the app's data folder are not covered by the guard: the first has 0208's, the second holds nothing a release has changed the form of yet.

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

- Opening the browser by itself, with no click, where the engine is too old: left for the person to choose, as the browser then holds the access code in its tab and Kuraa runs in two places.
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
- On a device several people use (0402), a report holds the one log the device keeps, so the others' lines too.
- The `kuraa` host run from a terminal keeps no log file: its reports hold the page's console alone.

### [0943](0943-the-page-reconnects-as-it-comes-back.md) The page reconnects as it comes back to the front

*Later* ([Later](0943-the-page-reconnects-as-it-comes-back.md#later)):

- Not yet tried on a phone: a suspension long enough to show it, then the page connected again within a second or two.

## How Kuraa is made

### [0075](0075-review-fixes.md) What a review of security, the network and the data found, and what changed

*Later* ([Not done](0075-review-fixes.md#not-done)):

- Per-file write permissions for edits a shared network server takes from its own clients: all of them use one access code, so the server cannot tell who made an edit.
- A guessed hidden commit's existence can still be tested by upload-pack's acknowledgements; closing it means serving each device from its own objects.
- A room's bulk state, when a device first joins it, cannot be traced to who made each part.

### [0136](0136-what-a-review-of-the-whole-application-found.md) What a review of the whole application found, and what changed

*Later* ([Not done yet](0136-what-a-review-of-the-whole-application-found.md#not-done-yet)):

- `--max-sessions` and a build's time limit are not in Settings; a room's `base` message keeps a state vector of any size; where every secret on record is by devices now out, what counts depends on what arrived first;…

### [0137](0137-before-a-public-release.md) Before a public release

*Later* ([Not done](0137-before-a-public-release.md#not-done)):

- A server run against its people while they are signed in (0174): it serves the page that asks the browser to sign, so keys held in the browser do not stop it.

### [0188](0188-flaky-tests.md) Tests that fail once and pass the next time

*Later* ([Not done](0188-flaky-tests.md#not-done)):

- Returning to a room the host let go of shows, for a moment, the banner for an access code refused, as the client moves to the file's new room: the refusal is the same answer as a code refused.
- On a loaded computer the host can take seconds to answer (an order, a set's change), longer than a test's five-second wait; seen here with several runs at once, not yet on CI.

### [0249](0249-what-the-audit-leaves-open.md) What the audit of the core leaves open

*Later* ([From the core to components, later](0249-what-the-audit-leaves-open.md#from-the-core-to-components-later)):

- Engine settings as a declared schema: an engine or environment says its settings and Preferences draws a form.
- `GET /api/companions` (core code serving the annotations' history) as a feature route over `ctx.history`.

### [0265](0265-the-host-under-bare-in-the-tests.md) The host under Bare, in the tests

*Later* ([Not yet](0265-the-host-under-bare-in-the-tests.md#not-yet)):

- On a Mac and Windows: a Mac's since 0323 (CI's `libgit2 (macos)`); Windows with the desktop app, if it moves to Bare.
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
- `featureHost.ts` (754): navigation with the starting of parts (`navFeatures`, `startable`, the activation watch, `navigationSurfaces`, `navigation`, `fallback`, `slotOffers`).

### [0636](0636-kuraa-notes-released-with-kuraa.md) Kuraa Notes released with Kuraa, as a release of its own

*Not decided* ([Not decided](0636-kuraa-notes-released-with-kuraa.md#not-decided)):

- Whether it is on the Mac App Store, in place of the Developer ID download.

### [0684](0684-ci-s-longest-jobs-in-parts.md) CI's longest jobs in parts

*Later* ([Not done](0684-ci-s-longest-jobs-in-parts.md#not-done)):

- A spec that passed only after another one, in the same workspace, may fail in a part without it: then it is fixed to make what it needs itself.

### [0703](0703-the-decisions-index-made-from-the-records.md) The decisions index, made from the records

*Later* ([Not done](0703-the-decisions-index-made-from-the-records.md#not-done)):

- Code comments that 0702 made untrue (`hubApi.ts`'s `askYours`, `hub-routes.ts`: as you confirm with your passkey) were noticed, not changed.
- Whether 0533 (a browser's present key in its server's row) is wholly replaced: 0702 ended present keys but does not name it.
- Left in the wiki for want of certainty: the kept only here prompt for an identity copied before (0702 ends copies; the client still asks); the lower key makes the merges (against 0222, 0229); 0702's Said plainly, not…

### [0704](0704-what-the-records-leave-open.md) What the records leave open, in one list

*Not decided* ([Not decided](0704-what-the-records-leave-open.md#not-decided)):

- Items that are known differences or limits, kept in Not done sections (0227's and 0253's libgit2 differences, some of 0701), are listed as later where they gave no reason; whether such a section should be called…
- Compound items partly done (0051, 0140, 0194, 0287, 0460, 0686, 0697 and others) stay open whole: splitting them is for whoever takes them up.

### [0707](0707-kuraa-under-the-agpl.md) Kuraa under the GNU AGPL, with a permission for app stores

*Not decided* ([Not decided](0707-kuraa-under-the-agpl.md#not-decided)):

- The wording, by a lawyer: The permission and the contributing terms are written as plainly as they can be, not checked by one; so is whether code written by Claude, under the owner's direction, is covered by…

*Later* ([Later](0707-kuraa-under-the-agpl.md#later)):

- Source offered from the app: Section 13 asks it of a changed Kuraa run for others; Kuraa's own servers need not, but a link to the source in Settings (beside the acknowledgments, 0267) and on a server's pages would…
- Windows signing: by SignPath Foundation's free programme for open-source projects, which this licence makes Kuraa eligible for (0140's open item).

### [0889](0889-fewer-merges-stopped-for-nothing.md) Fewer merges stopped for nothing

*Not decided* ([Not decided](0889-fewer-merges-stopped-for-nothing.md#not-decided)):

- Whether conflicts in code that are as plain (both sides adding at one place in `hub.ts`, the strings) want a driver of their own, or only the files split further, as is going on.

### [0921](0921-a-network-sim.md) A network sim: devices on networks of their own, joining

*Later* ([Later](0921-a-network-sim.md#later)):

- Why a join through the server alone waits 6.4 s before it turns to it, and whether it need.
- Scenarios for what the sim does not have yet: a router that maps endpoint-dependently but keeps the port (some carriers), a workspace's server offline, the joiner's address changing mid-join, a router with hairpin NAT.
- The desktop app's own host under Bare (0265), and the phone's, in the sim beside Node's: Bare runs on Linux.
- What each join tries and why it gives up, said by the device as one trace (a join report), so a failure in the field says which scenario to add.

*Not decided* ([Not decided](0921-a-network-sim.md#not-decided)):

- Whether scenarios become assertions of the integration suite (a vitest project run in the container), or stay a report: a report while the promises are being found out; the suite once they hold.
