---
status: done
area: formats
changes: [0002, 0003, 0123, 0219, 0298, 0427]
---
# 0428 · Format 4.0: a format's meaning, apart from the editor's look

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0906](0906-callout-kinds-components-add.md) and [1008](1008-the-main-panels-drawn-by-the-core.md).
<!-- /made -->

**Status: decided (2026-12-06); step 1 built (the meaning added, `kuraa.format` 3.4: below, "Step 1, as built"); step 2 built (the readers switched: below, "Step 2, as built"); step 3 built (the major, format-kit 4.0.0: below, "Step 3, as built"; the release after it is a whole-app update).** The owner took every recommendation (the questions at the end), with the format services each format's own member of `kuraa.format` (which 0427 left to this record). The design of Format 4.0, for the owner to decide; it builds
nothing. It is 0418's "What follows", 2 ("Format 4.0: §7 built"), and the record 0418 §7 names: *"Format 4.0's record
builds this. It covers today's DocumentType semantics, one header, and `toPandoc`, from the review of 4 December."*

It builds [0418](0418-the-core-the-shell-and-surfaces.md) §7 (meaning to the format, appearance to the editor) on
[0423](0423-the-editor-a-component-its-contract-apart.md) (the editor a component, and the owner's caveat on its third
question: the editor is ProseMirror's, another engine another kind of document surface). Three decided records wait on
it:

- **0423**: its Q9 keeps a format's needs with editor-kit, and its step 4 moves the editor into
  `@kuraa-writer/text-editor`;
- **[0426](0426-every-component-sealed.md)**: its step 6 seals the six formats after Format 4.0 and 0423's step 4, with
  **H5**, a format's own `styles`;
- **[0427](0427-run-kits-kinds-become-brokers-points.md)**: its §6 and Q9 leave format services as
  `kuraa.run.formats` until Format 4.0 says whether they join `kuraa.format`.

It would change:

- [0002](0002-declarative-node-views.md): node view hints leave the document type; what they say of meaning becomes
  the type's `semantics`, what they say of look the ProseMirror editor module's;
- [0003](0003-pandoc-extension-point.md): format-pandoc's extension point published, as its contract;
- [0123](0123-what-a-document-is-its-type-says.md): `markdown` replaced by `toPandoc`;
- [0219](0219-office-documents.md) and 0427 §6: office's format service a member of `kuraa.format`, and
  `kuraa.run.formats` gone;
- [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md): the header form's context, and the header
  described once.

It decides the contract's shape, not every member's words; the steps that build it do.

## Step 1, as built

Step 1 (§9) adds the meaning beside what `kuraa.format` 3.3 had, takes nothing away, and switches no reader:

- **The kernel holds the new types**, as it holds `DocumentType` until the major (editor-kit re-exports them):
  `DocumentSemantics`, `DocumentHeader` (`DocumentHeaderFields` and `title`, `block`, `fields`, `required`),
  `DocumentHeaderBlock`, `DocumentLines`, and `HeaderField`, moved from editor-kit (re-exported there, the same type),
  with the kind `'structured'` beside `'yaml'`. `DocumentType` gains `semantics`, `lines`, `toPandoc` and
  `mergeVersion`, its `header` is a `DocumentHeader`, and `Reference` gains `write(path)`. Each is marked `@since 3.4
  (the format contract)`, as the kernel's members are; `check` reads no kernel tag (the kernel is no kit), so the
  formats' manifests were raised to `kuraa.format` 3.4 by hand (format-pandoc, format-rmarkdown, format-text). `POINTS`
  says 3.4; `body` and `withBody` stay optional until the major.
- **The header's block has two members more than §2 sketched**, which the editor needs to write as the editor's header
  code writes today: **`title(node, typed)`**, the block's text with a title typed in the page (a new title first, an
  empty one a title of nothing: `writeTitle`'s, not the fields' write, which appends and takes an empty field away),
  and **`make(text)`**, a header block for a document with none yet (the editor cannot make one in a type's schema
  without it). **`write(node | null, fields)` returns null** where no field is left, as `documentFields` takes the
  block away then, and is given null for a document with no header yet.
- **format-pandoc**: `semantics` (`semantics.ts`: the readers from `pandocOutline`, `pandocLinks` and the hints;
  `code` for `code_block` by its info string as `blockLanguage` reads it, which format-pandoc now has its own copy of,
  `fenceLanguage`, and for `math_display` (`latex`) and `raw_block` (`markdown`), the hints' languages; not for
  `front_matter`, which is `header.block`; `note` for `footnote_ref` and `footnote_def`, not `inline_note`, which no
  reader asks of; the makers in the type's schema); the one header (`pandocHeaderOf(schema, fields)`: the text's
  fields as before, `title` from `pandocTitle`, `block` on `front_matter`, Pandoc's fields, moved from the editor
  module, which takes them from there, and `required: ['title']`); `toPandoc` the identity; each reference's `write`
  (`markdownTarget`, a copy of the kernel's `writeTarget`, which `rewriteReferences` uses until step 2). A type built
  on Pandoc's gives `semantics` (its readers asked first) and `headerFields` through `PandocExtension`.
- **format-rmarkdown**: `semantics.code` for a chunk (`chunkCode`: its engine as knitr reads its header, `engine`
  where it names none, which is also its `language`, where the hint said `r` for every chunk; its label; its options,
  `knitrHeader` now giving them; its header as written, which runs name it by); its header fields in its type
  (`params` `'structured'`), the editor taking the same list; no `mergeVersion`, its version's comment saying why.
- **text-type** gives `lines` beside `editor.layout` (so format-text's type, and every type of lines a feature makes,
  has it); format-text changes nothing of its own. **format-image, format-pdf and office** change nothing: every member
  step 1 adds is a document type's.
- **The tests**: the format suite (`tests/format-suite.ts`) runs a conformance suite for each markdown type: every
  reader answers for some node of the corpus and throws on none; the makers' nodes are written and read back as made;
  `code.run` is what the client's chunk finder finds by the hints, and `code.language` what renders read from an info
  string; `heading`, `links`, `header.block.is` and `header.title` agree with `outline`, `links` and `title`; `toPandoc`
  is the identity on the corpus. The header's bytes are recorded (`format-pandoc/test/header-recorded.test.ts`, its file
  `recorded/header-writes.txt`): for every corpus file and six more, seven field changes and four titles, what
  `withHeaderFields`, the title's `write`, the editor's `documentFields` and `writeTitle` give, and the type's header
  (`write`, `title.write`, `block.write`, `block.title`) held to the same, character for character. A reference's
  `write` is held to what the kernel writes for it, for the corpus.

## Step 2, as built

Step 2 (§9) switches every reader of the old members to the new ones, on `main` as it stood at 551db326, sealed or not
(0426 step 5's first batch was being sealed on branches of its own: each feature's switch is a few lines in its own
files, so a seal merge after it meets a small conflict). It takes nothing away: the old members are still there, and
the formats still give them, for step 3 to remove.

- **The kernel.** `readableOf` steps over the header by `header.block`, not `outline.header`. `liveWords(doc, type?)`
  is given the document's type (feature-kit 5.0's `/workspace` re-exports it; the argument is optional, so nothing that
  calls it breaks): code by `semantics.code`, the header by `header.block`, a document of lines by its `lines.line`, none
  of which is prose; without a type, the schema's `spec.code` as before. `rewriteReferences` asks each reference's
  `write` (F2), Markdown's way only where a reference gives none. **`runsCode(type)`** (new, `semantics.ts`): whether a
  type's documents may hold code that runs, asked of `semantics.code` for a node made of each of its schema's nodes, once
  per type. The core needs it in three places below; no member says it.
