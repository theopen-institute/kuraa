<!-- Made by `node dev/scripts/decisions.mjs --write` from areas.md and each record's header: change those, not this. -->

# Decisions

One record for each departure from, or interpretation of, the prototype build spec, numbered in the order they were
written. A record says what was decided and why, as it was then; later records change it, and say so. How the app
works now is the [wiki](../wiki/Home.md)'s to say: each area below names its pages.

This index is made from [areas.md](areas.md), its words, and each record's header
([0703](0703-the-decisions-index-made-from-the-records.md)): change those, never README.md.

## Writing a record

- **Its name** is its number and a few words: `0704-what-it-decides.md`. Take the number after the highest on main.
  If another branch reaches main with the same number first, merge-to-main gives yours the next free one as it merges,
  and changes the lines your branch added to say it.
- **Its header**, then its title:

  ```yaml
  ---
  status: decided
  area: sync
  changes: [0028, 0035]
  replaces: [0032]
  ---
  # 0704 · What it decides
  ```

  `status` is *proposed* (written, not decided), *decided* (nothing built yet), *in progress* (some of it built),
  *done*, or *withdrawn* (decided against, or given up). `area` is one of those below. `changes` names the earlier
  records whose decisions it changes in part; `replaces`, those it puts wholly out of force. Each of those then says
  so under its title, and here.
- **What it holds** is the decision, why, and its steps. As a step is built, say so in a word (*Step 2 built.*) and
  change `status`; what was built, batch by batch, is for the commits. A review's findings are listed once, and struck
  as each is done, not followed by a section for each batch.
- **What it leaves open** goes under `## Not decided` (questions) and `## Later` (work put off), one list item each,
  and is gathered into [open.md](open.md). When a later record settles or builds one, mark the item in the record that
  left it open, at its end: *Settled by [NNNN](…)*, *Done in [NNNN](…)*, *Decided against: why*, *Dropped: why* or
  *Known limit* (how it is, asking for no work unless someone comes to need it).
- **After changing a header or an open item**, `node dev/scripts/decisions.mjs --write` makes this index, open.md and the
  records' lines again. `pnpm lint` says when they are not as made.

## Areas

