---
status: done
area: interface
changes: [0093, 0096, 0148, 0185, 0210, 0413, 0527, 0545, 0593]
---
# 1131 · Ten more open questions, eight built and two closed

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"Yes, do all ten as you recommend"*. Built.**

## What is decided

1. **Composition mode over a folder's Text view** ([0148](0148-a-folder-as-one-text.md)): ⌥⌘P from the text shows it
   alone, the line being written kept at one height. No count at its foot: that is one document's. *Built.*
2. **A keyword dragged onto documents** ([0210](0210-the-inspector.md)): from the inspector onto a file of the list, or a
   card or a row of the outline beside it, or several chosen there, each given it after those it has. *Built.*
3. **The outline's columns widened** ([0096](0096-corkboard-and-outline.md)) by dragging the edge between two headings, or by
   the arrow keys on it; a double click makes them all as they were. *Built.*
4. **An emoji found in the app's language** ([0413](0413-a-documents-icon.md)), by the words of the emoji picker's own data,
   where it has them, else in English. *Built.*
5. **An icon for a folder without text** ([0413](0413-a-documents-icon.md)): **Icon…** in its menu, drawn in the file list and
   on the corkboard. Not for files that are no documents: those are told apart by their kind's icon. *Built.*
6. **A PDF opened from the Library's list** ([0185](0185-an-items-pdf-in-a-tab-of-its-own.md)): **PDF** on the row of an item
   that has one kept at its library, in place of the item's page. *Built.*
7. **Other app…** in Open in, on a Mac and on Linux ([0527](0527-open-in-another-app.md)): every app installed, searched by
   name. *Built.*
8. **A deleted workspace put back** ([0545](0545-a-workspace-deleted.md)) from the folder Kuraa keeps it in for thirty days,
   where there is no Trash: **Put back…** in Settings › Host, Disk use. *Built.*
9. **Comments, footnotes and versions stay out of the inspector** ([0210](0210-the-inspector.md)): each has a place of its own.
   *Decided against; nothing to build.*
10. **No replacing across files by a pattern** ([0593](0593-search-by-regular-expressions-kept-live.md)): one wrong pattern
    changes many documents at once. Searching by one stays. *Decided against; nothing to build.*

## Why these

- **The keyword and the files do not know each other.** What is dragged says what it does with workspace files, and what
  shows files says which (`DragItem.onFiles`, `DragTarget.files`): the page brings the two together and marks where it
  lands. Any component may drag something onto files so, and any view of files takes it.
- **A folder's icon is a line in a file of its own, `.kuraa-icon`**, beside its order (`.kuraa-order`, 0093), so it moves with
  the folder, syncs, and is read by those who read the folder. In the workspace's settings it would name folders to
  people who may not read them.
- **A folder with text is drawn by its text's icon**, as before, so *Icon…* is not in its menu; nor in that of a folder a
  component draws as one thing (a document set) or as a heading.

## What to know

- The outline's widths are shares of its row, this device's, for every folder, as its columns are.
- The emoji words are in the app for 25 languages besides English, so they work offline, each read only as the picker opens in it. They
  add about 1.5 MB to a download.
- Two people who choose a folder's icon at the same time each keep a line in the file, and the first is shown until one is
  chosen again. The later alone could be kept from the next merge version on, as a set's file is to be (1087).
- A keyword a document has already is not added again. Each document is written on its own: ⌘Z does not take it back.
- A workspace put back is your device's as before, and goes on syncing; or a private copy, where you are in it no longer
  (as [1068](1068-a-history-put-back-as-a-folder.md) says of a history).
- New: `kuraa.drag` 1.2, `kuraa.page.files` 1.13 (`folderIcon`, `setFolderIcon`), `library.references` 1.1 (`pdf`). Each only
  adds.
- Not tried on a device: Other app… on Linux, and Put back… on a phone.

## Faults found

- The theme editor went on saying *not saved* of a change it had refused, once that was taken back to what was kept. It
  says so no longer.
