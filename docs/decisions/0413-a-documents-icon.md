---
status: done
area: interface
---
# 0413 · A document's icon

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1105](1105-small-open-items-the-page.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

> Extends [0023](0023-file-icons.md) (file icons), [0055](0055-title-in-the-page.md) (the title in the
> page) and [0375](0375-a-sets-fields-under-the-title.md) (a place beside the title for components).

**Status: built.** The owner: *"I'd like to be able to add emojis or icons to documents, and then
these become the document's icon in the sidebar. Notion and many copycats already do this."*

## What changed

**An icon is a header field.** `icon:` in a document's header, beside its title: an emoji
(`icon: 🦊`), or the name of one of the app's icons (`icon: book-open`). The header is the
document's, so the icon moves, syncs, merges and is undone as any field; nothing else keeps it.
A name is lowercase words joined by `-`; anything else is shown as text, its first character
(grapheme) alone, so an emoji with skin tone or a flag is kept whole. A name the app does not know
is drawn as the type's icon, as if there were none.

**The icons are Lucide's.** About 1,700 line icons (ISC), drawn as the app's own file icons are
(thin strokes, no fill, in the text's colour), so a document's icon sits among the others' as if it
were one of theirs. Loaded only when one is wanted (a document has one, or the picker opens): the
set is not in the page until then.

**In the sidebar, in place of the type's icon.** The file list carries each document's icon with
its title (`NavigationFile.icon`, feature contract 4.20), read by the host from the header as the
title is (file-list.ts), and the file tree draws it where the type's icon was (`DocIcon` in
feature-ui). A folder with text of its own (0147) shows its text's icon in place of the pages. The
open document's icon is in the list as it is chosen, ahead of the host's, as its title is as it is
typed (`listedFiles.ts`, the editor's `icon` event).

**In tabs and Quick Open too.** The owner, after: *"Show the icon in tabs and quick open."* A tab
showing a document, and its row in Quick Open, draw its icon where its type's was, from the same
list (`ShownTab.docIcon`; Quick Open's `NavigationFile.icon`), so they change as it is chosen.

**In the page, above the title.** A row above the title (`EditorContext.overTitle`, format contract
3.3; the core's, as the line under the title is) holds the icon, larger, and, while the pointer is
over the title's area (or the row has the focus), **Add icon** where there is none. Clicking the icon
or Add icon opens the picker: **Emoji** (emoji-picker-element, its English data in the app, so it
works offline), **Icons** (Lucide's, searched by the words of their names, the first 240 drawn), and
**Remove**, where it has one. Where the person may not change the document, the icon is shown and nothing is offered.

**It is not part of the document's text.** As with 0375's line: not in its rendering or a book made
of it. A document's header keeps it, so Source shows it.

## How

- `documentIcon(value)` (`@kuraa/kernel`): a header's `icon` as an emoji or a name, or null.
- Host: `FileFacts.icon`, read with the title through the type's `header.read`.
- Client: `OverTitle.vue` draws the row; `IconPicker.vue` the picker, the emoji data its own
  (`emoji-picker-element-data`); Lucide's nodes in `@kuraa/feature-ui` (`icons`), loaded on demand.
- Pandoc's editor puts `overTitle` above the `<h1>` (header.ts `titleBlock`).

## Not done

- An uploaded picture as an icon (Notion's *Custom*): asked about and left out for now.
  *Decided against in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- The icon elsewhere a document is named: the links picker. (In the breadcrumbs since [1105](1105-small-open-items-the-page.md).) *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).*
- Emoji searched in the app's language (emoji-picker-element-data has 28 languages; English alone
  is bundled), and Lucide's tags (not in the `lucide` package) for finding an icon by meaning.
  *Done in [1131](1131-ten-more-open-questions-built-or-closed.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- Icons for folders without text, and for files that are not documents. *Done in [1131](1131-ten-more-open-questions-built-or-closed.md), for folders; decided against for the files.*