- [Writing in the editor](#writing-in-the-editor): 72 records, 1 replaced
- [Formats and files](#formats-and-files): 44 records
- [Reading and research](#reading-and-research): 71 records
- [The window](#the-window): 238 records, 4 replaced
- [Rendering, export and publishing](#rendering-export-and-publishing): 18 records, 2 replaced
- [Running code](#running-code): 18 records
- [Sync, history and backups](#sync-history-and-backups): 183 records, 3 replaced
- [Identity, keys and permissions](#identity-keys-and-permissions): 224 records, 11 replaced
- [Hosts, hubs and servers](#hosts-hubs-and-servers): 62 records, 5 replaced
- [Components and the core](#components-and-the-core): 80 records, 4 replaced
- [The desktop and phone apps](#the-desktop-and-phone-apps): 82 records
- [How Kuraa is made](#how-kuraa-is-made): 64 records
- [Open](#open): 62 records proposed, decided or in progress

What the records leave undecided, or put off for later, item by item: [open.md](open.md).

## Writing in the editor

The page, typing and Markdown cues, tables, math, links, peeks, undo, and what a document is. What is true now:
[Using Kuraa](../wiki/Using-Kuraa.md).

| # | Decision | Where it stands |
|---|---|---|
| [0002](0002-declarative-node-views.md) | Declarative node views | done; changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md) |
| [0008](0008-markdown-cues.md) | No toolbar or top bar; formatting comes from typing markdown | done; changed by [0396](0396-a-formatting-bar-over-the-text.md), [0891](0891-a-testers-fifth-round-typing.md) |
| [0015](0015-editable-source.md) | The Source view is editable | done; changed by [1019](1019-documents-open-as-formatted-text-or-source.md) |
| [0022](0022-titles-and-filenames.md) | Documents are known by their title; filenames are made from it | done; changed by [0946](0946-file-names-in-the-titles-own-script.md) |
| [0040](0040-writing-in-the-editor.md) | Writing in the editor: citations, images, math, tables, find, the outline | done |
| [0055](0055-title-in-the-page.md) | A Pandoc document's title is shown, and typed, in the page | done |
| [0056](0056-new-files-at-once.md) | New file makes a document at once; Rename… chooses the kind | done; changed by [0080](0080-tester-fixes.md), [0086](0086-plus-makes-files-and-folders.md), [0303](0303-a-new-document-starts-in-its-text.md) |
| [0085](0085-a-tidier-shortcuts-sheet.md) | Markdown and shortcuts: one row for each thing | done |
| [0094](0094-word-counts-and-document-details.md) | Word counts and document details | done; changed by [0192](0192-one-page-tabs-and-beside.md), [0210](0210-the-inspector.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0097](0097-starting-to-write.md) | Starting to write | done; changed by [0116](0116-importing.md), [0156](0156-the-sidebars-header.md), [0270](0270-an-untitled-document-called-by-when-it-was-made.md), [0303](0303-a-new-document-starts-in-its-text.md), [0378](0378-a-new-document-where-you-are.md) |
| [0098](0098-task-lists.md) | Task lists | done |
| [0102](0102-grid-tables.md) | Several lines in a table's cell: grid tables | done |
| [0117](0117-motion.md) | Motion, where you caused a change | done |
| [0118](0118-placeholders-are-not-text.md) | Placeholders are not text | done |
| [0120](0120-composition-mode.md) | Composition mode | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0125](0125-word-counts-read-the-history-themselves.md) | Word counts read the history themselves | done |
| [0130](0130-images-sized-and-placed-and-columns.md) | Images sized and placed, and columns | done |
| [0132](0132-deleting-several-rows-at-once.md) | Deleting several rows of a table at once | done |
| [0139](0139-a-new-documents-title-waits-for-the-person.md) | A new document's title waits for the person | done |
| [0147](0147-documents-in-documents.md) | Documents in documents | done; changed by [0192](0192-one-page-tabs-and-beside.md), [0371](0371-documents-in-documents-off-by-default.md), [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0159](0159-tables-on-prosemirror-tables.md) | Tables on prosemirror-tables | done; changed by [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) |
| [0182](0182-links-between-documents.md) | Links between documents | done; changed by [0250](0250-a-link-shown-beside-the-cursor.md), [0983](0983-what-links-read-of-each-document-kept-between-starts.md) |
| [0250](0250-a-link-shown-beside-the-cursor.md) | A link shown beside the cursor, with Open | done |
| [0270](0270-an-untitled-document-called-by-when-it-was-made.md) | An untitled document, called by when it was made | done; changed by [0273](0273-a-draft-said-as-people-say-when.md) |
| [0273](0273-a-draft-said-as-people-say-when.md) | A draft said as people say when, and first in its folder | done; changed by [0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md) |
| [0303](0303-a-new-document-starts-in-its-text.md) | A new document starts in its text | done |
| [0307](0307-keys-typed-while-a-document-opens-again.md) | Keys typed while a document opens again | done |
| [0313](0313-find-and-replace-a-feature.md) | Find and replace, a feature | done |
| [0316](0316-the-link-bubble-the-links-components.md) | The link bubble, the links component's | done |
| [0329](0329-a-links-banner-in-its-features-words.md) | A link's banner in its feature's words | done |
| [0336](0336-languages-loaded-as-wanted.md) | Highlighting languages loaded as they are wanted | done |
| [0354](0354-one-copy-instead-of-several.md) | One copy instead of several | done |
| [0355](0355-widths-by-unicodes-table.md) | Widths by Unicode's table | done |
| [0356](0356-the-gap-cursor-weighed.md) | The gap cursor, weighed | withdrawn |
| [0371](0371-documents-in-documents-off-by-default.md) | Documents in documents off by default | done |
| [0420](0420-lines-broken-simply.md) | Lines broken simply | done; changed by [0450](0450-no-hyphenation-on-screen.md) |
| [0436](0436-others-quietly-in-the-margin.md) | Others in a document, quietly: a monogram in the margin, a caret only while they type | done; changed by [0920](0920-a-testers-sixth-round.md) |
| [0439](0439-text-colour-and-alignment-by-named-classes.md) | Text colour, background and alignment: named classes on Pandoc's spans and divs | done; changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0450](0450-no-hyphenation-on-screen.md) | No hyphenation on screen | done |
| [0475](0475-a-dagitty-block-edited-from-its-drawing.md) | A DAGitty block, changed in its drawing | done; changed by [0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md) |
| [0490](0490-peeks-over-the-page.md) | Peeks over the page: a side peek and a centre peek | done; changed by [0596](0596-a-links-one-peek.md), [1006](1006-the-iphones-reports-of-21-december.md), [1015](1015-the-iphones-reports-of-23-december.md), [1016](1016-the-ways-of-opening-one-list.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0495](0495-math-typeset-in-the-editor.md) | Math typeset in the editor | done; changed by [0523](0523-katex-scoped-as-the-page-is-built.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) |
| [0498](0498-callouts-theorems-proofs-and-epigraphs.md) | Callouts, theorems, proofs and epigraphs | done; changed by [0906](0906-callout-kinds-components-add.md) |
| [0499](0499-references-contents-and-glossary-where-written.md) | References, contents, lists and a glossary where they are written | done; changed by [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0501](0501-numbered-figures-tables-and-equations.md) | Numbered figures, tables and equations, and references to them | done; changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0505](0505-the-cursor-between-blocks.md) | The cursor between blocks | done |
| [0510](0510-a-blocks-kind-cued.md) | A block's kind cued | done; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [0522](0522-lettered-lists-as-pandoc-reads-them.md) | Lettered lists, as Pandoc reads them | done |
| [0523](0523-katex-scoped-as-the-page-is-built.md) | KaTeX's stylesheet scoped as the page is built | done |
| [0537](0537-an-edit-undone-alone.md) | An edit undone alone | done |
| [0547](0547-a-document-opens-where-it-is-written-on.md) | A document opens where it is written on | replaced by [0641](0641-a-document-opens-at-the-start-of-its-text.md) |
| [0553](0553-fields-under-the-title-in-the-documents-face.md) | Fields under the title in the document's face | done |
| [0596](0596-a-links-one-peek.md) | A link's one Peek, shown as the last peek was | done; changed by [1016](1016-the-ways-of-opening-one-list.md) |
| [0641](0641-a-document-opens-at-the-start-of-its-text.md) | A document opens at the start of its text | done; changed by [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md) |
| [0652](0652-a-space-typed-at-a-lines-end-is-seen.md) | A space typed at a line's end is seen | done |
| [0653](0653-typed-in-as-it-opens.md) | Typed in as it opens | done; changed by [0717](0717-the-phones-bar-keyboard-and-page.md), [0891](0891-a-testers-fifth-round-typing.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1100](1100-the-page-starts-as-it-was-left.md) |
| [0654](0654-a-link-shown-from-the-device-that-holds-it.md) | A link shown from the device that holds it | done |
| [0662](0662-formatting-as-you-type-set-otherwise-on-its-page.md) | Formatting as you type set otherwise on its format's page | done; changed by [1009](1009-components-settings-by-topic.md), [1019](1019-documents-open-as-formatted-text-or-source.md) |
| [0671](0671-no-cover-by-chance-from-the-workspace.md) | No cover by chance from the workspace's pictures | done |
| [0682](0682-a-new-document-left-empty-leaves-nothing.md) | A new document left empty leaves nothing | done |
| [0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md) | A causal diagram drawn as other drawing apps draw | done; changed by [0840](0840-a-causal-diagrams-variables-as-circles-its-editor-kept-in-webkit.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0791](0791-the-texts-right-click-menu.md) | The text's right-click menu, and no bar beside a selection | done; changed by [0794](0794-a-shown-files-right-click-menu.md), [0987](0987-codes-on-a-phone-as-comments-are.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0840](0840-a-causal-diagrams-variables-as-circles-its-editor-kept-in-webkit.md) | A causal diagram's variables as circles, and its editor kept open in WebKit | done |
| [0882](0882-a-picture-not-here-yet-shown-on-its-way.md) | A picture not here yet, shown on its way | done; changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0891](0891-a-testers-fifth-round-typing.md) | A tester's fifth round: what is typed | done; changed by [0920](0920-a-testers-sixth-round.md) |
| [0904](0904-a-testers-fifth-round-the-editor-group.md) | A tester's fifth round: the editor group | done; changed by [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md) | The cursor at the end on opening; folders a drag opened, shut again | done; changed by [0925](0925-your-components-from-a-git-repository-or-a-zip.md), [1006](1006-the-iphones-reports-of-21-december.md), [1111](1111-ten-more-open-questions-answered-again.md) |
| [0920](0920-a-testers-sixth-round.md) | A tester's sixth round: five fixes | done |
| [0987](0987-codes-on-a-phone-as-comments-are.md) | Codes on a phone as comments are, and a selection that leaves the margin alone | done; changed by [1121](1121-nothing-moves-as-it-opens.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [1016](1016-the-ways-of-opening-one-list.md) | The ways of opening a document as one list, a window of its own among them; one peek on a phone; a set's new document opened as Return is pressed | done; changed by [1026](1026-the-reports-of-25-december.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [1019](1019-documents-open-as-formatted-text-or-source.md) | Documents open as formatted text, or as source | done; changed by [1105](1105-small-open-items-the-page.md) |
| [1146](1146-two-typing-at-one-place.md) | Two people typing at one place each have their words whole | done |

## Formats and files

The formats Kuraa opens and edits (Markdown, R Markdown, text files, PDFs, EPUBs, Office documents, images), their
headers and fields, and importing. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md) and
[Rendering](../wiki/Rendering.md).

| # | Decision | Where it stands |
|---|---|---|
| [0003](0003-pandoc-extension-point.md) | The Pandoc extension point | done; changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md) |
| [0010](0010-text-format.md) | Source files: the text format | done |
| [0012](0012-format-editor-modules.md) | Each format brings its editor behaviour | done |
| [0021](0021-document-header.md) | The document header is edited in its own dialog | done |
| [0106](0106-a-books-own-settings-and-epub.md) | A book's own settings, and EPUB | done; changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) |
| [0108](0108-images-in-git.md) | Images and other binary files: in git, cleaned on the way in, shown before they are kept | done; changed by [0109](0109-a-documents-own-files.md), [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0882](0882-a-picture-not-here-yet-shown-on-its-way.md), [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) |
| [0109](0109-a-documents-own-files.md) | A document's own files: `report.md.files/`, kept, moved and read with it; references that follow | done; changed by [0800](0800-a-move-made-in-the-file-browser.md), [0882](0882-a-picture-not-here-yet-shown-on-its-way.md), [0960](0960-links-to-private-files.md), [1109](1109-ten-more-open-questions-answered.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0116](0116-importing.md) | Importing Word documents and Scrivener projects | done; changed by [0571](0571-import-adds-any-file-and-create-in-plus.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0123](0123-what-a-document-is-its-type-says.md) | What a document is, its type says | done; changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md) |
| [0185](0185-an-items-pdf-in-a-tab-of-its-own.md) | An item's PDF in a tab of its own, fetched only when asked for | done; changed by [0192](0192-one-page-tabs-and-beside.md), [1131](1131-ten-more-open-questions-built-or-closed.md) |
| [0194](0194-importing-from-notion.md) | Importing from Notion | done; changed by [0200](0200-notion-markdown-and-csv.md), [0439](0439-text-colour-and-alignment-by-named-classes.md), [0957](0957-notion-dates-day-or-month-first.md), [1106](1106-small-open-items-the-easy-ones.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0197](0197-importing-from-obsidian.md) | Importing from Obsidian | done; changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0198](0198-pdfs-a-format-shown-as-it-is.md) | PDFs: a format shown as it is | done; changed by [0330](0330-a-pdfs-pictures-let-go-out-of-view.md), [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) |
| [0199](0199-word-comments-imported.md) | A Word document's comments imported | done; changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) |
| [0200](0200-notion-markdown-and-csv.md) | Notion's Markdown & CSV export imported | done; changed by [0957](0957-notion-dates-day-or-month-first.md) |
| [0207](0207-metadata-across-formats-and-kuraas-own-fields.md) | Metadata across formats, and Kuraa's own fields named `kuraa-` | in progress; changed by [0766](0766-fields-and-settings-for-every-file.md) |
| [0209](0209-images-a-format-shown-as-they-are.md) | Images: a format shown as they are, added to a folder, opened from a document | done; changed by [0297](0297-any-file-dropped-on-the-file-list.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0213](0213-search-finds-text-in-pdfs.md) | Search finds text in PDFs | done; changed by [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0215](0215-quoting-a-pdf.md) | Quoting a PDF | done; changed by [0794](0794-a-shown-files-right-click-menu.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) |
| [0219](0219-office-documents.md) | Office documents, opened and edited by LibreOffice | done; changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0330](0330-a-pdfs-pictures-let-go-out-of-view.md) | A PDF's pictures let go out of view | done; changed by [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) |
| [0331](0331-format-3-the-drawing-checker-the-cores.md) | Format 3.0: the drawing checker the core's | done |
| [0334](0334-the-pdf-viewer-the-pdf-formats.md) | The PDF viewer the PDF format's | done; changed by [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) |
| [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md) | PDFs shown by pdf.js's own viewer | done; changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md) |
| [0359](0359-found-in-a-pdf.md) | Found in a PDF | done |
| [0362](0362-svgo-weighed.md) | svgo, weighed | withdrawn |
| [0428](0428-format-4-a-formats-meaning-the-editors-look.md) | Format 4.0: a format's meaning, apart from the editor's look | done; changed by [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0906](0906-callout-kinds-components-add.md), [1008](1008-the-main-panels-drawn-by-the-core.md) |
| [0447](0447-images-dropped-beside-the-text.md) | Images dropped beside the text | done; changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md) |
| [0448](0448-images-cropped-the-picture-kept-whole.md) | Images cropped, the picture kept whole | done |
| [0449](0449-images-turned-a-quarter-at-a-time.md) | Images turned a quarter at a time | done |
| [0460](0460-epubs-a-format-shown-as-it-is.md) | EPUBs: a format shown as it is, read as a book | in progress; changed by [1105](1105-small-open-items-the-page.md), [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0513](0513-the-header-merged-by-its-fields.md) | The header merged by its fields | done |
| [0519](0519-a-notebooks-document-read-by-a-markdown-reader.md) | A linked notebook's document read by a Markdown reader | done |
| [0543](0543-an-image-copied.md) | An image copied | done; changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md), [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) |
| [0571](0571-import-adds-any-file-and-create-in-plus.md) | Import adds any file; Create document set… and Create Kuraa Khaani… on ＋'s menu | done; changed by [0608](0608-a-folder-of-a-kind-offered-its-way-back.md), [0920](0920-a-testers-sixth-round.md) |
| [0634](0634-the-host-without-kuraas-own-formats.md) | The host without Kuraa's own formats | done; changed by [0841](0841-kuraas-own-components-made-from-their-manifests.md) |
| [0664](0664-the-pdf-viewer-loaded-when-a-pdf-is-shown.md) | The PDF viewer loaded when a PDF is shown | done |
| [0683](0683-word-files-in-fixed-colours-and-drawn-as-typed.md) | Word files in fixed colours, drawn as typed, their layout tables read | done; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0765](0765-office-documents-drawn-as-printed-in-their-own-fonts.md) | Office documents drawn as printed, in their own fonts | done; changed by [1109](1109-ten-more-open-questions-answered.md) |
| [0766](0766-fields-and-settings-for-every-file.md) | Fields and settings for every file | done; changed by [1008](1008-the-main-panels-drawn-by-the-core.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md) | A notes workspace's .txt notes read as Markdown | done; changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0946](0946-file-names-in-the-titles-own-script.md) | File names in the title's own script | done; changed by [1072](1072-one-place-for-each-answer.md), [1104](1104-small-open-items-the-host.md) |
| [0957](0957-notion-dates-day-or-month-first.md) | Notion's dates, day or month first | done |
| [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) | Formats and files closed: video and sound in the text, sheets and slides, a PDF's page linked, and every file's versions | done |

## Reading and research

Reference libraries and Zotero, tablets and reMarkable, comments, annotations and coding, read aloud, and Kuraa
Khaani. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md).

| # | Decision | Where it stands |
|---|---|---|
| [0082](0082-annotations.md) | Annotations: coding and comments, kept beside the documents, as a feature (proposed) | in progress; changed by [0299](0299-comments-and-coding-on-one-base.md), [0791](0791-the-texts-right-click-menu.md), [0798](0798-codes-that-come-with-a-move.md), [0800](0800-a-move-made-in-the-file-browser.md), [0975](0975-the-gate-and-commits-bound-to-their-workspace.md), [0987](0987-codes-on-a-phone-as-comments-are.md), [1109](1109-ten-more-open-questions-answered.md), [1120](1120-others-comments-go-with-their-document.md), [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0129](0129-a-comment-is-a-bubble-in-its-makers-colour.md) | A comment's mark is a bubble, in its maker's colour | done |
| [0133](0133-inline-comments.md) | Inline comments: a discussion in the text, after its block | done; changed by [1109](1109-ten-more-open-questions-answered.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0177](0177-reference-libraries.md) | Reference libraries | done; changed by [0191](0191-outside-data-viewed-copied-or-linked.md), [0195](0195-the-workspaces-own-bibliography.md), [0239](0239-an-items-notes-as-rows.md), [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md) |
| [0179](0179-an-item-whole-in-the-main-area.md) | An item of a reference library, whole, in the main area | done; changed by [0185](0185-an-items-pdf-in-a-tab-of-its-own.md), [0786](0786-a-folder-view-kept-as-the-workspaces-list-is-read.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0181](0181-devices.md) | Devices: what a person carries, reached with their own pairing; reMarkable the first | done; changed by [0191](0191-outside-data-viewed-copied-or-linked.md), [0233](0233-the-devices-view-is-for-browsing.md), [0245](0245-new-majors-of-the-contracts.md), [0252](0252-a-tablets-pages-written-from-kuraa.md), [0277](0277-rmapi-js-15-on-its-rust-core.md), [0390](0390-folders-and-trash-on-a-tablet.md), [0569](0569-a-notebook-brought-in-from-devices-only.md), [1082](1082-a-list-waits-five-seconds.md), [1086](1086-connections-a-line-each.md) |
| [0191](0191-outside-data-viewed-copied-or-linked.md) | Outside data: viewed there, copied, or linked | done; changed by [0233](0233-the-devices-view-is-for-browsing.md), [0252](0252-a-tablets-pages-written-from-kuraa.md), [0465](0465-a-tablets-folder-linked-whole.md), [0873](0873-a-site-linked-whole.md), [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md) |
| [0195](0195-the-workspaces-own-bibliography.md) | The workspace's own bibliography | done; changed by [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0202](0202-highlights-and-comments-on-pdfs.md) | Highlights and comments on PDFs | done; changed by [0794](0794-a-shown-files-right-click-menu.md), [1111](1111-ten-more-open-questions-answered-again.md) |
| [0214](0214-reading-pdfs.md) | Reading PDFs: where you were, and their comments in the panel | done; changed by [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0216](0216-comments-exported-to-word.md) | Comments exported to Word | done; changed by [0999](0999-a-books-comments-in-word.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) |
| [0233](0233-the-devices-view-is-for-browsing.md) | The Devices view is for browsing; copy or link from there; handwriting where it was written | done; changed by [0569](0569-a-notebook-brought-in-from-devices-only.md) |
| [0234](0234-older-zotero-notes-edited.md) | Notes from an older editor of Zotero's, edited and linked | done |
| [0236](0236-a-short-banner-over-a-linked-document.md) | A short banner over a linked document, its item a click away, and no Sync now | done |
| [0239](0239-an-items-notes-as-rows.md) | An item's notes as rows, and a new note started from its page | done; changed by [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md) |
| [0251](0251-a-tablets-marks-written-to-zotero.md) | A tablet's marks on a Zotero PDF, written to Zotero as its own annotations | done; changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0252](0252-a-tablets-pages-written-from-kuraa.md) | A reMarkable's pages written from Kuraa: ink, highlights and a notebook's text | done; changed by [0277](0277-rmapi-js-15-on-its-rust-core.md), [0390](0390-folders-and-trash-on-a-tablet.md), [0392](0392-typing-on-a-notebooks-page.md), [0519](0519-a-notebooks-document-read-by-a-markdown-reader.md) |
| [0254](0254-read-aloud-and-voices.md) | Read aloud, and voices as a kind of component | in progress; changed by [0271](0271-onnx-runtime-fetched-with-kokoro.md), [0721](0721-the-voices-in-the-list.md), [0785](0785-a-voice-its-account-cannot-use.md), [0790](0790-read-aloud-marks-painted-over-the-text.md), [0810](0810-the-player-a-phone-holds.md), [0812](0812-kokoro-on-an-iphone.md), [0881](0881-kokoros-model-a-choice-for-the-device.md), [1082](1082-a-list-waits-five-seconds.md) |
| [0271](0271-onnx-runtime-fetched-with-kokoro.md) | ONNX Runtime fetched with Kokoro; tests not the shell | done; changed by [0812](0812-kokoro-on-an-iphone.md) |
| [0277](0277-rmapi-js-15-on-its-rust-core.md) | rmapi-js 15: the reMarkable component on the library's new core | done |
| [0287](0287-easing-off-when-remarkable-asks.md) | Easing off when reMarkable asks | done |
| [0299](0299-comments-and-coding-on-one-base.md) | Comments and coding: two components on one annotations base | in progress; changed by [0780](0780-a-testers-third-round-small-faults.md) |
| [0390](0390-folders-and-trash-on-a-tablet.md) | Folders made and things moved to the trash on a tablet, from Kuraa | done; changed by [0720](0720-files-dropped-on-a-tablets-folder.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [0392](0392-typing-on-a-notebooks-page.md) | Typing on a notebook's page in the Devices view | done; changed by [1104](1104-small-open-items-the-host.md) |
| [0429](0429-yours-beside-the-workspaces.md) | Yours beside the workspaces: the Library and Devices are the person's places | in progress; changed by [0605](0605-into-keeps-what-you-read.md), [0770](0770-no-settings-in-the-workspace-menu.md) |
| [0465](0465-a-tablets-folder-linked-whole.md) | A tablet's folder linked whole, or the whole tablet | in progress; changed by [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md) |
| [0511](0511-coding-pdfs.md) | Coding PDFs | in progress; changed by [0794](0794-a-shown-files-right-click-menu.md) |
| [0530](0530-comment-and-code-above-the-title.md) | Comment and Code above the title | done |
| [0569](0569-a-notebook-brought-in-from-devices-only.md) | A notebook brought in from Devices only, into a folder chosen | done |
| [0570](0570-kuraa-khaani.md) | Kuraa Khaani: a research method's six kinds of writing, and its dashboard | in progress; changed by [0597](0597-khaani-type.md), [0599](0599-khaani-keeps-each-kind-in-its-folder.md), [0606](0606-khaani-dashboard-pared-back.md), [0920](0920-a-testers-sixth-round.md), [1033](1033-a-khaanis-favorites.md) |
| [0572](0572-the-graph.md) | The graph: documents and their links, codes and their documents | done |
| [0573](0573-no-link-to-a-zotero-note-in-the-document-menu.md) | No Link to a Zotero note… in a document's ⋯ menu | done |
| [0581](0581-one-kuraa-keeps-a-device-in-step.md) | One Kuraa on a computer keeps a device in step, and the pause grows | done |
| [0584](0584-tags-in-the-text-made-codes.md) | A tag in the text made a code, when clicked | done |
| [0589](0589-links-to-concept-maps-made-codes.md) | A link to a concept map made a code, when its # is clicked | done |
| [0597](0597-khaani-type.md) | A document's Khaani kind in `khaani-type:`, so Khaani's fields can be `khaani-…` | done; changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0598](0598-an-observations-date-and-location.md) | An observation's date and location | done |
| [0599](0599-khaani-keeps-each-kind-in-its-folder.md) | Khaani keeps each kind in its folder | done; changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [0600](0600-a-khaani-projects-zotero-group.md) | A Khaani project's Zotero group | done; changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0602](0602-an-observations-date-from-another-field.md) | An observation's date from another field | done; changed by [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0603](0603-khaani-shown-at-once.md) | Khaani shown at once | done |
| [0604](0604-observations-by-day-and-a-field-memo-copied.md) | Observations by day, and a field memo begun as a copy | done; changed by [1108](1108-ten-open-questions-answered.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [0605](0605-into-keeps-what-you-read.md) | Into keeps what you read | done |
| [0606](0606-khaani-dashboard-pared-back.md) | Khaani's dashboard pared back, a page of its own for each line | done; changed by [1033](1033-a-khaanis-favorites.md), [1108](1108-ten-open-questions-answered.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0607](0607-items-and-categories-in-place.md) | A shape's items and their categories, managed in place | done; changed by [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0609](0609-a-khaani-projects-codes-managed.md) | A Khaani project's codes managed | done; changed by [0843](0843-codes-arranged-safely-merges-asked-and-undone.md) |
| [0612](0612-a-link-said-once-for-a-list.md) | A link said once for a list, and a quieter mark | done |
| [0667](0667-library-sources-listed-with-the-library.md) | Library sources listed with the Library | done |
| [0668](0668-a-tablets-pdf-opened-from-its-document.md) | A tablet's PDF opened from its document | done |
| [0680](0680-comments-not-there-unseen.md) | Comments not there unseen | done |
| [0692](0692-the-cursor-and-the-reading-apart.md) | The cursor and the reading apart | done; changed by [1111](1111-ten-more-open-questions-answered-again.md) |
| [0693](0693-books-and-office-documents-read-aloud.md) | Books and Office documents read aloud | done; changed by [0794](0794-a-shown-files-right-click-menu.md) |
| [0695](0695-reading-on-in-the-background.md) | Reading on in the background | done; changed by [0811](0811-cloud-voices-on-an-iphone.md) |
| [0720](0720-files-dropped-on-a-tablets-folder.md) | PDFs and EPUBs dropped on a tablet's folder in the Devices view | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0721](0721-the-voices-in-the-list.md) | The voices in the list | done |
| [0785](0785-a-voice-its-account-cannot-use.md) | A voice its account cannot use | done |
| [0790](0790-read-aloud-marks-painted-over-the-text.md) | Read aloud's marks painted over the text | done |
| [0794](0794-a-shown-files-right-click-menu.md) | A shown file's right-click menu, and no bar over its selection | done |
| [0798](0798-codes-that-come-with-a-move.md) | Codes that come with a move, and codes found elsewhere | done; changed by [1124](1124-your-codes-found-elsewhere-brought.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0810](0810-the-player-a-phone-holds.md) | The player a phone holds | done |
| [0811](0811-cloud-voices-on-an-iphone.md) | Cloud voices on an iPhone | in progress; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0812](0812-kokoro-on-an-iphone.md) | Kokoro on an iPhone | in progress; changed by [0881](0881-kokoros-model-a-choice-for-the-device.md) |
| [0843](0843-codes-arranged-safely-merges-asked-and-undone.md) | A Khaani project's codes arranged safely, a merge asked first and undone | done; changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0873](0873-a-site-linked-whole.md) | A site linked whole: Sites, and Ghost | in progress; changed by [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md), [1085](1085-once-each-and-said-plainly.md), [1086](1086-connections-a-line-each.md), [1108](1108-ten-open-questions-answered.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0881](0881-kokoros-model-a-choice-for-the-device.md) | Kokoro's model, a choice for the device | done |
| [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md) | A link to the outside kept in step only by the computer it was made on | done; changed by [1072](1072-one-place-for-each-answer.md) |
| [0991](0991-what-each-commit-changed-kept-between-starts.md) | What each commit changed kept between starts, by Khaani | done |
| [0999](0999-a-books-comments-in-word.md) | A book's comments in Word | done; changed by [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) |
| [1082](1082-a-list-waits-five-seconds.md) | A list from outside waits five seconds | done |
| [1120](1120-others-comments-go-with-their-document.md) | Others' comments go with their document, and come back with it | done; changed by [1166](1166-a-document-kept-is-kept-with-its-comments.md) |
| [1124](1124-your-codes-found-elsewhere-brought.md) | Your codes found in another workspace, brought by themselves | done |

## The window

The sidebar, file tree and sets, panes and tabs, Settings, search, dialogs and menus, themes and typography, the
welcome. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md).

| # | Decision | Where it stands |
|---|---|---|
| [0023](0023-file-icons.md) | File icons are defined by document types | done |
| [0042](0042-search.md) | Searching every file, open documents as they are being edited | done |
| [0044](0044-polish.md) | Polish: the app teaches itself, says what is happening in plain words, and works from the keyboard | done; changed by [0060](0060-one-settings-window.md), [0065](0065-no-menu.md), [0079](0079-host-not-server.md), [0085](0085-a-tidier-shortcuts-sheet.md), [0097](0097-starting-to-write.md), [0119](0119-quiet-file-rows.md), [0386](0386-welcome-signs-you-in-from-another-device.md), [0930](0930-fewer-words-everywhere.md) |
| [0054](0054-document-settings.md) | Document settings: the open document's own panel of the menu; a file's right-click menu is about the file | done; changed by [0065](0065-no-menu.md), [0086](0086-plus-makes-files-and-folders.md) |
| [0060](0060-one-settings-window.md) | One Settings window | done |
| [0061](0061-one-name-for-a-workspace.md) | One name for a workspace | done; changed by [0847](0847-a-folder-called-by-its-workspaces-name.md), [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md) |
| [0063](0063-settings-keep-what-you-change.md) | Settings keep what you change; a shorter workspace menu; no Join in the app for now | done |
| [0064](0064-four-kinds-of-settings.md) | Four kinds of settings, in one window | done; changed by [0068](0068-people-and-their-computers.md), [0076](0076-a-quieter-sidebar.md), [0079](0079-host-not-server.md), [0083](0083-host-components-by-kind.md), [0152](0152-settings-say-less.md), [0169](0169-settings-say-whose-and-where.md), [0201](0201-settings-the-hosts-the-workspaces-and-yours.md), [0240](0240-settings-parts-as-cards.md), [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0483](0483-settings-open-at-you.md), [1009](1009-components-settings-by-topic.md), [1023](1023-a-testers-reports-of-24-december.md) |
| [0065](0065-no-menu.md) | No menu: ⚙ is Settings, ⋯ is the document's | done; changed by [0074](0074-the-document-menu-is-a-menu.md), [0076](0076-a-quieter-sidebar.md), [0192](0192-one-page-tabs-and-beside.md), [0230](0230-workspace-settings-tidied.md) |
| [0074](0074-the-document-menu-is-a-menu.md) | The document's ⋯ menu is a menu | done |
| [0076](0076-a-quieter-sidebar.md) | A quieter sidebar, and Settings in subpanels | done; changed by [0080](0080-tester-fixes.md), [0083](0083-host-components-by-kind.md), [0156](0156-the-sidebars-header.md) |
| [0086](0086-plus-makes-files-and-folders.md) | ＋ makes a new file or a new folder | done; changed by [0097](0097-starting-to-write.md) |
| [0096](0096-corkboard-and-outline.md) | The corkboard and the outline | done; changed by [0540](0540-a-changed-row-stays-put.md), [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0908](0908-a-folders-card-names-what-is-in-it.md), [1022](1022-a-testers-reports-of-23-december.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1131](1131-ten-more-open-questions-built-or-closed.md) |
| [0119](0119-quiet-file-rows.md) | Quiet file rows | done |
| [0124](0124-search-searches-for-itself.md) | Search searches for itself | done |
| [0128](0128-folders-stay-as-they-were-left.md) | Folders stay open or closed as they were left | done; changed by [0379](0379-folds-follow-you.md), [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md) |
| [0134](0134-a-late-answer-does-not-move-the-page.md) | A late answer does not move the page | done |
| [0141](0141-the-app-icon.md) | The app icon | done |
| [0142](0142-document-sets.md) | Document sets | done; changed by [0144](0144-a-sets-title-among-its-columns.md), [0149](0149-a-set-is-one-row.md), [0156](0156-the-sidebars-header.md), [0164](0164-a-set-only-in-its-list.md), [0278](0278-a-sets-new-document-under-its-filters.md), [0388](0388-new-documents-at-a-sets-foot.md), [0437](0437-a-sets-columns-as-a-short-list.md), [0493](0493-a-sets-title-opens-its-document.md), [0535](0535-a-sets-toolbar-drops-down.md), [0546](0546-a-set-that-does-not-fit-is-a-list.md), [0681](0681-a-sets-new-document-box-at-the-top.md), [1087](1087-a-sets-file-merged-by-its-settings.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md) |
| [0144](0144-a-sets-title-among-its-columns.md) | A set's title among its columns, in one grid | done; changed by [0437](0437-a-sets-columns-as-a-short-list.md), [0546](0546-a-set-that-does-not-fit-is-a-list.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0148](0148-a-folder-as-one-text.md) | A folder as one text | done; changed by [1097](1097-a-service-asked-for-as-components-change.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0149](0149-a-set-is-one-row.md) | A document set is one row in the file tree | done; changed by [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md) |
| [0150](0150-files-chosen-together.md) | Files chosen together, as one text | done; changed by [0192](0192-one-page-tabs-and-beside.md), [0989](0989-several-deleted-together.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) |
| [0152](0152-settings-say-less.md) | Settings say less, with more behind a (?) | done; changed by [0160](0160-dialogs-menus-and-find-from-libraries.md), [0169](0169-settings-say-whose-and-where.md), [0772](0772-your-identity-says-where-it-is-kept.md), [0930](0930-fewer-words-everywhere.md), [1014](1014-a-line-earns-its-place.md) |
| [0154](0154-search-by-words.md) | Search by words, in any language | done; changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) |
| [0156](0156-the-sidebars-header.md) | The sidebar's header, search in the sidebar, and a key for a new document | done; changed by [0176](0176-the-sidebars-strip-of-views.md), [0186](0186-settings-in-the-strip-and-the-sidebars-width.md), [0565](0565-the-workspace-at-the-top.md), [0568](0568-one-line-one-menu-one-button.md), [0571](0571-import-adds-any-file-and-create-in-plus.md) |
| [0157](0157-quick-open.md) | Quick open: a file by a few letters of its title | done; changed by [0955](0955-recent-files-first-in-go-to-file.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md) |
| [0160](0160-dialogs-menus-and-find-from-libraries.md) | Dialogs, menus and find, from the platform and libraries | done; changed by [1078](1078-app-testing-round-16.md) |
| [0161](0161-drag-and-drop-by-a-library.md) | Drag and drop by a library | done |
| [0164](0164-a-set-only-in-its-list.md) | A document set is shown only as its list | done |
| [0165](0165-finished-documents-in-a-set.md) | Finished documents in a set | done |
| [0166](0166-a-sets-columns-from-history.md) | A set's columns from each document's history | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0167](0167-the-way-back-from-a-document-in-a-set.md) | The way back from a document in a set | done; changed by [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md) |
| [0168](0168-the-sidebar-put-away.md) | The sidebar put away | done; changed by [0180](0180-the-sidebar-put-away-to-its-strip.md), [0294](0294-the-page-at-a-phones-width.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) |
| [0169](0169-settings-say-whose-and-where.md) | Settings say whose they are and where they are kept, plainly | done; changed by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md), [0230](0230-workspace-settings-tidied.md), [0772](0772-your-identity-says-where-it-is-kept.md) |
| [0175](0175-sort-in-a-sets-toolbar.md) | Sort in a set's toolbar | done; changed by [0535](0535-a-sets-toolbar-drops-down.md), [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md) |
| [0176](0176-the-sidebars-strip-of-views.md) | The sidebar's strip of views | replaced by [0190](0190-the-sidebar-without-its-strip.md) |
| [0178](0178-panes-and-tabs.md) | Panes and tabs | done; changed by [0184](0184-tabs-only-when-there-are-several.md), [0192](0192-one-page-tabs-and-beside.md), [0786](0786-a-folder-view-kept-as-the-workspaces-list-is-read.md), [0993](0993-keys-for-the-tabs-and-the-panes.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0180](0180-the-sidebar-put-away-to-its-strip.md) | The sidebar put away to its strip | replaced by [0190](0190-the-sidebar-without-its-strip.md) |
| [0183](0183-settings-opened-at-a-place.md) | Settings opened at a place | done |
| [0184](0184-tabs-only-when-there-are-several.md) | Tabs only when there are several | done; changed by [0192](0192-one-page-tabs-and-beside.md) |
| [0186](0186-settings-in-the-strip-and-the-sidebars-width.md) | Settings in the strip, and the sidebar's width | done; changed by [0190](0190-the-sidebar-without-its-strip.md), [0304](0304-the-sidebars-settings-open-at-you.md), [0429](0429-yours-beside-the-workspaces.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [0187](0187-the-workspaces-tile.md) | The workspace's tile, the sidebar put away | replaced by [0190](0190-the-sidebar-without-its-strip.md) |
| [0190](0190-the-sidebar-without-its-strip.md) | The sidebar without its strip | done; changed by [0232](0232-the-views-under-the-files-name.md), [0276](0276-the-sidebars-views-as-peers.md), [0294](0294-the-page-at-a-phones-width.md), [0304](0304-the-sidebars-settings-open-at-you.md), [0429](0429-yours-beside-the-workspaces.md), [0565](0565-the-workspace-at-the-top.md), [0706](0706-the-sidebars-button-beside-the-windows.md) |
| [0192](0192-one-page-tabs-and-beside.md) | One page, tabs by ⌘, two side by side, and each command where it belongs | done; changed by [0489](0489-panes-of-any-shape.md), [0955](0955-recent-files-first-in-go-to-file.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) | Settings: the host's, the workspace's and yours, overridden on a device | in progress; changed by [0241](0241-set-differently-on-this-device.md), [0486](0486-component-choices-default-or-this-device.md), [0585](0585-components-listed-by-what-they-are.md), [1007](1007-a-components-settings-on-its-page.md) |
| [0203](0203-search-by-properties.md) | Search by properties | done |
| [0205](0205-your-settings-kept-in-step.md) | Your settings kept in step: a workspace of your own | in progress; changed by [0379](0379-folds-follow-you.md), [0582](0582-pnpm-dev-reads-your-settings.md), [0673](0673-every-setting-said-by-you.md), [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md), [1090](1090-settings-asked-for-as-they-open.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md) |
| [0210](0210-the-inspector.md) | The inspector | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0212](0212-theming.md) | Theming: themes made in the app, and more of the page themed | done; changed by [0405](0405-a-theme-saved-as-it-changes.md), [0555](0555-the-theme-editor-in-three-sections.md), [0556](0556-a-font-chosen-for-nothing-kept.md), [0566](0566-a-theme-based-on-another.md), [1008](1008-the-main-panels-drawn-by-the-core.md) |
| [0217](0217-search-suggests-properties.md) | Search suggests properties | done; changed by [0900](0900-a-testers-fifth-round-second-quick-batch.md) |
| [0220](0220-saved-searches.md) | Saved searches | done; changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) |
| [0230](0230-workspace-settings-tidied.md) | Workspace settings tidied: its first line, a divider, no Details, the owner's Leave | done |
| [0232](0232-the-views-under-the-files-name.md) | The sidebar's views under the files' name | done; changed by [0276](0276-the-sidebars-views-as-peers.md), [0429](0429-yours-beside-the-workspaces.md), [0568](0568-one-line-one-menu-one-button.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0240](0240-settings-parts-as-cards.md) | Each part of a Settings section a card of its own | done |
| [0241](0241-set-differently-on-this-device.md) | Set differently on this device: offered when asked for, not a checkbox beside every setting | done; changed by [0486](0486-component-choices-default-or-this-device.md), [1085](1085-once-each-and-said-plainly.md) |
| [0267](0267-acknowledgments-in-settings.md) | Acknowledgments in Settings | done |
| [0274](0274-typography-for-writing.md) | Typography for writing | done; changed by [0302](0302-light-or-dark-chosen-fonts-the-themes.md), [0420](0420-lines-broken-simply.md), [0450](0450-no-hyphenation-on-screen.md), [0558](0558-a-page-for-writing.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md), [0904](0904-a-testers-fifth-round-the-editor-group.md) |
| [0276](0276-the-sidebars-views-as-peers.md) | The sidebar's views as peers | done; changed by [0429](0429-yours-beside-the-workspaces.md) |
| [0278](0278-a-sets-new-document-under-its-filters.md) | A set's new document under its filters; its columns and defaults | done; changed by [0388](0388-new-documents-at-a-sets-foot.md) |
| [0297](0297-any-file-dropped-on-the-file-list.md) | Any file dropped on the file list is added as it is | done; changed by [0571](0571-import-adds-any-file-and-create-in-plus.md) |
| [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md) | Folders dropped, large files asked about, other kinds opened in their own apps | done; changed by [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md), [0973](0973-the-rest-of-the-audit-closed.md), [1111](1111-ten-more-open-questions-answered-again.md) |
| [0302](0302-light-or-dark-chosen-fonts-the-themes.md) | Light or dark chosen in Settings › You; a document's fonts are its theme's | done; changed by [0558](0558-a-page-for-writing.md), [1028](1028-a-choice-looks-like-a-choice.md) |
| [0304](0304-the-sidebars-settings-open-at-you.md) | The sidebar's ⚙ opens Settings at You | done; changed by [0483](0483-settings-open-at-you.md) |
| [0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md) | What is new in an arranged folder goes at the top, and stays there | done; changed by [0780](0780-a-testers-third-round-small-faults.md) |
| [0309](0309-a-long-press-for-a-right-click.md) | A long press for a right-click | done; changed by [1017](1017-the-iphones-own-menus.md), [1023](1023-a-testers-reports-of-24-december.md) |
| [0310](0310-a-file-named-in-its-row.md) | A file named in its row | done |
| [0312](0312-move-to.md) | Move to… | done; changed by [1105](1105-small-open-items-the-page.md) |
| [0314](0314-the-keyboard-and-the-notch.md) | The keyboard and the notch | done; changed by [0717](0717-the-phones-bar-keyboard-and-page.md) |
| [0315](0315-a-formatting-bar-on-touch-screens.md) | A formatting bar on touch screens | done; changed by [0396](0396-a-formatting-bar-over-the-text.md), [0549](0549-no-indent-buttons.md), [0994](0994-the-drawers-button-at-the-pages-top.md) |
| [0318](0318-a-fingers-targets.md) | A finger's targets | done; changed by [1006](1006-the-iphones-reports-of-21-december.md), [1023](1023-a-testers-reports-of-24-december.md) |
| [0342](0342-a-long-press-is-one-things.md) | A long press is one thing's, and the drawer swiped | done; changed by [0347](0347-held-then-moved-a-drag.md), [0992](0992-back-in-settings-by-a-swipe.md), [0994](0994-the-drawers-button-at-the-pages-top.md), [1024](1024-the-drawer-swiped-out-from-anywhere-on-the-page.md) |
| [0343](0343-small-screens-and-touch.md) | Small screens and touch: menus, tabs, a page that never scrolls sideways | done; changed by [0352](0352-the-tabs-plus-a-new-document.md), [0406](0406-no-tabs-for-one-on-a-phone.md), [0443](0443-one-pane-where-one-is-seen.md), [0791](0791-the-texts-right-click-menu.md), [0987](0987-codes-on-a-phone-as-comments-are.md), [1121](1121-nothing-moves-as-it-opens.md) |
| [0345](0345-sheets-pinches-and-what-hover-showed.md) | Sheets drawn down, a pinch of a view's own, and what hovering showed | done; changed by [0879](0879-settings-on-a-phone-a-list-then-a-section.md) |
| [0347](0347-held-then-moved-a-drag.md) | Held and then moved, a drag | done; changed by [1017](1017-the-iphones-own-menus.md) |
| [0348](0348-two-cards-a-row-on-a-narrow-pane.md) | Two cards a row on a narrow pane | done |
| [0351](0351-notes-in-passing-on-reka-uis-toast.md) | Notes in passing, on reka-ui's toast | done; changed by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md), [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md) |
| [0352](0352-the-tabs-plus-a-new-document.md) | The tabs' ＋ makes a new document | done |
| [0353](0353-tabs-on-reka-ui.md) | Tabs on reka-ui | done |
| [0363](0363-settings-reads-on-tanstack-query.md) | What Settings reads of a host, on TanStack Query | done |
| [0372](0372-in-and-out-of-a-set-by-dragging.md) | In and out of a document set by dragging | done; changed by [0493](0493-a-sets-title-opens-its-document.md), [1108](1108-ten-open-questions-answered.md) |
| [0374](0374-delete-from-the-documents-menu.md) | Delete… in the document's ⋯ menu | done; changed by [0397](0397-undo-for-files.md) |
| [0375](0375-a-sets-fields-under-the-title.md) | A set's fields under each document's title | done; changed by [0553](0553-fields-under-the-title-in-the-documents-face.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0378](0378-a-new-document-where-you-are.md) | A new document where you are | done |
| [0379](0379-folds-follow-you.md) | The folders you closed follow you | done; changed by [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md) |
| [0388](0388-new-documents-at-a-sets-foot.md) | New documents stay at a set's foot | done; changed by [0681](0681-a-sets-new-document-box-at-the-top.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md), [1002](1002-a-testers-reports-of-21-december.md) |
| [0393](0393-move-to-another-workspace.md) | Move to another workspace | done; changed by [0798](0798-codes-that-come-with-a-move.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0394](0394-workspace-keys.md) | Workspace keys: a number given in Settings, none by default | done; changed by [0532](0532-workspace-keys-by-their-place.md), [0909](0909-the-workspaces-in-the-go-menu.md) |
| [0395](0395-the-browsers-back-through-places-seen.md) | The browser's Back goes through the places seen | done; changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0396](0396-a-formatting-bar-over-the-text.md) | A formatting bar over the text | done; changed by [0525](0525-a-quiet-formatting-bar.md), [0549](0549-no-indent-buttons.md), [0653](0653-typed-in-as-it-opens.md), [0791](0791-the-texts-right-click-menu.md), [0891](0891-a-testers-fifth-round-typing.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0397](0397-undo-for-files.md) | Undo for files | done; changed by [0814](0814-narrower-losses-closed.md), [0989](0989-several-deleted-together.md), [1022](1022-a-testers-reports-of-23-december.md) |
| [0405](0405-a-theme-saved-as-it-changes.md) | A theme saved as it changes | done |
| [0406](0406-no-tabs-for-one-on-a-phone.md) | No tabs for one on a phone, as on a computer | done; changed by [0443](0443-one-pane-where-one-is-seen.md) |
| [0407](0407-fonts-added-as-they-say.md) | Fonts added several at once, from folders, as they say they are | done; changed by [0556](0556-a-font-chosen-for-nothing-kept.md) |
| [0409](0409-a-theme-made-and-reverted-forgotten.md) | A theme made and reverted, forgotten | done |
| [0411](0411-linked-documents-from-a-list-kept.md) | Linked documents found from a file list kept until files change | done |
| [0413](0413-a-documents-icon.md) | A document's icon | done; changed by [1105](1105-small-open-items-the-page.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0414](0414-header-art.md) | Header art | done |
| [0419](0419-an-icon-and-a-cover-by-chance.md) | An icon and a cover by chance | done; changed by [0671](0671-no-cover-by-chance-from-the-workspace.md) |
| [0437](0437-a-sets-columns-as-a-short-list.md) | A set's columns as a short list: a grip to drag, a column's settings behind it | done; changed by [0535](0535-a-sets-toolbar-drops-down.md) |
| [0438](0438-a-set-loading.md) | A set while it loads, and loading it sooner | done |
| [0443](0443-one-pane-where-one-is-seen.md) | One pane where one is seen at a time | done |
| [0444](0444-cmd-w-closes-the-tab.md) | ⌘W closes the tab, not the window | done |
| [0457](0457-dialogs-say-what-is-useful.md) | Dialogs and settings say only what is useful | done; changed by [0930](0930-fewer-words-everywhere.md) |
| [0462](0462-no-focus-ring-after-a-click.md) | No focus ring after a click | done |
| [0463](0463-workspaces-in-the-order-you-give-them.md) | Workspaces in the order you give them, beside their keys | done; changed by [0532](0532-workspace-keys-by-their-place.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0469](0469-files-dragged-out-to-other-apps.md) | Files dragged out of the sidebar into other apps | done; changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) |
| [0481](0481-a-list-number-takes-its-items-look.md) | A list's number takes its item's look | done |
| [0482](0482-files-and-folders-pasted.md) | Files and folders pasted | done; changed by [1111](1111-ten-more-open-questions-answered-again.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0483](0483-settings-open-at-you.md) | Settings opens at You, however it is opened | done; changed by [0879](0879-settings-on-a-phone-a-list-then-a-section.md) |
| [0485](0485-this-host.md) | Host: This device and Host one section | done; changed by [0503](0503-people-said-by-their-dots.md), [1007](1007-a-components-settings-on-its-page.md) |
| [0487](0487-file-add-a-workspace.md) | File › Add a workspace…, in place of Your Workspaces and Open Folder… | done; changed by [0788](0788-a-workspace-from-a-repository.md) |
| [0489](0489-panes-of-any-shape.md) | Panes of any shape, with little to see | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) |
| [0493](0493-a-sets-title-opens-its-document.md) | A set's title opens its document | done; changed by [1108](1108-ten-open-questions-answered.md) |
| [0502](0502-links-to-settings-and-documents-by-id.md) | Links to Settings, and to documents by their id | done; changed by [0642](0642-people-added-by-a-servers-owner.md) |
| [0512](0512-the-file-tree-on-reka-ui.md) | The file tree on reka-ui's Tree | done |
| [0514](0514-the-windows-row.md) | The window's row | done; changed by [0564](0564-the-row-only-with-tabs.md), [0565](0565-the-workspace-at-the-top.md), [0568](0568-one-line-one-menu-one-button.md), [0949](0949-a-recovery-key-not-saved-waits-for-you.md), [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0516](0516-add-a-workspace-an-action.md) | Add a workspace… an action, not one more workspace | done |
| [0521](0521-where-a-drop-lands.md) | Where a drop lands, marked | done |
| [0525](0525-a-quiet-formatting-bar.md) | A quiet formatting bar | done |
| [0526](0526-your-shortcuts.md) | Your shortcuts | done; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [0527](0527-open-in-another-app.md) | Open in another app | done; changed by [0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md), [1105](1105-small-open-items-the-page.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0531](0531-a-tab-asks-while-a-workspace-opens.md) | A tab asks before it closes while a workspace is opening | done |
| [0532](0532-workspace-keys-by-their-place.md) | Workspace keys by their place: the first ⌘1, the second ⌘2 | done; changed by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md) |
| [0535](0535-a-sets-toolbar-drops-down.md) | A set's toolbar drops down | done; changed by [1028](1028-a-choice-looks-like-a-choice.md) |
| [0538](0538-search-shows-properties-by-name.md) | Search shows a property by its name | done; changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0540](0540-a-changed-row-stays-put.md) | A changed row stays where it is; quick changes in one commit | done; changed by [0650](0650-changed-rows-settle-once-you-are-done.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0541](0541-a-set-opens-in-a-tab-or-pane.md) | A set opens its documents in a new tab or a new pane | done; changed by [1016](1016-the-ways-of-opening-one-list.md) |
| [0542](0542-several-moved-together.md) | Several moved together | done |
| [0545](0545-a-workspace-deleted.md) | A workspace deleted, and a folder put in the Trash | done; changed by [0900](0900-a-testers-fifth-round-second-quick-batch.md), [1089](1089-only-what-is-checked-is-deleted.md), [1091](1091-a-device-that-let-versions-go-holds-not-all.md), [1131](1131-ten-more-open-questions-built-or-closed.md) |
| [0546](0546-a-set-that-does-not-fit-is-a-list.md) | A set whose columns do not fit is a list of its documents | done; changed by [1023](1023-a-testers-reports-of-24-december.md) |
| [0549](0549-no-indent-buttons.md) | No indent buttons on the formatting bar | done |
| [0552](0552-another-workspace-from-settings.md) | Another workspace opened from Settings, Settings staying open | done |
| [0555](0555-the-theme-editor-in-three-sections.md) | The theme editor in three sections | done |
| [0556](0556-a-font-chosen-for-nothing-kept.md) | A font a theme brings, chosen for nothing, kept | done |
| [0557](0557-done-says-a-theme-is-not-saved.md) | Done says a theme is not saved | done; changed by [0559](0559-a-theme-too-hard-to-read-kept-as-a-draft.md), [1008](1008-the-main-panels-drawn-by-the-core.md) |
| [0558](0558-a-page-for-writing.md) | A page for writing: Literata, sizes from the text, the caret's line kept | done; changed by [0567](0567-kuraa-default-in-recursive-and-literata.md), [0820](0820-kuraa-serif.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md), [0920](0920-a-testers-sixth-round.md), [1006](1006-the-iphones-reports-of-21-december.md) |
| [0559](0559-a-theme-too-hard-to-read-kept-as-a-draft.md) | A theme too hard to read kept as a draft | done |
| [0560](0560-the-theme-editor-in-cards.md) | The theme editor in cards; Remove this theme asks | done; changed by [1008](1008-the-main-panels-drawn-by-the-core.md) |
| [0561](0561-recursive-drafting-mono-and-a-faces-axes.md) | Recursive and Drafting Mono, and a face's axes set by a theme | done |
| [0563](0563-the-theme-editor-opens-in-the-pages-scheme.md) | The theme editor opens in the page's scheme | done |
| [0564](0564-the-row-only-with-tabs.md) | The window's row only with tabs | done; changed by [0565](0565-the-workspace-at-the-top.md) |
| [0565](0565-the-workspace-at-the-top.md) | The workspace at the top, the sidebar's tools in its bar | done; changed by [0568](0568-one-line-one-menu-one-button.md), [0706](0706-the-sidebars-button-beside-the-windows.md), [1121](1121-nothing-moves-as-it-opens.md) |
| [0566](0566-a-theme-based-on-another.md) | A theme based on another | done |
| [0567](0567-kuraa-default-in-recursive-and-literata.md) | Kuraa Default in Recursive and Literata | done |
| [0568](0568-one-line-one-menu-one-button.md) | One line, one menu, one button | done |
| [0574](0574-the-way-back-from-a-document-in-a-document.md) | The way back from a document in a document | done |
| [0590](0590-settings-beside-the-workspace-name.md) | Settings beside the workspace's name | done; changed by [0770](0770-no-settings-in-the-workspace-menu.md) |
| [0593](0593-search-by-regular-expressions-kept-live.md) | Search by regular expressions, and what it finds kept live | done; changed by [1131](1131-ten-more-open-questions-built-or-closed.md) |
| [0595](0595-a-match-shown-marked-in-the-middle.md) | A search's match shown marked, in the middle of the page | done |
| [0608](0608-a-folder-of-a-kind-offered-its-way-back.md) | A folder of a kind is offered only its way back | done; changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0639](0639-read-only-a-quiet-mark.md) | Read only: a quiet mark at the document's top right, not a bar over it | done |
| [0648](0648-the-room-around-the-text-a-themes.md) | The room around the text, a theme's | done |
| [0650](0650-changed-rows-settle-once-you-are-done.md) | Changed rows take their places once you are done in the list | done |
| [0673](0673-every-setting-said-by-you.md) | Every setting said by you | done |
| [0678](0678-a-testers-small-frictions.md) | A tester's small frictions | done |
| [0681](0681-a-sets-new-document-box-at-the-top.md) | A set's New document box at the top | done; changed by [0787](0787-a-sets-new-document-field-reads-as-an-action.md) |
| [0685](0685-sections.md) | Sections: folders grouped under headings | done; changed by [0920](0920-a-testers-sixth-round.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) |
| [0706](0706-the-sidebars-button-beside-the-windows.md) | The sidebar's button beside the window's | replaced by [0728](0728-the-sidebars-button-back-at-its-foot.md) |
| [0714](0714-a-testers-second-round.md) | A tester's second round | done |
| [0717](0717-the-phones-bar-keyboard-and-page.md) | The phone's bar, its keyboard, and its page on coming back | done; changed by [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [0984](0984-back-from-the-background-without-a-wait.md) |
| [0722](0722-settings-in-parts-under-headings.md) | Settings in parts, each under a heading | done; changed by [0900](0900-a-testers-fifth-round-second-quick-batch.md), [0947](0947-a-servers-settings-saved-as-changed.md) |
| [0728](0728-the-sidebars-button-back-at-its-foot.md) | The sidebar's button back at its foot | done |
| [0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md) | A shown file's bar where the formatting bar is | done; changed by [0766](0766-fields-and-settings-for-every-file.md), [1106](1106-small-open-items-the-easy-ones.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0768](0768-show-in-finder.md) | Show in Finder, from the file list's menu | done |
| [0770](0770-no-settings-in-the-workspace-menu.md) | No Settings in the workspace's menu | done |
| [0780](0780-a-testers-third-round-small-faults.md) | A tester's third round: the small faults | done |
| [0786](0786-a-folder-view-kept-as-the-workspaces-list-is-read.md) | A folder view kept as the workspaces' list is read again | done |
| [0787](0787-a-sets-new-document-field-reads-as-an-action.md) | A set's new-document field reads as an action | done; changed by [1015](1015-the-iphones-reports-of-23-december.md) |
| [0796](0796-each-thing-once-in-the-palette.md) | Each thing once in the palette | done |
| [0820](0820-kuraa-serif.md) | Kuraa Serif: a theme of Kuraa's own in a serif | done |
| [0847](0847-a-folder-called-by-its-workspaces-name.md) | A folder called by its workspace's name | done; changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md) | A tester's fourth round: a phone's page top, and files brought in | done; changed by [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md) |
| [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md) | The iPhone's keyboard, and its folders as the app starts | in progress; changed by [1090](1090-settings-asked-for-as-they-open.md) |
| [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) | A tester's fourth round: syncing's words, a table's columns, pastes and folders | done; changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md), [0995](0995-warnings-the-colour-says-what-it-does.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) |
| [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md) | A notes workspace shown as the notes app shows it | done; changed by [0878](0878-workspace-parameters.md), [1108](1108-ten-open-questions-answered.md) |
| [0878](0878-workspace-parameters.md) | Workspace parameters | in progress; changed by [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md), [1108](1108-ten-open-questions-answered.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0879](0879-settings-on-a-phone-a-list-then-a-section.md) | Settings on a phone: the list of sections, then a section | done; changed by [0992](0992-back-in-settings-by-a-swipe.md), [1007](1007-a-components-settings-on-its-page.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md) |
| [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) | Workspaces hidden from the menu, and those on your other devices in Settings › You alone | done; changed by [1025](1025-settings-met-again-and-where-each-workspace-is.md) |
| [0890](0890-a-testers-fifth-round-the-quick-ones.md) | A tester's fifth round: the quick ones | done |
| [0895](0895-a-testers-fifth-round-later-reports.md) | A tester's fifth round: the later reports, the quick ones | done |
| [0900](0900-a-testers-fifth-round-second-quick-batch.md) | A tester's fifth round: the second quick batch | done; changed by [1026](1026-the-reports-of-25-december.md) |
| [0902](0902-a-testers-fifth-round-third-quick-batch.md) | A tester's fifth round: the third quick batch | done; changed by [1002](1002-a-testers-reports-of-21-december.md) |
| [0908](0908-a-folders-card-names-what-is-in-it.md) | A folder's card names what is in it | done |
| [0910](0910-the-first-screen-loads-less.md) | The first screen loads less: what it does not draw comes when first used | done; changed by [0946](0946-file-names-in-the-titles-own-script.md), [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md), [0997](0997-codemirror-loaded-with-the-first-code-block.md) |
| [0930](0930-fewer-words-everywhere.md) | Fewer words everywhere: a budget for each place, plain words, and the rest behind (?) or said with the error | done; changed by [1014](1014-a-line-earns-its-place.md), [1108](1108-ten-open-questions-answered.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0953](0953-a-testers-reports-of-20-december.md) | A tester's reports of 20 December: Workspace settings' commands, Error logging, a blocked network, held updates | done; changed by [1026](1026-the-reports-of-25-december.md) |
| [0954](0954-end-to-end-encrypted-said-not-sealed.md) | End-to-end encrypted, said in place of sealed | done |
| [0955](0955-recent-files-first-in-go-to-file.md) | Recent files first in Go to file | done |
| [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) | The page and the app hold what they are given: books scrubbed, diagrams fetching nothing, the page never framed | done; changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md), [1006](1006-the-iphones-reports-of-21-december.md), [1106](1106-small-open-items-the-easy-ones.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) | A document's room asked for at once, and a first screen before the page's code has run | in progress; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0989](0989-several-deleted-together.md) | Several deleted together | done |
| [0993](0993-keys-for-the-tabs-and-the-panes.md) | Keys for the tabs and the panes | done |
| [0997](0997-codemirror-loaded-with-the-first-code-block.md) | CodeMirror loaded with the first code block, not before the files show | done |
| [1002](1002-a-testers-reports-of-21-december.md) | A tester's reports of 21 December: Sign out readable, Someone New, a set's New document, the recovery key apart | done; changed by [1010](1010-an-identity-retired-without-a-new-rule.md), [1015](1015-the-iphones-reports-of-23-december.md), [1016](1016-the-ways-of-opening-one-list.md) |
| [1007](1007-a-components-settings-on-its-page.md) | A component's settings on its page: You, Workspace and Host the core's alone; every group folds; a × on a phone | done; changed by [1008](1008-the-main-panels-drawn-by-the-core.md), [1009](1009-components-settings-by-topic.md), [1086](1086-connections-a-line-each.md) |
| [1008](1008-the-main-panels-drawn-by-the-core.md) | You, Document, Workspace and Host are drawn by the core; components give them choices and fields | done; changed by [1086](1086-connections-a-line-each.md) |
| [1009](1009-components-settings-by-topic.md) | Components' settings by topic, in the Settings sidebar | done; changed by [1019](1019-documents-open-as-formatted-text-or-source.md), [1027](1027-a-components-settings-on-its-page-too.md), [1086](1086-connections-a-line-each.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md), [1121](1121-nothing-moves-as-it-opens.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [1014](1014-a-line-earns-its-place.md) | A line on screen earns its place: no text that repeats its label, describes the usual, or warns ahead of a confirmation | done |
| [1022](1022-a-testers-reports-of-23-december.md) | A tester's reports of 23 December: a card opened wherever it is clicked, a move undone to its place, a look for updates shown, who can edit documents | done |
| [1023](1023-a-testers-reports-of-24-december.md) | A tester's reports of 24 December: a link within its sentence on a phone, a document opened from Document settings, a document being made in its place | done |
| [1026](1026-the-reports-of-25-december.md) | The reports of 25 December: a workspace's primary device, a peek's head on its document's line, where reports may go | done; changed by [1044](1044-a-primary-device-left-behind-by-a-sign-in.md), [1087](1087-a-sets-file-merged-by-its-settings.md) |
| [1027](1027-a-components-settings-on-its-page-too.md) | A component's settings on its page too, and whose each card is | done |
| [1028](1028-a-choice-looks-like-a-choice.md) | A choice looks like a choice, not a button | done |
| [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md) | The iPhone's page kept as its host starts again, and a new document written in at once | done; changed by [1121](1121-nothing-moves-as-it-opens.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) |
| [1080](1080-the-workspace-list-held-to-its-card.md) | The list of your workspaces held to its card | done |
| [1085](1085-once-each-and-said-plainly.md) | A computer listed once, a site never linked over a workspace's writing, and Settings said plainly | done |
| [1086](1086-connections-a-line-each.md) | Connections a line each, a workspace's own links with the workspace, Tablets, and a site given a workspace | done; changed by [1106](1106-small-open-items-the-easy-ones.md) |
| [1090](1090-settings-asked-for-as-they-open.md) | Your settings asked for while they are opening | done; changed by [1092](1092-a-change-the-host-has-not-taken-is-kept.md), [1093](1093-a-change-to-your-settings-as-its-steps.md) |
| [1092](1092-a-change-the-host-has-not-taken-is-kept.md) | A change to your settings the host has not taken yet is kept | done; changed by [1093](1093-a-change-to-your-settings-as-its-steps.md) |
| [1093](1093-a-change-to-your-settings-as-its-steps.md) | A change to your settings is what was changed, not the list it is in | done; changed by [1110](1110-your-settings-on-random-histories.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [1105](1105-small-open-items-the-page.md) | Small open items of the page | done |
| [1106](1106-small-open-items-the-easy-ones.md) | Small open items: the easy ones | done |
| [1108](1108-ten-open-questions-answered.md) | Ten open questions answered | done |
| [1109](1109-ten-more-open-questions-answered.md) | Ten more open questions answered | in progress; changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md) |
| [1111](1111-ten-more-open-questions-answered-again.md) | Ten more open questions, on files, templates and reading | done |
| [1112](1112-ten-more-open-questions-headings-books-and-merging.md) | Ten more open questions, on headings, books, Word's comments and merging | done |
| [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md) | Notifications shown: a mark, its list, and one bar | in progress; changed by [1123](1123-the-systems-notification-settings-opened.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) | Ten more open questions, on books, files' fields, and things done by hand | done; changed by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) |
| [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) | Ten more open questions, on finding, pictures, sets and books' chapters | done; changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) |
| [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) | Ten more open questions, on choosing, searching and moving by the keyboard | done |
| [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) | Ten more open questions, on colours, columns and marks | done |
| [1121](1121-nothing-moves-as-it-opens.md) | Nothing moves as it opens: the margin's room, Settings, and what the window's buttons cover | done; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md) | A set's second sort, and its one row from the first | done |
| [1131](1131-ten-more-open-questions-built-or-closed.md) | Ten more open questions, eight built and two closed | done |
| [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) | Ten more open questions: settings' lists, books by status, notes in the line, and openings that stay still | done |
| [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) | Ten more open questions: windows opened again, items moved by keys, and Scrivener's folders with text | done |
| [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) | Ten more open questions: templates with their pictures, arrows bent, and updates told of | done |
| [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) | Ten more open questions: TIFF pictures taken in, components from the command line, and a server that does not look | done |
| [1149](1149-ten-more-open-questions-bibliographies-and-back.md) | Ten more open questions: bibliographies that follow a move, words over time, and Back in Settings | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) | Ten more open questions: pictures dragged out, codes beside comments, and licences checked | done |
| [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) | Twenty more open questions: pictures commented on, and files opened elsewhere | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) | Twenty more open questions: search by picture, licences, and what was not kept | done |
| [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) | Twenty more open questions: saved web pages, a component's version, and the first words | done |
| [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) | Twenty more open questions: what has not come yet, and one bar over many documents | done |
| [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) | Twenty more open questions: documents included, pictures coded, and devices not reached | done; changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) | Twenty more open questions: exports whole, peeks by a key, and a newer page | done |
| [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) | Twenty more open questions: books by a day, in Kuraa's fonts, with an index, and published as one | done |

