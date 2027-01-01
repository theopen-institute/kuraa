---
status: done
area: research
changes: [0390]
---
# 0720 · PDFs and EPUBs dropped on a tablet's folder in the Devices view

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> Widens [0390](0390-folders-and-trash-on-a-tablet.md)'s changes to a device's library (folders made, things moved to the
> trash) with a third: a file of the computer added in any folder. Uses [0233](0233-the-devices-view-is-for-browsing.md)'s
> view of the library as the place to do it. `devices.kinds` and `devices.devices` go to 1.2.

**Status: built; to be tried on the owner's tablet.** The owner asked whether a PDF could be uploaded to the reMarkable
from the Devices sidebar. It could not: Kuraa sent only what it makes (a document or a book rendered, a reference
library's PDF), always into its own folder, and a PDF on the computer went by reMarkable's own app. Offered a drop on a
folder or a ＋ menu item: *"yes, add drop onto a tablet folder"*.

## What is decided

- **Dropped on a folder, or on the device's name for its top.** Files dragged from the computer over a folder's row in
  the Devices view show it as where they would go; dropped, each is added in that folder, one after another, a line
  under the device's name saying which is being added. The folder opens to show them. Dropped on the device's name,
  they go at the top of its library. A document's row takes no drop (where it would go would not be where it is shown).
- **PDFs and EPUBs, told by their bytes.** What the device takes (`DeviceSend.formats`; a reMarkable: both). The page
  sends only files named or typed as one; the host tells each by its bytes (a PDF's `%PDF-` within its first kilobyte, an
  EPUB a zip saying so first, or one named `.epub`) and refuses anything else in words, so a file named `.pdf` that is not
  one is never sent. At most 64 MB, as much as a route takes; a larger one is said, not sent.
- **Named as the tablet shows a document**: its file's name without its extension, at most 200 characters. Never
  replaces: a name already there is another document beside it, as a send is (0181).
- **Behind 0390's switch.** Adding anywhere but Kuraa's own folder changes the person's library, so it is one of the
  things *Change it from Kuraa* allows; off, a drop says where to switch it on and sends nothing. The switch's words
  say it adds files too.
- **One notice for a drop**: what was added, what would not be taken, and what failed, together, since one notice is
  shown at a time.

## What is built

- **`devices.kinds` 1.2**: `DeviceLibrary.add?(name, file, format, parent)`, given by the core only while the switch is
  on, as `makeFolder` is (`broker.ts`).
- **`@kuraa-writer/device-remarkable`**: `LibraryWriter.addDocument` (rmapi-js's `createDocument` into a folder at its
  version, or the top), given to `KuraaFolder.addFileIn` alone; a folder gone refused in words.
- **The Devices feature** (`devices.devices` 1.2): `POST library/file` (the file's bytes, its name and folder in the
  query), refused (403) while the switch is off; `GET library` says whether files may be added now (`adds`);
  `DeviceService.addFile`. `added-file.ts` tells a file by its bytes and names it.
- **Tests**: what a file is by its bytes and what it is named; against rmapi-js's test cloud, a PDF added at the top and
  in a folder, an EPUB in a folder, a name already there left as it was, a folder gone and no name refused. In the
  browser, a drop while off (nothing sent, the switch named), and on: a PDF added in Books, a text file and a file named
  a PDF that is not one said in the one notice, and a drop on the device's name adding at its top.

## Not decided

- **Kuraa's own folder without the switch.** Kuraa adds to its own folder with the switch off when it sends (0181); a
  drop there could too, through the device's `send`, but a drop anywhere is one rule for now. *Decided against in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- **A ＋ menu item to pick files**, for a touch screen with no drag from a file manager (a phone): not asked for yet.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

## Later

- **Larger files**: sent in parts, as Import sends a large file, were 64 MB too little. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
