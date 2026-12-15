---
status: done
area: sync
changes: [0397, 0700, 0804, 0809]
---
# 0814 · Narrower losses closed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0822](0822-deletions-from-other-devices-put-away.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), the second phase of the fixes 0809 began; built.** The review of where
Kuraa could lose or damage work (0809) found, after the four that could lose anyone's, losses narrower in what they take
or when they happen. Each is closed here.

## Decided

1. **What a delete held is put away, never deleted** (built). A delete is held for undo (0397) until the workspace next
   opens, a day, or twenty deletes; then it was removed outright, and with it what no commit holds: a file git ignores,
   one too large to commit, one never told of. A move that failed part way removed the rest. Now each delete let go of
   is put away as a deleted workspace is (0545, `putAway`): to the system's Trash where the device gives one (the hub's
   platform, handed to each host as `trash`), else kept by Kuraa for thirty days (`deleted-kept`, beside the room
   cache), in a folder named for what was deleted, holding it at the paths it had.
2. **A save keeps a write made outside the app while it saved** (built). A save read the file (an outside change since
   it last looked is merged in first), then wrote it: something written there between the two (an editor saving, a
   sync program bringing another computer's version) was written over, and nothing noticed after, as the file then held
   the app's own text. Now the write says what it wrote over (`writeAtomicOver`: a link to the file made the moment
   before the rename), and where that is not what was read, it is kept beside the file as an outside version is
   (`name.outside-<time>`). References rewritten after a move do the same.
3. **History moved to another disk is never left half there** (built). Moving a folder's history (0700) to or from
   another disk copied it and removed the original, the copy neither synced nor named apart: a copy cut short could be
   taken for the history, and a stop just after the removal could lose what the copy had not yet put on the disk. Now it
   is copied under a name of its own, put on the disk, then named, and only then is the original removed; bringing the
   history back into its folder points to it again where the move fails, never a folder left pointing nowhere.
4. **Smaller gaps** (built):
   - A pack the quarantine keeps is dated as it arrives: housekeeping takes a pack without its index for over an hour
     for one a stop left, and a pack written earlier and checked since could be taken so between its two renames.
   - A fetch from an online copy notes the refs it began from until it has checked what it brought (0804); a host
     stopped in between leaves the note, and the next fetch checks from there, putting back what is not sound.
   - Bringing work in, a room out of its session whose commit failed keeps its edits as its state before its file is
     put back to the commit's.