- **The host.** The workspace's index and commit messages read `semantics.heading`, `semantics.links` and
  `header.block`; every title (the index, messages, the file list and its icons, file edits, devices, imports) is
  `header.title`. `chunkHolding` (offers) finds chunks by `semantics.code`'s `run` (its engine, its header as written:
  `raw`, trimmed, what was `header || engine`). Renders find the blocks to draw by `semantics.code`'s `language`, for
  blocks that do not run (a chunk is run, not drawn); `blockLanguage` on an info string is gone from the host. The merge
  signature says `id@mergeVersion`, `version` where a type gives none (every type of Kuraa's: no signature changes).
- **Renderers claim what they read.** `kuraa.run.renderers` does not exist yet: 0427, which makes it, is decided, not
  built, and renderers are `kuraa.run.code`'s. So `reads?: 'pandoc'[]` is a member of run-kit's `Renderer` at
  **`kuraa.run.code` 1.1** (render-pandoc requires 1.1), and moves with renderers to their point when 0427 is built. The
  runner's `standaloneFor(path, type)` takes a renderer by its extensions first, then one that reads `'pandoc'` for a type
  with `toPandoc` **that runs no code** (`runsCode`): R Markdown gives `toPandoc`, but its documents render where code
  runs, through knitr, as before (§4: "a render that runs them runs knitr first"); without that, render-pandoc would have
  taken every `.Rmd` file from engine-r. **render-pandoc keeps its `extensions`** beside `reads: ['pandoc']`: devices
  offer renders to each other by extension (`offersHere`, `elsewhere`, the peers' offers), a protocol between devices of
  different versions. The host gives a renderer that reads Pandoc the document through `toPandoc`, in scratch, only where
  that changes its text (for every format of Kuraa's it is the identity, so the file itself goes, its relative paths as
  they were); a published page likewise. Publishing (`mayPublishHere`) allows, where the host loads no renderer, a
  document whose type gives `toPandoc` and runs no code, in place of the `.md` regex, and says "code runs" by
  `runsCode`, in place of the `.rmd` one.
- **The client.** Its chunk finder (`chunks.ts`), a code block's run controls (`nodeviews.ts`, given `semantics.code`
  through `nodeViewsFor`) and a room's runner (`rooms.ts`, `runsCode`) read `semantics.code`, not the hints' `run`. A
  document of lines is the type's `lines` (Editor.vue, ReadOnlyDoc, PastVersion, DocumentMenu, the View menu's commands,
  the panes' overlays, a match's place, the tree's groups; `lines.ts` takes `DocumentLines`). The header's block is
  `header.block` (the title read again, the words' language detected after it, the placeholder, which takes a test now,
  not a node's name), titles `header.title` (Editor.vue, New file's first text, the tree's `titled`).
- **The features.** Outline: `semantics.heading`, and `lines` for its menu. Links: what a document links to by
  `semantics.links`, headings by `semantics.heading`; a link to a document made by `make.docLink` (`[[`, the chooser, a
  dropped file) and drawn by its view on the node `make.docLink` makes, read by `docLink`. Subdocuments: a split's and a
  merge's notes by `note`, the heading it begins with by `heading`, the header by `header.block`, the merged document's
  title made by `make.heading`. Annotations' band and onetext's top: `header.block`. Read aloud: `code`, `image`,
  `lineBreak`, `header.block`, `lines` (the reader is given each editor's type by its plugin). Sets: a card's text read by
  the type's nodes (code and notes' text left out, line breaks as spaces) where it has `semantics` and `header.body`,
  after `header.body`, else its `prose`; no `markdown` flag. Compile: a book's documents are those whose type gives
  `toPandoc` (`isBookDocument`), each joined through it. The Library's notes: `header.title`, `body` and `withBody`, no
  flag. Search, templates, find, preview, words and composition: `header.title`, `lines`, and `liveWords` given the type.
- **The format suite** keeps the chunk finder by the hints (`chunksByHints`, in the suite until step 3) and holds both
  `semantics.code`'s runs and the client's finder to it.

**Where the code says more than §3 did.** `semantics` has no reader for a link's mark or maker for a note, so two
readings stay Pandoc's: links' `[[` still writes a link by path with the schema's `link` mark where a document has no
id (`make.docLink` covers the link by id), and subdocuments relabel a note by writing its `label` attribute (read by
`note`). Links reads a heading's own identifier from Pandoc's attributes (`{#harbour}`), which another format's headings
simply lack (their identifier is then made from their words).

**What still reads an old member**, outside the formats, editor-kit and their tests, and why:

- `HeaderSpec.fieldsOf`: Editor.vue's `OpenDocument.header()`, OverTitle.vue and UnderTitle.vue. It is the open
  document's header, which step 3 makes in the editor from `header.block` (§2, §9 step 3).
- `SettingsComponents.vue`'s `e.header` (whether an editor module edits): it goes with `HeaderSpec` in step 3 (§2).
- The hints' look: the client's node views (`nodeViewsFor`, `buildNodeViews`) draw code blocks and chips from
  `editor.nodeViews` until they read the editor module's `views` (step 3); only their runs are read from `semantics`
  now. Their drawings are claimed by an info string (`kuraa.blocks`' `claims(info)`, `blockLanguage` in
  `blockDrawings.ts`): the editor's look, with the node views.
- references-zotero's `note.ts` writes a Pandoc document as a Zotero note by Pandoc's node names: a reader of
  format-pandoc's schema (its contract, 0426 H6), not of a type's members.
- Editor plugins that ask whether the cursor is in code by the schema's `spec.code` (find, links' picker, comments,
  coding): ProseMirror's own flag in the editor, not a member of the type.

## Step 3, as built

Step 3 (§9) is the major, on `main` as it stood at b9077ddc: editor-kit renamed, the old members gone, and the editor's
part of a header the editor's. **The release after it is a whole-app update**: every format's manifest requires
`kuraa.format` 4.0 and run-kit is 5.0.0, so no component built against 3.x or run-kit 4 loads in it, and none built
against it loads in an app before it. No schema, file, room key or merge signature changed: the header's recorded bytes
(§8) pass unchanged on the new paths, and the format suite runs for every format.

- **format-kit 4.0.0** (`packages/format-kit`, from `packages/editor-kit`; imports, the shared table, the lint, `check`,
  the scripts, the template and the wiki renamed; `scripts/kit-versions.mjs` reads the kit at its old path for a release
  before the rename). Its three entries, as §7 has them: **`.`** (the type and what it is made of, `defineFormat`,
  `isFormat`, the page half's neutral members, `FormatView`, the block renderer, `POINTS`, the kernel's functions a
  format needs), which imports no ProseMirror editor package (the lint refuses `prosemirror-state`, `-view` and
  `./prosemirror` in it); **`/prosemirror`** (`FormatEditor`, `EditorContext`, `NodeLook`, `FormatCommands`,
  `FormatBarItem`, `HelpItem`, `DELIBERATE_EDIT`, and `EditorFormat`: a page half whose `editor` is checked);
  **`/host`** (`FormatService` and its context, routes and `FormatDownload`; `HostFormat`, `isFormatService`). All
  three are in the shared table (`/prosemirror` for the page, `/host` for the host) and published. Every 1.x–3.x `@since`
  tag is gone from the kit and the kernel; `kuraa.block` stays 1.1.
- **Gone**: `DocumentType.markdown`, `outline` (and `DocumentOutline`), `links`, `title`, `editor` (and
  `EditorContribution`, `NodeViewHint`, `LayoutHint`); `HeaderSpec` and `FormatEditor.header`; `EditorContext.overTitle`,
  `underTitle` and `references`; `FormatEditor.headerForm`, `languages` and `source` (to the page half); the header
  field kind `'yaml'` (`'structured'` alone); `body` and `withBody` are required (§2). feature-kit no longer re-exports
  the kernel's `EditorContribution`, `LayoutHint` and `NodeViewHint` (nothing read them).
- **The page half** (`Format`, from the main entry): `type`, `editor?` (an object there, `FormatEditor` in
  `/prosemirror`'s `EditorFormat`), `view?`, `headerForm?`, `languages?`, `source?`, `styles?`, and a host half's
  `service?` (`/host`'s `HostFormat`). `HeaderFormContext.header()` gives the open document's header
  (`OpenDocumentHeader`: `get`, `set`, its block's `text()` and `write(text)`) in place of the editor's view.
  `kuraa.formats` 1.1 gives a page half by its type (`format(type)`), whether or not its editing is on; the client puts
  each page half's `styles` on the page while the format is there (`formats.ts`), and `check` reads a format's page
  half's `styles` as it reads a page part's (each selector under one of its own classes). No format of Kuraa's has
  `styles` yet: each moves its look in its own 0426 step 6 merge.
- **The editor's** (still the client's, until 0423 step 4): `docHeader.ts` draws the header's block as the title (a
  node view for the block `header.block` makes, `.doc-title` as before, the rows over and under it put around it),
  makes a header for a document with none from the first title typed, guards the block from typing and keeps the
  cursor out of it, and gives the open document's header (`openHeader`) to features (`OpenDocument.header`,
  `TitleDocument.header`) and to the header's form. It is format-pandoc's `editor/header.ts`, made generic over
  `header.block` and `header.title`: the title typed is written with `header.block.title`, only the characters that
  changed; fields with `header.block.write`; the whole block with `header.block.make`. The editor now draws the title
  whatever editor module is on, or none (format-pandoc's drew it only while its editing was on). Its node views draw an
  editor module's `views` (`NodeLook`: 0002's hints' look, without `run`, which is `semantics.code`'s), so a format
  whose editing is turned off draws its code blocks plainly, as ProseMirror's `toDOM` has them.
- **`EditorContext.service(name)`**: what the editor hands an editor module by name. Citing is the only one: the
  provider of the shell's `citing` slot, as the Library's `library.citing` (`CITING_SERVICE`, `@since library.citing
  1.0`, provided by the Library's manifest). Citing's types (`EditorReferences`, `ReferenceMatch`, `Quotation`,
  `REFERENCE_DRAG_TYPE`) moved to `@kuraa-writer/library/contract`; feature-kit types the slot and
  `TextEditorOptions.references` as `object`, since it cannot import a component's contract. format-pandoc and
  format-rmarkdown name `library.citing` in `uses`. The editor does not check an editor module's `uses` against the name
  asked: it answers `library.citing` to any.
- **Office's service** is its host half's member (`defineFormat({ type: officeFile, service })` from `/host`,
  `format-component.ts`; its run component `component.ts` gone), with LibreOffice among what it `acknowledges`; its
  manifest `brings` only `formats`, `requires` only `kuraa.format` 4.0, and `may` `workspace.edit` (its context's
  `write` is marked so) and `network`. The host takes a format's service from a component's host half (`take()`: a
  shown type's only) and Kuraa's own from `@kuraa-writer/formats/host` (`standardFormatServices`), as it takes
  `standardTypes`; the Runner lists their downloads with the tools, the hub their acknowledgments. **`kuraa.run.formats`
  left run-kit** (its `formats.ts`, `RunComponent.formats`, the kind), so run-kit is **5.0.0**; a manifest naming it is
  refused with where it went. Its routes are not typed as a feature's yet (§6 asks for that); the host does not enforce
  its `may` (no format's was before).
- **format-pandoc's contract** is published and shared, in **two modules** where §7 has one: `/contract` (host and page:
  `createPandocType`, `PandocExtension`, `readCitation`, and `pandocMarkdown`, `pandocMarks`, `PANDOC_VERSION`, which R
  Markdown's type is built with) and `/editor-contract` (page: `createPandocEditor`, `PandocEditorExtension`,
  `insertNode`, `pandocViews`), because the editor module imports `prosemirror-state` and `-view`, which a host half on
  Bare never loads. Its point is **`format-pandoc.extension`** 1.0, not §7's `pandoc.extension`: `check` finds where a
  point is declared by its id's owner (`format-pandoc.` → `@kuraa-writer/format-pandoc/contract`). The header's form and
  the Source view's look (`pandocPage`: Vue and CodeMirror, which `contract-build.mjs`'s tsup does not compile) are not
  in it: R Markdown's page half takes them from format-pandoc's package (`/page`) until its seal (0426 step 6).
  `contractBuild` takes the entries to build (`['contract', 'editor-contract']`). format-rmarkdown names the point in
  `uses` and imports both modules. references-zotero, built on `main` beside this step (0427's References, 0426 H6),
  asks the core's `kuraa.formats` for the type (`type('pandoc-markdown')`, the host's half of that service, which 1.1's
  `format(type)` leaves as it was) and imports only `readCitation` from `/contract`, whose list the merge made the union
  of both (main's `readCitation`, `CITATION_KEY` and `citeKey` with this step's). The core host imports `/contract`
  itself (its standard types include R Markdown's), the first component contract it does: the app and the server carry it among their shared modules, and
  component-test, whose kit leaves shared modules to the author, takes `@kuraa-writer/format-pandoc` as a peer, as it
  takes text-type. One copy, the provider's: format-pandoc's own halves and `@kuraa-writer/formats`
  take the type and the editor module through the two contracts, and a shipped host's bundle, as the page's build
  does, takes a shared module imported from within its own package as the shared one (`sharedExternal`). With two
  copies, the built page registered prosemirror-tables' cell selection twice and did not start.
- **format-pandoc's page half** (`editor/component.ts`): the type, its editor module and `pandocPage(type)` (the form,
  of the type's header's `fields` and `required`, and `markdownSource`); R Markdown's the same on its own type.
  format-text's page half gives its `languages` (BibTeX) and no editor module. The standard page halves are
  `@kuraa-writer/formats/editor`'s `standardPages`, given to the client as `AppProps.formats` in place of `editors` and
  `views`; each format package exports its page half as `/page-half`.
- **`check`**: `KIT_OF` names format-kit for `kuraa.format` and `kuraa.block`, `BARE_SINCE` maps
  `@kuraa-writer/format-kit` (all its entries) to `kuraa.format`, `KIT_MAJOR` keeps `kuraa.format` (a format's peer must
  be `^4`), and a format's `styles` are checked (above). The kernel keeps the type's declarations, re-exported by
  format-kit, as before, and carries no `@since` tag, so `check` reads none there.
- **Tests moved with the code**: the header's recorded bytes (`header-recorded.test.ts` and `recorded/header-writes.txt`)
  and the editor's header tests (`doc-header.test.ts`, with the open header's reads and writes from `header-form.test.ts`)
  are the client's now. The format suite drops the comparisons with the old members and the chunk finder by the hints;
  the language a block renderer would claim is checked against the editor module's `views`, which the formats' tests
  pass in.

## Why

**The review of 4 December** (field notes, `kuraa-component-review-2026-12-04.md`, §2.3 and §3.2) found that "what a
document *means* has no home". Measured again on `main` at 5b8c68b9:

- **Features key on Pandoc's node names (F1).** Outline (`heading`), links (`doc_link`, the `link` mark),
  subdocuments' split (`footnote_ref`, `footnote_def`, `front_matter`, `heading`), annotations (`front_matter`), read
  aloud (`image`, `hard_break`), sets' reading (`footnote_def`, `hard_break`), onetext (`front_matter`) and the kernel's
  words (`spec.code`, an `image` with `alt`). Another format's documents quietly lose their outline, links, comments'
  band, reading aloud and splitting.
- **One header is described in six places (F4).** `DocumentType.header` (fields in the text), `DocumentType.title`
  (the title in the text), `DocumentType.outline.header` (which block is the header), `FormatEditor.header`
  (`HeaderSpec`: the block's node name, the fields through the live view, the fields offered, those required), the form
  (`FormatEditor.headerForm`), and `markdown` ("Pandoc's Markdown with a YAML header"). And three components name the
  header's node themselves.
- **Interchange is a flag (F3).** `DocumentType.markdown` is a Pandoc flag in a neutral contract. Compile's books
  (`isBookDocument`), sets' card text, the Library's notes and publishing (a `.md` regex in `peers.ts`) depend on it,
  and render-pandoc claims files by extension (`['.md', '.markdown']`), not by type.
- **The type's "client only" part is read by the host (F5).** `DocumentType.editor.nodeViews`, 0002's hints, says
  which blocks run code and in what language: the host reads it to offer runs (`offers.ts`) and to find blocks to draw
  for renders (`renders.ts`), and the client's chunk finder reads `run.parseHeader`, a function. The same hints say how
  a block looks (a header's braces, wrapping, an atom's class). Meaning and look share one object.
- **`editor.layout` is read as meaning.** Find, outline, preview, the ⋯ menu and past versions ask
  `type.editor?.layout` to mean "a file of lines, not prose".
- **`version` does three jobs (F6):** the room's key, the merge signature, and what a file matches. R Markdown fakes
  its own as `PANDOC_VERSION * 1000 + 1`.
- **The block contract parses info strings (F7).** `blockLanguage` reads Pandoc's and knitr's fences for the core.
- **Formats built on Pandoc use format-pandoc's private package (F8).** format-rmarkdown imports
  `createPandocType` and `createPandocEditor`, unpublished.
- **Office spans three contracts in two kits (F9):** a shown type (`kuraa.format`), a view, and a format service
  (`kuraa.run.formats`, run-kit).
- **The editor context carries one feature's API (F10):** `references`, `Quotation`, `REFERENCE_DRAG_TYPE`.
- **Conventions are unwritten (F11):** `.doc-title[contenteditable]`, read by onetext, annotations and the Library's
  note editor; the title drawn by each format, which must also place the core's rows over and under it
  (`EditorContext.overTitle`, `underTitle`).
- **A format has no look of its own (H5).** The client's `style.css` styles about 80 classes of format-pandoc's editor
  (tasks, notes, citations, images, tables, columns, conflict blocks), and the client's `nodeviews.ts` draws every
  format's code blocks and chips from the hints.

## 1. What a format is in 4.0

**A format is what a kind of file is** (0418 §7). In 4.0 it has two halves of a different sort, not of a different
place:

- **Its meaning**: what the file is, the same on every device, in the host and the page, for every surface and every
  engine. Its document type: the model, parsing and writing, the source map, the header, what its nodes mean, its
  prose, what it names, how it merges, and what it is in Pandoc's terms.
- **Its look and behaviour in one engine**: its **editor module**, for ProseMirror's editor, the one editor of text
  documents (0423 §7). Plugins, node views, commands, the formatting bar, the shortcuts sheet.

Beside them, a format's page half gives what any surface showing its files may use, whatever its engine: its header's
form, its languages to highlight in, its source's look, its `styles`, and, for a shown type, its view.

### The engine-neutral line

**The document model is the core's, not the editor's.** A document's live state is a ProseMirror document held in Yjs
by y-prosemirror's mapping, which every device must share (0423 §6: a fundamental). So `prosemirror-model` (a
`Schema`, a `Node`) is the shape of every text document in a room, on the host as in the page, headless. It is not
"the editor". ProseMirror's editor is `prosemirror-state` and `prosemirror-view`, with its plugins and node views.

So the line falls between ProseMirror's packages:

| What a format gives | Built on | Who reads it |
|---|---|---|
| **Every engine**: the document type (its model and meaning), the header, the source map | `prosemirror-model` alone; the text | the host, the page, every surface: the editor, a format's view, another engine's surface, a feature |
| **Every surface in the page**: the header's form, languages, the source's look, `styles`, a shown view | the DOM, the page's CodeMirror | the shell's Document settings, any document surface, read-only views |
| **ProseMirror's editor alone**: the editor module | `prosemirror-state`, `prosemirror-view` | `@kuraa-writer/text-editor` (0423) |

Another engine (a code editor, a sheet) would be another kind of document surface (0423 Q3's caveat, Q7's slot). It
binds to the same room through its own adapter (0423 §4), and reads what every engine reads: the text and the source
map for a text engine, the model and `semantics` for a structured one, the header either way. **What it would take from
a format beyond that is a module of its own kind, contributed to that surface's own point**, declared in that surface's
contract, as the editor's points are declared in `@kuraa-writer/editor/contract`. Nothing in `kuraa.format` names it.
ProseMirror's editor module stays in `kuraa.format` itself, as 0423 §6 keeps the registry of editor modules, and a
person's choice of them, the core's (Q10).

### Where each piece of today's `DocumentType` goes

| Today (`kuraa.format` 3.3) | In 4.0 | Half |
|---|---|---|
| `id`, `label`, `description`, `priority`, `match`, `extensions`, `defaultNew`, `icon` | the type, unchanged | meaning |
| `version` | `version`, the room's key (the schema and what is matched); **`mergeVersion`**, the merge signature's, `version` where absent (§8) | meaning |
| `schema`, `parse`, `serialize` | unchanged | meaning |
| `sourceMap` | unchanged (`sourceMapOf` still aligns blocks where a type gives none) | meaning |
| `prose`, `merge`, `conflicts` | unchanged | meaning |
| `references` | unchanged, each `Reference` with `write?(path)` (F2: the kernel stops writing Markdown's `<path>` and percent-encoding for every type) | meaning |
| `title` | **the header's** `header.title` (§2) | meaning |
| `header` (`DocumentHeaderFields`) | **the one header** (§2) | meaning |
| `outline.heading` | `semantics.heading` (§3) | meaning |
| `outline.header` | `header.block` (§2) | meaning |
| `links` | `semantics.links` | meaning |
| `markdown` | gone: **`toPandoc`** (§4) | meaning |
| `editor.nodeViews`, a `code` hint's `language`, `languageAttr`, `run` | `semantics.code` | meaning |
| `editor.nodeViews`, a hint's look (a header's prefix and suffix, `wrap`; an atom's class, prefix, suffix, display) | the editor module's **`views`** | ProseMirror's |
| `editor.layout` (`lines`) | **`lines`**: the type's documents are lines (its line node, its end-of-line attribute, its language); how lines look (monospaced, numbered) is the editor's | meaning |
| *new* | `semantics`, `toPandoc` (and later `fromPandoc`), `mergeVersion` | meaning |

`DocumentType.editor` and `EditorContribution`, `NodeViewHint`, `LayoutHint` and `DocumentOutline` go. A shown type
(`ShownType`) is unchanged but for its service (§6).

### Where each piece of today's editor module goes

| Today (`FormatEditor`) | In 4.0 | Half |
|---|---|---|
| `label`, `description` (Settings › Components: *Markdown editing*) | unchanged | ProseMirror's |
| `plugins`, `nodeViews`, `commands`, `bar`, `help` | unchanged | ProseMirror's |
| *the type's hints' look* | `views`: the look of the editor's own node views (a code block, a chip) for this format's nodes, as data | ProseMirror's |
| `header` (`HeaderSpec`): `node`, `fieldsOf(view)`, `fields`, `required` | gone: `node` is `header.block`, `fields` and `required` the header's (§2); the open document's fields are the editor's, made from `header.block` (`OpenDocument.header()`, 0423 §3) | meaning |
| `headerForm` | the format's page half, `headerForm`, given the open document's header, not a ProseMirror view (§2) | every surface |
| `languages` | the format's page half (they are given "whether or not the format's editing is on" already) | every surface |
| `source` | the format's page half: how its text looks as text, in the Source view or any code view of it | every surface |
| *new* | `styles` (§5) | every surface |

`EditorContext` loses `overTitle` and `underTitle` (the editor draws the title, §2) and `references` (F10: below), and
gains `service(name)`: a service the format's manifest names in `uses`, as a feature's part asks one. Citing's types
(`EditorReferences`, `ReferenceMatch`, `Quotation`, `REFERENCE_DRAG_TYPE`) leave the kit for the contract of whoever
offers citing (the Library's `citing` slot, 0423 §4's `ctx.provider`), published with 0426's H3; format-pandoc names
it among its peers. The editor still hands the slot's provider to the editor module where it cites.

### A format, as a component gives it

```ts
// The host half: the type, and for a shown type the host's service for it (§6).
export default defineFormat({ type: officeFile, service: officeService });

// The page half: the type again, what every surface may use, and ProseMirror's editor module.
export default defineFormat({
  type: pandocMarkdown,
  headerForm: mountHeaderForm,     // Document settings, against the open document's header
  languages: { bibtex },           // highlighting, for code blocks of every format and its own files
  source: markdownSource,          // its text's look as text (CodeMirror, the page's copy)
  styles: STYLES,                  // its look (§5)
  editor: pandocEditor,            // ProseMirror's: plugins, node views, views, commands, bar, help
});
// A shown type's page half: `view` in place of `editor`.
```

The same type on both sides, as now: the host and the page must load the same implementation, as a type's version is
part of the room's key.

## 2. One header

**One header means one object, the type's `header`, which every reader of a header uses**, whether the file is open or
not, in the host or the page, in any surface. It holds what a header is at each level, and the editor module says
nothing of it.

```ts
interface DocumentHeader {
  // In the text: for closed files, the host, the corkboard, sets, details, the Library's notes, devices' notebooks.
  read(text: string): Record<string, unknown> | null;
  write(text: string, fields: Record<string, unknown>): string;
  body(text: string): string;
  withBody(text: string, body: string): string;
  // The title: one of its fields, read without parsing the rest (the host lists every file's), written alone.
  title?: { field: string; read(text: string): string | null; write(text: string, title: string): string };
  // In the document model: the block that holds it, and its fields there. Absent: the header is not a block.
  block?: {
    is(node: Node): boolean;                                   // the top-level block that is the header
    read(node: Node): Record<string, unknown> | null;
    write(node: Node, fields: Record<string, unknown>): string; // the block's new text, the rest as it was
  };
  // What its fields mean: offered when one is added, shown by any form or panel.
  fields?: HeaderField[];
  required?: string[];        // 'title'
}
```

- **`body` and `withBody` become required**: every header that can be read can be stepped over. (Today optional, and
  `library/links.ts` gives up where either is missing.)
- **`title` moves inside it.** A title is a header's field (Pandoc's `title:`), so `DocumentTitle` is the header's.
  `DocumentType.title` goes; readers ask `type.header?.title`.
- **`block` replaces three things**: `outline.header(node)` (commit messages naming the header as changed),
  `HeaderSpec.node` (the editor keeping the header out of the page), and the components naming `front_matter`
  (annotations, subdocuments, onetext). `block.write` returns the block's text, so the editor writes only the
  characters that changed, as format-pandoc's `writeTitle` does now, and someone else's edit elsewhere in the header
  merges with it.
- **`fields` and `required` move from `HeaderSpec`**: they are what the fields mean, which a details panel or a set's
  columns can use as well as Document settings.
- **`HeaderField.kind`'s `'yaml'` becomes `'structured'`**: a value with structure (a list of authors with
  affiliations), edited as the format writes it. YAML is Pandoc's way of writing one, the form's to know.
