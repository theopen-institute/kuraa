---
status: done
area: interface
changes: [0109, 0395, 0597, 0599, 0602, 0606, 0608, 0843, 0879, 0882, 1009]
---
# 1149 · Ten more open questions: bibliographies that follow a move, words over time, and Back in Settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"yes"*, to building the first six and closing the last four as no. Built;
untried on a phone and in the desktop app.**

## What is decided

1. **A bibliography named in a document's header follows a move** ([0109](0109-a-documents-own-files.md)): of the
   document, or of the bibliography's file. A file's name inside code is still left as written. *Built.*
2. **Putting a Khaani project in order is one step in History**
   ([0599](0599-khaani-keeps-each-kind-in-its-folder.md)), however many documents it moves. *Built.*
3. **The number of a Khaani project's words opens the words written each day**
   ([0606](0606-khaani-dashboard-pared-back.md)). *Built.*
4. **A folder inside a templates folder is offered no other kind**
   ([0608](0608-a-folder-of-a-kind-offered-its-way-back.md)): its documents are templates already. *Built.*
5. **The browser's Back goes back in Settings**, then closes it, before it goes to the place seen before
   ([0879](0879-settings-on-a-phone-a-list-then-a-section.md)). *Built.*
6. **A linked file that has not come yet is said to be on its way**
   ([0882](0882-a-picture-not-here-yet-shown-on-its-way.md)). *Built.*
7. **Khaani's other header fields keep their names** ([0597](0597-khaani-type.md)): they read well, and a change would
   touch every document. *Decided against; nothing to build.*
8. **The field an observation's date was copied from stays** ([0602](0602-an-observations-date-from-another-field.md)):
   it is the import's. *Decided against; nothing to build.*
9. **No order of one's own for codes** ([0843](0843-codes-arranged-safely-merges-asked-and-undone.md)): by name they are
   easier to find, and a parent groups them. *Decided against; nothing to build.*
10. ***Connections* keeps its name** ([1009](1009-components-settings-by-topic.md)). *Decided against; nothing to build.*

## How

- **A bibliography is a reference as a link is** (`Reference.kind` `header`, `kuraa.format` 4.19): where its name is
  written in the header's YAML, one or each of a list, and written again in the quotes it had. So whatever follows
  links follows it: a copy, an import, a move made outside Kuraa. The header's citation style (`csl`) is not one: it
  may name a style that is no file of the workspace.
- **Several moves in one commit** are `WorkspaceContext.renameAll` (`kuraa.host` 6.14), each done as `rename` does one.
  One that cannot be is left where it is and said, and the others go on.
- **The words of each day** are thirty bars under the figures, to today, ‹ and › going by thirty days. The line over them
  says the stretch's words, or those of the day pointed at or tapped.
- **A component says which folders are of its kind by where they are** (`ShellMenus.ofKind`, `shell.menus` 2.4), so the
  core names none and the others need not know of Templates.
- **Back in Settings** takes steps in the browser's history, as a browser gives Back to a page only so: one for closing
  it and one for each ‹ shown, added as the person goes in, since a browser passes over steps added unasked. They are of
  the place behind Settings, so those left when it is closed otherwise are passed over, as 0395 passes over any step to
  what is shown already. It is the same at every width. As with any step, the browser's Forward is then at its end; a
  tab's own › is not changed.
- **Files told through the session**: a page that keeps a file with the document and links it tells its path in the
  room's presence (`FILES_TOLD`, `kuraa.prosemirror` 1.12), as 0882 tells a picture's size. A link followed to a file
  told of and not here says *On its way*.

## Later

- A file linked by someone who has since closed the document is said not to be in the workspace until it comes, as a
  picture is (0882). *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
