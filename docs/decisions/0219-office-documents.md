---
status: done
area: formats
---
# 0219 · Office documents, opened and edited by LibreOffice

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) and [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).
<!-- /made -->

**Status: built** for text documents, spreadsheets and presentations (LibreOffice 26.8.3.1, published as
`libreoffice-v26.8.3.1-kuraa`); the engine in the page still to come. A Word, Excel or PowerPoint file, or an
OpenDocument text, spreadsheet or presentation, in the workspace (`.docx`, `.odt`, `.xlsx`, `.ods`, `.pptx`,
`.odp`) opens in Kuraa and is edited there as it is, by LibreOffice: drawn as LibreOffice draws it, typed in, and
saved back to the same file in the same format. Nothing is converted into Kuraa's own text (importing, 0116, still does
that). **Office documents** is a format of its own (`@kuraa/office`), a shown type (0198) whose view edits.

The owner: *"Is there a good web assembly module for viewing and editing office documents?"*, then, of the ways
weighed (SuperDoc, docx only; OnlyOffice with x2t-wasm, which converts ODF into its own model and back;
WebODF, abandoned; community builds of LibreOffice): *"Why not use libreoffice's own wasm?"*, with the engine
built so that it can run in the host or in the page, the host's first: *"Okay, do that"*.

## LibreOffice's own WebAssembly build

LibreOffice builds for WebAssembly from its own source (`--host=wasm32-local-emscripten`), and documents a
headless build for products that bring their own window (static/README.wasm.md; Collabora's offline Online is
one). The Document Foundation publishes no binaries of it, so Kuraa builds its own, as it builds its own Node
(0135):

