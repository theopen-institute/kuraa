---
status: done
area: interface
changes: [0081, 0147, 0148, 0166, 0178, 0179, 0214, 0413, 0600, 0607, 0925, 0982, 1121]
---
# 1155 · Twenty more open questions: saved web pages, a component's version, and the first words

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: thirteen built, five closed as no,
one found done already, and one left open, as what it stands on was never built (12). Built; the words of the closing
page are untried in the desktop app and those of the first page on an iPhone.**

## What is decided

1. **A folder is merged into the document before it** ([0147](0147-documents-in-documents.md)): *Merge with next*, on
   the last document before a folder, takes the folder's own text, then every document in it. *Built.*
2. **In a folder shown as one text, the word count, the ⋯ menu and the panels are about the document the cursor is in**
   ([0148](0148-a-folder-as-one-text.md)). *Built.*
3. **A saved web page opens as a page**, nothing in it run ([0178](0178-panes-and-tabs.md),
   [0179](0179-an-item-whole-in-the-main-area.md)): an `.html` file of the workspace, and a snapshot of Zotero's. *Built.*
4. **A Zotero note that is no item's has a page of its own** (0179). *Built.*
5. **An item is dragged from one map to another**, in the pane beside ([0607](0607-items-and-categories-in-place.md)). *Built.*
6. **A PDF's comments are listed newest first**, if you like ([0214](0214-reading-pdfs.md)). *Built.*
7. **An icon is found by its meaning** ([0413](0413-a-documents-icon.md)). *Built.*
8. **A document not yet in the history has its file's own dates in a set** ([0166](0166-a-sets-columns-from-history.md)). *Built.*
9. **The files a run's output was made from are offered beside it** ([0081](0081-what-outputs-were-made-from.md)). *Built.*
10. **A component from a repository can be kept at a version** ([0925](0925-your-components-from-a-git-repository-or-a-zip.md)). *Built.*
11. **The first and closing screens are in your language** ([0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md),
    [0412](0412-closing-shows-it-is-at-work.md)). *Built.*
12. **A visitor's comment copied into the workspace** ([0268](0268-pages-published-from-a-server.md)): not built. Visitors
    cannot comment yet (0268's step 4), so there is none to copy. It stays open there, to be built with that step.
13. **A reading response whose source is not in its project's library says so in the list too**
    ([0600](0600-a-khaani-projects-zotero-group.md)), as under its title since
    [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md). *Built.*
14. **Edit › Select All, chosen with the mouse, takes a document's title alone** ([1121](1121-nothing-moves-as-it-opens.md)). *Built.*
15. **No selecting across documents in a folder's text** (0148): each is an editor, and a file, of its own. *Decided
    against; nothing to build.*
16. **No locked pane** (0178): a peek and a window of its own do it. *Decided against; nothing to build.*
17. **No several people signed in at once in one browser** ([0173](0173-each-person-their-own-storage-in-a-browser.md)): a
    browser's own profiles do it. *Decided against; nothing to build.*
18. **Kuraa Notes is not on the Mac App Store** ([0636](0636-kuraa-notes-released-with-kuraa.md)): the download updates itself. *Decided
    against; nothing to build.*
19. **No system notification about a recovery key not saved**
    ([0949](0949-a-recovery-key-not-saved-waits-for-you.md)): the notifications' list has it. *Decided against; nothing to build.*
20. **A collection's documents open as one text** (0148): *Open together* on a saved search
    ([1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md)). *Done there.*

## How

- **A folder's view says which of its documents is worked in** (`FolderTabFrame.worksIn`, `shell.tabs` 2.7), given the
  editor's own document (`EmbeddedEditor.document`, `editor.embed` 1.3). The window then treats it as the document open.
  Until the cursor is in one, there is none.
- **A saved web page is a format, shown as it is** (`format-webpage`), in a frame. The frame's sandbox runs no script and
  sends no form, and its origin is its own. A policy put in the page asks nothing of the web, so opening a page tells no
  one. Pictures and styles kept in the page show; those it left on the web do not. Its links open in the browser.
- **An item dragged to another map** is an edit in each: put in one, then taken out of the other, if the shape of the
  second let it in.
- **Icons' meanings** are Lucide's own tags, in English, kept in the repository for the version of `lucide` used
  (`dev/scripts/lucide-tags.mjs`, run when it is raised), and read only as the picker is searched.
- **A file's own times** (`WorkspaceContext.fileTimes`, `kuraa.host` 6.16) are this device's: a copy made here is as old
  as its copying.
- **A component kept at a version** has its tag in its source, beside the branch it goes back to. *Version*, on its row,
  lists the repository's tags, newest first. One chosen, older or newer, is taken as an update is. Nothing newer is
  offered while it is kept. In `kuraa components`, `--branch` takes a tag too.
  A tag with a message of its own is not a commit but names one, and a fetch is checked from that commit: until now a
  fetch that brought one was refused.
- **The first words are the page's to say**, as it has the language's packs: as it opens it keeps them in the browser
  (`kuraa:first-words`), and hands an app those of its own pages, kept in the app's data (`words.json`). In English
  nothing is kept, and each page says its own. They are in the language Kuraa was last opened in.

## Known limits

- An item dragged between maps takes two Undos, one in each.
- A shown web page does not keep its place, and ⌘F with the cursor in it is not Kuraa's.
- A snapshot of Zotero's kept as several files (before Zotero 6) is not drawn, and says so.
- The title's Select All is the title's alone in Chrome, Safari and the apps; Firefox's menu is as it was.
