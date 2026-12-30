---
status: done
area: interface
changes: [0601]
---
# 0877 · A notes workspace shown as the notes app shows it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0878](0878-workspace-parameters.md) and [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

**Status: built; its branches on "notes" made parameters of the workspace's by
[0878](0878-workspace-parameters.md)** (`naming: file`, `search: built-in`, the notes kind's preset): what follows
says how each behaviour goes, and 0878 where it is switched on. Settles what [0601](0601-a-notes-app-on-kuraas-sync.md)
left open: whether Kuraa shows a notes workspace in some way of its own.

> The owner (2026-12-17): *"We need to improve the interface in Kuraa for Notes workspaces. Those files never have a
> metadata title, so we should display the title instead like Notes does. Additionally, there should be a search widget
> built in (not just accessible) that filters the same way notes does."*

A notes workspace's files are the notes app's (0601 §1): one note to a file, its title the file's name, nothing in the
file but what is typed. Opened in Kuraa, each was a document with no title (0022): shown by its file name with its
extension, dimmed, as a document still waiting for one; and Search was not there at all, since a notes workspace loads
no component's host half (0601 §2, step 2), and Search's is one.

## What is decided

- **A note's title is its file's name.** The host lists a document of a notes workspace with its title taken from its
  file's name, less its extension (`noteTitle`, the kernel's), whatever its header says: the sidebar, the tabs, the
  window's title, the corkboard and every other view that takes the list's names show it so, as the notes app does.
  The host's list is the one place (file-list.ts); the page's list and the kernel's `shownName` are not changed. Search,
  which reads titles from headers into its own index, shows a file found by the page's listed title where its index has
  none.
- **No title line in a note.** The editor draws no title heading in a notes workspace, as a reference note has none
  (0239): a title typed there would be written into the note's text, which the notes app shows as text. The page's root
  says a notes workspace is open (`data-notes-workspace`), and the editor's styles leave the title block out there.
  Document settings… keeps its Title field, as before.
- **Made and renamed by its title, as typed.** Since a note's title is its file's name, ＋ in a notes workspace asks
  for the title first (New file…, as from a menu), and names the file after it as the notes app does (`noteFileName`):
  the title as typed, its spaces made one, `/` and `:` made `-`, and `.md`; not a slug (0022), so that both apps agree
  on the name on every device. Nothing is written in the new note for its title. Rename…, and a name typed in a
  note's row (0310), rename the file the same way, writing no header; the dialog shows the name the title makes and
  offers no filename of its own. A note by that name already, whatever its case, is said. No blank page (0097) is made
  where nothing is open: it would be a note with no name.
- **Search built in.** A notes workspace keeps the host halves of the features `NOTES_FEATURES` names (the core's,
  beside `NOTES_TYPES`): Search alone, which changes no note (its index is this device's; a saved search is a file of
  its own, which the notes app does not read). In the sidebar, Search's field is then on a line of its own under the
  bar, above the files, as the notes app has one box over its notes: while something is typed, what Search finds is in
  the files' place (every word typed found in a note's title or text, in any of its forms, as 0154 has it: the notes
  app's filter, on Kuraa's search); with nothing typed, the files. No magnifier and no ‹, since Search is not a view
  opened over another there; ⇧⌘F puts the cursor in the field; Escape clears it, and with nothing typed goes to the
  files. The field is a component of the sidebar's own now (SearchBox.vue), drawn in the bar as before elsewhere.
- **The page is told.** `WorkspaceInfo.notes` (the host's), and `NavigationRegion.workspace().notes` for navigation
  (shell.surfaces 2.6; absent from a core before it, so the sidebar draws as before there).

## Why

- The notes app's own rules, not new ones: its title is its file's name, its file is named as its title is typed, its
  search holds every word typed. Kuraa follows them in a notes workspace, where the files are the notes app's, and is
  unchanged elsewhere.
- Search on the host rather than a filter of the page's own: the page has the titles and no text; Search has both,
  indexed, by words in any form, and is the established way (0154). A filter of the list would have read every note
  into the page.
- One host half allowed, named by the core, rather than a rule over manifests: 0601 §2 keeps every other out so that
  nothing but Markdown is written to the notes, and that stands; what Search writes is beside them.

## Not decided

- Whether a notes workspace's files should be listed newest first, as the notes app lists them, in place of the order
  by title (0270). *Done in [1108](1108-ten-open-questions-answered.md).*
- Whether Return in the built-in field, with no note found, should make a note of that title, as the notes app's box
  does. *Done in [1108](1108-ten-open-questions-answered.md).*
- A note named `untitled-…` by an older Kuraa, or made by hand: it is shown by that name, where the notes app shows the
  same; nothing is renamed. *Answered in the item itself.*
