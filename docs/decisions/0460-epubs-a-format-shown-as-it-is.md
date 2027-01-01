---
status: in progress
area: formats
---
# 0460 · EPUBs: a format shown as it is, read as a book

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1105](1105-small-open-items-the-page.md), [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: built (step 1: read).** An EPUB in the workspace opens in Kuraa: clicked in the file list, it is shown in
the main area as a book, laid out a page at a time or as one scrolled column, gone through by its contents. It is
never edited. **EPUB** is a document format of its own (`@kuraa-writer/format-epub`), listed in Settings ›
Components › Document formats and turned on and off as the others are. Adds to
[0198](0198-pdfs-a-format-shown-as-it-is.md) (shown types), which named EPUBs as fitting the same contract, and
[0209](0209-images-a-format-shown-as-they-are.md).

The owner: *"I would like a new format for epub books."*

## What is decided

**EPUBs are a shown type**, `epubFile` (id `epub`, `mediaType` `application/epub+zip`), in `standardTypes` after
images and before office documents. It claims `.epub` by name, in any case (not `.epub` alone, a hidden file). The
host knows it where 0198 says, and nowhere else: the file list gives a book its type, unread, with its icon (a book
lying open); the formats list it; its bytes come from `/api/raw`. It has no room, no merge, no words and no title
of its own, as a PDF has none. It reads nothing on the host: no `text`, `layout` or `glyphs` (below).

**Its view** (`@kuraa-writer/format-epub/view`, `EpubFile.vue`) fetches the file and lays the book out with
**foliate-js**, the library the Foliate reader is built on:

- **Pages** at first: a page at a time, two side by side where the pane is wide enough, turned by **‹ ›**, the
  arrow keys, Page Up and Page Down, or a swipe on a touch screen; or **Scroll**, one long column. One button says
  which it is and switches to the other (at first two, Pages and Scroll, neither shown pressed). A move asked for
  while a page is still turning waits for it (foliate-js passes over one asked for within a tenth of a second).
- **Contents**: the book's own table of contents, as a list to choose a heading from, showing the heading being read.
- How far through the book, in percent; **A− A+** the type a step smaller or larger (70% to 220% of the book's own).
- Its text in the app's colour where the book gives none, links as the text with a line under them; a dark theme
  draws the book light on dark. A book laid out page by page by its maker (fixed layout) is shown as it is, without
  sizes or scrolling.
- **Where it was left** in its tab, and how it was read (pages or scrolled, the size), kept as a PDF's page and zoom
  are ([0214](0214-reading-pdfs.md)): `FormatViewContext.keep`, the place an EPUB CFI.
- Its title from the book's own metadata, else the file's name. Its fetch stopped if its tab is closed first; a
  failure said, with **Try again**. A **locked** book (DRM: its `META-INF/encryption.xml` names any algorithm but the
  font obfuscations every reader undoes) is said to be one, readable only in the app it was bought for; a file that
  cannot be read as an EPUB is said to be damaged or not one.
- A link to the web, clicked, opens in the browser, as a PDF's does; a link in the book goes there in the book.

**Only EPUB.** foliate-js reads MOBI, FB2, comic books and PDFs too, picking by the file's first bytes. The view opens
an EPUB alone, by foliate-js's `EPUB` with its own zip reader, since a file is an EPUB because its format claimed it
by name (0198). Other e-book formats would be formats of their own.

### foliate-js, from its author's repository

Three libraries were weighed, as the owner prefers an established one to one of our own:

- **foliate-js** (MIT, its author John Factotum's): what Foliate, the GNOME reader, and others read with;
  maintained; built for engines as they are now (WebKit among them, which the desktop app runs in); no dependencies.
  It is not published to npm by its author (the package named `foliate-js` there is someone else's copy), so it is
  taken from its repository, pinned to a commit (`github:johnfactotum/foliate-js#78914ae…`), moved on deliberately.
- **epub.js**: the most used, but unchanged since 2022, on old dependencies (JSZip, localforage, xmldom 0.7).
- **Readium's TypeScript toolkit**: maintained by the Readium Foundation, but it reads a publication as a server
  unpacks it; reading an EPUB in the page would need that part written here.

### Nothing in a book runs, and nothing is fetched for it

A book may carry scripts (EPUB 3 allows them), and Kuraa runs nothing from a file
([0018](0018-untrusted-users.md)). foliate-js draws each chapter in a frame of the page's own origin (its `blob:`
URLs), as it must to lay the chapter out in columns; its frames have `allow-scripts` (a WebKit bug needs it for
events), so the frame's sandbox holds nothing. What holds is the **page's policy**: a frame of a `blob:` URL takes the
policy of the page that made it, and the page's lets only the app's own scripts run (`script-src 'self'`: no `blob:`
script, no inline one, no handler, no `javascript:`). foliate-js says the same of itself: use it only with such a
policy. Two more keep it so, should the policy ever be loosened:

- A script file of the book is never made a URL (the loader's `load` event refused for scripts).
- Each chapter is drawn without its `<script>`s, `on…` handlers, `javascript:` addresses and refreshes
  (`scrubbed`, as the loader's `data` event).

The page's policy changed for it, narrowly:

- `frame-src 'none'` is now `frame-src blob:`: a frame only of what the page itself made (a document's preview was a
  `srcdoc` frame, which `frame-src` does not govern). A chapter cannot take its frame elsewhere: the web is not
  `blob:`.
- `style-src` and `font-src` take `blob:` too: a book's stylesheets and fonts, which foliate-js gives the chapter as
  `blob:` URLs. Only the page makes them.

**Nothing on the web is fetched** as a book is opened: a picture or stylesheet a book names on the web would tell its
server that the book was read, by whom and when. A chapter's addresses outside the book (`src`, `srcset`, `poster`,
a linked stylesheet, an SVG's image, a `url(…)` in its styles, an `@import`) are taken out before it is drawn; the
book's own files, and `data:`, stay. (Documents show a picture on the web only when asked; a book has no such
asking, yet.)

## Not decided

- **Search in books**: a shown type may give its text (`ShownType.text`, 0213), read on the host. A book's text is
  its chapters' XHTML, which the host would read without a DOM; and a place found would have to be one the view
  brings into view (a CFI, or an offset its view counts). The next step. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- **Highlights and comments** on a book's passages, as on a PDF's (0202): foliate-js has an overlay for them, and
  places as EPUB CFIs, which `FilePlaces` would name. *Done in [0693](0693-books-and-office-documents-read-aloud.md).*
- **Search within the open book** (foliate-js has one) and **reading aloud** a book (0254, foliate-js's TTS).
  *Done in [0693](0693-books-and-office-documents-read-aloud.md) (read aloud) and [1112](1112-ten-more-open-questions-headings-books-and-merging.md) (search).*
- **The devices' and library's EPUBs** (0181, 0233), which Kuraa does not show but saves: this view could show them.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
- **Themes for the book itself** (sepia, a font of its own, line width) beyond the app's colour and a size.
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) (a font and a line width) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) (sepia).*
- **The app's colour followed as the theme changes** while a book is open: it is taken as the book opens.
  *Done in [1105](1105-small-open-items-the-page.md).*
