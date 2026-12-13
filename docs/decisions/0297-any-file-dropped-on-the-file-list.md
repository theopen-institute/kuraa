---
status: done
area: interface
changes: [0209]
---
# 0297 · Any file dropped on the file list is added as it is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0571](0571-import-adds-any-file-and-create-in-plus.md).
<!-- /made -->

**Status: built; its open questions settled by [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md).** Revises [0209](0209-images-a-format-shown-as-they-are.md) (images dropped on the file list, the only
files it took) and follows [0116](0116-importing.md) (importing). No contract changes: the feature contract's
`NavigationContext.addFiles(folder, files)` (2.4) already gave the app every file dropped.

The owner: *"It should be possible to drop files other than images to the sidebar. Import is for more complicated
things."* Under 0209 a file dropped on the file list that was not an image was left out, and said, with *Import…
brings in documents*. But Import makes something else of what it is given (a Word document, a Scrivener project, a
Notion export or an Obsidian vault, each into a folder of documents); it is no way to keep a spreadsheet, a PDF or a
Markdown file as it is.

## What is decided

**Files dropped on the file list from the computer are added to the folder they are dropped on, whatever their
kind**, the folder chosen as for images (a folder's row; a file's row, the folder it is in; else the top):

- **Images as before** (0209): asked about in the images dialog, cleaned (0108), then added.
- **Any other file as it is**, byte for byte, with no dialog: the drop is the choice. A PDF, a Markdown or text file, a spreadsheet,
  a BibTeX file, anything the app opens, opens as it would had it been put there by another program; a kind the app
  does not open (an archive, say) is listed, as such files already are, to be renamed, moved or deleted. A
  Markdown file is not given the header fields a document made in the app has (0182's id): it is kept as it came, as
  a file copied into the workspace's folder is.
- **Named as it came** where every computer the workspace goes to can keep the name (`Budget 2026.xlsx`), else a safe
  one with its extension (`budget-2026.xlsx`); a name taken numbered as it is named (`Budget 2026 2.xlsx`); the same
  file already there under the name kept once. As 0209 names an image.
- **At most 50 MB a file**, where GitHub starts to warn of one: git keeps every version of a file for good, on every
  device the workspace goes to. A larger one is said, and left (the app says so before sending it; the host refuses
  it too). Images keep their 20 MB (0108).
- The host adds it as any new file (`POST /api/folder-files` → `createFiles`): only where this person may add files,
  into the space a file made there goes to, the other pages told, one commit (`Add file <path>`), the person credited.
  A file named as an image (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, the kinds cleaned) sent there is taken as one, cleaned or
  refused as 0209 has it.
- The other files are added first, then the images asked about; the first of them as they came (in the order dropped or chosen) that the app opens is opened. What
  could not be added is said, each with why.
- **A folder dropped is not added** (its contents are not walked): it comes to the page as a file that cannot be read,
  and is said so, with *Import… brings one in*.

**A folder's Add images… becomes Add files…**, the system's dialog for any files, several at once, then all as for
files dropped on the folder.

## Not decided

- **A dialog for large files.** Images have one (sizes to choose; what they add to the history). Other files have
  none, as nothing is to be chosen about them; what they add to the history could be said before a large one is added. *Settled by [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md).*
- **Folders dropped**, their files added as they are, with the folders between. *Settled by [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md).*
- **A file the app does not open, opened in the computer's own app** for its kind (the desktop app could), or
  downloaded from a browser. *Settled by [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md).*
