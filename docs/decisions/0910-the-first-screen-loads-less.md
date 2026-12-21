---
status: done
area: interface
---
# 0910 · The first screen loads less: what it does not draw comes when first used

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0946](0946-file-names-in-the-titles-own-script.md), [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) and [0997](0997-codemirror-loaded-with-the-first-code-block.md).
<!-- /made -->

> Follows [0664](0664-the-pdf-viewer-loaded-when-a-pdf-is-shown.md) (the PDF viewer loaded when a PDF is shown) for
> the rest of the page; keeps the shared modules of [0196](0196-components-from-elsewhere.md) and
> [0426](0426-every-component-sealed.md) as they are. Compression, loading states and duplicate requests are another
> record's: [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md).

**Status: asked for by the owner (2026-12-18), after the web app took 38 s to show its files on a slow connection;
built.**

## Where it stood

Measured on a local host, Chromium throttled to 300 ms and 1.6 Mbit/s with its cache off: before the file tree showed,
the page read 126 requests, 7.4 MB (uncompressed), the page's DOM ready at 36 s and the files at 38 s. Most of it was
code the first screen (the shell, the file tree, the open document in the text editor) does not run:

- The app's first script, 3.3 MB, held every window and dialog (Settings alone 0.3 MB with what only it uses), every
  component's views (the Khaani dashboard, devices, sets, the library, the graph with d3, the theme editor, previews,
  search results, the corkboard…), the EPUB, Word and image views with foliate-js, zip and gesture handling, the release
  notes' Markdown (markdown-it), the check of block drawings (an HTML and a CSS parser), and the Source view's Markdown
  grammar, which brings HTML's, CSS's and JavaScript's with it.
- any-ascii's transliteration tables (0.55 MB, for `slugify`), twice: once in the app's script, once in the shared
  `@kuraa-writer/feature-kit/workspace`.
- All of Lucide's icons (0.47 MB), needed at the start by format-pandoc's editor contract for the 18 icons it draws: its
  named imports from `lucide` reached the set's index, which feature-ui's icons load whole when first wanted, so the
  shared modules' build put the whole set in one chunk that both needed.

## What is decided

1. **A window or dialog shown only when asked for is loaded when first shown** (`later()`, core/client/src/later.ts):
   Settings, Help, the release notes, Open in, permissions, adding a workspace, the folder picker, inviting, claiming a
   workspace. Where it takes a moment, the page is covered by an empty layer under a waiting pointer (`.later-busy`, from
   150 ms) rather than nothing happening. One that cannot be loaded is asked for twice more, then said (*This could not
   be loaded*, with *Reload the page*): a page open across an update of its host asks for a part by a name that has
   gone. The settings of the first time (the welcome) stay with the page: they may be
   the first thing it shows.
2. **A component's views not drawn by the first screen are loaded when first shown** (each in its page half,
   `defineAsyncComponent`): the formats' EPUB, Word and image views; Khaani's pages and settings; Devices' view, page and
   settings; a set's view; the library's views and pages; the graph; the theme editor; read-aloud's player and voices;
   the shapes page; the preview, compile, import, publish and new-from-template panels; search's results and saved
   searches; the corkboard; one text; details' and sites' settings; the cover picker; the words panel. What is drawn in
   or beside the open document (under its title, the inspector's sections) stays with the page.
3. **Lucide's icons in format-pandoc's editor come each from its own module** (`editor/icons.ts`), so the set is loaded
   only as feature-ui's icons load it, when one is first wanted. A module renamed in a newer Lucide fails the build.
4. **The app takes `slugify`, `pathForTitle` and `folderName` from the shared `/workspace`** (core/client's
   `filenames.ts`), so any-ascii's tables are loaded once. The tables themselves stay at the start: `slugify` is
   synchronous, and the published `/workspace` says so.
5. **The Source view's Markdown grammar is loaded when a Source view is first shown** (`editor/source-language.ts`):
   until it has come, the text is shown as it is, then dimmed and its markers hung. **The check of a block's drawing**
   is loaded with the first drawing, which is drawn asynchronously already.
6. **Fonts are as they were.** Each face is an `@font-face` with `font-display: swap` and no preload, so a browser
   reads only the faces the page draws; the first screen draws Recursive (the text, with its casual, cursive and
   monospace axes, so the full face), Literata (the title), Inter upright and italic, and Plex Mono, each once.

The shared modules (the import map, `/shared/`) are unchanged: a component from elsewhere gets the same modules by the
same names.

## What it gave

The same measure, after: 153 requests, 5.0 MB before the file tree shows (from 126, 7.4 MB); the DOM ready at 23.8 s
(from 35.9 s), the files at 26.0 s (from 38.0 s), the open document at 27.7 s (from 39.8 s). On a fast link the files
show at 0.38 s (from 0.54 s). The app's first script is 1.3 MB (from 3.3 MB).

## Later

- The shared modules are all read before the files show: CodeMirror's (0.3 MB with Lezer's), used by the text editor's
  code blocks, built as the document is, and format-pandoc's and annotations' contracts. Loading CodeMirror with the
  first code block or Source view would need the editor's code blocks drawn once it has come. *Done in
  [0997](0997-codemirror-loaded-with-the-first-code-block.md)*: CodeMirror with the first code block; the contracts stay,
  as the first document needs them.
- YAML's parser is in the page twice (the app's, 94 kB, and format-pandoc's contract's), as format-pandoc's page half
  carries its own copy of the modules its contract has; and zod (94 kB) is read for the components' routes.
- any-ascii's tables (0.55 MB) are read at the start for a `slugify` few first screens call. *Done in [0946](0946-file-names-in-the-titles-own-script.md)*: no tables, file names in the title's own script.
- The components' `styles`, 0.37 MB of the first script, are all put on the page as it starts, a component's with it
  whether its views are shown or not.