## Rendering, export and publishing

HTML, Word, PDF and EPUB, Export and Compile, export styles, and pages published from a server. What is true now:
[Rendering](../wiki/Rendering.md).

| # | Decision | Where it stands |
|---|---|---|
| [0041](0041-rendering.md) | Rendering documents to HTML, Word and PDF, where code runs | done; changed by [0107](0107-rendering-without-podman.md) |
| [0088](0088-a-manuscript-is-a-quarto-book.md) | A manuscript is a Quarto book (proposed) | replaced by [0093](0093-order-and-compile-over-folders.md) |
| [0090](0090-manuscripts-apart-from-folders.md) | Manuscripts apart from folders | replaced by [0093](0093-order-and-compile-over-folders.md) |
| [0093](0093-order-and-compile-over-folders.md) | Order and Compile over folders | done; changed by [0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md), [0816](0816-export-is-a-dialog.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1131](1131-ten-more-open-questions-built-or-closed.md) |
| [0100](0100-export.md) | Export… | done; changed by [0114](0114-export-is-the-one-item.md), [0816](0816-export-is-a-dialog.md) |
| [0107](0107-rendering-without-podman.md) | Rendering Markdown without Podman | done; changed by [0113](0113-typst-sealed-in-webassembly.md), [0135](0135-a-smaller-desktop-download.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0113](0113-typst-sealed-in-webassembly.md) | Typst sealed in WebAssembly | done; changed by [0135](0135-a-smaller-desktop-download.md) |
| [0114](0114-export-is-the-one-item.md) | Export… is the one item | done; changed by [0796](0796-each-thing-once-in-the-palette.md), [0816](0816-export-is-a-dialog.md) |
| [0126](0126-compile-joins-its-own-books.md) | Compile joins its own books | done |
| [0268](0268-pages-published-from-a-server.md) | Pages published from a server, for anyone with the link | in progress; changed by [0966](0966-names-from-other-devices-taken-one-way.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0300](0300-renders-handed-to-where-webassembly-runs.md) | Renders handed to where WebAssembly runs | done |
| [0328](0328-publish-a-feature.md) | Publish, a feature | done |
| [0432](0432-published-pages-passwords-by-opaque-weighed.md) | Published pages' passwords by OPAQUE, weighed | proposed |
| [0458](0458-your-name-in-files-you-export.md) | Your name in the files you export | done |
| [0471](0471-export-styles.md) | Export styles: how a document looks to its readers, in every format | done; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0484](0484-your-name-chosen-where-you-export.md) | Your name chosen where you export; Settings › You and Leave tidied | done; changed by [0772](0772-your-identity-says-where-it-is-kept.md) |
| [0529](0529-compile-is-export.md) | Compile is Export | done; changed by [0796](0796-each-thing-once-in-the-palette.md) |
| [0816](0816-export-is-a-dialog.md) | Export is a dialog | done |

## Running code

Engines, environments and sandboxes, R sessions, chunks and their outputs, tools. What is true now:
[Running R code](../wiki/Running-R-code.md).

