---
status: done
area: sync
changes: [0077, 1119]
---
# 1125 · What the people sim found, mended: words kept as the leading device goes, and thirteen more

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md), [1139](1139-a-document-in-a-space-is-renamed-as-any-other-is.md), [1142](1142-what-one-side-went-on-with-follows-the-other.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> After the first night of [1119](1119-people-simulated.md), the owner: *"fix all remaining bugs observed"*.

**Status: asked for by the owner (2026-12-31); built.**

## What is decided

1. **Words the leading device never had are this device's to save.** Of the devices in a document, one leads
   ([0077](0077-one-leader-per-room.md)) and writes its file; the others leave that to it. A device that led nothing let
   go of its room as the document was closed, renamed, deleted or the app quit, on the word that the leader had
   everything; with the leader just gone, no one did, and the words were lost. Now it asks the leader first. No answer,
   or an answer that lacks some, and it leads the room itself, writes the file and commits it. It asks nothing where it
   may not change the document.
2. **A rename that arrives over words not yet written takes them along.** They were written under the old name, and the
   document was there twice. They are now merged into the file where the commit took it, however many renames on.
3. **Your comments go with the document's session.** As a session moved to another device, this one kept what it had last
   written of yours and compared it with a room not filled yet: all of them gone, so deleted for everyone as the app quit.
   They are written before the move, and what is compared begins anew after it.
4. **What arrives is stored parents first**: files, then the commits that name them, each after its own parents. A read
   in between found a commit whose parent was not there (`GET /api/peers` failing, *syncing with … failed: object not
   found*).
5. **A comment written as the app crashed is committed at the next start**, with its document or alone. The file was
   there and only its document was looked at.
6. **The search index is cleaned in one go.** MiniSearch cleans in the background by default, and a document taken out
   meanwhile broke it (*Cannot read properties of undefined*).
7. **On a touch screen, marks in the margin are a finger apart** (44 px), as they are wide there. A tap on one was its
   neighbour's.
8. **The sidebar opened over a document on a phone stays as that document is renamed by someone else.** It closed under
   the finger, since what was open had another name.
9. **A comment being typed is kept as its editor is made anew.** When a document's session moves, or it is renamed, its
   editor is replaced, and the box went with what was typed in it. The new editor opens it again at the same passage, if
   it comes within fifteen seconds and the words around the passage are as they were.
10. **A device that meets its session again takes in which commit the others' rooms hold.** A commit made while it
   slept was told only to the devices there. When it led in its turn, it took its own words in the file for someone
   else's change and put them in again: a sentence there twice. Each device already said its commit on meeting; now it is
   listened to. Found in the run made to check the nine above.
11. **A device whose person becomes known only as the workspace's membership settles reads it again then.** A document
    opened in a workspace's first second had no place for its person's comments, and they were in no file of theirs.
    Found by the third's test.
12. **A letter typed just as a merge with a conflict comes in stays.** The room's text was read, the commit it met looked
    up, and the merge made of the text as it had been: what was typed in between was taken out. It is now read again
    after the looking up. Found in the second run made to check these.
13. **A document whose opening did not reach the host is asked for again, by itself.** A browser drops what it has asked
    as its network changes, this computer's own host's too: the page said *Could not open* and stayed so until loaded
    again. Asked again at growing waits, to four seconds; beside Files it says the host is not reached, as before.
    Found in the second run too.
14. **A document renamed elsewhere just as it opens is followed to its new name.** Only those already in it were told
    where it went; a page still on its way stayed at *Opening…*. The host now remembers where the files of the rooms it
    closed went, and says so to a page that asks for one by its old name. The page asks when its file list no longer has
    the document it shows. Deleted, its tab closes. Found in the third run.

## Not explained

- One paragraph there twice in one document (*field-day-848*), again at its end, in the commit after another person made
  the paragraph above it bold, seconds before. No device took the lead then, so it is not the tenth above. What each page
  sent was not kept, so which device doubled it is not known. The sim's own check for doubled words will say if it comes
  again.
- One document that took more than five seconds to open, ten seconds after its laptop's lid was opened. Likely the page
  still reconnecting.

## Later

- **A conflict met again while its passage is still being written is kept inside a new one**, and that doubles at each
  exchange: one became 920 in half a minute. Merging was not changed here: the releases do it too. Found in the third
  run (seed 5, *grant-proposal*). *Done in [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md).*
- A comment saved in the moment before its document's room is replaced, and not yet sent to the host, is not carried into
  the new one, as unsent words are. Read in the code, not seen. *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
- Words caught half typed by a commit (*counted few* for *counted fewer*) are not known for the same as the whole ones, where
  two devices apart both commit what one of them typed: a stray half sentence stays beside the whole. It is the merge's to
  mend, which is every device's alike, so it goes with the next merge version, as 1087's change does. *Done in [1142](1142-what-one-side-went-on-with-follows-the-other.md), where they end so.*
- A document deleted within a second of the app opening: the notice with Undo went as the workspace's files came, before
  it could be pressed. Seen once in the third run. *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
