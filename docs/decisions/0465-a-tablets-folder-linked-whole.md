# 0465 · A tablet's folder linked whole, or the whole tablet

> Widens [0191](0191-outside-data-viewed-copied-or-linked.md) (a link is one document's) to a folder of documents,
> declared once; keeps 0191's *kept in step by its linker alone* and
> [0252](0252-a-tablets-pages-written-from-kuraa.md)'s typed text both ways. Uses [0233](0233-the-devices-view-is-for-browsing.md)'s
> Devices view as the place to make one. `kuraa.host` goes to 6.1 (`rename`, `remove`, `setHeaders`), `devices.kinds`
> and `devices.devices` to 1.1. `PROTOCOL` is unchanged.

**Status: step 1 built.** The owner asked (2026-12-07) whether the whole contents of a device could be linked: *"a
folder called 'my remarkable' that is a managed point with a constant, updated 1-to-1 correspondence between the
device contents and the workspace folder … available for both the full device and for a specific folder, per user
preference."* Told that it was feasible, that the reMarkable cloud's listing is content-addressed (so a round with
nothing changed costs about one request), that linking every notebook one by one as links stood would not scale, and
which choices it raised, they said to go ahead. The choices below are the ones proposed then.

## Why

A notebook could be linked (0191), and the Devices view browses the whole library (0233), but a person whose notes
live on the tablet wants them in the workspace as they are, searchable, in its history, compiled and exported with the
rest, without linking each one and without new notebooks being left out. That is still a link in 0191's sense, a
person's own act, kept in step by their Kuraa alone: one act for a folder rather than one per document.

What made one-by-one links unfit for hundreds of notebooks was found in looking: each round (every two minutes) read
every linked notebook's pages from the cloud, and every linked document's committed text from git, whether either had
changed or not. Those are fixed here for every link, a folder's or not.

## What is decided

- **A folder link.** Any folder of a device's library, or the whole library, linked to a folder of the workspace,
  named by the person (*My reMarkable* for the whole tablet, else the folder's name). Made from the Devices view: the
  link button beside the device's name (the whole library), or on a folder's row. A folder of the workspace holds at
  most one link, and a device's folder is linked at most once in a workspace.
- **Declared in the folder, as a document's link is in its header.** `.kuraa-link` in the workspace's folder (an
  app's file about its folder, 0093: not shown, not searched) names the device, the device's folder (`''`: the whole
  library) and its name, who linked it (`kuraa-linked-by`, `kuraa-linked-by-id`, as 0191's), and the notebooks left
  out of it (below). It moves with its folder and says the same to everyone in the workspace.
- **Each document is linked as 0191 links one**, its header naming what it is (`kuraa-remarkable-notebook`, or
  `kuraa-remarkable-document` for a PDF or an EPUB), who linked it, and the folder link it came by
  (`kuraa-remarkable-folder`: the device folder's id, `''` for the whole library). So a document keeps its link
  wherever it goes, and the banner above it says it is linked with its folder.
  - **A notebook** is a linked document, as before: its body and drawings made again when it changes on the tablet;
    its typed text sent back where the person lets Kuraa change the tablet (0252), its handwriting the tablet's.
  - **A PDF or an EPUB** is a small document naming it, never its file: a tablet's books and papers run to gigabytes,
    which git would carry to every computer and phone. Opened from Devices, as any of the library's documents. (Its
    highlights written into it is later, if wanted.)
- **What is where: the tablet decides (step 1).** What is added to the device's folder, renamed, moved within it, out
  of it or into its trash is followed in the workspace's folder: a document made, renamed (its title too), moved or
  removed (the host's delete: undoable, 0397; only once missing from two listings running, so that one leaving an item out takes nothing away); a device folder renamed is the workspace folder renamed, in one move. A
  document renamed, moved or deleted *here* is put back as the tablet has it at the next round. A document made in the
  linked folder here is the workspace's own, left alone and not sent.
  - Step 2, later: those changes sent to the tablet instead, while the person lets Kuraa change it (rmapi-js moves,
    renames and trashes; a document made here sent as a notebook of typed text).
- **Names.** A document is named as any document is from its title (`pathForTitle`); a folder by `folderName`. Two of
  the tablet's items with one name in one folder get a number, kept by the one that had the name. Kept where it is
  while its name and folder on the tablet stay the same.
- **Unlinking.** A document of a folder link unlinked from its banner becomes a copy (0191), and the folder link
  leaves its notebook out from then (`left`), so it is not brought in again. The folder unlinked (from the Devices
  view) leaves every document as a copy, its link fields taken out, in one commit; nothing is removed.
- **A notebook linked already** (one by one, anywhere in the workspace) is not brought in a second time: it stays where
  it is, linked as it was.
- **Only its linker keeps it in step**, on any of their computers paired with the device (a notebook needs no taking
  over, 0191). Anyone else sees the documents and the banner, and their Kuraa leaves them alone.
- **Shared workspaces.** Linking says that everyone who reads the workspace will see what the folder holds.

## Cost

- **A round with nothing changed** lists the library once (one request where the root's hash is the same: the
  library's copy of its small files is kept by hash on this computer, across restarts) and reads nothing else, from
  the cloud or git. What a round reads grows with what changed, not with how much is linked.
- **Linked notebooks, a folder's or not:** a notebook's pages are read only when it changed (its version), or once
  where what is in step with it lacks them and Kuraa may write to it; a document's committed text only when it was
  committed, merged or changed on disk since the last round (and in a host's first round).
- **What each document is** (a notebook, a PDF, an EPUB) is read once per version of it, from the same kept copy.
- **The first fill** brings in ten documents a commit, as many commits as there is time for in a round (five minutes),
  then goes on at the next: a whole tablet takes some rounds, resting as 0287 has it when reMarkable asks Kuraa to slow
  down, and picks up where it stopped after a restart (what is there is not brought in again).

## What is built (step 1)

- **`kuraa.host` 6.1** (`@kuraa-writer/host-kit`): a workspace part's `rename(from, to, o?)` (any file or folder the
  person may change, its own files and companions with it, references following, as the file tree renames; `title`
  sets a document's title in the same commit), `remove(path, o?)` (as the file tree deletes, undoable) and
  `setHeaders(changes, o?)` (several documents' headers, one commit). `may`: `workspace.move`, `workspace.delete`,
  `workspace.header`. The routes' rename and delete are the host's `renameFile` and `deleteFile`, which these call.
- **`devices.kinds` 1.1**: `LibraryEntry.version` (another once anything of it changed), `DeviceLibrary.formats?(ids)`
  (what each document is). `@kuraa-writer/device-remarkable` gives both.
- **The Devices feature**: `folder-links.ts`, its round run before the linked notebooks' each round; routes `GET
  folder-links`, `POST folder-link`, `POST folder-unlink`; `DeviceService.folderLinks`, `linkFolder`, `unlinkFolder`
  (`devices.devices` 1.1); `GET library`'s `folders` (each linked folder and where). The banner's words for a document
  linked with its folder, and for a PDF's or an EPUB's.
- **Tests**: the folder round against a fake device's library (made, renamed, moved, trashed, put back, left out,
  unlinked; nothing read where nothing changed), and the linked notebooks' round reading nothing unchanged.
