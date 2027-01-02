---
status: done
area: formats
---
# 0543 · An image copied

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) and [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md).
<!-- /made -->

**Status: built.** Asked for by the owner (2026-12-08): *"When an image in a page is selected, it should be possible to
copy it and paste it elsewhere."* Follows [0108](0108-images-in-git.md) (images pasted, through the images dialog),
[0109](0109-a-documents-own-files.md) (a document's own files), [0448](0448-images-cropped-the-picture-kept-whole.md)
and [0449](0449-images-turned-a-quarter-at-a-time.md) (crop and turn kept beside the picture). `kuraa.format` 4.3:
`WorkspaceFiles.imageFile`.

An image selected and copied put only the editor's HTML on the clipboard: an `<img>` whose address was the document's
own (`report.md.files/plot.png`), which no other app could load, and which pasted into a document in another folder
pointed at nothing.

## What is decided

**⌘C (⌘X, Edit › Copy, Edit › Cut) on a selected image** puts on the clipboard:

- **its picture, as it is shown**: cropped and turned as the document says, as a PNG (the one kind of picture every
  engine's clipboard takes; a PNG neither cropped nor turned is its file as it is). For apps that take pictures: an
  image editor, Preview's *New from Clipboard*, a chat, a slide.
- **HTML holding that picture** (`<img src="data:image/png;base64,…">`), for apps that take HTML first (a mail, a
  Google Doc, Word), and, on the same `<img>`, what Kuraa reads back (`data-kuraa-image`): the file's path in the
  workspace, a fingerprint of its bytes, its description, title and attributes (width, place, crop, turn, label).
- **its Markdown as text** (`![The coast](report.md.files/blue.png)`), for where only text goes; pasted in a code
  block, that is what comes.

**Pasted into a document** (the Pandoc editor's, 0108's paste):

- **of the same workspace** (its file is there, with the bytes the fingerprint says): **the same file**, its address
  written from the new document (`../report.md.files/blue.png`), sized, cropped, turned and described as it was. No
  dialog and no new file: cut and paste moves an image, copy and paste shows it twice.
- **of another workspace** (or the file is gone or changed): **its picture, as it was shown**, added as any pasted
  picture is, through the images dialog, its description and title given, its width and place kept, its crop and turn
  not (the picture already has them).
- An image at a web address or held in the document (`data:`) is pasted as it was, anywhere.

**The clipboard is written twice.** At once, within the copy's own event, what that event can hold: the HTML Kuraa
reads back (no fingerprint, the image at its address) and the Markdown. Then, written at once with the asynchronous
Clipboard API but given as it is made, the picture, the HTML holding it and the Markdown, in its place. WebKit lets a
page write to the clipboard only during the person's gesture, and an `image/png` only that way (a copy event's
clipboard holds text alone); the picture and HTML are promises, as WebKit and Chromium take them. Where the engine
refuses, or the picture cannot be had (an image at a web address: its server's, not ours to read), what was written at
once stays, and Kuraa still pastes the same file where there is one by that path.

**An image's own bytes from the workspace (`kuraa.format` 4.3).** A format's editor reached a workspace image only as an
address to show it at (`WorkspaceFiles.imageUrl`, an object URL), which the page's policy does not let it read back
(`connect-src` names hosts), and a component that fetches is taken to reach the network (0417 §9). So `WorkspaceFiles`
gives the file itself, `imageFile(path)`, optional (absent on a page of 4.2 or older), as the page reads it from the
host. Where it is absent the picture is not given, and a paste knows the file by its being there. An image held in the
document (`data:`) is decoded where it is.

**A fingerprint, not a workspace's id**, tells one workspace's file from another's of the same name (two workspaces
each with `pasted-2026-12-08.png`): nothing about workspaces had to be told to a format, and a workspace copied whole (0376) pastes the same
file too. It is cyrb53 over the bytes and their length, computed in the page from `imageFile`; read again on paste from the
workspace's file, so a file changed since the copy is taken as another's.

## Not decided

- **Text and images copied together**: a selection of text holding images still gives the editor's HTML, the
  images by the document's addresses, pasted into another folder pointing at nothing. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- **Copy image** on the image's bar or a right-click menu. ⌘C and Edit › Copy only, for now.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md), in the right-click menu.*
- **Dragging an image out** of the text to another app (0469 drags workspace files from the file list).
  *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).*
- **Tried in a browser's tests only** (Chromium, WebKit, Firefox, the clipboard stood in for), not yet in the desktop
  app against other apps. Should WebKit's clipboard drop the `data-kuraa-image` attribute from the HTML it was given,
  a paste into Kuraa would take the picture on the clipboard as any pasted picture, through the dialog: a copy of the
  file, not the file. *Done in [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md), by a test of the desktop app that CI runs.*
- Whether the desktop app's **Edit › Copy** clicked with the pointer counts as the person's gesture for WebKit's
  Clipboard API as ⌘C does: if it does not, it puts the HTML and Markdown on the clipboard, not the picture. *The test of
  [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md) says which, in CI's report.*
