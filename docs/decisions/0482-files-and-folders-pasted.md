---
status: done
area: interface
---
# 0482 · Files and folders pasted

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1111](1111-ten-more-open-questions-answered-again.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: built.** Asked for by the owner (2026-12-07): *"You should be able to copy and paste whole documents or
folders into kuraa."* Follows [0297](0297-any-file-dropped-on-the-file-list.md) and
[0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md) (files and folders dropped on the file list) and
[0378](0378-a-new-document-where-you-are.md) (where ＋ makes a new document). No contract changes.

Files and folders reached a workspace only by a drop on the file list or a folder's **Add files…**. Copying them in
the Finder (File Explorer, a file manager) and pasting them into the app did nothing.

## What is decided

**Files and folders copied on the computer and pasted (⌘V, Ctrl+V, Edit › Paste) are added as dropped ones are**:
each file as it is, a folder with its files where they were in it (hidden ones left out), its name numbered where the
folder has one like it, images on their own asked about in the images dialog, large or many asked about first, at
most 2,000 a paste, each lot one commit, the first that the app opens opened. All of 0297 and 0301 holds for them; it
is the same code, given the clipboard's items in place of the drop's.

**Where they go:**

- **On the file list** (a row of it has the focus, as a click or the arrow keys give it): where a drop on that row
  would put them, into a folder's row; on a file's row, its folder; below the rows, the top. A folder pasted on a
  document set's row (0149) goes beside it, as a dropped one does.
- **Anywhere else that is not text**: where **＋** makes a new document (0378), the folder shown in the active pane,
  else the open document's folder, else the top.
- **Not** in text, a field or a dialog: a paste there is theirs, as before. A picture pasted into a document is still
  the document's (0108); a file that is not a picture, pasted in a document's text, is not added to the workspace.

**Nothing native.** WebKit in the desktop app on a Mac gives a paste of files copied in the Finder as it gives a
drop: a `File` for each, and an entry for a folder (`webkitGetAsEntry`) that can be walked while the paste goes on,
the files in it read after. Tried in a WKWebView on the owner's Mac, with ⌘V on a focused row and on the page with
no focus: Paste is enabled outside editable text, and the paste event reaches the page with the files, nested folders
walked and read. Other browsers give what they give; a folder one cannot walk comes as a file that cannot be read,
said so (0297).

The page's listener is heard last (`pastedFiles.ts`), after the file list's own (`FilesView`) and any place that takes
a paste, and takes only a paste that carries files, so pasted text goes where it always went.

## Not decided

- **Copy within the app**: ⌘C on a row of the file list, then ⌘V on a folder, to make a copy of a document or folder
  in the workspace (or another workspace); and ⌘C on a row putting the file on the computer's clipboard, for the
  Finder, as 0469's drag out does. *Done in [1111](1111-ten-more-open-questions-answered-again.md)* within a workspace; the rest is left open there.
- **A file pasted in a document's text** (not a picture) added beside the document and linked from the text. *Done in [1111](1111-ten-more-open-questions-answered-again.md).*
- **Paste** in a folder's menu: a page can read only text and pictures from the clipboard when asked, not files, so
  it would need the desktop app to read them for it. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md), by the system’s own Paste.*
