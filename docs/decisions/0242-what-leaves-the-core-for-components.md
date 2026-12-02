# 0242 · What leaves the core for components

> Follows the audit of the core's *What should leave the core for components* (beside
> [0225](0225-what-an-audit-of-the-core-found.md) and [0226](0226-what-the-audit-found-next.md)). Interprets
> [0207](0207-metadata-across-formats-and-kuraas-own-fields.md) (formats reached through their type) and
> [0189](0189-what-a-review-of-the-components-found.md)/[0196](0196-components-from-elsewhere.md) (contracts, services,
> components passed in), and [0216](0216-comments-exported-to-word.md) (comments exported to Word). Adds to the
> format contract (1.3) and the run contract (1.7). No `PROTOCOL` bump; nothing a workspace keeps changes.

**Status: steps 1 to 3 built.** Code that had leaked into the core (the host, the page, the contracts) goes to the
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

## Contracts

- **The format contract 1.3** (`FORMAT_API_MINOR`): `DocumentHeaderFields.body?` and `withBody?`, optional. A format
  written for 1.2 is served as before; what asks for a body passes over a type without them.
- **The kernel** gains `DOC_SCHEME`, `DOCUMENT_ID`, `HEADING_ANCHOR`, `documentLinkOf`, `documentIdOf` and
  `bibliographyPaths`: additions. The links contract's `DOC_SCHEME` and `DOCUMENT_ID`, and the Pandoc format's
  exports of all six, are the same values, re-exported.
- **The run contract 1.7** (`RUN_API_MINOR`): `RenderRequest.comments?`, `RenderResult.comments?`,
  `Renderer.takesComments?` and `DocumentRenderer.takesComments?`, all optional. A renderer written for 1.6 is served
  as before, and its Word renders have comments as before, the host's way.
- **The page's `AppProps`** gains `blocks?`, optional: a shell that passes none has no block renderers but its
  components'.
