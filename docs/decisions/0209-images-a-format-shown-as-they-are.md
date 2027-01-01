---
status: done
area: formats
---
# 0209 · Images: a format shown as they are, added to a folder, opened from a document

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0297](0297-any-file-dropped-on-the-file-list.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: built; files of any kind dropped since [0297](0297-any-file-dropped-on-the-file-list.md)** (stage 1: images shown and added; revised: added by a folder's **Add images…**, and put in a
document by a drop with ⌥, below). **Editing images: not decided** (below). Adds to
[0198](0198-pdfs-a-format-shown-as-it-is.md) (shown types), [0108](0108-images-in-git.md) (images cleaned and the
dialog) and [0109](0109-a-documents-own-files.md) (a document's own files). The feature contract is **2.4**
(`NavigationContext.addFiles`) and the format contract **1.1** (`EditorUi.openFile`), **1.2** with the revision
(`FormatCommands.insertFile`).

The owner asked whether an image should be a format of its own: *"Down the line, this could include some editing
functions? Now, images can be embedded in docs, but it could also be possible to treat them as docs in their own
right."* The answer given: yes, in two stages. First images shown as they are, as PDFs are (0198 named images as the
next shown type); editing later, as a decision of its own, since it is neither a shown type (never edited) nor a
document type (text, rooms, merges). The owner: *"Yes, start."*

## What is decided

**Images are a shown type**, `@kuraa/format-image` (`imageFile`, id `image`), in `standardTypes` after PDF and listed
in Settings › Components › Document formats as **Images**, a host having it as it has the others (0201). It claims
files by name: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`, the kinds every engine the app runs in draws (the
desktop app's WebKit too); not HEIC or TIFF. Its `mediaType` is `image/*`: a shown type's media type may be a family
now. The host knows it in the places 0198 says (the file list gives an image its type, unread; the formats; its bytes
from `/api/raw`, with the type and the policy they already had). An image in the file list has its icon (a picture in a
frame) and opens on a click, in a tab, as a PDF does.

**An SVG stays Text's** (changed by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md): it opens as its picture, its code a step away)**.** `.svg` is claimed by Text (as XML) and a document type wins a file. So an SVG still opens as
its code, edited together and merged by lines; the image format shows one only on a host that lacks Text. Shown as a picture
it would lose both, and nothing in the app could change it. Whether an SVG should open as its picture with its code
one step away is left open (below).

**Its view** (`@kuraa/format-image/view`, `ImageFile.vue`) fetches the file and draws it with an `<img>` (so nothing in
an SVG runs) on a checkerboard where it is see-through:

- **Whole** at first: fitted to the pane and never made larger than its own size; **100%** its own size (one pixel of
  the image to one CSS pixel), the pane scrolling; **− +** a quarter at a step, passing through 100%; ⌘ or Ctrl with
  the wheel, or a pinch, about the pointer. The keys − + 0 (whole) 1 (100%) while the pane has the focus.
- Above it: its name, its size in pixels, its kind and how large its file is (`3000 × 200 · PNG · 1.2 MB`), in the
  dialog's words for sizes; and the zoom.
- Its fetch stopped if its tab is closed first; a failure said, with **Try again**; a file the engine cannot draw
  (damaged, or a kind it does not know) said so.

The file menu no longer offers **Document settings** for a file shown as it is (a PDF had it, with nothing to set).

**Images dropped on the file list from the computer are added to the folder they are dropped on** (a folder's row;
a file's row, the folder it is in; else the top), as files of their own:

- The same dialog as for an image pasted into a document (0108): each with how large it is as kept, what is removed
  from its file, smaller sizes to choose, and what they add to the workspace beside its history; without a
  description (a file of its own has nowhere to keep one), its last line saying that what is added stays in the
  history even if it is deleted.
- The host adds it as it adds any new file (`POST /api/folder-images` → `createFiles`): cleaned again (it does not
  trust the page), only where this person may add files, into the space a file made there goes to, the other pages
  told, one commit, the person credited.
- **Named as it came** where every computer can keep the name (`Bay at dusk.jpg`, its extension its kind's), else a
  safe one (`bay-at-dusk.jpg`, as 0108 names a document's images); a name taken is numbered as it is named
  (`Bay at dusk 2.jpg`, `bay-at-dusk-2.jpg`); the same picture already there under the name is kept once. A document's
  images keep 0108's safe names: they are written into its text.
- The first added is opened. What is not an image is left, and said (*Import… brings in documents*).
- The file list asks the app through the feature contract, `NavigationContext.addFiles(folder, files)` (`@since
  2.4`), as it asks for a new file or folder: the dialog and the host are the app's.

**A document's image opens from it** (0109's own files are hidden from the file list, so it had no way there): its bar
has **Open** where it is one of the workspace's files, and ⌘-click (Ctrl-click) opens it, as a link is opened. The
editor asks through `EditorUi.openFile(path)` (editor-kit), which the client gives a live document's editor; it opens
the file where a click in the file list would.

## Revision: chosen from a folder's menu, and put in a document

The owner, of the next steps suggested (a workspace image put in a document by a drag; **Add images…** in a folder's
menu): *"do 1 and 2 together."* An image of its own is worth having where more than one document shows it, which
needed a way into a document; and a drop is not the only way to give the app files (nor one a keyboard has).

**Add images…** is in a folder's menu and the top level's (and so ＋'s), after New folder: the system's dialog for
choosing files, images only, several at once, then all as for images dropped on the folder (the dialog, the host, the
first opened). It is the core's menu; the file list needs nothing new.

**An image dragged from the file list and dropped on a document's text with ⌥ held is shown there**, as a document
dropped so is linked (0182): `![Bay at night](<../figures/Bay at night.png>)`, written relative to the document as
0109 keeps every reference, described by its name as a dropped image with a name is (and described anew from its
bar). Without ⌥ the pane opens it, as before (0178). One rule for both: ⌥ puts what is dropped *in* the document.

- **Where it is taken**: the client takes the drop around the text (the editor's mount), not on it, where the links
  component already takes a document's; a place that does not take a drop passes it to the one around it, and only
  the innermost one acts, so a document is still linked, an image shown, and neither opened in the pane.
- **What is put in is the format's**: the client knows a file was dropped and where, not how its format writes an
  image. `FormatCommands.insertFile(path, at?)` (editor-kit, `@since 1.2`) gives the command putting the file in at
  a place (else in place of the selection), or none for a file the format puts nothing in for. Pandoc's takes the
  kinds a document's image may be by name (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`): an SVG too,
  which shown in a document is a picture whatever opens it on its own.
- Not offered in a document that may not be changed, nor in its Source view; a document is not put in itself.
- The image stays where it is, shared: nothing is copied into the document's own files (0109), and moving or renaming
  it in the app writes the reference again, as for any file it names.

## Not decided

- **Editing an image.** Crop, rotate, flip and make smaller would each write a whole new file, which git keeps for
  good (0108's cost), so a deliberate **Save** with the dialog's "adds X" and never as it goes; no live editing
  together, a conflict over one left to the person as for any file the app does not open. Cropping for one use belongs
  in the document that shows it, as its width and place do (0130), and adds nothing to the history. Neither is built. *Settled by [0448](0448-images-cropped-the-picture-kept-whole.md).*
- **SVGs as pictures** (above): shown, with their code one step away, or kept as Text has them. *Settled by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md): shown.*
- **Comments on a place in an image.** A PDF's passages have them since [0202](0202-highlights-and-comments-on-pdfs.md),
  through places its view names (`FilePlaces`, `FormatViewContext.offer`). An image's view names none: its places
  would be a point or a region, the shape devices' marks have (0181). A file's own versions in History are left with
  0198's. *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) for pictures.*
- **An image changed while shown** (written by another program, or pulled) is shown as it was until it is opened
  again, as 0198 has it for a PDF. The file list itself is told of changes with no document open since
  [0204](0204-a-change-feed-for-every-page.md)'s change feed, which the view could also listen to.
  *Done in [0204](0204-a-change-feed-for-every-page.md): a changed file on show is drawn again.*