| # | Decision | Where it stands |
|---|---|---|
| [0011](0011-running-chunks.md) | Running R chunks | done; changed by [0842](0842-a-sessions-state-named-and-kept.md) |
| [0013](0013-run-plugins-and-sandboxing.md) | Running code through plugins, sandboxed by default | done; changed by [0018](0018-untrusted-users.md), [0019](0019-engine-and-environment-components.md) |
| [0014](0014-packages.md) | Packages: declared per workspace, stored once per host | done |
| [0018](0018-untrusted-users.md) | People using the app are not trusted; code runs only in Podman | done; changed by [0019](0019-engine-and-environment-components.md), [0047](0047-browser-equals-desktop.md) |
| [0019](0019-engine-and-environment-components.md) | Engines and environments are separate components | done; changed by [0797](0797-what-runs-code-never-keeps-a-workspace-shut.md) |
| [0024](0024-out-of-date-outputs.md) | Outputs know what they were computed from | done; changed by [0842](0842-a-sessions-state-named-and-kept.md) |
| [0045](0045-tools.md) | Tools: downloaded on demand, stored once per computer, used only where code runs | done |
| [0058](0058-shared-outputs.md) | Run outputs reach the other devices, on a git ref of each device's own | done; changed by [0978](0978-whose-device-on-a-shelf.md) |
| [0062](0062-outputs-as-they-happen.md) | Run outputs reach the other devices as they happen | done; changed by [0978](0978-whose-device-on-a-shelf.md) |
| [0081](0081-what-outputs-were-made-from.md) | What an output was made from | done; changed by [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0092](0092-running-code-is-a-component.md) | Running code is a component | done |
| [0320](0320-behind-the-code-components.md) | Whether a chunk is behind, the code component's | done; changed by [0322](0322-a-chunks-run-controls-the-code-components.md), [0842](0842-a-sessions-state-named-and-kept.md) |
| [0322](0322-a-chunks-run-controls-the-code-components.md) | A chunk's run controls, the code component's | done |
| [0326](0326-run-4-a-version-for-each-kind.md) | Run 4.0: a version for each kind, the Node-only helpers apart, the Lua filters engine-r's | done; changed by [0403](0403-one-manifest-versioned-points.md), [0427](0427-run-kits-kinds-become-brokers-points.md) |
| [0548](0548-a-device-lists-what-it-can-run.md) | Settings › Host lists only what the device can run | done |
| [0797](0797-what-runs-code-never-keeps-a-workspace-shut.md) | What runs code never keeps a workspace shut | done |
| [0842](0842-a-sessions-state-named-and-kept.md) | A session's state named, and kept | done; changed by [1111](1111-ten-more-open-questions-answered-again.md) |
| [0978](0978-whose-device-on-a-shelf.md) | Whose device on a shelf: a clearing counts where its person may change, a run shown as by them | done; changed by [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |

## Sync, history and backups

A shared workspace syncs from device to device, with no server in between. Devices find each other on the DHT under a
key that changes each week, on the local network, or through each other and relays. Each workspace syncs by itself,
with nothing to press, and a light says how it is going. Work done apart meets in git: Kuraa makes its own merges
(version 11) through libgit2, the host's only git. A document open on several devices is one live session, with one
device holding the lead. A workspace's git folder is kept beside its folder, in `~/.kuraa/repositories`. A personal
backup is the person's own git remote, pushed to after each save, fetched from every few minutes, and never shared.
What is true now: [Working together](../wiki/Working-together.md) and [A personal backup](../wiki/Personal-backup.md).
Start with [0028](0028-peers.md), [0050](0050-networking-review.md), [0246](0246-the-lead-of-a-session.md),
[0247](0247-merge-version-9.md), [0115](0115-a-personal-backup.md) and
[0700](0700-a-workspaces-history-beside-its-folder.md).

| # | Decision | Where it stands |
|---|---|---|
| [0007](0007-history-paths.md) | History entries carry the file's path at that commit | done |
| [0025](0025-merging.md) | Merges read documents, and keep conflicts in them | done; changed by [0513](0513-the-header-merged-by-its-fields.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md), [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md) |
| [0026](0026-commit-messages-and-history.md) | Automatic commits say what changed; history groups them | done; changed by [0902](0902-a-testers-fifth-round-third-quick-batch.md), [0922](0922-a-named-version-is-always-a-commit.md) |
| [0027](0027-room-seeds.md) | Rooms start from the file's git blob, the same way everywhere | done; changed by [0077](0077-one-leader-per-room.md) |
| [0028](0028-peers.md) | Devices of one workspace sync with each other, without a server | done; changed by [0049](0049-joining-on-slow-networks.md), [0050](0050-networking-review.md), [0071](0071-network-review.md), [0077](0077-one-leader-per-room.md), [1066](1066-the-state-folder-sorted.md) |
| [0036](0036-backups.md) | Backups: git servers pushed to, and nothing more | replaced by [0039](0039-online-copy.md) |
| [0037](0037-host-safety.md) | The host keeps the files safe: links, git outside the app, encodings, failures | done; changed by [0136](0136-what-a-review-of-the-whole-application-found.md), [0966](0966-names-from-other-devices-taken-one-way.md) |
| [0039](0039-online-copy.md) | One online copy, pushed to and fetched from | done; changed by [0059](0059-online-copy-is-a-component.md), [0080](0080-tester-fixes.md), [0115](0115-a-personal-backup.md), [0131](0131-closing-says-so.md) |
| [0043](0043-past-versions.md) | Past versions are restored as an edit, and compared with now | done |
| [0048](0048-shared-workspaces-always-sync.md) | A shared workspace always syncs; syncing is not a setting | done; changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) |
| [0049](0049-joining-on-slow-networks.md) | Joining keeps its connection, devices find each other again by events, and joining says how it is going | done; changed by [0050](0050-networking-review.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0050](0050-networking-review.md) | Devices connect through each other's relays, on the local network, and on one DHT node per computer; links carry no secret, which is made anew on a removal; membership is what the records say | done; changed by [0517](0517-the-secret-by-the-order.md), [0518](0518-a-join-copied-from-another.md), [0615](0615-frames-under-the-connections-limit-and-before-hello.md), [0659](0659-links-after-a-removal.md), [0677](0677-a-device-key-of-the-week.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0916](0916-the-removal-carries-the-secret.md) |
| [0053](0053-reaching-each-other.md) | Devices reach each other through each other, over TCP to a server, and over one link per pair of computers; and say how they are connected | done; changed by [0850](0850-joining-through-the-workspaces-server.md) |
| [0057](0057-opening-files-quickly.md) | Opening a file does not wait behind the host's other work | done |
| [0059](0059-online-copy-is-a-component.md) | The online copy is a component | done; changed by [0076](0076-a-quieter-sidebar.md), [0115](0115-a-personal-backup.md), [0422](0422-the-personal-backup-a-persons-feature.md) |
| [0077](0077-one-leader-per-room.md) | A room is one session, with one leader | done; changed by [0246](0246-the-lead-of-a-session.md), [0809](0809-edits-kept-on-the-disk-as-they-come.md), [0851](0851-what-a-busy-device-typed-comes-in-once.md), [0865](0865-a-device-whose-git-is-busy-leads-no-session.md), [1125](1125-what-the-people-sim-found-mended.md) |
| [0080](0080-tester-fixes.md) | What a tester found: rooms of files gone, case renames, syncing on quit, and smaller things | done; changed by [0086](0086-plus-makes-files-and-folders.md), [0131](0131-closing-says-so.md), [0250](0250-a-link-shown-beside-the-cursor.md), [0378](0378-a-new-document-where-you-are.md) |
| [0101](0101-syncing-any-workspace.md) | Syncing any workspace from the workspaces' menu | done; changed by [0279](0279-the-sync-icon-only-when-it-has-something-to-say.md), [0377](0377-sync-with-nothing-to-press.md) |
| [0115](0115-a-personal-backup.md) | The online copy is a personal backup | done; changed by [0382](0382-a-seat-keeps-its-persons-backup.md), [0422](0422-the-personal-backup-a-persons-feature.md) |
| [0151](0151-the-git-a-server-runs.md) | The git a server runs | done |
| [0158](0158-merges-and-filenames-in-any-script.md) | Merges and filenames in any script | done; changed by [0946](0946-file-names-in-the-titles-own-script.md) |
| [0208](0208-what-a-kuraa-must-know.md) | What a Kuraa must know to change a workspace | done; changed by [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) |
| [0222](0222-kuraa-makes-its-own-merges.md) | Kuraa makes its own merges (merge version 8) | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0960](0960-links-to-private-files.md), [1141](1141-a-document-both-renamed-alike-merged-as-one.md), [1142](1142-what-one-side-went-on-with-follows-the-other.md), [1164](1164-merged-from-the-latest-version-both-had.md), [1166](1166-a-document-kept-is-kept-with-its-comments.md) |
| [0224](0224-git-through-an-interface.md) | Git through an interface of Kuraa's own | done |
| [0227](0227-libgit2-in-the-host.md) | libgit2 in the host | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0769](0769-packs-that-leave-past-versions-out.md) |
| [0229](0229-the-merger-of-three.md) | Of three devices, work a merger holds is left to it | done; changed by [0866](0866-a-merger-that-merges-nothing-is-passed-over.md) |
| [0246](0246-the-lead-of-a-session.md) | The lead of a session: held by one device, known to all of it, taken from one that writes nothing | done; changed by [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0851](0851-what-a-busy-device-typed-comes-in-once.md), [0865](0865-a-device-whose-git-is-busy-leads-no-session.md), [0866](0866-a-merger-that-merges-nothing-is-passed-over.md), [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) |
| [0247](0247-merge-version-9.md) | Merge version 9: what both started from, blocks moved, prose rewrapped | done; changed by [0513](0513-the-header-merged-by-its-fields.md), [0851](0851-what-a-busy-device-typed-comes-in-once.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md), [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md), [1087](1087-a-sets-file-merged-by-its-settings.md), [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md) |
| [0248](0248-libgit2-the-core-git-beside-it-on-servers.md) | libgit2 the host's git everywhere; the git program beside it on servers | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md) |
| [0253](0253-libgit2-keeps-the-working-tree.md) | libgit2 keeps the working tree and index | done |
| [0255](0255-libgit2-keeps-settings-and-remotes.md) | libgit2 keeps settings and remotes, and makes repositories | done |
| [0256](0256-housekeeping-without-git.md) | Housekeeping without the git program | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0956](0956-the-sealed-repository-collected-by-what-is-kept.md), [1088](1088-settings-written-as-something-changes.md) |
| [0257](0257-libgit2-fetches-and-pushes.md) | libgit2 fetches and pushes where there is no git program | done |
| [0258](0258-libgit2-answers-history.md) | libgit2 answers history, renames, the zip and the size | done |
| [0259](0259-packs-sent-as-made.md) | Packs sent as they are made | done |
| [0260](0260-a-host-with-libgit2-alone.md) | A host with libgit2 alone, as a phone runs it | done |
| [0263](0263-devices-sync-with-a-phone.md) | Devices sync with a host under Bare, as on a phone | done; changed by [0804](0804-git-audited.md) |
| [0264](0264-a-protocol-change-that-still-syncs.md) | A protocol change that still syncs is taken at once | done; changed by [0284](0284-a-server-takes-every-release.md) |
| [0266](0266-libgit2-on-threads-of-its-own.md) | libgit2 on threads of its own | done; changed by [0739](0739-libgit2-on-a-few-workers.md) |
| [0279](0279-the-sync-icon-only-when-it-has-something-to-say.md) | The sync icon only when it has something to say | done; changed by [0377](0377-sync-with-nothing-to-press.md) |
| [0281](0281-libgit2-carried-by-the-app-and-the-server.md) | libgit2 carried by the desktop app and the server | done; changed by [0825](0825-libgit2-1-9-7.md) |
| [0283](0283-libgit2-and-packs-the-default.md) | libgit2 and packs the default; devices from 0.20 on | done; changed by [0804](0804-git-audited.md) |
| [0285](0285-a-host-without-the-git-program.md) | A host without the git program | done; changed by [0968](0968-the-git-program-runs-nothing-a-repository-names.md) |
| [0286](0286-kuraa-serving-clones.md) | Kuraa serving clones without the git program | proposed |
| [0288](0288-the-desktop-app-brings-no-git-program.md) | The desktop app brings no git program | done |
| [0289](0289-files-held-on-windows.md) | Files held on Windows | done |
| [0290](0290-libgit2-compares-names-one-way.md) | libgit2 compares names one way, on Windows | done |
| [0317](0317-history-a-feature.md) | History, a feature | done |
| [0327](0327-a-phone-syncs-in-the-background.md) | A phone syncs in the background, and how fast its host is | done; changed by [0360](0360-every-transport-let-go-in-the-background.md), [0861](0861-a-phones-round-syncs-with-its-backup.md), [0984](0984-back-from-the-background-without-a-wait.md) |
| [0340](0340-addresses-read-by-ipaddr.md) | Addresses read by ipaddr.js | done |
| [0346](0346-libgit2-the-hosts-only-git.md) | libgit2 the host's only git; the program for what it does better | done |
| [0373](0373-files-changed-outside-committed.md) | Files changed outside the app are committed, and so synced | done; changed by [0800](0800-a-move-made-in-the-file-browser.md), [0818](0818-files-written-whole-everywhere.md), [0821](0821-deletions-made-outside-asked.md), [0986](0986-the-starts-other-work-after-the-first-screen.md) |
| [0376](0376-your-workspaces-on-all-your-computers.md) | Your workspaces on all your computers | done; changed by [0387](0387-welcome-offers-your-workspaces.md), [0442](0442-your-servers-take-your-new-workspaces.md), [0454](0454-one-place-holds-your-identity.md), [0464](0464-offered-from-devices-still-about.md), [0496](0496-yours-offered-by-name.md), [0500](0500-people-out-of-the-workspace-picker.md), [0534](0534-adding-a-workspace-says-how-it-goes.md), [0789](0789-one-of-your-workspaces-from-its-server.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md), [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1088](1088-settings-written-as-something-changes.md), [1128](1128-a-server-joins-sealed-at-once-and-the-welcome-keeps-asking.md) |
| [0377](0377-sync-with-nothing-to-press.md) | Sync with nothing to press, and a warning when it cannot | done; changed by [0666](0666-the-light-says-how-it-syncs.md) |
| [0383](0383-a-phone-keeps-a-personal-backup.md) | A phone keeps a personal backup | done; changed by [0422](0422-the-personal-backup-a-persons-feature.md), [0861](0861-a-phones-round-syncs-with-its-backup.md) |
| [0400](0400-waking-a-phone-to-sync.md) | Waking a phone to sync | done; changed by [0969](0969-the-servers-limits-against-strangers.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) |
| [0404](0404-status-lists-freed-at-once.md) | libgit2's status lists freed at once | done; changed by [1104](1104-small-open-items-the-host.md) |
| [0415](0415-documents-imported-from-another-workspace.md) | Documents imported from another workspace | in progress |
| [0421](0421-one-object-database-per-repository.md) | One object database per repository opened | done |
| [0422](0422-the-personal-backup-a-persons-feature.md) | The personal backup, a person's feature on the core's copying | done; changed by [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md), [1077](1077-a-backup-of-its-own-for-each-copy.md), [1086](1086-connections-a-line-each.md) |
| [0445](0445-a-workspace-copied-from-its-backup.md) | A workspace copied from its backup | done; changed by [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md), [0788](0788-a-workspace-from-a-repository.md), [0789](0789-one-of-your-workspaces-from-its-server.md), [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md) |
| [0461](0461-your-workspaces-say-how-far-heard.md) | Your workspaces offered where one is added, saying how far this device has heard | done; changed by [0480](0480-offline-said-by-an-icon.md), [0763](0763-settings-says-your-other-devices-only-with-one-to-copy.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0464](0464-offered-from-devices-still-about.md) | Your workspaces offered from the devices still about, said as a copy from them | done; changed by [0496](0496-yours-offered-by-name.md), [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md), [1088](1088-settings-written-as-something-changes.md), [1109](1109-ten-more-open-questions-answered.md) |
| [0466](0466-a-backup-made-with-the-workspace.md) | A backup made with the workspace: a repository on GitHub for each new one | done; changed by [0534](0534-adding-a-workspace-says-how-it-goes.md), [0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [0480](0480-offline-said-by-an-icon.md) | In the workspaces' menu, offline said by an icon | done; changed by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0496](0496-yours-offered-by-name.md) | Your workspaces elsewhere offered by name | done; changed by [0500](0500-people-out-of-the-workspace-picker.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0518](0518-a-join-copied-from-another.md) | A join copied from another device, and the words' handover said | done; changed by [0846](0846-a-copy-holds-the-workspaces-history.md) |
| [0534](0534-adding-a-workspace-says-how-it-goes.md) | Adding a workspace says how it goes | done; changed by [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md) | A repository Kuraa made, deleted with its backup where you tick it | done; changed by [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [0551](0551-a-device-says-when-it-last-synced.md) | A device says when it last synced | done; changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md), [0896](0896-behind-since-the-oldest-work-it-lacks.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md) |
| [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md) | A workspace not ready, greyed with a sync icon | done; changed by [0917](0917-the-other-workspaces-ready-as-they-open.md) |
| [0588](0588-workspaces-made-before-0376-sync-too.md) | Workspaces made before 0376 sync too | done |
| [0615](0615-frames-under-the-connections-limit-and-before-hello.md) | Records in parts under the connection's limit; what a link takes before it is let in | done; changed by [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md) |
| [0617](0617-a-lead-handed-on-signed-and-a-hub-closing-stops-its-joins.md) | A lead handed on, signed; a hub closing stops its joins and copies | done |
| [0618](0618-one-process-to-a-folder-and-no-link-committed.md) | One process to a workspace's folder; no link committed | done |
| [0621](0621-every-peer-message-checked-once.md) | Every peer message checked once, by its kind's schema | done |
| [0622](0622-devices-backups-and-downloads-on-the-change-feed.md) | Devices, backups and downloads on the change feed | done |
| [0623](0623-one-commit-builder.md) | One commit builder | done |
| [0651](0651-sync-noticed-again-once-back-online.md) | Back online, sync is reached at once and its warnings taken away | done; changed by [0985](0985-a-lost-device-looked-for-in-a-moment.md) |
| [0666](0666-the-light-says-how-it-syncs.md) | The light says how the workspace syncs | done; changed by [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md), [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md), [0995](0995-warnings-the-colour-says-what-it-does.md) |
| [0696](0696-a-copied-folder-is-not-that-device.md) | A copied folder is not that device | done; changed by [0738](0738-a-lost-identity-succeeded.md), [1066](1066-the-state-folder-sorted.md) |
| [0700](0700-a-workspaces-history-beside-its-folder.md) | A workspace's history beside its folder, not in it | done; changed by [0705](0705-every-person-in-a-folder-of-their-own.md), [0716](0716-a-history-found-where-the-home-moved.md), [0814](0814-narrower-losses-closed.md) |
| [0701](0701-send-a-copy.md) | Send a copy… | replaced by [0876](0876-the-invite-and-move-pages-say-less.md) |
| [0716](0716-a-history-found-where-the-home-moved.md) | A history found again where the Kuraa home moved | done |
| [0724](0724-thin-packs.md) | Thin packs: a changed file sent as its change | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [1151](1151-a-change-undone-in-a-folder.md) |
| [0731](0731-a-device-on-another-log-is-not-out.md) | A device on another log is not out | done; changed by [0747](0747-left-behind-by-the-break-said-and-mended.md) |
| [0733](0733-begun-again-by-itself-not-on-and-on.md) | Begun again by itself, not on and on | done; changed by [0745](0745-what-kuraa-writes-by-itself.md) |
| [0735](0735-not-begun-again-where-the-base-counts-this-device-out.md) | Not begun again where the base counts this device out | done |
| [0739](0739-libgit2-on-a-few-workers.md) | libgit2 on a few workers, each folder on one | done; changed by [1099](1099-a-start-held-up-by-its-own-queues.md) |
| [0741](0741-the-workspace-shown-opened-first.md) | The workspace shown opened first, and read from disk as it opens | done; changed by [0917](0917-the-other-workspaces-ready-as-they-open.md), [0973](0973-the-rest-of-the-audit-closed.md), [1094](1094-the-last-screen-shown-as-the-app-starts.md), [1099](1099-a-start-held-up-by-its-own-queues.md), [1100](1100-the-page-starts-as-it-was-left.md) |
| [0744](0744-a-workspaces-health-in-settings-workspace.md) | A workspace's health in Settings › Workspace | done; changed by [0771](0771-one-whole-copy-not-warned-of.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0876](0876-the-invite-and-move-pages-say-less.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md), [0923](0923-health-said-plainly.md), [0924](0924-every-health-line-said-plainly.md), [0929](0929-the-policy-read-checked.md), [0962](0962-health-says-a-device-not-in-step.md), [1026](1026-the-reports-of-25-december.md), [1084](1084-changes-not-kept-said-wherever-you-are.md), [1085](1085-once-each-and-said-plainly.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0745](0745-what-kuraa-writes-by-itself.md) | What Kuraa writes by itself, held to one set of rules | done |
| [0751](0751-a-device-that-settles-writes-once.md) | A device that settles writes once, not each time it opens | done |
| [0756](0756-past-versions-of-large-files-fetched-when-opened.md) | Past versions of large files fetched when opened | done; changed by [0769](0769-packs-that-leave-past-versions-out.md), [0771](0771-one-whole-copy-not-warned-of.md), [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md), [0803](0803-past-versions-fetched-when-opened-experimental.md), [0815](0815-partial-clones-list-kept-whole.md), [0826](0826-history-checked-and-mended.md), [0829](0829-carrying-apart-from-past-versions.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [0924](0924-every-health-line-said-plainly.md), [1071](1071-a-copy-made-with-its-whole-history.md) |
| [0763](0763-settings-says-your-other-devices-only-with-one-to-copy.md) | Settings says your other devices' workspaces only with one to copy | done |
| [0769](0769-packs-that-leave-past-versions-out.md) | Packs that leave past versions out | done; changed by [0803](0803-past-versions-fetched-when-opened-experimental.md), [0815](0815-partial-clones-list-kept-whole.md), [0868](0868-sealed-packs-on-refs-of-their-own.md) |
| [0771](0771-one-whole-copy-not-warned-of.md) | One whole copy not warned of | done; changed by [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md), [0876](0876-the-invite-and-move-pages-say-less.md) |
| [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md) | No whole copy warned of only where one is relied on | done |
| [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md) | What a copy and a backup say of how they stand | done; changed by [0789](0789-one-of-your-workspaces-from-its-server.md) |
| [0788](0788-a-workspace-from-a-repository.md) | A workspace from a repository | done; changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0789](0789-one-of-your-workspaces-from-its-server.md) | One of your workspaces from its server | done |
| [0800](0800-a-move-made-in-the-file-browser.md) | A move made in the file browser is a move: what is kept beside a document goes with it | done; changed by [1104](1104-small-open-items-the-host.md) |
| [0803](0803-past-versions-fetched-when-opened-experimental.md) | Past versions fetched when opened, experimental | done; changed by [0815](0815-partial-clones-list-kept-whole.md), [0829](0829-carrying-apart-from-past-versions.md) |
| [0804](0804-git-audited.md) | Git, audited | done; changed by [0814](0814-narrower-losses-closed.md), [0825](0825-libgit2-1-9-7.md), [0826](0826-history-checked-and-mended.md), [0966](0966-names-from-other-devices-taken-one-way.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md), [0984](0984-back-from-the-background-without-a-wait.md) |
| [0807](0807-edits-signed-by-their-device-and-what-links-hold.md) | Edits in a room signed by their device; what a node's links hold, together and while joining | done; changed by [0970](0970-what-a-device-serves-and-what-it-takes-first.md) |
| [0809](0809-edits-kept-on-the-disk-as-they-come.md) | Edits kept on the disk as they come | in progress; changed by [0814](0814-narrower-losses-closed.md), [0818](0818-files-written-whole-everywhere.md), [0823](0823-what-is-kept-found-again.md), [0832](0832-no-step-taken-on-a-guess.md), [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md) |
| [0814](0814-narrower-losses-closed.md) | Narrower losses closed | done; changed by [0822](0822-deletions-from-other-devices-put-away.md) |
| [0815](0815-partial-clones-list-kept-whole.md) | Partial clone's list kept whole | done |
| [0818](0818-files-written-whole-everywhere.md) | Files written whole everywhere, and a folder emptied deletes nothing | done; changed by [0821](0821-deletions-made-outside-asked.md), [0823](0823-what-is-kept-found-again.md) |
| [0819](0819-a-start-held-whole-by-its-genesis.md) | A fresh start held whole by its genesis | replaced by [0915](0915-the-genesis-carries-its-state.md) |
| [0821](0821-deletions-made-outside-asked.md) | Deletions made outside the app asked, and a folder taken away paused | done; changed by [0822](0822-deletions-from-other-devices-put-away.md), [0824](0824-put-back-for-everyone.md) |
| [0822](0822-deletions-from-other-devices-put-away.md) | Deletions from other devices put away, never removed outright | done; changed by [0823](0823-what-is-kept-found-again.md), [0824](0824-put-back-for-everyone.md) |
| [0823](0823-what-is-kept-found-again.md) | What is kept found again: edits for a file gone, notes deleted elsewhere, a component's own choices | done; changed by [0973](0973-the-rest-of-the-audit-closed.md), [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md) |
| [0824](0824-put-back-for-everyone.md) | Put back for everyone, and the bars tried in a browser | done; changed by [1120](1120-others-comments-go-with-their-document.md) |
| [0825](0825-libgit2-1-9-7.md) | libgit2 1.9.7, its security fixes | done |
| [0826](0826-history-checked-and-mended.md) | This device's history checked, and mended from whole copies | done; changed by [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md), [1081](1081-history-read-through-a-little-at-a-time.md) |
| [0829](0829-carrying-apart-from-past-versions.md) | Carrying apart from past versions | done |
| [0832](0832-no-step-taken-on-a-guess.md) | No step taken on a guess | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md) |
| [0834](0834-what-differs-between-two-trees-by-libgit2s-diff.md) | What differs between two trees, by libgit2's diff | done |
| [0846](0846-a-copy-holds-the-workspaces-history.md) | A copy holds the workspace's history, or waits for it | done; changed by [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md), [0927](0927-a-first-copy-shows-how-far-it-has-come.md), [0961](0961-a-copy-that-cannot-fill-says-why.md), [0962](0962-health-says-a-device-not-in-step.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md) |
| [0849](0849-a-sealed-server-says-it-holds-your-work.md) | A sealed workspace's server says it holds your work | done |
| [0850](0850-joining-through-the-workspaces-server.md) | Joining through the workspace's server | done; changed by [0867](0867-pairing-words-of-your-own-go-through-your-relays.md), [0876](0876-the-invite-and-move-pages-say-less.md) |
| [0851](0851-what-a-busy-device-typed-comes-in-once.md) | What a busy device typed comes in once | done; changed by [0865](0865-a-device-whose-git-is-busy-leads-no-session.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md) |
| [0859](0859-a-rotated-key-packs-in-a-new-log.md) | A rotated key packs in a new log | done; changed by [0868](0868-sealed-packs-on-refs-of-their-own.md) |
| [0860](0860-damaged-commits-and-packs-mended-from-the-whole-history.md) | Damaged commits, trees and packs mended from the whole history | done; changed by [1089](1089-only-what-is-checked-is-deleted.md) |
| [0861](0861-a-phones-round-syncs-with-its-backup.md) | A phone's round in the background syncs with its backup too | done |
| [0864](0864-repositories-let-go-of-are-collected.md) | Repositories let go of are collected | done |
| [0865](0865-a-device-whose-git-is-busy-leads-no-session.md) | A device whose git is busy leads no session | done |
| [0866](0866-a-merger-that-merges-nothing-is-passed-over.md) | A merger that merges nothing is passed over | done |
| [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) | Pairing words of your own go through your relays, and a link with no server says so | done; changed by [0876](0876-the-invite-and-move-pages-say-less.md) |
| [0868](0868-sealed-packs-on-refs-of-their-own.md) | Sealed packs on refs of their own | in progress; changed by [0876](0876-the-invite-and-move-pages-say-less.md), [0924](0924-every-health-line-said-plainly.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [0956](0956-the-sealed-repository-collected-by-what-is-kept.md), [0961](0961-a-copy-that-cannot-fill-says-why.md), [1043](1043-a-sealed-commit-here-without-its-trees.md), [1079](1079-a-phone-open-for-seconds-still-syncs.md), [1081](1081-history-read-through-a-little-at-a-time.md), [1162](1162-a-removed-devices-work-held-by-a-whole-pack-at-once.md) |
| [0892](0892-merge-version-12-fewer-conflicts-kept.md) | Merge version 12: fewer conflicts kept for nothing | done; changed by [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md), [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md), [1142](1142-what-one-side-went-on-with-follows-the-other.md) |
| [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md) | Merge version 13: a change both made taken once where a word repeats | done |
| [0896](0896-behind-since-the-oldest-work-it-lacks.md) | Behind since the oldest work it lacks | done |
| [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md) | A fetch waits to be let in, and a refusal says why | done; changed by [0961](0961-a-copy-that-cannot-fill-says-why.md) |
| [0917](0917-the-other-workspaces-ready-as-they-open.md) | The other workspaces shown ready as they open | done; changed by [0986](0986-the-starts-other-work-after-the-first-screen.md) |
| [0922](0922-a-named-version-is-always-a-commit.md) | A named version is always a commit | done |
| [0927](0927-a-first-copy-shows-how-far-it-has-come.md) | A first copy shows how far it has come | done; changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0934](0934-device-data-signed-again-after-a-key-change.md) | Device data signed again after a key change; the page's WebSocket closed on the phone | done; changed by [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md) |
| [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md) | Your settings written less; work held here waits for nothing | done; changed by [1088](1088-settings-written-as-something-changes.md) |
| [0956](0956-the-sealed-repository-collected-by-what-is-kept.md) | The sealed repository collected by what is kept, and copies of the history taken in once | done; changed by [1043](1043-a-sealed-commit-here-without-its-trees.md), [1089](1089-only-what-is-checked-is-deleted.md) |
| [0961](0961-a-copy-that-cannot-fill-says-why.md) | A copy that cannot fill says why, and sealed refs wait to be let in | done |
| [0962](0962-health-says-a-device-not-in-step.md) | Health says a device not in step: no history in common | done; changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0966](0966-names-from-other-devices-taken-one-way.md) | Names from other devices taken one way everywhere | done |
| [0968](0968-the-git-program-runs-nothing-a-repository-names.md) | The git program runs nothing a repository names, and a site's token goes to that site alone | done; changed by [0973](0973-the-rest-of-the-audit-closed.md), [1104](1104-small-open-items-the-host.md), [1109](1109-ten-more-open-questions-answered.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0970](0970-what-a-device-serves-and-what-it-takes-first.md) | What a device serves, and what it takes first | done; changed by [0977](0977-this-computer-not-dialled-at-another-devices-word.md), [1060](1060-a-members-first-copy-behind-the-link-taken.md) |
| [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) | The gate and commits: a commit bound to its workspace, a merge judged against each side, the format file its admins', a session's views from writers | done |
| [0977](0977-this-computer-not-dialled-at-another-devices-word.md) | This computer not dialled at another device's word | done |
| [0985](0985-a-lost-device-looked-for-in-a-moment.md) | A lost device looked for in a moment, a network change acted on, and a page that asks in airplane mode | in progress; changed by [1032](1032-a-device-turned-away-waits-and-says-so.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0995](0995-warnings-the-colour-says-what-it-does.md) | Warnings: the colour says what it does, the words what to do | done; changed by [1106](1106-small-open-items-the-easy-ones.md) |
| [0996](0996-a-joins-wait-and-its-report.md) | A join through a server alone opens at once, and a join says what it tried | done |
| [1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md) | A lost device's sealed chain read after a recovery; no second store of your settings where the first copy fails | done; changed by [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1089](1089-only-what-is-checked-is-deleted.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md), [1093](1093-a-change-to-your-settings-as-its-steps.md) |
| [1032](1032-a-device-turned-away-waits-and-says-so.md) | A device turned away is met less and less often, and the one that turned it away says so | done |
| [1035](1035-reconnect-answered-before-syncing-starts-again.md) | A device reconnected by its words says so before its syncing starts again | done; changed by [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) |
| [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) | Joining, leaving and coming back on one set of rules | in progress; changed by [1041](1041-a-persons-key-and-three-acts.md), [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md), [1056](1056-a-workspaces-secret-that-stays.md), [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md), [1145](1145-told-of-a-removal-while-away.md) |
| [1043](1043-a-sealed-commit-here-without-its-trees.md) | A sealed commit here without its trees stops no fetch, and none is left so | done |
| [1066](1066-the-state-folder-sorted.md) | What Kuraa keeps of a workspace on a device, sorted by what may be done with it | done; changed by [1068](1068-a-history-put-back-as-a-folder.md) |
| [1068](1068-a-history-put-back-as-a-folder.md) | A history whose folder is gone put back as a folder | done |
| [1079](1079-a-phone-open-for-seconds-still-syncs.md) | A phone open for seconds still syncs: a sealed part gone on with, keys left in their files, a report's refusal said as it is | in progress; changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md), [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md) |
| [1081](1081-history-read-through-a-little-at-a-time.md) | A device's history read through a little at a time, and all at once only where its disk is in doubt | done |
| [1087](1087-a-sets-file-merged-by-its-settings.md) | A set's file merged by its settings, the later choice kept | done; changed by [1109](1109-ten-more-open-questions-answered.md), [1141](1141-a-document-both-renamed-alike-merged-as-one.md) |
| [1088](1088-settings-written-as-something-changes.md) | Your settings smaller, and written as something changes, not by the clock | done; changed by [1093](1093-a-change-to-your-settings-as-its-steps.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [1089](1089-only-what-is-checked-is-deleted.md) | Only what is checked is deleted, and in one way | done |
| [1091](1091-a-device-that-let-versions-go-holds-not-all.md) | A device that let past versions go does not hold all of your work | done |
| [1110](1110-your-settings-on-random-histories.md) | Your settings on random histories, and what does not hold | done; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) |
| [1125](1125-what-the-people-sim-found-mended.md) | What the people sim found, mended: words kept as the leading device goes, and thirteen more | done; changed by [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md), [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1142](1142-what-one-side-went-on-with-follows-the-other.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md) | A DHT node kept once, and a meeting place announced as someone comes | done |
| [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md) | A conflict is a set of versions, never one within another | done; changed by [1160](1160-what-is-typed-in-a-conflicts-original-is-kept-after-it.md) |
| [1128](1128-a-server-joins-sealed-at-once-and-the-welcome-keeps-asking.md) | A server joins a sealed workspace at once, and the welcome keeps asking for your workspaces | done |
| [1132](1132-what-was-done-last-given-to-a-server-on-closing.md) | What was done last is given to a server before Kuraa closes | done; changed by [1140](1140-what-was-asked-or-written-last-is-kept.md) |
| [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md) | A device that stops keeps only what was edited on it, and edits kept go with a file renamed | done |
| [1138](1138-what-was-not-sent-is-what-was-typed-here.md) | What was not sent is what was typed here, never what others typed | done |
| [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md) | A document in a space is renamed as any other is | done |
| [1140](1140-what-was-asked-or-written-last-is-kept.md) | What was written last goes before you leave, and what was asked for is copied after a stop | done |
| [1141](1141-a-document-both-renamed-alike-merged-as-one.md) | A document both renamed alike is merged as one (merge version 14) | done |
| [1142](1142-what-one-side-went-on-with-follows-the-other.md) | A comment made as its document is renamed goes with it, and a paragraph typed on in is one | done; changed by [1161](1161-what-two-devices-both-put-in-comes-once.md), [1165](1165-a-first-comment-follows-its-document.md) |
| [1151](1151-a-change-undone-in-a-folder.md) | A change undone in a folder, and a pack that never ended | done |
| [1160](1160-what-is-typed-in-a-conflicts-original-is-kept-after-it.md) | What is typed in a conflict's original is kept, after the conflict | done |
| [1161](1161-what-two-devices-both-put-in-comes-once.md) | What two devices both put in comes once, whatever is changed beside it | done; changed by [1164](1164-merged-from-the-latest-version-both-had.md) |
| [1162](1162-a-removed-devices-work-held-by-a-whole-pack-at-once.md) | A removed device's work, held by a whole pack at once | done |
| [1164](1164-merged-from-the-latest-version-both-had.md) | A file is merged from the latest version both sides had of it | done |
| [1165](1165-a-first-comment-follows-its-document.md) | A document's first comment follows it to its new name | done |
| [1166](1166-a-document-kept-is-kept-with-its-comments.md) | A document kept though someone deleted it is kept with its comments | done |

## Identity, keys and permissions

A person is one identity. Every device of theirs carries it, and each device signs their work with a key of its own.
The authority to change the identity sits in one place, its holder (a device of theirs or a server account), with the
recovery key kept offline and outranking it. The identity's key is never copied: Move… makes a new key where the
identity goes. A key signs as a person only through the holder's statement naming it as their device (rules 17). A
browser is a session on a server the person made one of their devices. Each workspace has an owner, admins and
members; who is in, and who may read and change what, is a signed policy, put in order by an Autobase and settled by
the servers or the owner's devices. The owner and the servers read everything. What is true now:
[The policy](../wiki/Policy.md), [Working together](../wiki/Working-together.md) and
[Keys and codes](../wiki/Keys-and-codes.md). Start with
[0066](0066-permissions-without-a-centre.md), [0070](0070-an-owner.md), [0504](0504-the-policy-settled.md),
[0702](0702-one-holder-and-devices.md), [0643](0643-passkeys-not-passwords.md) and
[0686](0686-a-new-identity-takes-a-lost-ones-place.md).

