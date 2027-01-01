---
status: done
area: interface
---
# 0375 · A set's fields under each document's title

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0553](0553-fields-under-the-title-in-the-documents-face.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Adds to [0142](0142-document-sets.md) (document sets), [0165](0165-finished-documents-in-a-set.md)
> (finished documents) and [0210](0210-the-inspector.md) (the inspector's set section).

**Status: built.** A user's report: *"Make an easy way for when you are in a document that is a part
of a document set to edit the other columns of the document. For example, if you are in a feature
request I want to be able to easily click 'done'."* The owner: *"Some fields displaying under the
title could be good, but too many would get annoying real fast. Perhaps which fields display under
the title in data sets could be configured somehow? In the dataset itself?"*

## What changed

**The set says which.** Each column of a set may say it is shown under every document's title,
`page: true` in `.kuraa-set.yml`, switched in the list's **Columns** (**Under the title**, beside
*Checked means finished*). It is the set's, as its columns are: everyone in the workspace sees the
same fields, and they move with the folder. Off unless said, but a checkbox said to finish a
document (0165) is put under the title as it is ticked (written, not assumed): opening a feature
request then shows *Done*. Unticking *Checked means finished* leaves it there. Innate columns
(0166) are not offered: they are never edited.

**One quiet line, under the title.** A document of a set whose set puts columns there has a line
of them below its title, in small type in the document's face (the app's until 0553): a checkbox with its name
after it, the others named then edited as the inspector edits them (`FieldInput`), a default
drawn faint and not written. Set, a field is written into the header as one edit everyone sees,
undone as any. A checkbox has no × (as in the list, 0164). What does not fit on one line is folded
behind **+N**, which unfolds the line (wrapping) until **Fewer** folds it again, so the line stays
one line however many are chosen or however narrow the page (a phone's). Where the person may not
change the document, the fields are shown and not editable. The inspector's set section is as
before, every column.

**It is not part of the document.** Not in its source, its rendering, a book made of it, a past
version or a document shown inside another.

## How

A new place for components, the line under the title, the core's:

- **Feature contract 4.7**: `ClientFeature.underTitle`, a list of `UnderTitle` parts (`shows(path)`,
  `mount(element, ctx)`), each given an `UnderTitleContext` (the document's `path`, `view`,
  `header`, `readOnly`, `onDocument`). The core draws every part in use for the open document,
  side by side in the order components are listed, and hides the line while every part is empty.
- **Format contract 3.1**: `EditorContext.underTitle`, the element the line is drawn in, which the
  format's editor puts right below the title it draws (Pandoc's, `format-pandoc`'s header node
  view and the empty title's widget), moved there again whenever the title is drawn anew. A format
  without a title, or one that does not place it, has no line.
- The sets component's part (`SetUnderTitle.vue`) asks the host for the set alone
  (`GET set?folder=…&items=no`), not its documents, since it is asked again at every save; so a
  text or tags field there offers no values used elsewhere in the set (the list and inspector do).

## Not done

- Other components' fields under the title (details' status and label are the obvious next ones):
  the place is there for them. *Decided against in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md): they are in the inspector.*
- Moving between the title and the line with the keyboard: ↓ and Tab from the title go to the text,
  as before; the line is reached by Tab from the browser's order or by clicking. *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
