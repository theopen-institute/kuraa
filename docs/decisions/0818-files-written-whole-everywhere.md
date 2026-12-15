---
status: done
area: sync
changes: [0338, 0373, 0809]
---
# 0818 · Files written whole everywhere, and a folder emptied deletes nothing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0821](0821-deletions-made-outside-asked.md) and [0823](0823-what-is-kept-found-again.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), the fourth and last phase of the fixes 0809, 0814 and 0815 began; built.**
The review of where Kuraa could lose or damage work (0809) left upkeep for last:
- every whole file the host and the server write written as 0338 writes one, and kept so;
- the Markdown round trip checked beyond the files the corpus holds;
- a drive taken away while Kuraa runs;
- a pass over what Windows does differently;
- whether Hocuspocus's own storage could take the place of the room cache.

Two of these found losses, closed here (3 and 2).

## Decided

1. **Every whole file written whole, and kept so by lint** (built). The host wrote nearly every file through
   `writeAtomic` (0338: written aside, on the disk, then renamed over), but about twenty places still called node's
   `writeFile`, which a stop mid-write leaves cut short, or empty where a disk writes late. Those that mattered now write
   whole:
   - a workspace folder's pointer to its history (`.git`, 0700): one left empty would make the folder seem to have none;
   - the devices held back from this one's own (0670): one read as empty would give them all;
   - `HEAD` set as a sealed workspace is joined;
   - a relay's kept key, and the server's recovery key for its accounts;
   - the note a retired server key leaves;
   - a published page kept once rendered: one cut short was served so from then on;
   - the hook a push runs;
   - the server's launchers and service files, written at each update.
   Hints and the DHT's nodes are written whole too, as they cost nothing. A rule of the repository's lint
   (`kuraa/write-whole`, in eslint.config.js) now refuses node's `writeFile` and `writeFileSync` in the host's and the
   server's code. Where nothing is lost by them, the line says why in its disable comment: a render's or a converter's
   input made afresh in a folder of its own, a lock, a mark, an archive about to be unpacked.
2. **What is unpacked is on the disk before what it replaces goes** (built). A server device's copy, opened from its
   sealed copy as its person comes back (0073), was unpacked, marked plain, and the sealed copy deleted, none of what was
   unpacked synced: a power cut just after could leave its files empty, and nothing sealed to open again. Now what is
   unpacked is synced first (`syncTree`, made of 0814's step 3 and now the host's to share). A self-update's new version
   is synced the same way before it is named the one to run. The marks it keeps were already written whole.
3. **A folder emptied by no one's choice deletes nothing** (built). Files deleted outside the app are committed (0373),
   to reach every device. A folder can, however, be emptied at once, with its history still to hand:
   - a disk taken away, which on Linux leaves its mount point empty;
   - a sync program clearing the folder a moment;
   - the folder itself gone.
   Every file then read as deleted, and the deletion of them all was committed and synced, on every device. Now, where
   more than one file is gone and `.kuraa/format.json` is gone with them, no deletion is committed. Every workspace has
   that file since 0208, and nobody deletes it with their documents. The files are looked at again every thirty seconds,
   and once they are back, nothing has changed. The log says so once.
   Separately, a file that could not be looked at (a disk's error, a network drive dropped, too many files open) was
   taken for deleted; it is now looked at again instead. Only a file the disk says is not there counts as gone.
4. **Windows** (built). Syncing a history moved to another disk (0814) opened each file to read, and Windows syncs only
   a file opened to be written, so the move failed there. Files are now opened to be written. A read-only one, which
   cannot be opened so (git's objects are), is left to the disk, never a reason to fail the move. A room's journal
   (0809) is removed with retries, as Windows refuses to remove a file a virus scanner or the search indexer holds a
   moment. The rest of the write paths (`writeAtomic`'s rename, waited for where a file is busy; the links 0809 and 0815
   make, which a disk without them goes without) behave on Windows as elsewhere.
5. **The Markdown round trip checked over files nobody wrote down** (built). The format suite checks each file of its
   corpus. A property test now does the same over Markdown made at random from Pandoc's constructs (headings, lists,
   quotes, code, maths, divs, tables, notes, citations, raw HTML, a header, and stray markup characters):
   - a file opened and saved untouched comes back byte for byte, through a room too;
   - an edit to one block changes nothing before or after it;
   - what is written anew reads back as itself.
   It passed over 20,000 files (200 a run in CI; `KURAA_FUZZ_RUNS` for more).
6. **Hocuspocus's storage not taken in place of the room cache** (decided). Hocuspocus offers a hook called with a
   document's state now and then (`onStoreDocument`, debounced; its Database extension keeps the state in a database).
   How lasting the store is stays the caller's either way. Kuraa's durable form is the file in git, not a state in a
   database beside it, which would only be one more copy to keep in step. The journal (0809) has every edit on the disk
   within 100 ms, closer than Hocuspocus's two to ten seconds; and what the room cache adds (a room's text kept while it
   cannot be written, the files written and not yet committed) is about git, not the document. The session keeps
   Hocuspocus's debounce setting, as it still decides when a document is unloaded.
7. **libgit2's pin** stays the release's: the patch changed (0804, 0809's `enableFsync`), and `pnpm release` refuses a
   commit whose es-git is not pinned until the *Dependency: libgit2* workflow has built and pinned it (0408).

## Later

- Components write their own files (caches, mostly: the reMarkable library's list, Zotero's, read-aloud's passages)
  with no `writeAtomic` to hand, as the host's is not in their kits. A torn cache is read again from its source, but the
  reMarkable folder's id (`folder.json`) is not: lost, a second Kuraa folder could be made on the tablet. Offering a
  whole write in the host kit is a change to the kit (0434). *Done in [0823](0823-what-is-kept-found-again.md), with no
  change to the kit: the host kit's `kept` files are written whole already, and the folder's id is kept there now.*

## Not decided

- Whether files held as gone (step 3) should be said in the app, not only in the log: a person who deleted
  `.kuraa/format.json` by hand, with documents, would see those deletions wait until the file is back. *Settled by [0821](0821-deletions-made-outside-asked.md): many deletions are asked in the app, and the sign is no longer used.*
