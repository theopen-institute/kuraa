---
status: done
area: sync
changes: [1066]
---
# 1068 · A history whose folder is gone put back as a folder

**Status: asked for by the owner (2026-12-28), built.** Settings › Host lists the histories whose folder is gone
([1066](1066-the-state-folder-sorted.md)), and could only remove them. Each may be the last copy of a workspace, and
getting one back took git by hand.

## 1. Put back…

Beside **Remove…**. It asks where the folder goes, from where it was, and the folder is made there, called as it was, or by
that and a number where the name is taken. It holds the workspace's files as the last version has them, those of its
spaces too, with every earlier version behind them, and the workspace is on the list again. Edits never saved in a
version are not in it. Where a device keeps every workspace in one place (a phone), it goes there with nothing asked. A history
holding no version has no **Put back…**, and one with something missing is refused, saying so.

## 2. Whole before it is opened, or not at all

A workspace that opens with a file missing takes it for deleted, and tells every device. So the folder is made under a
name of its own (`….kuraa-putting-back-…`), every file written and looked for, and only then given its name and
opened. A space's files are in no branch of git's, so git's own checkout would have left them out. Where anything fails, the
folder goes again and the history is listed as before. While one is put back, it can be neither removed nor put back twice.
*Built* (`leftHistories.test.ts`).

## 3. Who it opens as

The history is this device's own, its key with it, so it is not asked about as a copied folder is
([0696](0696-a-copied-folder-is-not-that-device.md)):

- You and this device are in the workspace still, as far as its records here say: it goes on as this device, and syncs.
- You left or were removed, or this device was, or the workspace is on the list already in another folder: a copy of
  your own that syncs with no one, and Settings says so. A device you removed does not come back in this way.
- The history is another computer's of yours (its key is not in this one's key store): a device of yours anew.

If you were removed while the folder was gone, the records here do not say it yet: the workspace opens as this device and is told
so by the first device it reaches, as any that was off for a while. If your identity cannot be read at the moment, nothing is
put back: that is never taken for being in no workspace. *Built* (`putBackHistory.test.ts`).
