---
status: done
area: components
---
# 0242 · What leaves the core for components

> Follows the audit of the core's *What should leave the core for components* (beside
> [0225](0225-what-an-audit-of-the-core-found.md) and [0226](0226-what-the-audit-found-next.md)). Interprets
> [0207](0207-metadata-across-formats-and-kuraas-own-fields.md) (formats reached through their type) and
> [0189](0189-what-a-review-of-the-components-found.md)/[0196](0196-components-from-elsewhere.md) (contracts, services,
> components passed in), and [0216](0216-comments-exported-to-word.md) (comments exported to Word). Adds to the
> format contract (1.3) and the run contract (1.7). No `PROTOCOL` bump; nothing a workspace keeps changes.

**Status: built (steps 1 to 5).** Code that had leaked into the core (the host, the page, the contracts) goes to the
components it belongs to, one step at a time, each merged on its own. Nothing a person sees changes.

## Step 1: Pandoc's helpers reached through the type

The audit found the host's references and devices code importing `@kuraa/format-pandoc` directly. Since then that
code left the core ([0196](0196-components-from-elsewhere.md), step 10): the Library's `links.ts` and the Devices'
`notebooks.ts` carried the imports with them, and two were left in the host.

- **A document's body apart from its header is the type's.** The header contract (`DocumentHeaderFields`) gains
  two optional members, `body?(text)` (the text after the header, the blank lines after it taken away) and
  `withBody?(text, body)` (the header kept as written, a blank line, the body). Pandoc's header gives both. The same
  `HEADER` regex, written three times in the Library and the Devices, is gone from them.
- **The Library's notes kept in step through the document's type** (`ctx.typeOf(path)`): its title (`title.read`,
  `title.write`), its header (`header.read`, `header.write`, `body`, `withBody`), its merge and its conflicts. A
  note's own text, which the references contract says is Markdown, is merged as a Markdown file is here (the type
  `note.md` opens as). A document whose type lacks any of these is not linked to a note, and a link to one is said
  to be a problem, not kept in step.
- **A device's notebook brought in again through its type**: its body made again with `withBody`, its title with
  `header.write`.
