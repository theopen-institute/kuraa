---
status: done
area: sync
changes: [0809, 0818, 0822]
---
# 0823 · What is kept found again: edits for a file gone, notes deleted elsewhere, a component's own choices

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0973](0973-the-rest-of-the-audit-closed.md) and [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), the last of what the review of where Kuraa could lose or damage work
(0809) left open; built.** Three places where something kept could not be found again, or could be lost.

## Decided

1. **Edits kept for a file no one opens again are written where they can be found** (built). Edits a host keeps (its
   journal, 0809, and what it keeps as it stops) are read back when the file's room next opens. Two cases left them in
   the room cache unseen, for good:
   - the file renamed or deleted in another program while no host ran;
   - its branch gone.

   Now, as the host starts, each kept entry is looked at (`RoomClosing.keepOrphaned`):
   - **A new document's** (a draft, 0097: no file yet) is written as the file it was to become. A kept entry now says
     when it is a draft (`draft`, in the journal's head and in what is kept); one from before says nothing, and is taken
     for a file's.
   - **Any other's** is written beside where the file was, as `name.unsaved.md`: the name `folderGone` gives what a
     room held when its file went. It is never written as the file itself, which someone took away; and an entry from
     before 0823, which cannot say it was a draft, is written beside too, never at its path.
   - **A branch gone:** beside where the file is on the branch checked out (`name.from-<branch>.md`).
   - **A file still there, or a branch still there and not checked out:** left to its room, as before.

   What is written there is committed as a file made outside the app is (0373), into the space its folder's readers
   have (0069).
2. **Notes another device deleted are kept by the notes app a while** (built). The notes app's host removed them
   outright (0822's *Later*). Its device has no Trash (it runs on Bare), so they are kept as Kuraa keeps what it puts
   away where there is none: in the workspace's own folder (`.git/kuraa/deleted-kept`), named for the day, for thirty
   days. They are linked aside before the notes are updated, as 0822 does.
3. **A component's own choices kept whole** (built). The components' files are caches, which their source gives again,
   but for one: where the reMarkable keeps its Kuraa folder (`folder.json`). Lost, a second Kuraa folder would be made
   on the tablet. The host kit already gives every part a file kept by a name and written whole (`kept`, through
   `writePrivate`), so no change to the kit is needed: the folder's id is kept there now. One kept in the cache before
   is moved there the first time it is read (`TRANSITION(0823, until 0.33)`). And a kept file that cannot be read for a
   disk's error now says so, rather than reading as nothing kept, to be written over (`readIfThere`, as 0809's stores).

## Settled with the owner (2026-12-15)

- *Put them back for everyone* (0822's *Later*): anyone who could delete the files may put them back. Still to build.
- Letting past versions go stays experimental for some time yet (0803): not asked again.
- The page keeps no copy of an edit until it is written (0809's *Not decided*): the host is in charge once it has it.