- **`fieldsOf(view)` goes.** The open document's fields (`OpenDocument.header()`, 0423 §3, feature-kit's
  `DocumentHeader` get and set, which features' document menus use) are made by the surface showing the document, from
  `header.block`: in ProseMirror's editor, one deliberate edit (`DELIBERATE_EDIT`) replacing the block's changed
  characters. Any engine's surface makes the same from the same type.

**The title is drawn by the editor** (F11, Q4). Today format-pandoc draws it as a widget (`.doc-title`), keeps the
cursor out of the header's block, writes what is typed to the `title` field, and must place the core's rows over and
under it. In 4.0 these are the editor's, from `header.title` and `header.block`: every format with a titled header gets
the same title, the same rows above and below it (0375, 0413, which are the editor's own points, `editor.overTitle` and
`editor.underTitle`), and the same guard. `EditorContext.overTitle` and `underTitle` leave `kuraa.format`. The
`.doc-title` convention becomes the editor's class and test id, which onetext, annotations and the Library's note editor
read through the editor's contract (or its open document), not by a class another component drew.

**The header's form stays the format's** (Q5). How a structured value is written (YAML, here) is the format's, so
Document settings still mounts the format's `headerForm`. Its context (`HeaderFormContext`) gives the open document's
header in place of a ProseMirror view: the fields read and set, and the block's text read and written whole (the form's
*Edit as YAML*), each change one edit; `onChange`, `hidden`, `ui` as now. The form then works for a document shown by any
engine's surface. Without a `headerForm`, Document settings draws the fields the header offers (`fields`) with the
shell's own inputs, so a new format with a header of fields has a form without writing one.

