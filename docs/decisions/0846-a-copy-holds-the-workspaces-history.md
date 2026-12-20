---
status: done
area: sync
changes: [0518, 0757]
---
# 0846 · A copy holds the workspace's history, or waits for it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md), [0927](0927-a-first-copy-shows-how-far-it-has-come.md), [0961](0961-a-copy-that-cannot-fill-says-why.md), [0962](0962-health-says-a-device-not-in-step.md) and [0970](0970-what-a-device-serves-and-what-it-takes-first.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16); built.** Shown a member let into a sealed workspace whose copy was called
"Shared workspace" and held nothing of it, and asked whether it could be mended so that a network that fails at the
wrong moment does no lasting harm: *"yes, do all three steps"*.

## What it was

Someone joined a sealed workspace from the same local network as the owner's computer. Their copy was called "Shared
workspace", the name a join gives a copy where the workspace's name file has not come (hub-joins.ts), and held none of
its files. They wrote in it, and their copy's history began apart from the workspace's: ten commits with no commit in
common with it, which the owner's device fetched and left as they were, saying nothing.

Three things let that happen, and each alone would have been mended:

1. **A join could end with an empty copy without saying so.** A server of a sealed workspace offers none of its history
   in the clear (0757), so a copy let in by one starts empty and waits for the sealed packs. The first device to let a
   join in is the first copied from (0518); where that was the server, the copy began empty, though a member's computer
   holding the history in the clear was there too. A copy that stopped looked, from then on, like one meant to be empty.
2. **An empty copy could be written in.** What was written there began a history of its own.
3. **Two histories with nothing in common were not told apart.** Of two devices, the lower key merges (0077); the
   other waits for it. The owner's device waited for a merge that, had it come, would have merged two beginnings into
   one, and said nothing meanwhile.

## Decided

1. **A join copies the workspace's history, or waits for it.** A copy from a device of someone in the workspace that
   brings none of the history is a copy that failed, and the next device that let it in, or one of the workspace's
   connected, is tried (0518). A server of a sealed workspace, which offers none, is put off for a moment (five
   seconds) for a member's device that does, before the copy starts with none, its history to come from the sealed
   packs. And where the copies stop, from every device, the join is not undone: let in, the device is in the
   workspace, and its copy starts with none of the history and takes it as its host syncs, from whichever device holds
   it, after a restart too. A copy a join refused (0099: a server's offering a change no one who may made) still fails
   the join. *Built* (peers/join.ts).
2. **Nothing is written in a copy until some of its history has come.** A join or a copy from another computer of yours
   (0170, 0376) that starts with none of the history leaves a mark in the repository's kuraa folder
   (`history-awaited`); while it is there and the copy's
   branch has no commit, saving is paused, as it is in the middle of a git operation: *still being copied from its
   other devices*. Bringing the history in goes on through the pause; the branch's first commit ends it. A copy's first
   history comes from a device of someone in the workspace, or the sealed packs, never a server's plain copy, which a
   join judges and a fast-forward would not. The app says it as the workspace opens, and, since the trial of 0868, under
   the workspace's name and on its row in the menu of workspaces until it has come, with what it waits for as its host
   tells it (`waits` in the hub's list: the disk all but full, the devices whose work waits on the policy, its history
   coming, or no device online that has it). *Built* (base/historyAwaited.ts, git-state.ts, integrate.ts, the hub's
   list, peers.ts `historyWait`, workspaceActions.ts, the sidebar). Nor is a new document begun in it meanwhile: no blank
   page, no ＋, and the host opens no draft (409), as what were typed in one was kept and written into the workspace
   once its history came (the trial of 0868: a phone's stray note holding "0").
3. **A copy that began a history of its own carries its work onto the workspace's.** Of two histories with no commit in
   common, the workspace's is the one that holds the tip of the link the device joined by, which the link's maker
   signed; on a device that joined by none, its own, if it made links (each made from its own history). The device
   whose history is the workspace's takes none of the other's apart, and says so once. The device whose history is its
   own makes a commit with both for parents, whichever of the two merges: the workspace's files as they are, and its
   own files beside them, a file of the same name that differs beside the workspace's (`notes.conflict-<commit>.md`), a
   folder's own file where the workspace has none (a set's). The workspace's settings (`.kuraa/`) stay the
   workspace's. Signed as that device's work, it is a merge the other devices take as any (its own change only the
   files put beside). Nothing of either is lost: both are in its history. Where neither can be told (no link, or one
   with no tip), the two are merged as before. *Built* (apart.ts, Integrator.carryOnto, peers/bringing.ts).

A copy already in this state, made by an older Kuraa, is mended by the second device as it updates: its joined link
says which history is the workspace's.

## Later

- **How far a first copy has come.** Asked by the owner (2026-12-19), copying App Testing to the phone from a server:
  a first copy from a server, of a large workspace above all, says only that its history is coming; it should show how
  far it is, a bar with what has come of what there is (the chains' blobs and large files counted, as the fetch knows
  them), in the band under the sidebar's bar and on the workspace's row in the menu (`ConnectionInfo.waiting`).
  *Done in [0927](0927-a-first-copy-shows-how-far-it-has-come.md).*
- **Health says it.** A device whose history is the workspace's, waiting on another that began one of its own, says so
  in its log alone: the workspace's Health (0744) could say *not in step with that device: no history in common*, with
  what to do where that device is on an older Kuraa.
  *Done in [0962](0962-health-says-a-device-not-in-step.md).*
- **Why the local network did not carry the first copy.** The case above was two computers on one network; the first
  fetches between them failed (the stream ended before its frame), and an earlier pairing by words found no computer.
  Whether the local route is found and held is a question of its own, for the joining device's log.