- **What is no format's moves to the kernel.** A link to a document by its id (`doc:`, 0182: `DOC_SCHEME`,
  `DOCUMENT_ID`, `HEADING_ANCHOR`, `documentLinkOf`, `documentIdOf`) is Kuraa's own address, the same in any format,
  and was written three times (the Pandoc format, the links contract, the host's index); it is the kernel's now,
  the other two re-exporting it. `bibliographyPaths`, reading `bibliography:` (a field that means the same
  everywhere, 0207), is the kernel's too, Pandoc's format re-exporting it. The host's workspace index and its
  moving of the old bibliography (0195) import them from the kernel.
- **The host imports no format package**: its lint rule now says so (`@kuraa/format-*`), beside engines,
  environments, tools and syncs. The one other import, `createTextType` for your settings' own file, is taken from
  the format contract (`@kuraa/editor-kit`) as a format takes it. The host still starts with the standard list
  (`@kuraa/formats`), as it starts with no feature but is given them.
- **Packages:** the Library and the Devices no longer depend on `@kuraa/format-pandoc`; the links component only
  for its tests; the host has `@kuraa/format-text` only for its tests.

Left where they are, as they are about Pandoc's Markdown on purpose: the importers (Word, Obsidian), the renderers
(render-pandoc, engine-r), Compile's book (made of documents whose type says `markdown`: 0123), and a reference
source turning its notes into Markdown (references-zotero).

## Step 2: Mermaid passed in by the shell

The page imported `@kuraa/blocks-mermaid` itself, so Kuraa's own block renderer was the one a component could not
leave out or replace. Now the shell passes it in, as it passes formats and features:

- **`AppProps.blocks`**: the block renderers the shell has. Each is taken as a component's is (`addBlockRenderer`:
  its contract's version checked, a language claimed already left to the first), before any component's, so
  Mermaid keeps ```` ```mermaid ```` as before.
- **The web shell passes `[mermaidRenderer]`.** The desktop app and the hub serve the same web build
  (`apps/web/dist`), so all three have it; the client no longer depends on `@kuraa/blocks-mermaid`.
- **The client imports no format, formats list or block renderer** (lint: `@kuraa/format-*`, `@kuraa/formats*`,
  `@kuraa/blocks-*`), as it imports no feature.

## Step 3: Word comments put in by the renderer

The host wrote a document's comments into a copy of its text as pandoc's markup for Word (render-comments.ts), and
decided by `format === 'docx'` that it should. Both are pandoc's and Word's business, not the core's.

- **`RenderRequest.comments`**: the comments as the annotations feature gives them (`SentComment`, the run contract's
  since 1.4), described apart from any format. A renderer says which formats it puts them into
  (`Renderer.takesComments`, `DocumentRenderer.takesComments`: `['docx']`), is given them only for those, and says
  how many it put on their words and how many at the start (`RenderResult.comments`); the host words that after its
  message as before (*With 2 comments (1 at the start…)*). The host asks for comments with any format; what is done
  with them is the renderer's.
- **render-pandoc puts them into pandoc's tree** (sent-comments.ts), after reading the document: each a
  `comment-start` span holding its words as words (`Str`) and a `comment-end`, which pandoc's Word writer makes Word's
  own. Nothing a comment says is read as Markdown, so it can put nothing into the Word file but its words: the
  audit's injection finding is closed by how it is built, not by escaping. A heading keeps the identifier pandoc gave
  it as it read it, so nothing has to be written out to keep links to it. The passage is found as before (as a
  reader sees the text, prefix and suffix, else approximately), on the tree's words: code, math, a citation or an
  image are not cut, and nothing goes on a code block.
- **The same Word file as before.** A test renders eight documents (formatting, a passage twice, a table, code and a
  code block, a heading and a link, an escape, quotes and dashes, an approximate passage, raw Word XML in a comment)
  both ways and reads them back: the same comments, by the same people, on the same words.
- **The host keeps its markup as the fallback** for a renderer that renders to Word without taking comments: today
  engine-r (R Markdown where code runs, with rmarkdown's own pandoc), and any written before 1.7. Giving engine-r the
  same would mean a second copy of the placement in R's world; the fallback stays until a renderer needs it no more.

## Steps 4 and 5: the reMarkable's PDF work into the device, one PDF text reader

The core drew a document's comments into the PDF sent to a reMarkable (device-comments.ts: pdf-lib, fontkit, a font
of its own), wrote and read where a PDF came from (devices.ts: pdf-lib), and read a PDF's text with each character's
place (pdf-text.ts: a second pdf.js reader beside format-pdf's). Taking them out of the core's `devices` service is a
new major of the run contract, which the owner chose: [0245](0245-new-majors-of-the-contracts.md) says what run 2.0
is. In short:

- **device-remarkable** writes where a PDF came from and draws the comments in as it sends
  (`DeviceSend.send(…, { origin, comments })`), says where each item sent came from (`SentItem.origin`, from
  `sent()`), and places its ink by the words of the page (`DeviceInk.about`). Its font is its own asset, copied
  beside the desktop app's and the server's bundles.
- **One PDF text reader**: format-pdf's, through its type (`ShownType.layout`, format contract 1.4), given to a
  device's component as `DeviceContext.pdfText`.
- **The host** drops `pdfjs-dist`, `pdf-lib`, `@pdf-lib/fontkit` and `@pdf-lib/standard-fonts` (0135: the
  desktop download carries them once, with the components that use them).
- **The same as before**: the PDF sent with comments and its origin is compared, annotation by annotation, with what
  the host made before the move.

## Left in the core for now

Two things that belong with the formats stay in the core a while, each said here so it is not lost:

- **The kernel skips a Pandoc header itself.** `kernel/src/readable.ts`, reading a Markdown source as plain text (for
  search and finding a quote), passes over a YAML header at the top by a pattern of its own. That breaks, in spirit,
  the kernel's rule that it knows no format: the header is Pandoc's. It waits because every Markdown format here writes
  the same header, so nothing reads differently yet. The fix is an optional member on the format type (where its text
  starts, or what of it is read), taken where it is there; worth making once a second format needs something
  different.
- **The host's default formats are `@kuraa/formats`' `standardTypes`.** `host.ts`, `hub.ts` and
  `component-packages.ts` fall back to it where they are given no list, so the host depends on every standard format.
  The shells could pass the formats in, as they now pass block renderers (step 2). It waits for the services work
  ([0189](0189-what-a-review-of-the-components-found.md), [0196](0196-components-from-elsewhere.md)), which changes how the host
  is put together anyway; the command line's and the server's builds would still need a default list of their own.

## Contracts

- **The format contract 1.3** (`FORMAT_API_MINOR`): `DocumentHeaderFields.body?` and `withBody?`, optional. A format
  written for 1.2 is served as before; what asks for a body passes over a type without them.
- **The kernel** gains `DOC_SCHEME`, `DOCUMENT_ID`, `HEADING_ANCHOR`, `documentLinkOf`, `documentIdOf` and
  `bibliographyPaths`: additions. The links contract's `DOC_SCHEME` and `DOCUMENT_ID`, and the Pandoc format's
  exports of all six, are the same values, re-exported.
- **The run contract 1.7** (`RUN_API_MINOR`): `RenderRequest.comments?`, `RenderResult.comments?`,
  `Renderer.takesComments?` and `DocumentRenderer.takesComments?`, all optional. A renderer written for 1.6 is served
  as before, and its Word renders have comments as before, the host's way.
- **Run contract 2.0 and format contract 1.4** (steps 4 and 5): [0245](0245-new-majors-of-the-contracts.md).
- **The page's `AppProps`** gains `blocks?`, optional: a shell that passes none has no block renderers but its
  components'.