**How today's header handling becomes it**, by format:

- **format-pandoc**: `pandocHeader` gains `title` (from `pandocTitle`), `block` (from `front_matter`, the YAML of
  `fields.ts`'s `headerText` and `withHeaderFields`), and the fields of `headerSpec`; `editor/header.ts`'s title block,
  its guard and `writeTitle` (about 250 of its 376 lines) move to the editor, which is the client's until 0423's step 4;
  the header form stays, on the new context.
- **format-rmarkdown**: its header fields (`output`, `params`, `always_allow_html`) join its type's `header.fields` in
  place of `createPandocEditor`'s `headerFields`.
- **format-text**: no header, as now.
- **The client**: Editor.vue's reading of `type.header` (the declared language), `formatEditor.header.node` (the
  placeholder, the words' language) and App.vue's `fieldsOf` become `type.header` and the open document's header.
  `SettingsComponents.vue`'s test for an editor module that edits drops `e.header`.

## 3. What a document's nodes mean: `semantics`

**`DocumentType.semantics`** says what a format's nodes are, for everything that reads documents of any type without
knowing its nodes: the workspace's index, commit messages, the outline, links, subdocuments, annotations, read aloud,
words, sets, onetext, code's chunks, renders and the host's offers. Readers are functions over `prosemirror-model`
nodes, pure and headless; makers build nodes in the type's schema.

```ts
interface DocumentSemantics {
  // Readers: null where the node is not one.
  heading?(node: Node): number | null;                       // its level, 1 the highest
  links?(node: Node): string[];                              // what it links to, as written (`doc:k7f3q2`, a path, an address)
  docLink?(node: Node): { id: string; heading?: string } | null;  // a link to a document by its id (0182)
  image?(node: Node): { src: string; alt: string } | null;
  note?(node: Node): { label: string; part: 'mark' | 'text' } | null;  // a footnote's mark in the text, or its text
  code?(node: Node): { language: string | null; run?: { engine: string; label: string | null; options: string; raw: string } } | null;
  lineBreak?(node: Node): boolean;
  // Makers, in the type's schema: null where the type has no such node.
  make?: {
    heading?(level: number, text: string): Node | null;
    paragraph?(text: string): Node | null;
    docLink?(id: string, heading?: string): Node | null;
  };
}
```

- **It replaces** `outline.heading`, `links`, and the semantic half of 0002's hints. 0002 is superseded for the type:
  hints are no longer the type's, and the host reads none.
- **`code` says a block's language and its run**, read as the format reads its fence: knitr's header (`r label, echo =
  FALSE`) is R Markdown's `knitrHeader`, today `run.parseHeader` inside a hint. So the review's R5 is met here too: a run
  is asked with the engine, the label and the options as the format read them, the raw header kept. The host's offers,
  renders' blocks to draw (in place of `blockLanguage` on an info string, F7) and the editor's chunk finder all read it.
  `blockLanguage` and `BLOCK_LANGUAGE`'s use by the core leave the kit; a block renderer (`kuraa.block` 1.1) is unchanged,
  still claiming languages.
- **Grown by minors.** A reader added later is a minor of `kuraa.format`; a feature reads a reader the type lacks as "not
  one", as it reads a heading-less type today.
- **Agreement is tested**: a conformance test per format (0426's suite, the review's §5 item 8) checks that every
  reader answers for some node of the corpus that the schema has, that makers make nodes the serializer writes and the
  parser reads back, and that `code.run` agrees with what the editor finds.

**Who switches to it**, each a few lines: outline (`heading`); links (`docLink`, `links`, `make.docLink`);
subdocuments' split (`note`, `heading`, `header.block`, `make.heading`); annotations and onetext (`header.block`); read
aloud (`image`, `lineBreak`); sets' reading (`note`, `lineBreak`); the kernel's words (`code`, `image`); the client's
chunk finder (`code.run`); the host's `workspace-index.ts` and `messages.ts` (`heading`, `links`, `header.block`),
`offers.ts` (`code.run`) and `renders.ts` (`code`).

## 4. What it says to compile and renders: `toPandoc`

**`toPandoc?(text): string`**: the document as Pandoc's Markdown, with its YAML header, as Pandoc reads it (`-f
markdown`). It is the interchange form (Pandoc's model, 0418 §7: how it converts to others), in place of the `markdown`
flag.

- **For Pandoc's Markdown it is the text itself**; for R Markdown too (knitr's chunks are fenced blocks Pandoc reads,
  and a render that runs them runs knitr first, as now). A format of another syntax (AsciiDoc, Org) gives its own
  conversion, and then compiles, renders and publishes as Markdown does.
- **Readers**: compile joins documents that have it into a book (`isBookDocument`); publishing allows a document whose
  type has it (in place of `peers.ts`'s `.md` regex); sets' card text and the Library's notes ask the type's `prose` and
  `header.body`, not the flag.
- **Renderers claim what they read, not extensions.** `kuraa.run.renderers` (0427 §6) gains `reads: ['pandoc']`
  beside `extensions`: render-pandoc renders any type with `toPandoc`, through it. The host gives the renderer the
  converted text. `extensions` stays for a renderer of files that are not a type's.
- **`fromPandoc?(markdown): string` later**, so that import (Word, Notion, Obsidian) can make documents of any format.
  Not in 4.0: no format but Pandoc's would use it yet.

The interchange is Markdown text rather than Pandoc's JSON AST (Q6): every renderer and every Kuraa host reads it
already, it round-trips byte for byte for Kuraa's own formats, and it needs no AST writer in each format.

## 5. A format's look: `styles` (H5)

**A format's page half gives `styles`**: one stylesheet for everything it draws, its editor module's node views and
its shown view alike, put on the page while the format is in use, as a feature part's `styles` are (0417), and taken
away when it is turned off. Its node views inside the editor are a contribution nested in the editor's surface, so its
look comes and goes with the format, not with the editor.

**What is whose look**, by 0418 §7:

- **The editor's** (`@kuraa-writer/text-editor`'s `styles`, 0423 §8): the text of every document, as prose. The
  elements a schema draws as plain HTML (`p`, `h1`–`h6`, `blockquote`, lists, `pre` and `code`, `a`, `em`, `strong`,
  `hr`, a table's cells, `img`) inside the editor's own class; the title, the rows over and under it, the header kept out
  of the page (§2); the editor's node views for code blocks and chips (today the client's `nodeviews.ts`, drawn from
  each format's `views`); a document of lines, monospaced and numbered; the margin, the selection's bar.
- **The format's**: every class it draws, in its node views, its plugins' decorations, its schema's `toDOM` and its
  shown view. format-pandoc's tasks, footnotes, citations, images' placement, tables' controls, columns and conflict
  blocks; format-pdf's pages and passages; format-image's zoom; office's document view.

**What leaves the client's `style.css`**: the rules for format-pandoc's editor (about 80 classes, 0426's survey),
format-pdf's and format-image's and office's views' rules, and the format-related part of the editor's 260 lines that
the editor does not keep. Their rules for small screens move
with them.

**Class names** follow 0426 §3: prefixed by the component's id (`format-pandoc-citation`, `format-pdf-page`), every
selector under one of its own classes, checked by `checkComponent` on the parsed `styles`. The member lands in Format
4.0's major; each format's rules move, and its classes are renamed in its browser specs, **in its own seal merge**
(0426 step 6), so the renames happen once.

## 6. Format services

**What a format service is, in 0427's terms.** The host's work for a shown type beyond serving its bytes: office's
LibreOffice, with routes under `/api/formats/<type>/…` that its view asks. It is **not a provider contract**: there is
one service per shown type, nothing interchangeable, and so **no broker** (0418 §9: the core is called directly where
there is one way of doing a job). It is the format's own host half, what the host does for its type, as `merge` is what
the host does for a document type's files. The core is the one that routes to it, and the format's view is its only
consumer.

**So it joins `kuraa.format` 4.0** (Q8), as the review's *served type* (F9):

- `defineFormat({ type, service })` in the host half, `FormatService` in format-kit's host entry (`/host`, host halves
  alone, as feature-kit's `/host`);
- its routes are typed as a feature's are (0417 step 2: a schema per body and answer, bytes, `signal`, the one error
  shape), and the view asks them through its context (`FormatViewContext.request` becomes typed, as `ctx.route` is a
  part's);
- what it may do is in its manifest's `may`: `workspace.edit` for writing and committing the file (today
  `FormatServiceContext.write`, unchecked), `network` for its download;
- its downloads are declared as 0427's H8a declares a provider's (`downloads` on the host half, listed with the tools,
  fetched once per computer);
- **`kuraa.run.formats` leaves run-kit**, with `run-kit/formats` from the shared table. Office no longer depends on
  run-kit: it runs LibreOffice in-host, in a worker, not as a process. run-kit 5.0 (0427 §6) is then the four code points
  alone: engines, environments, tools, renderers.

0427 §6 makes office's host half a feature with its service contributed to `kuraa.run.formats`, in its "end of run
components" merge. With this record, that merge leaves office alone: its service moves in Format 4.0's major (§9, step
3), as a format's member, and office's manifest `requires` `kuraa.format` 4.0 alone.

## 7. The contract's home and versions

**editor-kit becomes `@kuraa-writer/format-kit` 4.0.0** (Q9). It has been the format's kit, not the editor's, since
0196, and 0423 now names the editor's own contract `@kuraa-writer/editor`. Nothing is published yet (the kits go to npm
with each release only once publishing starts, the owner 5 December), so the name costs a find-and-replace now and
nothing later. Its entries:

| Entry | Holds | Shared with | Imports |
|---|---|---|---|
| `@kuraa-writer/format-kit` | the type and what it is made of (`DocumentType`, `ShownType`, `DocumentHeader`, `DocumentSemantics`, `HeaderField`, `SourceMap`, …), `defineFormat`, `isFormat`, the page half's neutral members' types (`HeaderForm`, `HighlightLanguage`, `FormatView`), the block renderer (`kuraa.block`), `POINTS`; the kernel's functions a format needs, by name (0423 Q9: merging words, `matches`, widths, word counts, bibliography paths; the workspace's conventions are feature-kit's `/workspace`, 0426 H2) | host and page | `prosemirror-model` |
| `@kuraa-writer/format-kit/prosemirror` | ProseMirror's editor module: `FormatEditor`, `EditorContext`, `FormatCommands`, `FormatBarItem`, `HelpItem`, `views`' types, `DELIBERATE_EDIT` | page | `prosemirror-state`, `prosemirror-view` |
| `@kuraa-writer/format-kit/host` | `FormatService` and its context, routes and downloads | host | — |

- **The main entry imports no ProseMirror editor package**, so a host half on Bare (the phone's host) and a feature
  reading `semantics` load nothing of an editor. The lint keeps it so (`prosemirror-state` and `-view` refused there).
- **Points**: `kuraa.format` 4.0 (every member above; its 1.x–3.x `@since` tags taken away, as all are in 4.0's .0);
  `kuraa.block` stays 1.1; `kuraa.formats` (feature-kit's page service, 0423 §4) gains `format(type)` for the page half's
  neutral members, a minor (1.1).
- **What `check` reads**: `component-test`'s `BARE_SINCE` maps `@kuraa-writer/format-kit` (both page entries) to
  `kuraa.format`, `KIT_OF` names format-kit for `kuraa.format` and `kuraa.block`, `KIT_MAJOR` keeps `kuraa.format`, so a
  format's peer range must be `^4`. `@since 4.n` on what is added within the major. `checkComponent` also checks a
  format's `styles` (§5) and its manifest's `may` for a service (§6).
- **Published and shared**: format-kit, as the kits are (its declarations by `contract-types.mjs`), in the shared
  table, its main entry for both halves, `/prosemirror` for the page, `/host` for the host.
- **format-pandoc's contract** (F8, Q12): `@kuraa-writer/format-pandoc/contract`, published and shared as 0426's H3
  shares contracts, holds `createPandocType`, `createPandocEditor`, `PandocExtension`, `PandocEditorExtension` and
  `readCitation`, at a version of its own (`pandoc.extension` 1.0), provided by format-pandoc's manifest. One copy, the
  provider's: R Markdown's parser and merge are then format-pandoc's code, and a change to Pandoc's schema still
  changes R Markdown's room key (§8). format-rmarkdown and references-zotero (0426 H6) name it.

## 8. Documents on disk read and written exactly as before

**Format 4.0 changes no schema, no parser and no serializer.** Every format's `version` stays as it is, so every room is
resumed, and every merge signature (`merging.ts`'s `id@version`) reads as before, so devices on 4.0 and devices before
it merge alike and check each other's merges (0066's gate) as now.

- **`mergeVersion`** is new and absent in every type of Kuraa's, so the signature uses `version`, as now. A format sets
  it when its merge changes and its schema does not. R Markdown keeps `PANDOC_VERSION * 1000 + RMARKDOWN_VERSION`, now
  because the shared contract's schema is its base, said so in a comment, not faked.
- **What is reimplemented, and its tests**: the header's writes (`header.block.write`, the title typed, fields set from
  a feature, the form's), moved from format-pandoc's editor into the type and the editor. Each must give the bytes it
  gives today. Before the move, a property test records, for every corpus file and a set of field changes, what
  `withHeaderFields`, `withTitle` and `writeTitle` write; after, the new paths must write the same, character for
  character, and the same minimal edit in a room. The existing `header`, `title`, `editor-header` and `header-form` tests
  move with the code.
- **The format suite** (`tests/format-suite.ts`: identity, locality, both through the room, the Pandoc oracle, the
  fixed point, fuzz, totality) runs for each format in each step, and `toPandoc` is checked as the identity on the
  corpus.
- **Renders**: a book compiled from the corpus's documents and a document rendered by render-pandoc are compared before
  and after: the same Markdown reaches Pandoc.

## 9. Each format's change, and the order

| Format | Its change in 4.0 | Size |
|---|---|---|
| format-pandoc | `semantics` (from `pandocOutline`, `pandocLinks`, its hints), the one header (`pandocHeader` with `title`, `block`, `fields`), `toPandoc` (identity), hints split (`views`); the title block and guard leave `editor/header.ts` for the editor; the header form on the new context; `languages` and `source` to the page half; its `/contract`; `references` writing paths itself (F2) | the largest: some 400 lines changed, 250 moved |
| format-rmarkdown | `semantics.code` (`knitrHeader` in it), header fields in its type, built on format-pandoc's contract | small |
| format-text | `lines` (from `layout`), `languages` to the page half | small |
| format-image, format-pdf | `kuraa.format` 4.0 in their manifests; the view unchanged | trivial |
| office | its service a member of `kuraa.format` (§6), typed routes, `may`; run-kit dropped | medium |
| text-type | `lines` in place of `editor.layout` | small |

**The steps**, each a merge:

1. **The meaning, added** (`kuraa.format` 3.4, editor-kit's minor): `semantics`, the header's `title`, `block`,
   `fields` and `required`, `'structured'` beside `'yaml'`, `lines`, `toPandoc`, `mergeVersion`, `Reference.write`.
   The formats fill them; the conformance test and the header's recorded bytes (§8) land. Nothing reads them yet.
2. **The readers switched** (§3, §4): the features, the kernel's words, the client's chunk finder and `layout` checks,
   the host's index, messages, offers and renders, compile, publishing, sets, the Library; render-pandoc `reads:
   ['pandoc']` (`kuraa.run.renderers` 1.1). **A reader whose own seal merge (0426 step 5) comes first is switched in
   it**; this step takes the rest.
3. **The major**: format-kit 4.0.0 under its new name; the old members gone (`markdown`, `outline`, `links`, the type's
   `title` and `editor`, `HeaderSpec`, `NodeViewHint`, `LayoutHint`, `EditorContext.overTitle`, `underTitle`,
   `references`); the editor module split from the page half's neutral members; `EditorContext.service`; `styles` as a
   member; the title, the header's guard and the open document's header drawn and made by the editor (still the
   client's); office's service moved and `kuraa.run.formats` gone; format-pandoc's contract published and shared;
   `check`'s tables; every format's manifest at `kuraa.format` 4.0. The release after it is a whole-app update.

**With the other tracks:**

- **After 0423's step 3** (the shell's side, being built): it changes how the editor is opened and what `App.vue` reads
  of it, which step 3 here touches too (the open document's header, Document settings' form).
- **Before 0423's step 4**: the editor then moves into `@kuraa-writer/text-editor` already on format-kit 4.0, with the
  title, the header's guard and the code node views its own, so the move stays mechanical and the editor is born against
  the final contract. 0423 step 4's "editor-kit's re-exports" are format-kit's.
- **0426's step 6 after both**, unchanged in its order (format-text, format-rmarkdown with format-pandoc's contract,
  format-image, format-pdf, office, format-pandoc), each format's look moving into its `styles` and its classes renamed
  in its merge (§5).
- **0427**: its "end of run components" merge no longer moves office (§6); run-kit 5.0's table loses
  `kuraa.run.formats`.

## What it costs

- **Three merges** for Format 4.0 itself, the second spread over the readers' seal merges where they come first.
- **About 20 components touched**, most by a few lines (the readers of §3 and §4), and six formats; format-pandoc's
  header code (some 250 lines) moves into the editor; the client's `nodeviews.ts` reads `views` from the editor module in
  place of the type's hints.
- **One kit renamed**, `editor-kit` to `format-kit`, across imports, the shared table, the lint, `check`, the template
  and the wiki's *Making components* (its formats' section) and *Development*.
- **New members**: `semantics`, one `header`, `lines`, `toPandoc`, `mergeVersion`, `styles`, a format's `service`;
  `kuraa.formats` 1.1, `kuraa.run.renderers` 1.1. **Gone**: `markdown`, `outline`, `links`, the type's `title` and
  `editor`, `HeaderSpec`, 0002's hints on the type, `kuraa.run.formats`.
- **No person's data changes**: no schema, no file, no room key, no merge signature (§8). Manifests change their
  `requires`.

## Risks

- **Documents on disk** (§8). The one real change of bytes would be a header written by a new path. Recorded bytes
  before the move, the same after, the format suite in every step, and no schema change, so no room is dropped and no
  merge made differently.
- **The phone.** The phone's host runs on Bare and loads every format's host half: format-kit's main entry and
  `semantics` import `prosemirror-model` alone, and format-pandoc's contract is checked against Bare's module table by the
  seal test, as its host half is now (`runtimes: ["node", "bare"]`). The page on the phone is WebKit: the title drawn by
  the editor, the header kept out of the page and the formatting bar at the pane's foot (0314, 0342) are tried there at a
  phone's width in step 3, and each format's touch rules when its look moves (0426 step 6).
- **One copy of ProseMirror.** format-kit names `prosemirror-model` as a peer in its main entry and
  `prosemirror-state`, `-view` in `/prosemirror`, all shared modules; a format's build leaves them out and the seal test
  fails one that bundles them. format-pandoc's contract is shared, so R Markdown's type is built by the one copy of
  format-pandoc's code, not a second bundled into format-rmarkdown. `prosemirror-tables` stays format-pandoc's alone.
- **`semantics` too small.** A reader a feature needs and the type lacks is read as "not one": the feature does less, as
  it does for another format today, but never breaks. Each reader added is a minor.
- **Other chats in the same files.** Step 2 touches components that 0426's step 5 seals, and step 3 touches Editor.vue,
  App.vue and the editor's modules while 0423's step 3 is being built: hence the order above, and a reader switched in
  its own seal merge where that comes first.
- **A format's look comes and goes with it.** A format turned off takes its `styles` away; its documents are then opened
  by another type or not at all, so nothing is drawn unstyled.

## Questions for the owner

1. **Meaning and look** (§1): the document type, on `prosemirror-model`, is the format's meaning, read by every engine,
   in the host and the page; ProseMirror's editor module (on `prosemirror-state` and `-view`) is the look and behaviour
   in the one editor; a page half's neutral members (the header's form, languages, the source's look, `styles`, a view)
   between them. *Recommended: the document model is the room's shape, a fundamental (0423 §6), so it is not "the
   editor"; the line then falls between ProseMirror's packages, and another engine needs nothing rewritten.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
2. **`semantics`** (§3): readers (`heading`, `links`, `docLink`, `image`, `note`, `code`, `lineBreak`) and makers
   (`heading`, `paragraph`, `docLink`), grown by minors, replacing `outline`, `links` and the hints' meaning. *Recommended:
   it is what the features read today by Pandoc's node names, and nothing more.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
3. **One header** (§2): the type's `header` holds the text's fields, the title, the block in the model and the fields'
   meaning; `HeaderSpec` and `DocumentType.title` go; `'yaml'` becomes `'structured'`. *Recommended: six descriptions
   become one, every reader of a header reads the same object, and any engine's surface can make the open document's
   fields from it.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
4. **The title drawn by the editor** (§2), from `header.title` and `header.block`, with the rows over and under it and the
   header's guard; or each format drawing its own, given `FormatEditor.title?(view)` (the review's F11). *Recommended: the
   editor. The title's look is the editor's, its meaning the format's field, and the rows over and under it are already
   the editor's points.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
5. **The header's form** (§2): the format's, against the open document's header, the shell drawing one from `fields`
   where a format gives none; or always the shell's, from `fields`. *Recommended: the format's. How a structured value is
   written (YAML) is the format's to know, and a format without a form still gets one.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
6. **Interchange** (§4): `toPandoc(text)` as Pandoc's Markdown with its YAML header, renderers claiming `reads:
   ['pandoc']`, `markdown` gone, `fromPandoc` later; or Pandoc's JSON AST. *Recommended: Markdown. Every renderer reads
   it, Kuraa's formats give it byte for byte, and no format needs an AST writer.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
7. **0002's hints split** (§1, §3): their meaning into `semantics.code`, their look into the editor module's `views`; the
   host reads no hints. *Recommended: the host reads meaning only, and the look is the editor's.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
8. **Format services** (§6): a format's own host member in `kuraa.format` 4.0 (`service`, typed routes, `may`,
   downloads declared), `kuraa.run.formats` gone from run-kit; or kept as run-kit's point, the core its broker (0427 as it
   stands). *Recommended: the format's. One service per type is no provider contract, office runs no process, and one
   contract describes office whole.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
9. **The kit's name and entries** (§7): editor-kit renamed `@kuraa-writer/format-kit` 4.0.0, with `.` (both halves,
   `prosemirror-model` only), `/prosemirror` (the editor module) and `/host` (a format's service); or editor-kit kept,
   with the same entries. *Recommended: the rename. It is the format's kit, the editor's contract is
   `@kuraa-writer/editor`, and nothing is published yet.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
10. **Another engine's modules** (§1): contributions to that surface's own point, ProseMirror's editor module staying in
    `kuraa.format`; or every engine's module, ProseMirror's too, a contribution to its surface's point
    (`editor.formats`). *Recommended: as proposed. 0423 §6 keeps the editor modules' registry and the person's choice of
    them the core's, and no second engine exists to shape a general point.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
11. **`version` and `mergeVersion`** (§8): split, `mergeVersion` absent meaning `version`, every current type's strings
    unchanged. *Recommended: no room is dropped and no merge made differently, and a format can change its merge alone
    later.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
12. **format-pandoc's extension point** (§7): its `/contract`, published and shared, `pandoc.extension` 1.0; or kept
    private, R Markdown sealed with format-pandoc as one component. *Recommended: published. R Markdown is the proof that
    a format can be built on another, and a Quarto format would be the next.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
13. **The order** (§9): three steps, after 0423's step 3 and before its step 4; a reader switched in its own seal merge
    where that comes first; each format's look moved in its 0426 step 6 merge. *Recommended: the editor moves once,
    already on the final contract, and classes are renamed once.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
14. **Whose look** (§5): the editor styles the plain elements a schema draws, as prose, and its own node views; a format
    styles every class it draws, prefixed by its id, in one `styles` for its node views and its view. *Recommended: one
    editor's prose looks alike in every format, and what only one format draws is styled by it alone.* *Settled by [0428](0428-format-4-a-formats-meaning-the-editors-look.md).*
