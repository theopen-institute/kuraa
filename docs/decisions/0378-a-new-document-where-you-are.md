---
status: done
area: interface
changes: [0080, 0097]
---
# 0378 · A new document where you are

> Changes [0080](0080-tester-fixes.md) (＋ always at the top level) and [0097](0097-starting-to-write.md) (a draft has
> no row in the file tree); ＋ in a pane's tabs ([0352](0352-the-tabs-plus-a-new-document.md)) follows.

**Status: built.** A user's request: *"If you are in a folder and click the add button it should create a file in that
folder, not outside it."*

0080 made ＋ put a new document at the top level, never beside the open file, because a tester *"did not notice which
folder they had open"*; 0097 then made it go into the folder shown in the main area (its corkboard or outline), still not
beside the open document. Most apps make a new item where you are: Apple Notes, Bear and Ulysses in the selected
folder or group, Google Drive and the Finder in the folder you are looking at, VS Code in the selected folder or the
selected file's. Obsidian leaves it to a setting, and many people turn it to "same folder as current file". The
tester's trouble was not that convention but that nothing showed where the document went: ＋ said nothing, and a draft
had no row until something was written in it.

## What changed

- **＋ makes a new document where you are**: in the folder shown in the active pane's folder view, as before; else in
  the folder of the file the active pane shows; else at the top level. Folders merely opened in the tree do not count:
  several can be open at once, and opening one is not working in it. ⌘N / ⌥⌘N, the command palette's New document and
  the tabs' ＋ (0352) do the same; a folder's own New file and its menu's New file… still name their folder, and the
  blank page (nothing open, or the space below the files clicked) is still at the top.
- **Not beside a file you may not change** (0066, 0069): there the new document goes at the top level, as its folder
  is likely closed to you too.
- **＋ says where**: its tooltip is *New document in Essays (⌥⌘N)*, or *New document (⌥⌘N)* at the top level. The core
  tells layouts so: `LayoutContext.newDocumentIn()` (feature contract 4.9), the folder's path, '' for the top level.
- **A new document has its row at once**: one asked for (＋, the keys, a folder's New file, the tabs' ＋) is drawn in
  the file tree from the moment it opens, in its folder (opened by the reveal it already had), marked as the open one,
  called by when it was made (0270) and then by its title as it is typed. It is still a draft (0097): no file until
  something is written in it, and left untouched, it leaves nothing; its row goes once no pane shows it. Until its file
  is made, the row is only to show where it will be: renaming, moving, deleting it or its menu do nothing. The blank
  page has no row, as before: it is not something asked for, and a row for it would always be there.

## Not done

- **A choice in Settings** of where new documents go, as Obsidian has: one rule, shown, is plainer; ＋'s menu and a
  folder's own New file already put one elsewhere. *Decided against: one rule, shown, is plainer.*
- **The tabs' ＋ by its own pane**: it takes the active pane's place, which at the width it is shown (0343) is the pane
  whose tabs are seen. *Answered: pressing a pane makes it the active one before its ＋ is asked, so it is its own.*
