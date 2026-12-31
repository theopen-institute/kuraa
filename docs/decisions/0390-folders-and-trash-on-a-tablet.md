---
status: done
area: research
changes: [0181, 0252]
---
# 0390 · Folders made and things moved to the trash on a tablet, from Kuraa

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0720](0720-files-dropped-on-a-tablets-folder.md) and [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).
<!-- /made -->

> Revises [0181](0181-devices.md) (*no call that moves, renames, changes or deletes is reachable*) and widens
> [0252](0252-a-tablets-pages-written-from-kuraa.md)'s switch from a device's pages to its library. Uses
> [0233](0233-the-devices-view-is-for-browsing.md)'s view of a device's library as the place to do it. The run
> contract's `run.devices` goes to 1.1. `PROTOCOL` and the feature contract are unchanged.

**Status: built; to be tried on the owner's tablet.** The owner, asked whether Kuraa could delete files and make
folders on a reMarkable, was told it could, that 0181 had kept it out on purpose, and asked two things: anywhere in the
library or only in Kuraa's folder, and moved to the trash or deleted for good. *"Anywhere in the library, trash only:
go ahead."*

## Why

0181 kept Kuraa narrow because a reMarkable pairing reaches everything in the person's cloud and cannot be made
narrower: Kuraa only added to its own folder. 0233 made the Devices view the place to browse the whole library, and
0252 let Kuraa write to any document's pages once the person switches that on. Tidying the library is the next thing a
person browsing it wants: a folder to put things in, and old things (sent PDFs pile up: each send is a new document,
0181) put away, without reaching for the tablet.

rmapi-js 15 (0277) already does both (`createFolder`, `trashMany`, in one write of the library's root, refused and
tried again where the cloud changed meanwhile), so this is a few calls and the view's controls, not a writer of our own.

## What is decided

- **Anywhere in the library.** A folder can be made at the top or in any folder, and any folder or document moved to
  the trash, not only in Kuraa's own folder.
- **The trash, never deleted for good.** *Move to trash* moves it to the tablet's trash, where the person takes it out
  again on the tablet. A folder goes with everything in it, as on the tablet (what is in it keeps its place in the
  folder, so taking the folder out brings it all back). Kuraa has no call that empties the trash, deletes for good,
  renames or moves anywhere else.
- **Behind 0252's switch, one switch.** Changing a device from Kuraa is one choice: Settings › Components › Devices,
  for each device, *Change it from Kuraa* (was *Edit its pages from Kuraa*): pages edited, folders made, things moved
  to the trash. Off by default; off, Kuraa changes nothing on the tablet but adding to its own folder, and the Devices
  view says where to switch it on. The core gives a device's `library.makeFolder` and `library.trash`, like its
  `pages.edit`, only while it is on (`devices-service.ts`). The pairing's words say so.
- **Asked first, saying what goes.** *Move to trash* asks, in the app's own dialog, naming the document, or the
  folder with how many documents and folders are in it; that nothing is deleted for good; where something going is
  linked here (a notebook linked to a document of this workspace, 0191; a PDF linked to a reference library's, 0251),
  that its link stops being kept in step; and, for Kuraa's own folder, that Kuraa makes it again at the next send.
  *New folder* asks the name.
- **In the Devices view's tree.** ＋ beside the device's name makes a folder at the top; each row has, on hover or
  focus (always on a touch screen), ＋ (a folder in it, for a folder) and a bin (*Move to trash*).

## What is built

- **`run.devices` 1.1** (`@kuraa/run-kit`): `DeviceLibrary.makeFolder?(name, parent)`, the folder as listed, and
  `trash?(ids)`, how many moved; both optional (a device that cannot), given by the core only while the switch is on.
- **`@kuraa/device-remarkable`**: `LibraryWriter` (`cloud.ts`), given to `KuraaFolder.makeFolderIn` and `trash`
  alone, as `PageWriter` is to `edit`: the narrow layer of 0181 keeps its shape, each way of changing the library a
  writer of its own. `trash` reads the library fresh, leaves out what is gone or in the trash already and what is in a
  folder also asked for, moves the rest in one write, and reads again and moves what changed on another device meanwhile
  (a few times). A folder's name is trimmed and at most 200 characters.
- **The Devices feature**: `POST library/folder` and `POST library/trash`, refused (403) while the switch is off;
  `GET library` says whether the device may be changed now (`changes`) and which of its notebooks are linked here
  (`linked`). `DeviceService.makeFolder` and `trash`.
- **Tests**: against rmapi-js's test cloud, a folder made at the top and in a folder; a folder and a document in it
  asked for together, the folder moved with it in it; nothing deleted for good; no document's file written; a write
  that raced another device tried again. In the browser, the switch off (no controls, where to switch it on said), a
  folder made in a folder, the confirmation's words, a cancel, and a document moved.

## Later, if wanted

- Renaming and moving between folders (the library has both, just as cheap); taking something out of the trash from
  Kuraa. *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).*
- Emptying the trash. *Decided against: that stays the tablet's.*