| # | Decision | Where it stands |
|---|---|---|
| [0031](0031-signed-membership.md) | Membership as signed records, and signed commits | done; changed by [0066](0066-permissions-without-a-centre.md) |
| [0032](0032-accepting-work.md) | Each device decides whose work it accepts | replaced by [0038](0038-equal-peers.md) |
| [0033](0033-document-rules-and-people.md) | Rules for documents, published, and people | replaced by [0038](0038-equal-peers.md) |
| [0034](0034-signatures-are-people.md) | Signatures are people; every host is one person | done; changed by [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) |
| [0035](0035-identities-and-signing-keys.md) | Identities vouch for signing keys, one per person per computer | done; changed by [0038](0038-equal-peers.md), [0066](0066-permissions-without-a-centre.md), [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0454](0454-one-place-holds-your-identity.md), [0939](0939-a-keys-first-claim-stands.md) |
| [0038](0038-equal-peers.md) | Equal peers: every member has the same say | replaced by [0066](0066-permissions-without-a-centre.md) |
| [0066](0066-permissions-without-a-centre.md) | Who may read and change what, without a centre | done; changed by [0069](0069-permissions-on-files-and-folders.md), [0072](0072-ranks-devices-and-changes-not-kept.md), [0075](0075-review-fixes.md), [0110](0110-the-owner-reads-everything.md), [0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md), [0975](0975-the-gate-and-commits-bound-to-their-workspace.md), [1005](1005-unsent-work-put-back-by-a-device-signed-in-again.md), [1148](1148-kept-out-while-they-were-out.md) |
| [0067](0067-permissions-from-the-document.md) | A document's permissions, from its ⋯ menu | done; changed by [0069](0069-permissions-on-files-and-folders.md), [0646](0646-a-documents-permissions-in-its-settings.md) |
| [0068](0068-people-and-their-computers.md) | People, with their computers; one's own removed by oneself | done; changed by [0072](0072-ranks-devices-and-changes-not-kept.md), [0111](0111-people-first.md) |
| [0069](0069-permissions-on-files-and-folders.md) | Permissions on files and folders, one model for reading and changing | done; changed by [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1163](1163-what-no-commit-has-yet-goes-where-its-folder-says.md) |
| [0070](0070-an-owner.md) | An owner, above the admins | done; changed by [0942](0942-a-handover-is-final.md), [0979](0979-a-handover-the-identitys-own-act.md) |
| [0072](0072-ranks-devices-and-changes-not-kept.md) | Ranks, devices that follow their people, folders that hold their space, removals confirmed, and changes not kept | done; changed by [0075](0075-review-fixes.md), [0078](0078-restrictive-wins.md), [0110](0110-the-owner-reads-everything.md), [0225](0225-what-an-audit-of-the-core-found.md), [0317](0317-history-a-feature.md), [0503](0503-people-said-by-their-dots.md), [0639](0639-read-only-a-quiet-mark.md), [0659](0659-links-after-a-removal.md), [0670](0670-the-removals-gaps.md), [0830](0830-your-servers-carry-your-settings-sealed.md), [0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md), [1084](1084-changes-not-kept-said-wherever-you-are.md) |
| [0073](0073-encrypted-spaces.md) | Sealed spaces: kept and passed on by devices that cannot read them | done; changed by [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0710](0710-work-on-your-server-runs-to-its-end.md), [0743](0743-the-keys-in-a-signer-of-their-own.md), [0755](0755-sealed-to-devices-against-a-quantum-computer.md), [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0757](0757-the-workspaces-own-history-sealed.md), [0769](0769-packs-that-leave-past-versions-out.md), [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md), [0778](0778-every-workspace-sealed-without-asking.md), [0829](0829-carrying-apart-from-past-versions.md), [0859](0859-a-rotated-key-packs-in-a-new-log.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [0914](0914-a-workspace-unsealed-by-its-owners-choice.md), [0938](0938-private-files-sealed-in-an-unsealed-workspace.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [1014](1014-a-line-earns-its-place.md), [1041](1041-a-persons-key-and-three-acts.md), [1042](1042-readers-a-beginning-named-given-nothing-unagreed.md) |
| [0078](0078-restrictive-wins.md) | Restrictive wins, clashes shown, workspaces from before founded again, and four features gone | done; changed by [0163](0163-legacy-gone-and-libraries.md), [0504](0504-the-policy-settled.md), [0876](0876-the-invite-and-move-pages-say-less.md), [0883](0883-a-device-in-already-let-in-by-a-link.md), [0923](0923-health-said-plainly.md), [0937](0937-a-testers-seventh-round.md) |
| [0110](0110-the-owner-reads-everything.md) | The owner, and the workspace's servers, read everything | done; changed by [0687](0687-new-private-file.md), [0776](0776-only-you-to-read-and-no-default-row.md), [0938](0938-private-files-sealed-in-an-unsealed-workspace.md) |
| [0111](0111-people-first.md) | People, each with a view of their own | done; changed by [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0503](0503-people-said-by-their-dots.md), [1109](1109-ten-more-open-questions-answered.md) |
| [0138](0138-a-blocked-computer-starts-afresh.md) | A blocked computer starts afresh | done; changed by [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0740](0740-lost-identity-tidied.md), [0753](0753-recovery-made-simple.md), [1004](1004-a-device-listed-once-and-told-it-was-removed.md) |
| [0163](0163-legacy-gone-and-libraries.md) | Workspaces from before 0078 no longer read; shapes by zod; small helpers from libraries | done |
| [0171](0171-pairing-words.md) | Pairing words: a line handed over by a short code | done; changed by [0454](0454-one-place-holds-your-identity.md), [0515](0515-invite-words-at-once.md), [0748](0748-pairing-words-found-when-typed.md), [0850](0850-joining-through-the-workspaces-server.md) |
| [0172](0172-sign-in-codes-as-words.md) | The sign-in code is words, as pairing words are | replaced by [0702](0702-one-holder-and-devices.md) |
| [0174](0174-keys-a-server-holds-change-no-one.md) | Keys a server holds change nothing about the workspace | done; changed by [0384](0384-a-seat-keeps-your-settings.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md) |
| [0206](0206-credentials-and-the-version-timing.md) | Credentials, and how soon a version is saved | done; changed by [0440](0440-credentials-on-all-your-computers-by-default.md), [0454](0454-one-place-holds-your-identity.md), [0655](0655-the-settings-key-said-by-your-computers.md), [0661](0661-what-a-seat-writes-said-by-your-computers.md) |
| [0292](0292-your-name-is-your-identitys.md) | Your name is your identity's | done |
| [0332](0332-a-device-named-by-its-person.md) | A device named by its person, as Kuraa first starts on it | done; changed by [0386](0386-welcome-signs-you-in-from-another-device.md), [0464](0464-offered-from-devices-still-about.md) |
| [0339](0339-signed-texts-built-once.md) | What is signed, built once for the host and the browser | done |
| [0361](0361-signed-texts-read-one-way.md) | Signed texts read one way only | done |
| [0386](0386-welcome-signs-you-in-from-another-device.md) | Welcome to Kuraa signs you in from another device | done |
| [0387](0387-welcome-offers-your-workspaces.md) | Welcome to Kuraa offers your workspaces | done; changed by [1140](1140-what-was-asked-or-written-last-is-kept.md) |
| [0402](0402-signing-out-of-a-device.md) | Signing out of a device, and several people on one | done; changed by [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0479](0479-several-people-signed-in-at-once.md), [0637](0637-someone-new-starts-afresh.md), [0705](0705-every-person-in-a-folder-of-their-own.md), [0761](0761-a-recovery-key-of-fixed-length.md), [1002](1002-a-testers-reports-of-21-december.md), [1091](1091-a-device-that-let-versions-go-holds-not-all.md) |
| [0410](0410-your-identity-on-a-hub-with-no-workspace.md) | Your identity on a hub with no workspace open | done |
| [0430](0430-pairing-words-opaque-in-the-render-page.md) | Pairing words' OPAQUE run in the render page | done |
| [0431](0431-your-identity-kept-on-a-server-under-a-password.md) | Your identity kept on a server, under a password | replaced by [0455](0455-your-identity-in-a-server-vault.md) |
| [0433](0433-your-devices-and-a-device-removed-comes-back.md) | Your devices and keys made clear, and a device removed comes back | done; changed by [0435](0435-one-add-a-device.md), [0454](0454-one-place-holds-your-identity.md), [0767](0767-your-devices-each-a-view.md), [0916](0916-the-removal-carries-the-secret.md), [1004](1004-a-device-listed-once-and-told-it-was-removed.md), [1005](1005-unsent-work-put-back-by-a-device-signed-in-again.md), [1025](1025-settings-met-again-and-where-each-workspace-is.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1095](1095-a-device-removed-where-it-can-be.md) |
| [0435](0435-one-add-a-device.md) | One Add a device…, and a lost device said plainly | done; changed by [0454](0454-one-place-holds-your-identity.md), [0708](0708-four-holes-in-the-identity-closed.md) |
| [0440](0440-credentials-on-all-your-computers-by-default.md) | Credentials on all your computers by default | done; changed by [0665](0665-the-keys-small-fixes.md) |
| [0453](0453-identity-review-of-2026-12-07.md) | The identity review of 2026-12-07: what was found, and the fixes | done; changed by [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0454](0454-one-place-holds-your-identity.md) | One place holds your identity; every other device is vouched for | done; changed by [0533](0533-a-server-and-its-browsers-one-row.md), [0550](0550-a-browser-named-in-its-vouch.md), [0655](0655-the-settings-key-said-by-your-computers.md), [0660](0660-the-settings-key-kept.md), [0702](0702-one-holder-and-devices.md), [0708](0708-four-holes-in-the-identity-closed.md), [0748](0748-pairing-words-found-when-typed.md), [0755](0755-sealed-to-devices-against-a-quantum-computer.md), [0767](0767-your-devices-each-a-view.md), [0772](0772-your-identity-says-where-it-is-kept.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0916](0916-the-removal-carries-the-secret.md), [0919](0919-the-reactions-in-one-place.md), [1035](1035-reconnect-answered-before-syncing-starts-again.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1058](1058-what-only-fraud-asked-for-taken-out.md), [1061](1061-out-without-a-word-said.md), [1095](1095-a-device-removed-where-it-can-be.md) |
| [0455](0455-your-identity-in-a-server-vault.md) | Your identity in a server's vault, which cannot open it | replaced by [0643](0643-passkeys-not-passwords.md) |
| [0473](0473-the-second-identity-review.md) | The second identity review (2026-12-07): what 0454 left open, and the fixes | done; changed by [0793](0793-each-makers-share-of-records-of-who-people-are.md), [0916](0916-the-removal-carries-the-secret.md) |
| [0479](0479-several-people-signed-in-at-once.md) | Several people signed in at once on one device | done; changed by [0500](0500-people-out-of-the-workspace-picker.md), [0554](0554-the-accounts-menu.md), [0637](0637-someone-new-starts-afresh.md), [0675](0675-someone-new-closed-is-gone.md), [0690](0690-people-on-a-device-not-in-settings.md), [0705](0705-every-person-in-a-folder-of-their-own.md), [0715](0715-the-computers-login-is-the-boundary-between-people.md), [0719](0719-a-person-made-with-their-file.md), [1002](1002-a-testers-reports-of-21-december.md) |
| [0500](0500-people-out-of-the-workspace-picker.md) | The people signed in: not in the workspace picker, in Settings › You | done; changed by [0690](0690-people-on-a-device-not-in-settings.md) |
| [0503](0503-people-said-by-their-dots.md) | People said by their dots; each removal its own view; This device | done |
| [0504](0504-the-policy-settled.md) | The policy settled, on Autobase | done; changed by [0517](0517-the-secret-by-the-order.md), [0616](0616-one-evaluator-where-there-is-no-base.md), [0708](0708-four-holes-in-the-identity-closed.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0749](0749-a-base-begun-again-chosen-by-its-key.md), [0751](0751-a-device-that-settles-writes-once.md), [0903](0903-the-policy-settled-by-checkpoints.md), [0918](0918-an-operation-names-its-person.md), [0923](0923-health-said-plainly.md) |
| [0508](0508-people-who-only-read.md) | People who only read, from a group and the Default permission | done; changed by [0729](0729-a-change-link-keeps-its-word.md), [0776](0776-only-you-to-read-and-no-default-row.md), [0895](0895-a-testers-fifth-round-later-reports.md), [1022](1022-a-testers-reports-of-23-december.md), [1105](1105-small-open-items-the-page.md) |
| [0515](0515-invite-words-at-once.md) | An invite's words at once, each way said | done; changed by [0518](0518-a-join-copied-from-another.md), [0837](0837-pairing-words-sooner-and-seen-coming.md), [0850](0850-joining-through-the-workspaces-server.md), [0876](0876-the-invite-and-move-pages-say-less.md) |
| [0517](0517-the-secret-by-the-order.md) | The workspace's secret chosen by the base's order | replaced by [0916](0916-the-removal-carries-the-secret.md) |
| [0550](0550-a-browser-named-in-its-vouch.md) | A browser named in its vouch, for every device of yours | done; changed by [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md) |
| [0554](0554-the-accounts-menu.md) | The Accounts menu, and its Sign Out signs out | done |
| [0576](0576-this-devices-keys-in-the-key-store.md) | This device's keys in the key store | done; changed by [0660](0660-the-settings-key-kept.md), [0743](0743-the-keys-in-a-signer-of-their-own.md) |
| [0577](0577-the-recovery-key-in-the-key-store.md) | The recovery key in the key store, and said first until it is saved | done; changed by [0760](0760-the-recovery-key-said-under-your-identity.md), [0949](0949-a-recovery-key-not-saved-waits-for-you.md) |
| [0578](0578-you-confirm-it-is-you-before-your-identity-signs.md) | You confirm it is you before your identity signs | done; changed by [0743](0743-the-keys-in-a-signer-of-their-own.md), [0971](0971-the-keys-boundary-closed.md) |
| [0579](0579-your-folder-opened-by-you-alone.md) | Your folder opened by you alone | done |
| [0611](0611-server-held-identities.md) | Two ways to keep your identity: in your control, or in a server's | done; changed by [0643](0643-passkeys-not-passwords.md), [0694](0694-six-digit-codes.md), [0697](0697-a-server-keeps-its-accounts-workspaces.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0767](0767-your-devices-each-a-view.md), [0952](0952-accounts-by-who-and-new-accounts.md) |
| [0616](0616-one-evaluator-where-there-is-no-base.md) | One evaluator: the policy in one order where there is no base too | done; changed by [0806](0806-the-recovery-key-opens-and-finds.md) |
| [0620](0620-a-vault-the-server-cannot-open.md) | A third way to keep your identity: in a vault the server cannot open | replaced by [0643](0643-passkeys-not-passwords.md) |
| [0637](0637-someone-new-starts-afresh.md) | Someone new starts afresh: no folder given to another, no identity made from a name kept, one made as they say who they are | done |
| [0640](0640-the-welcome-says-what-kuraa-is.md) | The welcome says what Kuraa is, why your email is asked, and a server's account as a way of its own | done; changed by [0672](0672-a-quieter-welcome.md), [0854](0854-the-welcome-in-two-parts.md) |
| [0643](0643-passkeys-not-passwords.md) | Passkeys, not passwords: an account approved on its server's page; no vaults | done; changed by [0694](0694-six-digit-codes.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0805](0805-a-passkey-added-by-mail-waits.md), [0913](0913-an-account-made-from-the-sign-in-page.md), [0948](0948-sign-in-by-situation.md) |
| [0646](0646-a-documents-permissions-in-its-settings.md) | A document's permissions in its settings | done; changed by [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md), [0766](0766-fields-and-settings-for-every-file.md) |
| [0655](0655-the-settings-key-said-by-your-computers.md) | The settings key said by your computers, not by the store | done; changed by [0661](0661-what-a-seat-writes-said-by-your-computers.md), [0755](0755-sealed-to-devices-against-a-quantum-computer.md) |
| [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md) | A document's permissions in the body of its settings | done; changed by [0691](0691-a-documents-permissions-said-in-its-settings.md) |
| [0659](0659-links-after-a-removal.md) | Links after a removal | done; changed by [0670](0670-the-removals-gaps.md), [0916](0916-the-removal-carries-the-secret.md), [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md) |
| [0660](0660-the-settings-key-kept.md) | The settings key kept | done; changed by [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0665](0665-the-keys-small-fixes.md) | The keys' small fixes | done |
| [0670](0670-the-removals-gaps.md) | The removals' gaps | done; changed by [0799](0799-a-device-held-back-under-load.md), [0916](0916-the-removal-carries-the-secret.md), [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0672](0672-a-quieter-welcome.md) | A quieter welcome, with identities already here last | done; changed by [0854](0854-the-welcome-in-two-parts.md) |
| [0674](0674-a-hello-names-its-workspace-only-to-its-own.md) | A hello names its workspace only to its own | done |
| [0675](0675-someone-new-closed-is-gone.md) | Someone new, their window closed, is gone | done |
| [0676](0676-every-open-link-closed-on-a-removal.md) | Every open link closed on a removal, where asked | done |
| [0677](0677-a-device-key-of-the-week.md) | A device key of the week | done; changed by [0970](0970-what-a-device-serves-and-what-it-takes-first.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) |
| [0686](0686-a-new-identity-takes-a-lost-ones-place.md) | A new identity takes the place of a lost one | done; changed by [0738](0738-a-lost-identity-succeeded.md), [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md), [0753](0753-recovery-made-simple.md), [1010](1010-an-identity-retired-without-a-new-rule.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0687](0687-new-private-file.md) | New private file, and the owner's list by audience | done; changed by [0776](0776-only-you-to-read-and-no-default-row.md), [1111](1111-ten-more-open-questions-answered-again.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) |
| [0688](0688-a-workspace-founded-again.md) | A workspace founded again | done; changed by [0738](0738-a-lost-identity-succeeded.md), [0753](0753-recovery-made-simple.md), [0919](0919-the-reactions-in-one-place.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md), [1075](1075-a-claim-joined-beside-the-copy-here.md) |
| [0689](0689-continuity-carried-further.md) | Continuity carried further | done; changed by [0738](0738-a-lost-identity-succeeded.md), [0740](0740-lost-identity-tidied.md), [0753](0753-recovery-made-simple.md), [0869](0869-a-claim-leaves-once-it-is-held.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0690](0690-people-on-a-device-not-in-settings.md) | The people on a device, not in Settings › You | done |
| [0691](0691-a-documents-permissions-said-in-its-settings.md) | A document's permissions said in its settings | done; changed by [0775](0775-who-can-change-it-of-those-who-read-it.md) |
| [0694](0694-six-digit-codes.md) | Six-digit codes, wrong passcodes counted for each address | done |
| [0702](0702-one-holder-and-devices.md) | One holder and devices: the identity audit of 2026-12-13, and the model it leads to | done; changed by [0708](0708-four-holes-in-the-identity-closed.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0723](0723-devices-confirmed-one-by-one-never-removed-by-default.md), [0727](0727-devices-of-before-removed-and-added-again.md), [0736](0736-renewing-without-the-recovery-key.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0779](0779-an-x-wing-key-named-as-each-device-is-added.md), [0781](0781-a-server-devices-own-keys.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0912](0912-a-browser-on-a-server-made-from-your-devices.md), [0918](0918-an-operation-names-its-person.md), [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md), [0952](0952-accounts-by-who-and-new-accounts.md), [0969](0969-the-servers-limits-against-strangers.md), [1020](1020-the-log-begun-again-in-place.md), [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0705](0705-every-person-in-a-folder-of-their-own.md) | Every person in a folder of their own, their history with them | done; changed by [0973](0973-the-rest-of-the-audit-closed.md) |
| [0708](0708-four-holes-in-the-identity-closed.md) | Four holes in the identity closed | done; changed by [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0753](0753-recovery-made-simple.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0801](0801-the-identity-played-on-several-devices.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0918](0918-an-operation-names-its-person.md), [0942](0942-a-handover-is-final.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0709](0709-a-servers-keys-open-only-while-you-are-there.md) | A server's keys open only while you are there | done; changed by [0710](0710-work-on-your-server-runs-to-its-end.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0743](0743-the-keys-in-a-signer-of-their-own.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0805](0805-a-passkey-added-by-mail-waits.md), [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0969](0969-the-servers-limits-against-strangers.md) |
| [0711](0711-only-those-who-may-invite-let-people-in.md) | Only those who may invite let people in | done; changed by [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0883](0883-a-device-in-already-let-in-by-a-link.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) |
| [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md) | The break: one set of rules, from a fresh start the owner signs | done; changed by [0740](0740-lost-identity-tidied.md), [0746](0746-where-the-policy-begins-the-records-say.md), [0747](0747-left-behind-by-the-break-said-and-mended.md), [0750](0750-your-settings-started-late-in-place.md), [0753](0753-recovery-made-simple.md), [0819](0819-a-start-held-whole-by-its-genesis.md), [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md), [0915](0915-the-genesis-carries-its-state.md) |
| [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md) | A device stated once and bound by number; server devices, one store each | done; changed by [0918](0918-an-operation-names-its-person.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md) |
| [0715](0715-the-computers-login-is-the-boundary-between-people.md) | The computer's login is the boundary between people on it | done |
| [0719](0719-a-person-made-with-their-file.md) | A person made with their file: one class for a person's keys, handed down | done |
| [0723](0723-devices-confirmed-one-by-one-never-removed-by-default.md) | Devices confirmed one by one, never removed by default | done; changed by [0727](0727-devices-of-before-removed-and-added-again.md), [0821](0821-deletions-made-outside-asked.md) |
| [0727](0727-devices-of-before-removed-and-added-again.md) | Devices of before removed and added again | done; changed by [0732](0732-this-device-added-before-signs-in-again.md) |
| [0729](0729-a-change-link-keeps-its-word.md) | A Read and change link keeps its word | done; changed by [0883](0883-a-device-in-already-let-in-by-a-link.md) |
| [0730](0730-join-again-from-people.md) | Join again from People | done; changed by [0732](0732-this-device-added-before-signs-in-again.md), [1133](1133-rejoin-beside-claiming-ownership.md), [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md) |
| [0732](0732-this-device-added-before-signs-in-again.md) | This device, added before, signs in again | done |
| [0736](0736-renewing-without-the-recovery-key.md) | Not renewing an identity without its recovery key | done; changed by [0738](0738-a-lost-identity-succeeded.md), [0980](0980-transitions-due-at-0-36-dropped.md) |
| [0737](0737-a-start-not-to-follow-let-go.md) | A fresh start not to follow, let go of | done; changed by [0746](0746-where-the-policy-begins-the-records-say.md), [0747](0747-left-behind-by-the-break-said-and-mended.md) |
| [0738](0738-a-lost-identity-succeeded.md) | A lost identity succeeded by a new one | done; changed by [0740](0740-lost-identity-tidied.md), [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md), [0753](0753-recovery-made-simple.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0919](0919-the-reactions-in-one-place.md) |
| [0740](0740-lost-identity-tidied.md) | A lost identity, tidied: one Found again, no claim | done; changed by [0753](0753-recovery-made-simple.md) |
| [0743](0743-the-keys-in-a-signer-of-their-own.md) | The keys in a signer of their own | done; changed by [0767](0767-your-devices-each-a-view.md), [0802](0802-sealed-to-a-device-for-what-it-is.md), [0971](0971-the-keys-boundary-closed.md) |
| [0746](0746-where-the-policy-begins-the-records-say.md) | Where the policy begins, the records say | replaced by [0915](0915-the-genesis-carries-its-state.md) |
| [0747](0747-left-behind-by-the-break-said-and-mended.md) | What the break left behind, said plainly and mended where it can be | done; changed by [0750](0750-your-settings-started-late-in-place.md), [0813](0813-claimed-on-another-device-joined-by-its-link.md), [0915](0915-the-genesis-carries-its-state.md) |
| [0748](0748-pairing-words-found-when-typed.md) | Pairing words found when typed, and where your identity is said once | done; changed by [0836](0836-pairing-failures-say-what-was-seen.md), [0837](0837-pairing-words-sooner-and-seen-coming.md), [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) |
| [0749](0749-a-base-begun-again-chosen-by-its-key.md) | A base begun again chosen by its key, not a clock | done |
| [0750](0750-your-settings-started-late-in-place.md) | Your settings, waiting since the break, started in place | done |
| [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md) | A new identity made in the place of a lost one, and the ways back laid out by where you stand | done; changed by [0753](0753-recovery-made-simple.md), [1010](1010-an-identity-retired-without-a-new-rule.md), [1110](1110-your-settings-on-random-histories.md) |
| [0753](0753-recovery-made-simple.md) | Recovery made simple: one recovery, and ownership claimed by a fork | done; changed by [0759](0759-recovery-options-asked-in-a-dialog.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0876](0876-the-invite-and-move-pages-say-less.md), [0915](0915-the-genesis-carries-its-state.md), [1020](1020-the-log-begun-again-in-place.md), [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1065](1065-let-in-before-leaving.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md), [1070](1070-forks-made-beside-and-known-of.md), [1074](1074-a-workspaces-separate-copies-shown.md) |
| [0755](0755-sealed-to-devices-against-a-quantum-computer.md) | Sealed to devices against a quantum computer, so carriers can keep lockboxes | done; changed by [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md), [0779](0779-an-x-wing-key-named-as-each-device-is-added.md), [0781](0781-a-server-devices-own-keys.md), [0802](0802-sealed-to-a-device-for-what-it-is.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0817](0817-an-x-wing-key-made-taken-whole.md), [0871](0871-nothing-sealed-to-a-box-key.md) |
| [0757](0757-the-workspaces-own-history-sealed.md) | The workspace's own history sealed: servers that are no one's device read nothing but the policy | done; changed by [0846](0846-a-copy-holds-the-workspaces-history.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [1128](1128-a-server-joins-sealed-at-once-and-the-welcome-keeps-asking.md), [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md) |
| [0759](0759-recovery-options-asked-in-a-dialog.md) | Recovery options, asked in a dialog | done |
| [0760](0760-the-recovery-key-said-under-your-identity.md) | The recovery key said under Your identity | done |
| [0761](0761-a-recovery-key-of-fixed-length.md) | A recovery key of fixed length, and invite links written compactly | done; changed by [0806](0806-the-recovery-key-opens-and-finds.md), [1073](1073-an-old-recovery-key-read-for-good.md) |
| [0767](0767-your-devices-each-a-view.md) | Your devices each a view, and one Move your identity… | done; changed by [0772](0772-your-identity-says-where-it-is-kept.md), [0876](0876-the-invite-and-move-pages-say-less.md), [1095](1095-a-device-removed-where-it-can-be.md) |
| [0772](0772-your-identity-says-where-it-is-kept.md) | Your identity key, and where it is kept; settings' heads simpler | done |
| [0775](0775-who-can-change-it-of-those-who-read-it.md) | Who can change it, of those who read it | done |
| [0776](0776-only-you-to-read-and-no-default-row.md) | Only you, to read as to change; no Default row | done |
| [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md) | A reader's key carried once its X-Wing key is named, and a key long awaited said | done; changed by [0779](0779-an-x-wing-key-named-as-each-device-is-added.md), [0871](0871-nothing-sealed-to-a-box-key.md) |
| [0778](0778-every-workspace-sealed-without-asking.md) | Every workspace sealed without asking: new ones from their start, the others by their owner's device | done; changed by [0799](0799-a-device-held-back-under-load.md), [0830](0830-your-servers-carry-your-settings-sealed.md), [0914](0914-a-workspace-unsealed-by-its-owners-choice.md), [1041](1041-a-persons-key-and-three-acts.md) |
| [0779](0779-an-x-wing-key-named-as-each-device-is-added.md) | An X-Wing key named as each device is added | done; changed by [0781](0781-a-server-devices-own-keys.md) |
| [0781](0781-a-server-devices-own-keys.md) | A server device's own keys | done |
| [0793](0793-each-makers-share-of-records-of-who-people-are.md) | Each maker's share of records of who people are | done; changed by [0801](0801-the-identity-played-on-several-devices.md) |
| [0799](0799-a-device-held-back-under-load.md) | A device held back, under load: given nothing by any way, and let go of however the records came | done; changed by [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [0801](0801-the-identity-played-on-several-devices.md) | The identity played on several devices | done; changed by [0929](0929-the-policy-read-checked.md) |
| [0802](0802-sealed-to-a-device-for-what-it-is.md) | Sealed to a device for what it is, and to whom | done; changed by [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0971](0971-the-keys-boundary-closed.md) |
| [0805](0805-a-passkey-added-by-mail-waits.md) | A passkey added by mail waits before it opens anything | done; changed by [0969](0969-the-servers-limits-against-strangers.md) |
| [0806](0806-the-recovery-key-opens-and-finds.md) | The recovery key: it rotates, it opens, and it finds | done; changed by [0828](0828-one-recovery-pushed-or-pulled.md), [0830](0830-your-servers-carry-your-settings-sealed.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md), [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md) |
| [0813](0813-claimed-on-another-device-joined-by-its-link.md) | Claimed on another device, joined by its link | done; changed by [0902](0902-a-testers-fifth-round-third-quick-batch.md) |
| [0817](0817-an-x-wing-key-made-taken-whole.md) | An X-Wing key made, taken whole | done |
| [0828](0828-one-recovery-pushed-or-pulled.md) | One recovery, pushed or pulled | done; changed by [0830](0830-your-servers-carry-your-settings-sealed.md), [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md), [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md) |
| [0830](0830-your-servers-carry-your-settings-sealed.md) | Your servers carry your settings, sealed | done; changed by [0859](0859-a-rotated-key-packs-in-a-new-log.md), [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md), [0963](0963-a-server-removed-stops-keeping-your-settings.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [0836](0836-pairing-failures-say-what-was-seen.md) | Pairing that failed says what it saw of the network | done; changed by [0921](0921-a-network-sim.md) |
| [0837](0837-pairing-words-sooner-and-seen-coming.md) | Pairing words sooner, and seen coming | done; changed by [1035](1035-reconnect-answered-before-syncing-starts-again.md) |
| [0854](0854-the-welcome-in-two-parts.md) | The welcome in two parts: someone new, and someone who already uses Kuraa | done; changed by [0930](0930-fewer-words-everywhere.md), [1002](1002-a-testers-reports-of-21-december.md), [1014](1014-a-line-earns-its-place.md) |
| [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md) | An owner who lost everything, and what comes back | done; changed by [0919](0919-the-reactions-in-one-place.md), [0924](0924-every-health-line-said-plainly.md), [0979](0979-a-handover-the-identitys-own-act.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md) | A recovered copy waits for the spaces you read | done |
| [0869](0869-a-claim-leaves-once-it-is-held.md) | A claim leaves once its notice is held | done |
| [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md) | A server you sign in to is trusted as your device; what it changes is shown; X25519 sealing goes at 0.33 | done; changed by [0871](0871-nothing-sealed-to-a-box-key.md), [0924](0924-every-health-line-said-plainly.md), [0948](0948-sign-in-by-situation.md) |
| [0871](0871-nothing-sealed-to-a-box-key.md) | Nothing sealed to a box key, now: X-Wing alone, and devices signed in with an account name theirs | done |
| [0876](0876-the-invite-and-move-pages-say-less.md) | The invite dialog, the identity key's pages, Permissions and Health say less, and what helps when it is needed | done; changed by [0923](0923-health-said-plainly.md), [0924](0924-every-health-line-said-plainly.md), [0930](0930-fewer-words-everywhere.md), [0953](0953-a-testers-reports-of-20-december.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0883](0883-a-device-in-already-let-in-by-a-link.md) | A device in already, let in by a link | done; changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md), [1061](1061-out-without-a-word-said.md) |
| [0897](0897-commits-point-into-the-policys-log.md) | Commits point into the policy's log | withdrawn |
| [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md) | Policy named before a fresh start is not waited for | done; changed by [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md), [0975](0975-the-gate-and-commits-bound-to-their-workspace.md) |
| [0899](0899-what-the-policy-audit-of-18-december-found.md) | What the policy audit of 18 December found | done; changed by [0903](0903-the-policy-settled-by-checkpoints.md), [0915](0915-the-genesis-carries-its-state.md), [0916](0916-the-removal-carries-the-secret.md), [0918](0918-an-operation-names-its-person.md), [0919](0919-the-reactions-in-one-place.md) |
| [0903](0903-the-policy-settled-by-checkpoints.md) | The policy settled by checkpoints | done; changed by [0916](0916-the-removal-carries-the-secret.md), [0918](0918-an-operation-names-its-person.md), [0929](0929-the-policy-read-checked.md), [0931](0931-three-holes-in-the-policys-reading-mended.md), [0939](0939-a-keys-first-claim-stands.md), [0940](0940-a-checkpoint-is-its-signing-keys.md), [0942](0942-a-handover-is-final.md), [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [1013](1013-one-log-read-from-the-top.md) |
| [0912](0912-a-browser-on-a-server-made-from-your-devices.md) | A browser on a server, made from Your devices alone | done; changed by [0950](0950-who-uses-a-server-from-a-browser.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) |
| [0913](0913-an-account-made-from-the-sign-in-page.md) | An account made from the sign-in page | done; changed by [0948](0948-sign-in-by-situation.md) |
| [0914](0914-a-workspace-unsealed-by-its-owners-choice.md) | A workspace unsealed: founded so unless its owner chose sealed, unsealed by their word later | in progress; changed by [0938](0938-private-files-sealed-in-an-unsealed-workspace.md), [0953](0953-a-testers-reports-of-20-december.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [1014](1014-a-line-earns-its-place.md), [1071](1071-a-copy-made-with-its-whole-history.md), [1074](1074-a-workspaces-separate-copies-shown.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [0915](0915-the-genesis-carries-its-state.md) | The genesis carries its state | done; changed by [1020](1020-the-log-begun-again-in-place.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0916](0916-the-removal-carries-the-secret.md) | The removal carries the secret | done; changed by [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [1025](1025-settings-met-again-and-where-each-workspace-is.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1041](1041-a-persons-key-and-three-acts.md), [1056](1056-a-workspaces-secret-that-stays.md) |
| [0918](0918-an-operation-names-its-person.md) | An operation names its person | done; changed by [0929](0929-the-policy-read-checked.md), [0939](0939-a-keys-first-claim-stands.md), [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md), [1013](1013-one-log-read-from-the-top.md), [1067](1067-a-change-names-its-person-alone.md) |
| [0919](0919-the-reactions-in-one-place.md) | The reactions in one place | done |
| [0923](0923-health-said-plainly.md) | Health said plainly | done; changed by [0924](0924-every-health-line-said-plainly.md), [0937](0937-a-testers-seventh-round.md) |
| [0924](0924-every-health-line-said-plainly.md) | Every Health line said plainly, with what to do | done |
| [0929](0929-the-policy-read-checked.md) | The policy's reading checked | done; changed by [0931](0931-three-holes-in-the-policys-reading-mended.md), [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0931](0931-three-holes-in-the-policys-reading-mended.md) | Three holes in the policy's reading mended | done |
| [0932](0932-a-space-made-only-with-a-nonce.md) | A space made only with a nonce | done |
| [0937](0937-a-testers-seventh-round.md) | A tester's seventh round: a server's name, and changes that had no effect | done; changed by [0953](0953-a-testers-reports-of-20-december.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0938](0938-private-files-sealed-in-an-unsealed-workspace.md) | Private files sealed in an unsealed workspace: sealing a space's, not the workspace's | in progress; changed by [0960](0960-links-to-private-files.md), [1041](1041-a-persons-key-and-three-acts.md) |
| [0939](0939-a-keys-first-claim-stands.md) | A key's first claim stands | done |
| [0940](0940-a-checkpoint-is-its-signing-keys.md) | A checkpoint is its signing key's | done |
| [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md) | Junk kept out of the heads and of the members' share | done; changed by [1020](1020-the-log-begun-again-in-place.md) |
| [0942](0942-a-handover-is-final.md) | A handover is final | done; changed by [0945](0945-a-handover-placed-with-its-keys-revocation.md), [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [0979](0979-a-handover-the-identitys-own-act.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1013](1013-one-log-read-from-the-top.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md) |
| [0945](0945-a-handover-placed-with-its-keys-revocation.md) | A handover placed with its key's revocation, and a lost one said | done; changed by [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [1013](1013-one-log-read-from-the-top.md) |
| [0948](0948-sign-in-by-situation.md) | Signing in by the situation you're in, and no word passkey | done |
| [0949](0949-a-recovery-key-not-saved-waits-for-you.md) | A recovery key not saved waits for you, in the window | done; changed by [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md) | Left behind, and the statement named, as judging reads them | done |
| [0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md) | Cutoffs for spaces the remover cannot read | done |
| [0960](0960-links-to-private-files.md) | Links to private files: kept, shown as not available, and the base's commits naming none | done; changed by [1109](1109-ten-more-open-questions-answered.md) |
| [0963](0963-a-server-removed-stops-keeping-your-settings.md) | A server removed stops keeping your settings | done |
| [0969](0969-the-servers-limits-against-strangers.md) | The server's limits against strangers: a guess never checked uncounted, a waiting passkey nowhere, reports on the disk | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0971](0971-the-keys-boundary-closed.md) | The keys' boundary closed: the app's key store, the signer's own keys, the settings key made anew | done; changed by [1079](1079-a-phone-open-for-seconds-still-syncs.md) |
| [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md) | A handover final whoever reads, and junk kept from the policy's records | done; changed by [0979](0979-a-handover-the-identitys-own-act.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1013](1013-one-log-read-from-the-top.md), [1029](1029-a-workspaces-new-secret-from-your-list.md) |
| [0979](0979-a-handover-the-identitys-own-act.md) | A handover the identity's own act | done; changed by [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md) |
| [1003](1003-an-identity-retired-into-another.md) | An identity retired into another | replaced by [1010](1010-an-identity-retired-without-a-new-rule.md) |
| [1004](1004-a-device-listed-once-and-told-it-was-removed.md) | A device listed once, and told it was removed | done |
| [1005](1005-unsent-work-put-back-by-a-device-signed-in-again.md) | Unsent work put back by a device signed in again | done; changed by [1084](1084-changes-not-kept-said-wherever-you-are.md) |
| [1010](1010-an-identity-retired-without-a-new-rule.md) | An identity retired without a new rule | withdrawn |
| [1011](1011-three-weaknesses-in-the-policys-reading.md) | Three weaknesses in the policy's reading | done |
| [1012](1012-the-policy-reviewed-settled-work-judged-once.md) | The policy reviewed: mends, and settled work judged once | proposed; changed by [1013](1013-one-log-read-from-the-top.md) |
| [1013](1013-one-log-read-from-the-top.md) | One log, read from the top | in progress; changed by [1020](1020-the-log-begun-again-in-place.md), [1021](1021-the-writer-is-the-device-its-owner-says.md), [1026](1026-the-reports-of-25-december.md), [1039](1039-the-policy-of-protocol-34-reviewed.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1053](1053-the-primary-device-passed-on-by-itself.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md), [1144](1144-back-before-their-leaving-was-heard.md) |
| [1020](1020-the-log-begun-again-in-place.md) | The log begun again in place: tidied by the owner's device, and no one's share of it counted | in progress; changed by [1021](1021-the-writer-is-the-device-its-owner-says.md), [1039](1039-the-policy-of-protocol-34-reviewed.md), [1042](1042-readers-a-beginning-named-given-nothing-unagreed.md), [1047](1047-a-removal-undone-by-a-beginning-said.md), [1048](1048-a-beginning-beside-by-a-writer-put-out.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md), [1051](1051-one-kind-of-beginning.md), [1058](1058-what-only-fraud-asked-for-taken-out.md), [1059](1059-nothing-lost-at-a-beginning.md), [1102](1102-the-beginning-the-owner-stands-by.md) |
| [1021](1021-the-writer-is-the-device-its-owner-says.md) | The writer is the device its owner says | in progress; changed by [1026](1026-the-reports-of-25-december.md), [1044](1044-a-primary-device-left-behind-by-a-sign-in.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md), [1053](1053-the-primary-device-passed-on-by-itself.md) |
| [1025](1025-settings-met-again-and-where-each-workspace-is.md) | Your settings met again by a device signed in again, and where each workspace is | done; changed by [1029](1029-a-workspaces-new-secret-from-your-list.md), [1035](1035-reconnect-answered-before-syncing-starts-again.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1080](1080-the-workspace-list-held-to-its-card.md), [1085](1085-once-each-and-said-plainly.md) |
| [1029](1029-a-workspaces-new-secret-from-your-list.md) | A workspace's new secret taken from your list, by a device signed in again | done; changed by [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1041](1041-a-persons-key-and-three-acts.md) |
| [1030](1030-a-claim-of-yours-stays-in-your-list.md) | A workspace you claimed stays in your list as you claimed it | done; changed by [1041](1041-a-persons-key-and-three-acts.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md) |
| [1039](1039-the-policy-of-protocol-34-reviewed.md) | The policy of protocol 34 reviewed: three faults shown, and what the gate loses | in progress; changed by [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [1041](1041-a-persons-key-and-three-acts.md) | A person's key, and three acts: a device joins a person, a person or a server joins a workspace | decided; changed by [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1056](1056-a-workspaces-secret-that-stays.md), [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [1042](1042-readers-a-beginning-named-given-nothing-unagreed.md) | Readers a beginning of the log named are given nothing of a sealed space until agreed to here | done; changed by [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md) |
| [1044](1044-a-primary-device-left-behind-by-a-sign-in.md) | A primary device left behind by its own device signing in again is said, and ended in one step | done |
| [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md) | Mends to joining and leaving, each from a test that failed first | done; changed by [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md) |
| [1047](1047-a-removal-undone-by-a-beginning-said.md) | Someone taken out who is in again as the log begins again is said | done |
| [1048](1048-a-beginning-beside-by-a-writer-put-out.md) | Devices left under a beginning by a writer since signed out are brought back | done; changed by [1057](1057-the-reviews-of-27-december.md), [1102](1102-the-beginning-the-owner-stands-by.md) |
| [1050](1050-a-change-of-owner-is-a-new-beginning.md) | A change of owner is a new beginning of the log | done; changed by [1051](1051-one-kind-of-beginning.md), [1057](1057-the-reviews-of-27-december.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md), [1102](1102-the-beginning-the-owner-stands-by.md) |
| [1051](1051-one-kind-of-beginning.md) | One kind of beginning | done; changed by [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1059](1059-nothing-lost-at-a-beginning.md) |
| [1052](1052-a-persons-devices-are-the-persons-to-say.md) | A person's devices are the person's to say | done; changed by [1057](1057-the-reviews-of-27-december.md), [1067](1067-a-change-names-its-person-alone.md) |
| [1053](1053-the-primary-device-passed-on-by-itself.md) | The primary device passed on by itself | done; changed by [1057](1057-the-reviews-of-27-december.md) |
| [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) | The word that lets someone in, carried in their join | done; changed by [1057](1057-the-reviews-of-27-december.md) |
| [1055](1055-what-an-admin-had-taken-stands-when-they-restrict.md) | What an admin had taken stands when they restrict | done |
| [1056](1056-a-workspaces-secret-that-stays.md) | A workspace's secret that stays | done |
| [1057](1057-the-reviews-of-27-december.md) | The reviews of 27 December | done; changed by [1061](1061-out-without-a-word-said.md), [1064](1064-one-answer-each.md), [1104](1104-small-open-items-the-host.md) |
| [1058](1058-what-only-fraud-asked-for-taken-out.md) | What only fraud asked for, taken out | done |
| [1059](1059-nothing-lost-at-a-beginning.md) | Nothing lost at a beginning | done; changed by [1065](1065-let-in-before-leaving.md) |
| [1060](1060-a-members-first-copy-behind-the-link-taken.md) | A member's first copy, behind the link, taken | done |
| [1061](1061-out-without-a-word-said.md) | Out, or back in, without a word: said | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [1062](1062-authority-one-way.md) | Authority one way: an owner for each beginning, a writer its owner's identity names, a person's devices in their own log | done |
| [1063](1063-the-writers-rules-on-random-histories.md) | The writer's rules on random histories, and "Authority one way" tried on a model | done |
| [1064](1064-one-answer-each.md) | One answer each: a key of yours that is out, a link's state, a join under way | done; changed by [1065](1065-let-in-before-leaving.md) |
| [1065](1065-let-in-before-leaving.md) | Let in before leaving, and nothing lost on the way | done; changed by [1069](1069-a-fork-is-a-workspace-of-its-own.md) |
| [1067](1067-a-change-names-its-person-alone.md) | A change names its person alone | done |
| [1069](1069-a-fork-is-a-workspace-of-its-own.md) | A fork is a workspace of its own, which says where it came from | done; changed by [1070](1070-forks-made-beside-and-known-of.md), [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [1070](1070-forks-made-beside-and-known-of.md) | A fork made beside the workspace, and forks known of each other | done; changed by [1071](1071-a-copy-made-with-its-whole-history.md), [1074](1074-a-workspaces-separate-copies-shown.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [1071](1071-a-copy-made-with-its-whole-history.md) | A copy made with its whole history | done; changed by [1074](1074-a-workspaces-separate-copies-shown.md) |
| [1072](1072-one-place-for-each-answer.md) | One place for each answer in the policy and identity code | done; changed by [1073](1073-an-old-recovery-key-read-for-good.md) |
| [1073](1073-an-old-recovery-key-read-for-good.md) | An old recovery key is read for good | done |
| [1074](1074-a-workspaces-separate-copies-shown.md) | A workspace's separate copies shown | done; changed by [1075](1075-a-claim-joined-beside-the-copy-here.md) |
| [1075](1075-a-claim-joined-beside-the-copy-here.md) | A claim joined beside the copy here, and who is in each | done; changed by [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md) | A fork backed up in a place of its own | replaced by [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [1077](1077-a-backup-of-its-own-for-each-copy.md) | A backup of its own for each copy | done |
| [1084](1084-changes-not-kept-said-wherever-you-are.md) | Changes of yours not kept, said wherever you are | done; changed by [1098](1098-only-lost-text-said-as-not-kept.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [1095](1095-a-device-removed-where-it-can-be.md) | A device removed only where it can be | done |
| [1098](1098-only-lost-text-said-as-not-kept.md) | Only a change whose text is lost is said to be not kept | done |
| [1102](1102-the-beginning-the-owner-stands-by.md) | Of several beginnings, the one the owner stands by | done |
| [1133](1133-rejoin-beside-claiming-ownership.md) | Rejoin… is offered beside claiming ownership | done |
| [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md) | Back by a new link at once, and an encrypted workspace opened by its link's key without a restart | done |
| [1144](1144-back-before-their-leaving-was-heard.md) | Someone back before their leaving was heard stays | done |
| [1145](1145-told-of-a-removal-while-away.md) | Told of a removal while away | done |
| [1148](1148-kept-out-while-they-were-out.md) | Kept out while they were out | done |
| [1163](1163-what-no-commit-has-yet-goes-where-its-folder-says.md) | What no commit has yet goes where its folder says, whoever saves it | done |

## Hosts, hubs and servers

A server is `kuraa-host server`, the same program as a host, and it updates itself. It is an always-on member of the
workspaces an owner or admin gives it. It reads everything in them and signs as no one. Paired once by words, it has
an owner and admins, who see its settings from the app. Its owner changes them, and the command line wins. With
`--web-domain` it serves browsers, but only to people who made it one of their devices, or who keep their identity
there as an account (an email address and a passkey, never a password). Such a server keeps its people's workspaces,
gives them workspaces and sets their components. What is true now: [Servers](../wiki/Servers.md),
[Running a host](../wiki/Running-a-host.md) and [Many workspaces: a hub](../wiki/Workspaces-and-hubs.md). Start with
[0099](0099-servers.md), [0456](0456-pairing-makes-a-servers-people.md),
[0638](0638-a-servers-settings-from-the-app.md), [0643](0643-passkeys-not-passwords.md),
[0697](0697-a-server-keeps-its-accounts-workspaces.md) and [0702](0702-one-holder-and-devices.md).

| # | Decision | Where it stands |
|---|---|---|
| [0029](0029-hub.md) | A hub holds many workspaces, added from the app | done |
| [0030](0030-one-kind-of-server.md) | One kind of server: every server is a hub | done |
| [0046](0046-desktop-preferences.md) | The desktop app's Preferences set what a host's flags set; what stays a flag, and why | done; changed by [0047](0047-browser-equals-desktop.md), [0048](0048-shared-workspaces-always-sync.md) |
| [0052](0052-the-server-updates-itself.md) | The server, released on its own, updates itself | done; changed by [0477](0477-a-server-restarts-to-an-update-at-once.md), [0492](0492-smaller-downloads.md), [0762](0762-the-command-is-kuraa.md), [0951](0951-a-newer-server-said-and-taken-from-the-app.md) |
| [0079](0079-host-not-server.md) | Host, not server | done; changed by [0762](0762-the-command-is-kuraa.md) |
| [0099](0099-servers.md) | Servers: always-on devices with no person | in progress; changed by [0110](0110-the-owner-reads-everything.md), [0507](0507-add-a-server-one-dialog.md), [0518](0518-a-join-copied-from-another.md), [0757](0757-the-workspaces-own-history-sealed.md), [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md), [0832](0832-no-step-taken-on-a-guess.md), [0838](0838-the-program-an-app-the-server-a-package.md), [0883](0883-a-device-in-already-let-in-by-a-link.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0933](0933-a-server-taken-out-joins-again-as-a-new-device.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md) |
| [0103](0103-workspaces-out-of-cloud-folders.md) | Workspaces out of cloud storage folders, and a hub that answers at once | done; changed by [0509](0509-the-hubs-workspaces-in-its-own-process.md), [0531](0531-a-tab-asks-while-a-workspace-opens.md), [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md), [0741](0741-the-workspace-shown-opened-first.md) |
| [0112](0112-server-hardening.md) | Servers, hardened: what a review found, and how each is fixed | done; changed by [0264](0264-a-protocol-change-that-still-syncs.md), [0284](0284-a-server-takes-every-release.md), [0459](0459-a-server-never-said-to-hold-what-it-lacks.md), [0711](0711-only-those-who-may-invite-let-people-in.md), [0757](0757-the-workspaces-own-history-sealed.md), [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md), [0849](0849-a-sealed-server-says-it-holds-your-work.md), [0850](0850-joining-through-the-workspaces-server.md), [0896](0896-behind-since-the-oldest-work-it-lacks.md), [0919](0919-the-reactions-in-one-place.md), [1032](1032-a-device-turned-away-waits-and-says-so.md) |
| [0121](0121-server-review.md) | Servers, reviewed again: links bound to their holders, rules the owner moves to, and running one | done; changed by [0284](0284-a-server-takes-every-release.md), [0459](0459-a-server-never-said-to-hold-what-it-lacks.md), [0654](0654-a-link-shown-from-the-device-that-holds-it.md), [0659](0659-links-after-a-removal.md), [0665](0665-the-keys-small-fixes.md), [0711](0711-only-those-who-may-invite-let-people-in.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0819](0819-a-start-held-whole-by-its-genesis.md), [0919](0919-the-reactions-in-one-place.md), [0932](0932-a-space-made-only-with-a-nonce.md), [0963](0963-a-server-removed-stops-keeping-your-settings.md) |
| [0153](0153-a-hold-counts-workspaces-that-open.md) | A hold counts the workspaces that open | replaced by [0284](0284-a-server-takes-every-release.md) |
| [0170](0170-signing-in-to-a-server-from-a-browser.md) | Signing in to a server from a browser | in progress; changed by [0226](0226-what-the-audit-found-next.md), [0382](0382-a-seat-keeps-its-persons-backup.md), [0611](0611-server-held-identities.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0781](0781-a-server-devices-own-keys.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0948](0948-sign-in-by-situation.md), [0977](0977-this-computer-not-dialled-at-another-devices-word.md) |
| [0173](0173-each-person-their-own-storage-in-a-browser.md) | Each person their own storage in a browser, and shared computers | done |
| [0282](0282-a-server-follows-its-devices-to-a-newer-protocol.md) | A server follows its devices to a newer protocol, synced or not | replaced by [0284](0284-a-server-takes-every-release.md) |
| [0284](0284-a-server-takes-every-release.md) | A server that updates itself takes every release | done; changed by [0477](0477-a-server-restarts-to-an-update-at-once.md) |
| [0382](0382-a-seat-keeps-its-persons-backup.md) | A seat keeps its person's backup | done; changed by [0385](0385-a-seat-keeps-its-persons-devices.md), [0422](0422-the-personal-backup-a-persons-feature.md), [0950](0950-who-uses-a-server-from-a-browser.md), [0973](0973-the-rest-of-the-audit-closed.md) |
| [0384](0384-a-seat-keeps-your-settings.md) | A seat keeps your settings | done; changed by [0673](0673-every-setting-said-by-you.md), [1089](1089-only-what-is-checked-is-deleted.md) |
| [0385](0385-a-seat-keeps-its-persons-devices.md) | A seat keeps its person's devices | done; changed by [0427](0427-run-kits-kinds-become-brokers-points.md), [0950](0950-who-uses-a-server-from-a-browser.md) |
| [0442](0442-your-servers-take-your-new-workspaces.md) | Your servers: paired once, they take your new workspaces with nothing typed on them | done; changed by [0454](0454-one-place-holds-your-identity.md), [0456](0456-pairing-makes-a-servers-people.md), [0507](0507-add-a-server-one-dialog.md), [0645](0645-a-servers-name-follows-the-server.md), [0647](0647-your-servers-as-people-are-listed.md), [0661](0661-what-a-seat-writes-said-by-your-computers.md), [0718](0718-a-server-added-to-several-workspaces.md) |
| [0451](0451-a-servers-owner-and-admins.md) | A server's owner and admins: identities that configure it from the app | done; changed by [0456](0456-pairing-makes-a-servers-people.md), [0528](0528-server-people-shown-at-once.md), [0697](0697-a-server-keeps-its-accounts-workspaces.md) |
| [0456](0456-pairing-makes-a-servers-people.md) | Pairing with a server makes you one of its people: its owner where it has none, else an admin | done; changed by [0697](0697-a-server-keeps-its-accounts-workspaces.md) |
| [0459](0459-a-server-never-said-to-hold-what-it-lacks.md) | A server never said to hold what it lacks | done; changed by [0849](0849-a-sealed-server-says-it-holds-your-work.md) |
| [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md) | A browser on a server asks your computers for your workspaces | done; changed by [0534](0534-adding-a-workspace-says-how-it-goes.md), [0702](0702-one-holder-and-devices.md), [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0477](0477-a-server-restarts-to-an-update-at-once.md) | A server restarts to an update at once | done |
| [0491](0491-server-pair-reached-and-said.md) | Pairing with a server: its listener announced afresh, and *paired* said once the role is given | done |
| [0506](0506-a-command-line-that-says-and-helps.md) | A command line that says what it does, and helps | done |
| [0507](0507-add-a-server-one-dialog.md) | Add a server…: one dialog, your servers and a link | done |
| [0509](0509-the-hubs-workspaces-in-its-own-process.md) | The hub's workspaces answered in its own process | done |
| [0520](0520-your-servers-said-reached.md) | Your servers said reached, or not | done; changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md) |
| [0528](0528-server-people-shown-at-once.md) | A server's people shown at once | done |
| [0533](0533-a-server-and-its-browsers-one-row.md) | A server and its browsers, one row among your devices | replaced by [0702](0702-one-holder-and-devices.md) |
| [0536](0536-a-quiet-console.md) | A quiet console: a gone workspace let go, nothing found said as nothing | done |
| [0539](0539-a-browser-on-a-server-says-what-is-sealed.md) | A browser on a server says what is sealed, and that it is not here | done |
| [0583](0583-a-browser-opens-your-workspaces-itself.md) | A browser on a server opens your workspaces itself | replaced by [0702](0702-one-holder-and-devices.md) |
| [0587](0587-a-credential-copied-to-a-seat-from-your-computers.md) | A credential copied to a seat from your computers | replaced by [0702](0702-one-holder-and-devices.md) |
| [0633](0633-the-servers-own-code-out-of-the-hub.md) | The server's own code out of the hub, and the command line out of the host | done; changed by [0838](0838-the-program-an-app-the-server-a-package.md) |
| [0638](0638-a-servers-settings-from-the-app.md) | A server's settings from the app: shown to its owner and admins, changed by its owner, the command line winning | done; changed by [0722](0722-settings-in-parts-under-headings.md), [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0947](0947-a-servers-settings-saved-as-changed.md), [0951](0951-a-newer-server-said-and-taken-from-the-app.md) |
| [0642](0642-people-added-by-a-servers-owner.md) | People added by a server's owner, and mail whose links open Kuraa filled in | done; changed by [0643](0643-passkeys-not-passwords.md), [0952](0952-accounts-by-who-and-new-accounts.md) |
| [0645](0645-a-servers-name-follows-the-server.md) | A paired server's name follows the server | done; changed by [0856](0856-a-servers-device-named-as-the-server.md) |
| [0647](0647-your-servers-as-people-are-listed.md) | Your servers listed as a workspace's people are, each opening a view of its own | done; changed by [0722](0722-settings-in-parts-under-headings.md) |
| [0649](0649-a-seat-keeps-your-workspaces-listed.md) | A seat keeps your workspaces listed | done; changed by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) |
| [0661](0661-what-a-seat-writes-said-by-your-computers.md) | What a seat writes, said by your computers | done; changed by [0673](0673-every-setting-said-by-you.md) |
| [0697](0697-a-server-keeps-its-accounts-workspaces.md) | A server keeps the workspaces of the people whose identities it keeps | done; changed by [0920](0920-a-testers-sixth-round.md), [0952](0952-accounts-by-who-and-new-accounts.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0698](0698-workspaces-a-server-gives.md) | Workspaces a server gives the people whose identities it keeps | done |
| [0699](0699-what-a-server-sets-for-its-people.md) | What a server sets for the people whose identities it keeps | done; changed by [0947](0947-a-servers-settings-saved-as-changed.md), [0950](0950-who-uses-a-server-from-a-browser.md), [0952](0952-accounts-by-who-and-new-accounts.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0710](0710-work-on-your-server-runs-to-its-end.md) | Work on your server runs to its end | done |
| [0718](0718-a-server-added-to-several-workspaces.md) | A server added to several workspaces at once | done; changed by [1002](1002-a-testers-reports-of-21-december.md) |
| [0726](0726-workspaces-opened-in-turn.md) | Workspaces opened in turn, the one asked for first | withdrawn |
| [0742](0742-disk-use-in-settings-host.md) | Disk use in Settings › Host | done; changed by [0895](0895-a-testers-fifth-round-later-reports.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md), [1066](1066-the-state-folder-sorted.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0762](0762-the-command-is-kuraa.md) | The command is kuraa | done |
| [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md) | A server holds a workspace once, and says why one is not in | done; changed by [0832](0832-no-step-taken-on-a-guess.md), [1089](1089-only-what-is-checked-is-deleted.md) |
| [0795](0795-each-server-device-in-a-process-of-its-own.md) | Each server device in a process of its own | done |
| [0833](0833-a-workspace-opens-after-the-lists-turn.md) | A workspace opens after the list's turn | done |
| [0838](0838-the-program-an-app-the-server-a-package.md) | The program an app, the server a package | done |
| [0856](0856-a-servers-device-named-as-the-server.md) | A server's device in a workspace is named as the server is | done; changed by [0895](0895-a-testers-fifth-round-later-reports.md), [0937](0937-a-testers-seventh-round.md) |
| [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md) | The web app loads sooner, and says it is loading | done; changed by [0961](0961-a-copy-that-cannot-fill-says-why.md), [0981](0981-a-start-timed-and-the-iphones-host-started-first.md), [0985](0985-a-lost-device-looked-for-in-a-moment.md) |
| [0933](0933-a-server-taken-out-joins-again-as-a-new-device.md) | A server taken out joins again as a new device | done; changed by [1065](1065-let-in-before-leaving.md), [1104](1104-small-open-items-the-host.md) |
| [0947](0947-a-servers-settings-saved-as-changed.md) | A server's settings saved as they are changed | done; changed by [0950](0950-who-uses-a-server-from-a-browser.md), [0951](0951-a-newer-server-said-and-taken-from-the-app.md) |
| [0950](0950-who-uses-a-server-from-a-browser.md) | Who uses a server from a browser, and its components set for them all | done; changed by [0952](0952-accounts-by-who-and-new-accounts.md), [1072](1072-one-place-for-each-answer.md) |
| [0951](0951-a-newer-server-said-and-taken-from-the-app.md) | A newer server said, and taken, from the app | done; changed by [1106](1106-small-open-items-the-easy-ones.md) |
| [0952](0952-accounts-by-who-and-new-accounts.md) | Accounts said by who can make one, what each starts with apart, and a new computer always by email | done; changed by [1072](1072-one-place-for-each-answer.md) |
| [0973](0973-the-rest-of-the-audit-closed.md) | The rest of the audit closed: kept edits in their space, release workflows held to this repository, lesser gaps | done; changed by [0978](0978-whose-device-on-a-shelf.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [1104](1104-small-open-items-the-host.md) | Small open items of the host | done |

## Components and the core

Everything past the core is a component. Each is sealed and reaches the app only through versioned points named in its
manifest: contribution points it gives to, and service points it calls. There is one kit for each part of Kuraa. A
point's old majors are still served through translations, and `pnpm compat` refuses a release that breaks one. A
feature's scope (person, workspace or device) follows from who would notice it. Most features are a person's: their
switch is their default, with exceptions for a workspace or a device. Settings › Components lists features in tabs by
level, grouped by category. Shapes say what a kind of document must hold, and templates begin drafts of them. What is
true now: [Making components](../wiki/Making-components.md). Start with
[0418](0418-the-core-the-shell-and-surfaces.md), [0426](0426-every-component-sealed.md),
[0468](0468-points-of-two-kinds-contributed-to-and-called.md),
[0434](0434-feature-kit-split-by-part-old-majors-served.md), [0592](0592-components-say-where-they-are-relevant.md)
and [0586](0586-shapes.md).

| # | Decision | Where it stands |
|---|---|---|
| [0006](0006-client-shells.md) | How the shells load the client | done |
| [0009](0009-shell-boundary.md) | The shell boundary, and `pnpm dev` | done |
| [0016](0016-vue-client.md) | The client's components are Vue | done |
| [0017](0017-components-panel.md) | The Components panel | replaced by [0064](0064-four-kinds-of-settings.md) |
| [0020](0020-components.md) | Components | done |
| [0083](0083-host-components-by-kind.md) | Settings › Host: its components by kind, its own settings apart | done; changed by [0084](0084-components-under-host.md), [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) |
| [0084](0084-components-under-host.md) | Components, a section of their own, under Host | done; changed by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) |
| [0087](0087-navigation-is-made-of-components.md) | Navigation is made of components (proposed) | done; changed by [0176](0176-the-sidebars-strip-of-views.md), [0417](0417-feature-5-shell-and-surfaces.md), [0424](0424-the-sidebar-a-component-its-point-the-shells.md), [0516](0516-add-a-workspace-an-action.md) |
| [0089](0089-preview-search-and-outline-are-components.md) | Preview, Search and the Outline are components | done; changed by [0156](0156-the-sidebars-header.md) |
| [0091](0091-the-feature-runtime-commands-and-places.md) | The features' runtime, commands, places and services | done |
| [0095](0095-components-in-one-table.md) | Components in one table: Host, Workspace, You | replaced by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) |
| [0104](0104-components-a-tab-for-each-kind.md) | Components: a tab for each kind | replaced by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) |
| [0105](0105-components-columns-by-role.md) | Components: the columns a kind is switched at, as you switch it | replaced by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) |
| [0146](0146-components-own-extension-points.md) | Components' own extension points | in progress; changed by [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0906](0906-callout-kinds-components-add.md) |
| [0162](0162-the-hosts-checks-and-small-parts-from-libraries.md) | The host's checks, and small parts, from libraries | done |
| [0196](0196-components-from-elsewhere.md) | Components from elsewhere | in progress; changed by [0326](0326-run-4-a-version-for-each-kind.md), [0331](0331-format-3-the-drawing-checker-the-cores.md), [0334](0334-the-pdf-viewer-the-pdf-formats.md), [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0492](0492-smaller-downloads.md), [0925](0925-your-components-from-a-git-repository-or-a-zip.md), [0926](0926-the-kits-from-kuraas-source.md), [0944](0944-components-released-on-their-own.md), [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0204](0204-a-change-feed-for-every-page.md) | A change feed for every page | done; changed by [0943](0943-the-page-reconnects-as-it-comes-back.md) |
| [0211](0211-templates.md) | Templates | in progress; changed by [1109](1109-ten-more-open-questions-answered.md), [1111](1111-ten-more-open-questions-answered-again.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0218](0218-search-properties-from-other-components.md) | Search's properties from other components | done; changed by [0990](0990-search-by-links-and-citations.md) |
| [0223](0223-the-shell-is-what-it-is-made-from.md) | The shell is what it is made from | done; changed by [0226](0226-what-the-audit-found-next.md), [0852](0852-a-releases-files-named-one-way.md), [1049](1049-the-signer-is-the-shells.md) |
| [0242](0242-what-leaves-the-core-for-components.md) | What leaves the core for components | done |
| [0245](0245-new-majors-of-the-contracts.md) | New majors of the contracts: run 2.0, feature 3.0, format 2.0 | done |
| [0269](0269-languages-as-components.md) | Languages as components | in progress |
| [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md) | What the contracts gain so that features leave the core | done; changed by [0427](0427-run-kits-kinds-become-brokers-points.md), [0428](0428-format-4-a-formats-meaning-the-editors-look.md), [1086](1086-connections-a-line-each.md) |
| [0305](0305-a-components-word-to-every-page.md) | A component's word to every page | done |
| [0311](0311-small-moves-out-of-the-core.md) | Small moves out of the core | done |
| [0319](0319-device-data.md) | Device data: each device's own, shared, for any component | done; changed by [0934](0934-device-data-signed-again-after-a-key-change.md), [0978](0978-whose-device-on-a-shelf.md) |
| [0325](0325-what-the-core-still-read-as-markdown-or-git.md) | What the core still read as Markdown, or as git's words | done |
| [0333](0333-manifests-for-kuraas-own-components.md) | Manifests for Kuraa's own components | done; changed by [0973](0973-the-rest-of-the-audit-closed.md) |
| [0338](0338-one-way-to-write-a-file-whole.md) | One way to write a file whole | done; changed by [0818](0818-files-written-whole-everywhere.md) |
| [0344](0344-published-json-schemas.md) | What a component's author writes, checked by zod and published as JSON Schema | done |
| [0403](0403-one-manifest-versioned-points.md) | A component said by its manifest alone; everything it meets a point with a version | done; changed by [0427](0427-run-kits-kinds-become-brokers-points.md), [0434](0434-feature-kit-split-by-part-old-majors-served.md) |
| [0417](0417-feature-5-shell-and-surfaces.md) | Feature 5.0: the feature contract on the shell and its surfaces | done; changed by [0424](0424-the-sidebar-a-component-its-point-the-shells.md), [0427](0427-run-kits-kinds-become-brokers-points.md), [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0548](0548-a-device-lists-what-it-can-run.md), [0592](0592-components-say-where-they-are-relevant.md), [0835](0835-a-title-typed-told-of-its-file-alone.md), [0873](0873-a-site-linked-whole.md), [0907](0907-part-of-a-document-replaced-and-replies-streamed.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md), [1007](1007-a-components-settings-on-its-page.md), [1014](1014-a-line-earns-its-place.md) |
| [0418](0418-the-core-the-shell-and-surfaces.md) | How Kuraa is built: the core's fundamentals, its hooks, the shell and its surfaces | done |
| [0423](0423-the-editor-a-component-its-contract-apart.md) | The editor a component of its own, its contract apart | done; changed by [0627](0627-the-session-engine-neutral.md), [0907](0907-part-of-a-document-replaced-and-replies-streamed.md) |
| [0424](0424-the-sidebar-a-component-its-point-the-shells.md) | The sidebar a component like any other, its point the shell's | done; changed by [0835](0835-a-title-typed-told-of-its-file-alone.md) |
| [0426](0426-every-component-sealed.md) | Every component sealed, reaching the app only through hooks | done; changed by [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0523](0523-katex-scoped-as-the-page-is-built.md) |
| [0427](0427-run-kits-kinds-become-brokers-points.md) | Run-kit's kinds become their brokers' points | done; changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md), [0585](0585-components-listed-by-what-they-are.md), [0811](0811-cloud-voices-on-an-iphone.md), [0841](0841-kuraas-own-components-made-from-their-manifests.md), [0874](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md) |
| [0434](0434-feature-kit-split-by-part-old-majors-served.md) | feature-kit split by part; a point's majors side by side, and old majors served | done; changed by [0808](0808-every-published-contract-held-to-the-last-release.md) |
| [0468](0468-points-of-two-kinds-contributed-to-and-called.md) | Points of two kinds: contribution points and service points | done |
| [0474](0474-what-the-core-still-held-of-components.md) | What the core still held of components, after 0426 | done |
| [0486](0486-component-choices-default-or-this-device.md) | Your component choices: Default or This device, beside each kind in Components | done; changed by [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) |
| [0524](0524-components-read-the-host-through-the-pages-cache.md) | Components read the host through the page's cache | done; changed by [0985](0985-a-lost-device-looked-for-in-a-moment.md) |
| [0585](0585-components-listed-by-what-they-are.md) | Components listed by what they are, not by who decides | done; changed by [0592](0592-components-say-where-they-are-relevant.md), [0874](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md), [1007](1007-a-components-settings-on-its-page.md), [1009](1009-components-settings-by-topic.md) |
| [0586](0586-shapes.md) | Shapes: what a kind of document must hold, said over what its parts mean | done; changed by [0594](0594-a-documents-kind-under-its-title.md) |
| [0591](0591-templates-and-shapes-joined.md) | Templates and shapes joined: a draft begun from its shape, a shape chosen as a template is, templates set aside | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) |
| [0592](0592-components-say-where-they-are-relevant.md) | Components say where they are relevant, and to whom | done; changed by [0614](0614-components-in-tabs-by-level.md), [0657](0657-a-persons-feature-set-otherwise-on-its-page.md), [1097](1097-a-service-asked-for-as-components-change.md) |
| [0594](0594-a-documents-kind-under-its-title.md) | A document's kind under its title, changed there; no count of what to put right | done; changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) |
| [0610](0610-components-list-in-cards-and-groups.md) | Settings › Components in cards, every part grouped | done; changed by [0614](0614-components-in-tabs-by-level.md), [1007](1007-a-components-settings-on-its-page.md) |
| [0614](0614-components-in-tabs-by-level.md) | Settings › Components in tabs by level, each group a card | done; changed by [1007](1007-a-components-settings-on-its-page.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0619](0619-the-apps-own-files-said-once.md) | The app's own files said once | done |
| [0625](0625-downloads-a-service-of-their-own.md) | Downloads, a service of their own | done |
| [0627](0627-the-session-engine-neutral.md) | The session engine-neutral: ProseMirror's binding its own, runs the run broker's words | done |
| [0628](0628-notifications-no-longer-named-by-the-core.md) | Notifications no longer named by the core | done; changed by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) |
| [0629](0629-the-persons-workspaces-a-service.md) | The person's workspaces, a service | done |
| [0630](0630-the-kernels-entry-what-two-devices-agree-on.md) | The kernel's entry: what two devices must agree on | done; changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) |
| [0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md) | The shell's leftovers, the desktop's policy by its host, and its bridge | done |
| [0632](0632-the-workspaces-files-a-port-of-their-own.md) | The workspace's files, a port of their own | done; changed by [1109](1109-ten-more-open-questions-answered.md) |
| [0635](0635-the-windows-shared-state-shellstate.md) | The window's shared state, `ShellState`, taken by composables one at a time | done; changed by [0831](0831-what-the-core-audit-of-15-december-found.md) |
| [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) | A person's feature set otherwise on its page; Settings' explanations behind (?) | done; changed by [0772](0772-your-identity-says-where-it-is-kept.md) |
| [0669](0669-your-component-settings-set-otherwise.md) | A component's settings for you set otherwise in a workspace or on this device | done; changed by [1093](1093-a-change-to-your-settings-as-its-steps.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0808](0808-every-published-contract-held-to-the-last-release.md) | Every published contract held to the last release | done |
| [0835](0835-a-title-typed-told-of-its-file-alone.md) | A title typed told of its file alone | done |
| [0839](0839-the-example-component-among-the-fixtures.md) | The example component among the fixtures | done; changed by [0844](0844-packages-by-what-they-are.md), [0884](0884-the-fixtures-among-the-tests.md) |
| [0841](0841-kuraas-own-components-made-from-their-manifests.md) | Kuraa's own components made from their manifests | done; changed by [0885](0885-spikes-compat-and-own-components-in-their-folders.md) |
| [0874](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md) | Components with no workspace open, and Podman off until wanted | done |
| [0906](0906-callout-kinds-components-add.md) | Callout kinds components add | done; changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0907](0907-part-of-a-document-replaced-and-replies-streamed.md) | Part of a document replaced, and replies streamed | done |
| [0925](0925-your-components-from-a-git-repository-or-a-zip.md) | Your components, from a git repository or a zip file | done; changed by [0944](0944-components-released-on-their-own.md), [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0926](0926-the-kits-from-kuraas-source.md) | The kits from Kuraa's source, until they are on npm | done; changed by [0928](0928-the-kits-in-each-release.md) |
| [0928](0928-the-kits-in-each-release.md) | The kits in each release | done |
| [0944](0944-components-released-on-their-own.md) | Components released on their own, from a signed catalogue | in progress; changed by [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [0988](0988-the-catalogue-waits-for-the-budget.md), [1034](1034-a-components-release-tested-by-its-own.md) |
| [0983](0983-what-links-read-of-each-document-kept-between-starts.md) | What Links read of each document kept between starts, and a header's YAML read once | in progress; changed by [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0988](0988-the-catalogue-waits-for-the-budget.md) | The catalogue waits for the device's budget | done |
| [0990](0990-search-by-links-and-citations.md) | Search by links and citations | done; changed by [1106](1106-small-open-items-the-easy-ones.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [1001](1001-a-server-takes-components.md) | A server takes components | done |
| [1033](1033-a-khaanis-favorites.md) | A Khaani's favorites, first in each list | done; changed by [1111](1111-ten-more-open-questions-answered-again.md) |
| [1034](1034-a-components-release-tested-by-its-own.md) | A component's release tested by its own tests, in the apps people have | done |
| [1097](1097-a-service-asked-for-as-components-change.md) | A service asked for as the components in use change | done |
| [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) | Notifications: kept by the core, said by a component, reaching a phone that sleeps | in progress; changed by [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) |

## The desktop and phone apps

The desktop app on Tauri, the iPhone app, Bare on phones, the menu bar, and updates. What is true now:
[The desktop app](../wiki/Desktop-app.md).

| # | Decision | Where it stands |
|---|---|---|
| [0047](0047-browser-equals-desktop.md) | The browser is the desktop app's equal | done |
| [0051](0051-the-app-updates-itself.md) | The desktop app updates itself from signed releases; devices say which protocol they speak | done; changed by [0140](0140-the-tauri-app-is-the-desktop-app.md), [0261](0261-release-notes-written-before-releasing.md), [0296](0296-an-update-catches-up.md), [0893](0893-started-again-in-its-own-dock-tile.md), [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [1107](1107-the-app-built-while-ci-runs.md) |
| [0127](0127-a-tauri-shell.md) | A Tauri shell | done; changed by [0135](0135-a-smaller-desktop-download.md), [0288](0288-the-desktop-app-brings-no-git-program.md), [0296](0296-an-update-catches-up.md), [0966](0966-names-from-other-devices-taken-one-way.md) |
| [0131](0131-closing-says-so.md) | Closing says so, and waits less | done; changed by [0244](0244-kept-in-the-menu-bar.md), [0774](0774-quitting-leaves-the-dht-at-once.md), [1132](1132-what-was-done-last-given-to-a-server-on-closing.md) |
| [0135](0135-a-smaller-desktop-download.md) | A smaller desktop download: pandoc and Typst when first needed, and a Node of our own | done |
| [0140](0140-the-tauri-app-is-the-desktop-app.md) | The Tauri app is the desktop app, and installed copies of the Electron app become it | done; changed by [0852](0852-a-releases-files-named-one-way.md) |
| [0143](0143-an-updates-release-notes.md) | An update's release notes | done; changed by [0262](0262-release-notes-shown-in-the-app.md) |
| [0145](0145-code-only-updates.md) | Code-only updates | done; changed by [0280](0280-a-smaller-code-update-and-a-steadier-shell.md), [0296](0296-an-update-catches-up.md), [0624](0624-the-device-apps-glue-said-once.md), [0827](0827-the-host-started-again.md), [0852](0852-a-releases-files-named-one-way.md), [0893](0893-started-again-in-its-own-dock-tile.md) |
| [0155](0155-each-device-says-its-release.md) | Each device says its release | done |
| [0221](0221-a-host-on-phones.md) | A host on phones | in progress; changed by [0944](0944-components-released-on-their-own.md) |
| [0244](0244-kept-in-the-menu-bar.md) | Kept in the menu bar | done; changed by [0893](0893-started-again-in-its-own-dock-tile.md) |
| [0262](0262-release-notes-shown-in-the-app.md) | Release notes shown in the app | done; changed by [0296](0296-an-update-catches-up.md) |
| [0275](0275-kuraa-on-ios-a-first-app.md) | Kuraa on iOS, a first app | done |
| [0280](0280-a-smaller-code-update-and-a-steadier-shell.md) | A smaller code update and a steadier shell | done |
| [0291](0291-kuraa-on-an-iphone-and-in-testflight.md) | Kuraa on an iPhone, and in TestFlight | done; changed by [0360](0360-every-transport-let-go-in-the-background.md), [0943](0943-the-page-reconnects-as-it-comes-back.md), [0944](0944-components-released-on-their-own.md) |
| [0293](0293-an-update-that-leaves-a-server-behind.md) | The app warns before an update that leaves a server behind | done; changed by [0937](0937-a-testers-seventh-round.md), [0953](0953-a-testers-reports-of-20-december.md) |
| [0294](0294-the-page-at-a-phones-width.md) | The page at a phone's width | done; changed by [0994](0994-the-drawers-button-at-the-pages-top.md), [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md) |
| [0296](0296-an-update-catches-up.md) | An update catches up, and shows every release's notes | done; changed by [1022](1022-a-testers-reports-of-23-december.md) |
| [0321](0321-the-hosts-node-only-edges-named.md) | The host's Node-only edges, named | done; changed by [0968](0968-the-git-program-runs-nothing-a-repository-names.md) |
| [0323](0323-the-host-on-bare-measured.md) | The host on Bare, measured against Node | done |
| [0324](0324-what-apple-grants-on-request.md) | What Apple grants on request: multicast and the device's name | done |
| [0349](0349-what-a-sweep-at-a-phones-width-found.md) | What a sweep at a phone's width found | done; changed by [0994](0994-the-drawers-button-at-the-pages-top.md) |
| [0358](0358-where-bares-time-goes.md) | Where Bare's time goes, and what the desktop's move would take | done |
| [0360](0360-every-transport-let-go-in-the-background.md) | Every transport let go of in the background | done |
| [0364](0364-a-host-half-loaded-under-bare.md) | A component's host half loaded under Bare | done |
| [0365](0365-brotli-under-bare.md) | Brotli under Bare | done |
| [0366](0366-programs-under-bare-on-a-computer.md) | Programs started under Bare on a computer | done |
| [0367](0367-kokoro-under-bare.md) | Kokoro's voices under Bare | done |
| [0368](0368-work-sent-to-a-device-that-can-do-it.md) | Work sent to a device that can do it | done; changed by [0973](0973-the-rest-of-the-audit-closed.md) |
| [0369](0369-what-the-platform-offers.md) | What the platform offers, through one interface | done; changed by [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0444](0444-cmd-w-closes-the-tab.md), [0487](0487-file-add-a-workspace.md), [0488](0488-document-menu-always-there.md), [0548](0548-a-device-lists-what-it-can-run.md), [1017](1017-the-iphones-own-menus.md) |
| [0370](0370-bare-made-quicker.md) | Bare made quicker where it was slower | done |
| [0389](0389-saving-battery-and-data.md) | Saving the device's battery and data | done; changed by [0895](0895-a-testers-fifth-round-later-reports.md), [0985](0985-a-lost-device-looked-for-in-a-moment.md), [0988](0988-the-catalogue-waits-for-the-budget.md) |
| [0391](0391-the-platform-for-the-host.md) | The platform for the host: notifications, Shortcuts, search, a key store | done; changed by [0651](0651-sync-noticed-again-once-back-online.md), [0666](0666-the-light-says-how-it-syncs.md), [1015](1015-the-iphones-reports-of-23-december.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md), [1123](1123-the-systems-notification-settings-opened.md) |
| [0398](0398-edit-undo-in-the-menu-bar.md) | Edit › Undo in the menu bar | done; changed by [0405](0405-a-theme-saved-as-it-changes.md) |
| [0399](0399-the-ios-app-on-tauri.md) | The iOS app on Tauri | in progress; changed by [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) |
| [0401](0401-memory-let-go-large-files-wait-for-libgit2.md) | Memory let go of when it runs short; large files fetched on demand wait for libgit2 | done; changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md) |
| [0412](0412-closing-shows-it-is-at-work.md) | Closing shows it is at work | done; changed by [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md) |
| [0446](0446-two-crashes-of-2026-12-06.md) | Two crashes of 2026-12-06: libgit2's repository opened again, and downloads asked after | done; changed by [0864](0864-repositories-let-go-of-are-collected.md), [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0488](0488-document-menu-always-there.md) | The Document menu always in the menu bar | done; changed by [0734](0734-the-go-menu-always-there.md) |
| [0492](0492-smaller-downloads.md) | Smaller downloads: a server for each platform, no source map, Mermaid fetched | done; changed by [1104](1104-small-open-items-the-host.md), [1108](1108-ten-open-questions-answered.md) |
| [0601](0601-a-notes-app-on-kuraas-sync.md) | A notes app on Kuraa's sync | in progress; changed by [0875](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md), [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md), [0878](0878-workspace-parameters.md), [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md), [1078](1078-app-testing-round-16.md) |
| [0624](0624-the-device-apps-glue-said-once.md) | The device apps' glue said once | done |
| [0644](0644-older-kuraa-says-the-data-is-newer.md) | An older Kuraa says the data is newer, and finds its update | done |
| [0679](0679-a-phones-frictions.md) | A phone's frictions | done; changed by [1016](1016-the-ways-of-opening-one-list.md) |
| [0734](0734-the-go-menu-always-there.md) | The Go menu always in the menu bar | done; changed by [0909](0909-the-workspaces-in-the-go-menu.md) |
| [0774](0774-quitting-leaves-the-dht-at-once.md) | Quitting leaves the DHT at once, and says what it waited for | done; changed by [1132](1132-what-was-done-last-given-to-a-server-on-closing.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0827](0827-the-host-started-again.md) | The desktop app starts its host again when it stops of itself | done |
| [0845](0845-a-browser-too-old-says-so.md) | A browser too old says so | done; changed by [0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md) |
| [0848](0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md) | Open Kuraa in your browser when the system's engine is too old | done; changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) |
| [0852](0852-a-releases-files-named-one-way.md) | A release's files named one way, and only those something reads | done; changed by [0855](0855-download-links-to-the-latest-release.md), [0887](0887-kuraa-notes-appcast-in-kuraas-release.md), [1108](1108-ten-open-questions-answered.md) |
| [0855](0855-download-links-to-the-latest-release.md) | Download links to the latest release, its files named without a version | done |
| [0872](0872-kuraa-notes-for-mac-updates-itself.md) | Kuraa Notes for Mac updates itself | done; changed by [0887](0887-kuraa-notes-appcast-in-kuraas-release.md) |
| [0875](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md) | Kuraa Notes shows its Markdown, and keeps its split | done |
| [0887](0887-kuraa-notes-appcast-in-kuraas-release.md) | Kuraa Notes' appcast in Kuraa's release, as latest.json is | done |
| [0893](0893-started-again-in-its-own-dock-tile.md) | Started again in its own Dock tile | done |
| [0909](0909-the-workspaces-in-the-go-menu.md) | The workspaces in the Go menu | done |
| [0936](0936-reports-of-what-went-wrong.md) | Reports of what went wrong: a device's logs sent, sealed, to a server that takes them | done; changed by [0953](0953-a-testers-reports-of-20-december.md), [0969](0969-the-servers-limits-against-strangers.md), [0998](0998-a-report-holds-its-persons-lines-alone.md), [1026](1026-the-reports-of-25-december.md), [1079](1079-a-phone-open-for-seconds-still-syncs.md), [1106](1106-small-open-items-the-easy-ones.md), [1108](1108-ten-open-questions-answered.md) |
| [0943](0943-the-page-reconnects-as-it-comes-back.md) | The page reconnects as it comes back to the front | done; changed by [0984](0984-back-from-the-background-without-a-wait.md), [1153](1153-a-reading-not-answered-asked-again.md) |
| [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md) | Looking for updates can be turned off, and Kuraa's source is linked | done; changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) | A browser opened by a code good once, and phones' photos kept without where they were taken | done; changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) |
| [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) | A start timed in the log, and the iPhone's host started as the app begins | in progress; changed by [1094](1094-the-last-screen-shown-as-the-app-starts.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0984](0984-back-from-the-background-without-a-wait.md) | Back from the background: a slow host waited for, nothing synced into the freeze, a moment away kept short | in progress; changed by [1006](1006-the-iphones-reports-of-21-december.md), [1015](1015-the-iphones-reports-of-23-december.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0986](0986-the-starts-other-work-after-the-first-screen.md) | The start's other work after the first screen is answered | done; changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [0992](0992-back-in-settings-by-a-swipe.md) | Back in Settings by a swipe | done |
| [0994](0994-the-drawers-button-at-the-pages-top.md) | The drawer's button at the page's top, and a grip at the edge | done; changed by [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md) |
| [0998](0998-a-report-holds-its-persons-lines-alone.md) | A report holds its person's lines alone, on a device several people use | done |
| [1006](1006-the-iphones-reports-of-21-december.md) | The iPhone's reports of 21 December: a host started again loads its page, a peek's × to press, its top kept | done |
| [1015](1015-the-iphones-reports-of-23-december.md) | The iPhone's reports of 23 December: no word of a lost connection while the app starts its own host, a peek's buttons at the right, a set's field seen | in progress; changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) |
| [1017](1017-the-iphones-own-menus.md) | The iPhone's own menus: a long press's, and ⋯ | done |
| [1024](1024-the-drawer-swiped-out-from-anywhere-on-the-page.md) | The drawer swiped out from anywhere on the page | done; changed by [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md) |
| [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md) | The sidebar beneath the page on a phone | done; changed by [1078](1078-app-testing-round-16.md) |
| [1049](1049-the-signer-is-the-shells.md) | The signer is the shell's: what is compiled into the app from outside its folder is in its fingerprint | done |
| [1078](1078-app-testing-round-16.md) | App Testing, round 16: a match gone to is shown, the strip under the clock, a new note typed in, the disk image | done |
| [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) | Where the host listens let go of as the app leaves, and listened at again as it returns | in progress; changed by [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md), [1153](1153-a-reading-not-answered-asked-again.md) |
| [1094](1094-the-last-screen-shown-as-the-app-starts.md) | The last screen shown as the iPhone app starts, and its page loaded while the host gets ready | in progress; changed by [1096](1096-no-picture-of-the-last-screen.md) |
| [1096](1096-no-picture-of-the-last-screen.md) | No picture of the last screen as the iPhone app starts | done; changed by [1099](1099-a-start-held-up-by-its-own-queues.md), [1100](1100-the-page-starts-as-it-was-left.md) |
| [1099](1099-a-start-held-up-by-its-own-queues.md) | What a start waits for behind something else: git's threads, and the page's six connections | done |
| [1100](1100-the-page-starts-as-it-was-left.md) | The page starts as it was left, and is typed in before its host answers | done; changed by [1103](1103-the-page-kept-before-it-is-left.md), [1105](1105-small-open-items-the-page.md) |
| [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md) | A connection that dies without a word, on the phone's host | done |
| [1103](1103-the-page-kept-before-it-is-left.md) | The page kept as it changes, not only as it is left | done |
| [1123](1123-the-systems-notification-settings-opened.md) | The system's notification settings, opened | done |
| [1153](1153-a-reading-not-answered-asked-again.md) | A reading this device's own host did not answer is asked again, and the host woken as the app begins to come back | in progress |

## How Kuraa is made

Checks and tests, CI, releases, the repository's ways of working, and the reviews of the code. What is true now:
[Developing Kuraa](../wiki/Development.md) and [Releasing](../wiki/Releasing.md).

| # | Decision | Where it stands |
|---|---|---|
| [0001](0001-node-only-typecheck.md) | One TypeScript config, source exports | done |
| [0004](0004-oracle-known-differences.md) | Oracle: known differences | done |
| [0005](0005-fuzz-normalisation.md) | What the fuzz test treats as equal | done |
| [0071](0071-network-review.md) | What a review of the network found, and what changed | done; changed by [0072](0072-ranks-devices-and-changes-not-kept.md), [0615](0615-frames-under-the-connections-limit-and-before-hello.md), [0711](0711-only-those-who-may-invite-let-people-in.md), [0804](0804-git-audited.md), [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md), [0985](0985-a-lost-device-looked-for-in-a-moment.md) |
| [0075](0075-review-fixes.md) | What a review of security, the network and the data found, and what changed | done; changed by [0136](0136-what-a-review-of-the-whole-application-found.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md) |
| [0122](0122-every-browser-engine.md) | The web client in every browser engine | done; changed by [0160](0160-dialogs-menus-and-find-from-libraries.md) |
| [0136](0136-what-a-review-of-the-whole-application-found.md) | What a review of the whole application found, and what changed | in progress; changed by [0479](0479-several-people-signed-in-at-once.md), [0517](0517-the-secret-by-the-order.md), [0531](0531-a-tab-asks-while-a-workspace-opens.md), [0615](0615-frames-under-the-connections-limit-and-before-hello.md), [0653](0653-typed-in-as-it-opens.md), [0654](0654-a-link-shown-from-the-device-that-holds-it.md), [0674](0674-a-hello-names-its-workspace-only-to-its-own.md), [0793](0793-each-makers-share-of-records-of-who-people-are.md), [0804](0804-git-audited.md), [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0809](0809-edits-kept-on-the-disk-as-they-come.md), [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0916](0916-the-removal-carries-the-secret.md), [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md), [0966](0966-names-from-other-devices-taken-one-way.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md), [1020](1020-the-log-begun-again-in-place.md), [1107](1107-the-app-built-while-ci-runs.md), [1138](1138-what-was-not-sent-is-what-was-typed-here.md) |
| [0137](0137-before-a-public-release.md) | Before a public release | done; changed by [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md) |
| [0188](0188-flaky-tests.md) | Tests that fail once and pass the next time | done |
| [0189](0189-what-a-review-of-the-components-found.md) | What a review of the components found, and what changed | done |
| [0193](0193-tests-for-the-change.md) | Tests for the change, the whole suite on CI | done; changed by [0238](0238-tests-for-real-questions.md) |
| [0225](0225-what-an-audit-of-the-core-found.md) | What an audit of the core found, and what changed first | done |
| [0226](0226-what-the-audit-found-next.md) | What the audit of the core found next, and what changed | done |
| [0228](0228-against-a-main-that-moves.md) | Merging and releasing against a main that moves | done; changed by [0261](0261-release-notes-written-before-releasing.md), [0272](0272-every-release-from-its-candidate.md), [0470](0470-ci-between-releases-and-one-way-to-release.md), [0889](0889-fewer-merges-stopped-for-nothing.md) |
| [0231](0231-the-whole-suite-is-ci-s.md) | The whole suite is CI's, before a merge too | done; changed by [0238](0238-tests-for-real-questions.md) |
| [0237](0237-a-candidate-fixed-out-of-line.md) | A release candidate fixed out of line | done; changed by [0272](0272-every-release-from-its-candidate.md), [0973](0973-the-rest-of-the-audit-closed.md) |
| [0238](0238-tests-for-real-questions.md) | Cheap checks always, tests for real questions, CI the release's | done; changed by [0921](0921-a-network-sim.md), [1119](1119-people-simulated.md) |
| [0243](0243-the-audits-small-findings.md) | The audit's small findings, and what changed | done; changed by [0624](0624-the-device-apps-glue-said-once.md), [0977](0977-this-computer-not-dialled-at-another-devices-word.md) |
| [0249](0249-what-the-audit-leaves-open.md) | What the audit of the core leaves open | in progress |
| [0261](0261-release-notes-written-before-releasing.md) | Release notes written before releasing | done; changed by [0262](0262-release-notes-shown-in-the-app.md) |
| [0265](0265-the-host-under-bare-in-the-tests.md) | The host under Bare, in the tests | done |
| [0272](0272-every-release-from-its-candidate.md) | Every release from its candidate branch | done; changed by [0341](0341-a-release-commit-checked-for-its-version.md), [0416](0416-a-release-starts-by-pushing-main.md), [0973](0973-the-rest-of-the-audit-closed.md) |
| [0295](0295-ci-for-libgit2-before-its-pin.md) | CI for libgit2, before its pin and on every platform | done; changed by [0337](0337-libgit2-checks-by-the-pin-and-what-they-reach.md) |
| [0308](0308-testflight-from-the-release.md) | TestFlight from the release | done; changed by [0758](0758-testflight-after-the-release.md) |
| [0335](0335-the-reviews-small-fixes.md) | The review's small fixes | done |
| [0337](0337-libgit2-checks-by-the-pin-and-what-they-reach.md) | libgit2 in Check: the pinned build, and only where a push reaches its tests | done |
| [0341](0341-a-release-commit-checked-for-its-version.md) | A release commit checked for its version; flaky tests said, and fixed by the release | done; changed by [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) |
| [0350](0350-the-reviews-library-rows-weighed.md) | The review's library rows, weighed | done |
| [0408](0408-no-release-without-libgit2.md) | No release, and no host built, without libgit2 pinned | done |
| [0416](0416-a-release-starts-by-pushing-main.md) | A release starts by pushing main | done; changed by [1031](1031-a-release-sooner.md) |
| [0425](0425-packages-named-kuraa-writer.md) | Kuraa's packages named @kuraa-writer | done |
| [0452](0452-a-release-made-on-green.md) | A release made by GitHub once its candidate passes | done; changed by [0973](0973-the-rest-of-the-audit-closed.md) |
| [0470](0470-ci-between-releases-and-one-way-to-release.md) | CI between releases on ci/main, made files checked by lint, one way to release | done; changed by [0478](0478-ci-on-main-pushed-by-the-owner.md) |
| [0472](0472-stale-specs-checked-by-lint.md) | Browser specs checked by lint for names the app no longer has | done |
| [0476](0476-a-release-ends-on-main.md) | A release ends on main | done; changed by [0725](0725-a-release-on-main-not-tested-again.md) |
| [0478](0478-ci-on-main-pushed-by-the-owner.md) | CI on main, pushed by the owner | done |
| [0497](0497-libraries-review-2026-12-08.md) | A library review of the core, 8 December 2026 | in progress; changed by [0512](0512-the-file-tree-on-reka-ui.md) |
| [0575](0575-pnpm-dev-reads-the-keychain.md) | `pnpm dev` reads the Keychain | done |
| [0580](0580-tests-leave-the-keychain-alone.md) | The tests leave your Keychain alone | done |
| [0582](0582-pnpm-dev-reads-your-settings.md) | `pnpm dev` reads your settings | done; changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0613](0613-what-the-core-review-of-10-december-found.md) | What the core review of 10 December found | in progress; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0636](0636-kuraa-notes-released-with-kuraa.md) | Kuraa Notes released with Kuraa, as a release of its own | done; changed by [0758](0758-testflight-after-the-release.md), [0872](0872-kuraa-notes-for-mac-updates-itself.md), [0887](0887-kuraa-notes-appcast-in-kuraas-release.md), [1038](1038-kuraa-notes-released-for-its-own-changes.md) |
| [0684](0684-ci-s-longest-jobs-in-parts.md) | CI's longest jobs in parts | done; changed by [1031](1031-a-release-sooner.md) |
| [0703](0703-the-decisions-index-made-from-the-records.md) | The decisions index, made from the records | done; changed by [0704](0704-what-the-records-leave-open.md), [0889](0889-fewer-merges-stopped-for-nothing.md) |
| [0704](0704-what-the-records-leave-open.md) | What the records leave open, in one list | done |
| [0707](0707-kuraa-under-the-agpl.md) | Kuraa under the GNU AGPL, with a permission for app stores | done |
| [0725](0725-a-release-on-main-not-tested-again.md) | A release on main not tested again | done |
| [0754](0754-transitions-marked-to-go.md) | Transitions kept apart, and marked | in progress; changed by [0923](0923-health-said-plainly.md) |
| [0758](0758-testflight-after-the-release.md) | TestFlight after the release | done |
| [0792](0792-what-the-architecture-review-of-15-december-found.md) | What the architecture review of 15 December found | done; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md), [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md) |
| [0831](0831-what-the-core-audit-of-15-december-found.md) | What the core audit of 15 December found | done |
| [0844](0844-packages-by-what-they-are.md) | Packages by what they are | done; changed by [0884](0884-the-fixtures-among-the-tests.md), [0886](0886-how-kuraa-is-made-under-dev.md) |
| [0884](0884-the-fixtures-among-the-tests.md) | The fixtures among the tests | done; changed by [0885](0885-spikes-compat-and-own-components-in-their-folders.md), [0886](0886-how-kuraa-is-made-under-dev.md) |
| [0885](0885-spikes-compat-and-own-components-in-their-folders.md) | Spikes, compat and own-components in their folders | done; changed by [0886](0886-how-kuraa-is-made-under-dev.md) |
| [0886](0886-how-kuraa-is-made-under-dev.md) | How Kuraa is made, under dev/ | done |
| [0889](0889-fewer-merges-stopped-for-nothing.md) | Fewer merges stopped for nothing | done |
| [0921](0921-a-network-sim.md) | A network sim: devices on networks of their own, joining | in progress; changed by [0996](0996-a-joins-wait-and-its-report.md), [1119](1119-people-simulated.md), [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md) |
| [0965](0965-each-copy-carries-its-licences.md) | Each copy of Kuraa carries its licences | done; changed by [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0980](0980-transitions-due-at-0-36-dropped.md) | The transitions due at 0.36, dropped | done |
| [1000](1000-what-the-review-of-21-december-found.md) | What the review of 21 December found | in progress; changed by [1001](1001-a-server-takes-components.md), [1072](1072-one-place-for-each-answer.md), [1090](1090-settings-asked-for-as-they-open.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md), [1093](1093-a-change-to-your-settings-as-its-steps.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [1031](1031-a-release-sooner.md) | A release sooner: the Intel app on Apple silicon, the host's tests in four, main left to its candidate | done; changed by [1107](1107-the-app-built-while-ci-runs.md) |
| [1038](1038-kuraa-notes-released-for-its-own-changes.md) | Kuraa Notes released for its own changes, not for each of the host's | done |
| [1107](1107-the-app-built-while-ci-runs.md) | The app built and signed while CI runs, published once it passes | done |
| [1119](1119-people-simulated.md) | People simulated: a few of them, using Kuraa through its page for days | in progress; changed by [1125](1125-what-the-people-sim-found-mended.md) |

## Open

Records proposed, decided or in progress, and not replaced, in every area.

| # | Decision | Where it stands |
|---|---|---|
| [0082](0082-annotations.md) | Annotations: coding and comments, kept beside the documents, as a feature (proposed) | in progress; changed by [0299](0299-comments-and-coding-on-one-base.md), [0791](0791-the-texts-right-click-menu.md), [0798](0798-codes-that-come-with-a-move.md), [0800](0800-a-move-made-in-the-file-browser.md), [0975](0975-the-gate-and-commits-bound-to-their-workspace.md), [0987](0987-codes-on-a-phone-as-comments-are.md), [1109](1109-ten-more-open-questions-answered.md), [1120](1120-others-comments-go-with-their-document.md), [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0099](0099-servers.md) | Servers: always-on devices with no person | in progress; changed by [0110](0110-the-owner-reads-everything.md), [0507](0507-add-a-server-one-dialog.md), [0518](0518-a-join-copied-from-another.md), [0757](0757-the-workspaces-own-history-sealed.md), [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md), [0832](0832-no-step-taken-on-a-guess.md), [0838](0838-the-program-an-app-the-server-a-package.md), [0883](0883-a-device-in-already-let-in-by-a-link.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0933](0933-a-server-taken-out-joins-again-as-a-new-device.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md) |
| [0136](0136-what-a-review-of-the-whole-application-found.md) | What a review of the whole application found, and what changed | in progress; changed by [0479](0479-several-people-signed-in-at-once.md), [0517](0517-the-secret-by-the-order.md), [0531](0531-a-tab-asks-while-a-workspace-opens.md), [0615](0615-frames-under-the-connections-limit-and-before-hello.md), [0653](0653-typed-in-as-it-opens.md), [0654](0654-a-link-shown-from-the-device-that-holds-it.md), [0674](0674-a-hello-names-its-workspace-only-to-its-own.md), [0793](0793-each-makers-share-of-records-of-who-people-are.md), [0804](0804-git-audited.md), [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0809](0809-edits-kept-on-the-disk-as-they-come.md), [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0916](0916-the-removal-carries-the-secret.md), [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md), [0966](0966-names-from-other-devices-taken-one-way.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md), [1020](1020-the-log-begun-again-in-place.md), [1107](1107-the-app-built-while-ci-runs.md), [1138](1138-what-was-not-sent-is-what-was-typed-here.md) |
| [0146](0146-components-own-extension-points.md) | Components' own extension points | in progress; changed by [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0906](0906-callout-kinds-components-add.md) |
| [0170](0170-signing-in-to-a-server-from-a-browser.md) | Signing in to a server from a browser | in progress; changed by [0226](0226-what-the-audit-found-next.md), [0382](0382-a-seat-keeps-its-persons-backup.md), [0611](0611-server-held-identities.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0781](0781-a-server-devices-own-keys.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0948](0948-sign-in-by-situation.md), [0977](0977-this-computer-not-dialled-at-another-devices-word.md) |
| [0196](0196-components-from-elsewhere.md) | Components from elsewhere | in progress; changed by [0326](0326-run-4-a-version-for-each-kind.md), [0331](0331-format-3-the-drawing-checker-the-cores.md), [0334](0334-the-pdf-viewer-the-pdf-formats.md), [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0492](0492-smaller-downloads.md), [0925](0925-your-components-from-a-git-repository-or-a-zip.md), [0926](0926-the-kits-from-kuraas-source.md), [0944](0944-components-released-on-their-own.md), [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) | Settings: the host's, the workspace's and yours, overridden on a device | in progress; changed by [0241](0241-set-differently-on-this-device.md), [0486](0486-component-choices-default-or-this-device.md), [0585](0585-components-listed-by-what-they-are.md), [1007](1007-a-components-settings-on-its-page.md) |
| [0205](0205-your-settings-kept-in-step.md) | Your settings kept in step: a workspace of your own | in progress; changed by [0379](0379-folds-follow-you.md), [0582](0582-pnpm-dev-reads-your-settings.md), [0673](0673-every-setting-said-by-you.md), [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md), [1090](1090-settings-asked-for-as-they-open.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md) |
| [0207](0207-metadata-across-formats-and-kuraas-own-fields.md) | Metadata across formats, and Kuraa's own fields named `kuraa-` | in progress; changed by [0766](0766-fields-and-settings-for-every-file.md) |
| [0211](0211-templates.md) | Templates | in progress; changed by [1109](1109-ten-more-open-questions-answered.md), [1111](1111-ten-more-open-questions-answered-again.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0221](0221-a-host-on-phones.md) | A host on phones | in progress; changed by [0944](0944-components-released-on-their-own.md) |
| [0249](0249-what-the-audit-leaves-open.md) | What the audit of the core leaves open | in progress |
| [0254](0254-read-aloud-and-voices.md) | Read aloud, and voices as a kind of component | in progress; changed by [0271](0271-onnx-runtime-fetched-with-kokoro.md), [0721](0721-the-voices-in-the-list.md), [0785](0785-a-voice-its-account-cannot-use.md), [0790](0790-read-aloud-marks-painted-over-the-text.md), [0810](0810-the-player-a-phone-holds.md), [0812](0812-kokoro-on-an-iphone.md), [0881](0881-kokoros-model-a-choice-for-the-device.md), [1082](1082-a-list-waits-five-seconds.md) |
| [0268](0268-pages-published-from-a-server.md) | Pages published from a server, for anyone with the link | in progress; changed by [0966](0966-names-from-other-devices-taken-one-way.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) |
| [0269](0269-languages-as-components.md) | Languages as components | in progress |
| [0286](0286-kuraa-serving-clones.md) | Kuraa serving clones without the git program | proposed |
| [0299](0299-comments-and-coding-on-one-base.md) | Comments and coding: two components on one annotations base | in progress; changed by [0780](0780-a-testers-third-round-small-faults.md) |
| [0399](0399-the-ios-app-on-tauri.md) | The iOS app on Tauri | in progress; changed by [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) |
| [0415](0415-documents-imported-from-another-workspace.md) | Documents imported from another workspace | in progress |
| [0429](0429-yours-beside-the-workspaces.md) | Yours beside the workspaces: the Library and Devices are the person's places | in progress; changed by [0605](0605-into-keeps-what-you-read.md), [0770](0770-no-settings-in-the-workspace-menu.md) |
| [0432](0432-published-pages-passwords-by-opaque-weighed.md) | Published pages' passwords by OPAQUE, weighed | proposed |
| [0460](0460-epubs-a-format-shown-as-it-is.md) | EPUBs: a format shown as it is, read as a book | in progress; changed by [1105](1105-small-open-items-the-page.md), [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0465](0465-a-tablets-folder-linked-whole.md) | A tablet's folder linked whole, or the whole tablet | in progress; changed by [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md) |
| [0497](0497-libraries-review-2026-12-08.md) | A library review of the core, 8 December 2026 | in progress; changed by [0512](0512-the-file-tree-on-reka-ui.md) |
| [0511](0511-coding-pdfs.md) | Coding PDFs | in progress; changed by [0794](0794-a-shown-files-right-click-menu.md) |
| [0570](0570-kuraa-khaani.md) | Kuraa Khaani: a research method's six kinds of writing, and its dashboard | in progress; changed by [0597](0597-khaani-type.md), [0599](0599-khaani-keeps-each-kind-in-its-folder.md), [0606](0606-khaani-dashboard-pared-back.md), [0920](0920-a-testers-sixth-round.md), [1033](1033-a-khaanis-favorites.md) |
| [0601](0601-a-notes-app-on-kuraas-sync.md) | A notes app on Kuraa's sync | in progress; changed by [0875](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md), [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md), [0878](0878-workspace-parameters.md), [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md), [1078](1078-app-testing-round-16.md) |
| [0613](0613-what-the-core-review-of-10-december-found.md) | What the core review of 10 December found | in progress; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0754](0754-transitions-marked-to-go.md) | Transitions kept apart, and marked | in progress; changed by [0923](0923-health-said-plainly.md) |
| [0809](0809-edits-kept-on-the-disk-as-they-come.md) | Edits kept on the disk as they come | in progress; changed by [0814](0814-narrower-losses-closed.md), [0818](0818-files-written-whole-everywhere.md), [0823](0823-what-is-kept-found-again.md), [0832](0832-no-step-taken-on-a-guess.md), [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md) |
| [0811](0811-cloud-voices-on-an-iphone.md) | Cloud voices on an iPhone | in progress; changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) |
| [0812](0812-kokoro-on-an-iphone.md) | Kokoro on an iPhone | in progress; changed by [0881](0881-kokoros-model-a-choice-for-the-device.md) |
| [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md) | The iPhone's keyboard, and its folders as the app starts | in progress; changed by [1090](1090-settings-asked-for-as-they-open.md) |
| [0868](0868-sealed-packs-on-refs-of-their-own.md) | Sealed packs on refs of their own | in progress; changed by [0876](0876-the-invite-and-move-pages-say-less.md), [0924](0924-every-health-line-said-plainly.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [0956](0956-the-sealed-repository-collected-by-what-is-kept.md), [0961](0961-a-copy-that-cannot-fill-says-why.md), [1043](1043-a-sealed-commit-here-without-its-trees.md), [1079](1079-a-phone-open-for-seconds-still-syncs.md), [1081](1081-history-read-through-a-little-at-a-time.md), [1162](1162-a-removed-devices-work-held-by-a-whole-pack-at-once.md) |
| [0873](0873-a-site-linked-whole.md) | A site linked whole: Sites, and Ghost | in progress; changed by [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md), [1085](1085-once-each-and-said-plainly.md), [1086](1086-connections-a-line-each.md), [1108](1108-ten-open-questions-answered.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) |
| [0878](0878-workspace-parameters.md) | Workspace parameters | in progress; changed by [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md), [1108](1108-ten-open-questions-answered.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) |
| [0914](0914-a-workspace-unsealed-by-its-owners-choice.md) | A workspace unsealed: founded so unless its owner chose sealed, unsealed by their word later | in progress; changed by [0938](0938-private-files-sealed-in-an-unsealed-workspace.md), [0953](0953-a-testers-reports-of-20-december.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [1014](1014-a-line-earns-its-place.md), [1071](1071-a-copy-made-with-its-whole-history.md), [1074](1074-a-workspaces-separate-copies-shown.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) |
| [0921](0921-a-network-sim.md) | A network sim: devices on networks of their own, joining | in progress; changed by [0996](0996-a-joins-wait-and-its-report.md), [1119](1119-people-simulated.md), [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md) |
| [0938](0938-private-files-sealed-in-an-unsealed-workspace.md) | Private files sealed in an unsealed workspace: sealing a space's, not the workspace's | in progress; changed by [0960](0960-links-to-private-files.md), [1041](1041-a-persons-key-and-three-acts.md) |
| [0944](0944-components-released-on-their-own.md) | Components released on their own, from a signed catalogue | in progress; changed by [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [0988](0988-the-catalogue-waits-for-the-budget.md), [1034](1034-a-components-release-tested-by-its-own.md) |
| [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) | A start timed in the log, and the iPhone's host started as the app begins | in progress; changed by [1094](1094-the-last-screen-shown-as-the-app-starts.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) | A document's room asked for at once, and a first screen before the page's code has run | in progress; changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) |
| [0983](0983-what-links-read-of-each-document-kept-between-starts.md) | What Links read of each document kept between starts, and a header's YAML read once | in progress; changed by [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [0984](0984-back-from-the-background-without-a-wait.md) | Back from the background: a slow host waited for, nothing synced into the freeze, a moment away kept short | in progress; changed by [1006](1006-the-iphones-reports-of-21-december.md), [1015](1015-the-iphones-reports-of-23-december.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md), [1106](1106-small-open-items-the-easy-ones.md) |
| [0985](0985-a-lost-device-looked-for-in-a-moment.md) | A lost device looked for in a moment, a network change acted on, and a page that asks in airplane mode | in progress; changed by [1032](1032-a-device-turned-away-waits-and-says-so.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [1000](1000-what-the-review-of-21-december-found.md) | What the review of 21 December found | in progress; changed by [1001](1001-a-server-takes-components.md), [1072](1072-one-place-for-each-answer.md), [1090](1090-settings-asked-for-as-they-open.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md), [1093](1093-a-change-to-your-settings-as-its-steps.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) |
| [1012](1012-the-policy-reviewed-settled-work-judged-once.md) | The policy reviewed: mends, and settled work judged once | proposed; changed by [1013](1013-one-log-read-from-the-top.md) |
| [1013](1013-one-log-read-from-the-top.md) | One log, read from the top | in progress; changed by [1020](1020-the-log-begun-again-in-place.md), [1021](1021-the-writer-is-the-device-its-owner-says.md), [1026](1026-the-reports-of-25-december.md), [1039](1039-the-policy-of-protocol-34-reviewed.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1053](1053-the-primary-device-passed-on-by-itself.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md), [1144](1144-back-before-their-leaving-was-heard.md) |
| [1015](1015-the-iphones-reports-of-23-december.md) | The iPhone's reports of 23 December: no word of a lost connection while the app starts its own host, a peek's buttons at the right, a set's field seen | in progress; changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) |
| [1020](1020-the-log-begun-again-in-place.md) | The log begun again in place: tidied by the owner's device, and no one's share of it counted | in progress; changed by [1021](1021-the-writer-is-the-device-its-owner-says.md), [1039](1039-the-policy-of-protocol-34-reviewed.md), [1042](1042-readers-a-beginning-named-given-nothing-unagreed.md), [1047](1047-a-removal-undone-by-a-beginning-said.md), [1048](1048-a-beginning-beside-by-a-writer-put-out.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md), [1051](1051-one-kind-of-beginning.md), [1058](1058-what-only-fraud-asked-for-taken-out.md), [1059](1059-nothing-lost-at-a-beginning.md), [1102](1102-the-beginning-the-owner-stands-by.md) |
| [1021](1021-the-writer-is-the-device-its-owner-says.md) | The writer is the device its owner says | in progress; changed by [1026](1026-the-reports-of-25-december.md), [1044](1044-a-primary-device-left-behind-by-a-sign-in.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md), [1053](1053-the-primary-device-passed-on-by-itself.md) |
| [1039](1039-the-policy-of-protocol-34-reviewed.md) | The policy of protocol 34 reviewed: three faults shown, and what the gate loses | in progress; changed by [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) | Joining, leaving and coming back on one set of rules | in progress; changed by [1041](1041-a-persons-key-and-three-acts.md), [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md), [1056](1056-a-workspaces-secret-that-stays.md), [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md), [1145](1145-told-of-a-removal-while-away.md) |
| [1041](1041-a-persons-key-and-three-acts.md) | A person's key, and three acts: a device joins a person, a person or a server joins a workspace | decided; changed by [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1056](1056-a-workspaces-secret-that-stays.md), [1058](1058-what-only-fraud-asked-for-taken-out.md) |
| [1079](1079-a-phone-open-for-seconds-still-syncs.md) | A phone open for seconds still syncs: a sealed part gone on with, keys left in their files, a report's refusal said as it is | in progress; changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md), [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md) |
| [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) | Where the host listens let go of as the app leaves, and listened at again as it returns | in progress; changed by [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md), [1153](1153-a-reading-not-answered-asked-again.md) |
| [1094](1094-the-last-screen-shown-as-the-app-starts.md) | The last screen shown as the iPhone app starts, and its page loaded while the host gets ready | in progress; changed by [1096](1096-no-picture-of-the-last-screen.md) |
| [1109](1109-ten-more-open-questions-answered.md) | Ten more open questions answered | in progress; changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md) |
| [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) | Notifications: kept by the core, said by a component, reaching a phone that sleeps | in progress; changed by [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) |
| [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md) | Notifications shown: a mark, its list, and one bar | in progress; changed by [1123](1123-the-systems-notification-settings-opened.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md) |
| [1119](1119-people-simulated.md) | People simulated: a few of them, using Kuraa through its page for days | in progress; changed by [1125](1125-what-the-people-sim-found-mended.md) |
| [1153](1153-a-reading-not-answered-asked-again.md) | A reading this device's own host did not answer is asked again, and the host woken as the app begins to come back | in progress |