- **`packages/office/build/build-libreoffice.mjs`** builds the release `sources.json` names (26.8.3.1, at the
  commit its tag names, from LibreOffice's GitHub mirror), headless (`--disable-gui`: no Qt), with Writer, Calc
  and Impress (`--with-wasm-module=calc writer impress`), with Emscripten 4.0.10, as LibreOffice's notes say.
- **Three patches** (`build/patches/`), each said where it changes LibreOffice:
  1. memory that starts at 256 MB and grows to 2 GB, rather than 1 GB taken at once; and the runtime's helpers
     the engine needs exported (`callMain`, `FS`, the heaps, `dynCall`, to call LibreOfficeKit's
     functions by their pointers);
  2. under LibreOfficeKit, every posted event handled in one pass of the main loop, and the main loop said to be
     reached after each (a thread waiting in `Scheduler::IdlesLockGuard`, as Writer does while a `.docx` with
     pictures loads, waits for that). Both from eze-paz/libreoffice-wasm (MIT), which showed LibreOfficeKit
     working in this build;
  3. **LibreOfficeKit's callbacks queued in the module's memory.** LibreOffice calls back from its own thread,
     and a JavaScript function added to the module's function table on one thread is not in any other's. So the
     callback the engine registers is one compiled in (`kuraa_lok_callback_ptr`), which every thread has: it
     copies each callback into a queue and counts it at an address the engine waits on (`Atomics.waitAsync`),
     and the engine takes them in order (`kuraa_lok_take`, `kuraa_lok_free`).
- **The LibreOffice workflow** (`.github/workflows/libreoffice.yml`, run by hand) builds it on GitHub's runners.
  A whole build takes longer than one job may run, so `make` is given 280 minutes and ccache's cache (with
  LibreOffice's external tarballs) is saved however the run ends: run again, it goes on where it stopped. A
  finished build is published as a release of its own (`libreoffice-v26.8.3.1-kuraa`, a pre-release, never the
  latest; not a version of Kuraa), each file Brotli-compressed with its checksum, and the licences (LibreOffice's
  MPL 2.0, its third parties' notices). `sources.json` then pins the checksums.

## Fetched when first needed

LibreOffice is large (some 50 MB to download), and most people never open a Word document in Kuraa: it comes
as pandoc and Typst do (0135), when first needed, never with the app. It is listed with the tools (Settings ›
Components › Tools) whether or not code runs here (it runs no one's code), downloaded and removed there, and
offered where an office document is opened without it (*Download LibreOffice, about 50 MB*). Each file is
checked against `sources.json` and kept once per computer in the cache, made whole under another name first.

## The engine: one interface, the host's first

`OfficeEngine` (`@kuraa/office/engine`) is what a view needs of LibreOffice, whatever runs it: open a file;
for each open document, its kind, parts and size; a view of it for each person looking (LibreOfficeKit's views:
each its own cursor and selection); tiles of it painted; keys, mouse and `.uno:` commands posted; callbacks
(what to paint again, where the cursor and selection are, what changed); and the document saved, in its own
format. How it reaches LibreOffice is behind it.

**First, in the host** (`HostOfficeEngine`): LibreOffice runs in a Node worker, one per host process, beside
the host as pandoc does. The page asks the host for tiles and posts its input; callbacks come to it by
long-polling. This needs nothing of the page (no cross-origin isolation), works the same for the desktop app
and for the web app against a server, and keeps LibreOffice where the files are. Every keystroke goes through
the host, which costs nothing for the desktop app (the host is local) and some for a distant server.

The worker is the module's main thread: it holds the module's file system, which every one of LibreOffice's
threads hands its file calls to, so it never waits for one of LibreOffice's locks. LibreOfficeKit runs on another
thread, the one the module starts for `main` (the build runs main on a thread of its own), taken over before
LibreOffice's main runs, as eze-paz's client does in a browser: LibreOfficeKit starts there and every call to it is
made from there, a thread that may wait, as a client's is on any platform; LibreOffice's main loop runs on a thread
LibreOfficeKit starts. (Started on the main thread instead, LibreOffice stops: it expects to start on a thread that
may wait.) The worker writes what is opened into the module's files, reads what is saved, and passes the rest to
that thread. Each thread loads the glue through a script the engine writes for its run, which readies what the glue
looks for in Node (where it was loaded from, as a browser says it) and amends it in a few places it would not work
there, each said where: the main thread said to wait as a browser's does, in short turns, doing what is handed to it
between them, never blocking outright; the thread for `main` handed a port to the engine in its first message; and
the channel for scripting LibreOffice from JavaScript, unused, not sent.

**Later, in the page**, when there is a reason (typing too slow against a distant server, the web app
offline): the same build, the same interface, the module in a worker of the page. That needs the whole app
served cross-origin isolated (COOP/COEP), which changes how every cross-origin image and frame loads, so it is
left until it is needed. The app would choose where (the host when it is local), with a setting to override it,
as rendering has one (0107).

## In the host

**The format** is a shown type (0198): `office` matches `.docx`, `.odt`, `.xlsx`, `.ods`, `.pptx` and `.odp` by
name, each kind with an icon of its own (a page, a grid, a screen), listed in Settings › Components › Document
formats. The core lists the files it claims as it lists PDFs, and
never reads them as text.

**A shown type's service** is a new kind of run component (**run contract 1.2**): `RunComponent.formats`, each a
`FormatService` for a shown type by its id, with its `downloads` (listed with the tools, as a renderer's are) and
`open(ctx)`, made for a workspace the first time its routes are asked there where the host has the type, and closed
when the host stops (before the rooms are saved, so what it holds is committed first). Its routes are under
`/api/formats/<type>/<path>`: JSON, or bytes, served as themselves only when they are an image (PNG, JPEG,
WebP), else as a download. What the host gives it (`FormatServiceContext`): `isOfType`, `read` (a plain file of
its type in the workspace, never through a link), `canWrite`, `write` (a file of its type whole, written beside
it and put in its place, committed in its space, credited to who asked) and `log`. A component from elsewhere
can serve a shown type of its own the same way, once formats can come from elsewhere too.

`@kuraa/office/component` is the office format's run component, in `@kuraa/run-components`. Its routes: `status`
and `download` (LibreOffice, fetched when first needed), `open` (a viewer of a document, opening it if no one has
it open: its info, the tile size, and whether the person may change it), `info` (how it stands now: its parts,
their names, the size of the one shown), `tile` (a PNG, of the part asked for, whichever the view shows),
`thumbnail` (a whole part drawn small, a PNG), `headers` (a spreadsheet's rows and columns over an area), `input`
(keys, mouse, `.uno:` commands, text, another part, what is in sight), `events` (callbacks, long-polled for 25
seconds), `selection` (the text selected, for copying), `save`, `close`. Only `.uno:` commands are taken, never a macro or a URL LibreOffice would
open; one who may only read the document moves about and selects, and nothing else of theirs reaches it.

**Saving** writes the file whole, in its own format, and commits it, as a document's room commits. A binary
file's every version is kept whole in git, so it is not written at every pause: after changes it is saved a
few seconds after the last, at most every two minutes, when the last person leaves it, and at once with ⌘S.
A file changed elsewhere since it was opened (pulled, or written by another program) is not overwritten: what
was typed is saved beside it as a copy, and the person told.

## In the client

A view module reaches its type's service through **`FormatViewContext.request(method, path, o)`** (editor-kit):
the host's answer whatever its status, the body sent with who is looking, so that what the service commits is
credited to them. `@kuraa/office/view` draws a document: tiles laid out at the zoom it is shown at, painted again where
LibreOffice says; the cursor and the selection drawn over them; keys (with an input method's composition) and
the mouse sent to LibreOffice. A bar over it has undo and redo, bold, italic and underline, zoom, and whether it
is saved. ⌘S saves at once; ⌘C and ⌘X copy the selection as text, and a paste is typed in (its lines as
paragraphs). The ⌘ shortcuts LibreOffice has for text (bold, italic, underline, undo, redo, select all, the
alignments) are LibreOffice's; the others stay the app's.

**A spreadsheet** shows its grid at 100%, with its column letters above and its row numbers beside it (LibreOffice's
`.uno:ViewRowColumnHeaders` for what is in sight, kept in step as it scrolls), the cell's address and what is in
it in a bar above (typed there and entered in the cell with Enter, `.uno:EnterString`; Escape leaves it), the cell
the cursor is on outlined, and its sheets as tabs below. LibreOffice is told what is in sight
(`setClientVisibleArea`), so that the sheet grows as it is scrolled; and each view's zoom (`setClientZoom`), at
which a spreadsheet lays its cells out on whole pixels: its headers and its cursor are in those pixels, turned
into twips at the view's zoom so that they line up with the tiles.

**A presentation** shows one slide at a time, fitted to the pane, beside a list of its slides drawn small (each
painted whole, at its own scale, without the view leaving the slide it shows: `paintPartTile`), drawn again a
moment after a slide changes; a slide is shown by clicking it, and the bar adds **New slide** and **Delete slide**.
Its parts change with it (a slide added shown at once, as LibreOffice says; a sheet or slide added, removed or
renamed asked for again).

## Not decided

- Which formats beyond these (`.doc`, `.xls`, `.ppt`, `.rtf`: LibreOffice opens them, but saving back into them
  loses more); a spreadsheet's sheets added, renamed and moved from their tabs; a presentation's slides moved, and
  shown as a slideshow. *Done in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md); decided against: a slideshow, and other formats.*
- Two devices editing the same file: each its own LibreOffice, and a file changed on both kept as two.
  *Answered in the item itself, and built so (merging.ts keeps both).*
- Comments (0082) on an office document, and its text in Search. *Partly built in
  [1115](1115-ten-more-open-questions-books-fields-and-gestures.md); left: comments.* *Decided against in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).*
- The engine in the page, and choosing where it runs. *Decided against in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).*
- An office document's own versions in History. *Done in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).*
