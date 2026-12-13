---
status: done
area: sync
changes: [0700]
---
# 0716 · A history found again where the Kuraa home moved

> Amends [0700](0700-a-workspaces-history-beside-its-folder.md): a pointer that leads nowhere is looked for under this
> Kuraa home, as it was on a renamed disk.

**Status: found while trying [0715](0715-the-phones-bar-keyboard-and-page.md) in the iOS Simulator (2026-12-13);
built, tried in a test and the Simulator, not yet on a phone.**

Since 0700 a workspace's folder holds a `.git` file pointing to its history, by its full path:
`…/Kuraa/people/<folder>/repositories/<name>.git`. An iPhone app is given a new container, and so a new path, at each
install and each update: its files move with it, but the pointers still name the old path. After the update every
workspace on the phone said *Its history is not on this computer*. The same happens on a computer whose home folder is
renamed.

## Decided

1. **Found where the hub keeps histories now.** A pointer that leads nowhere, and does not lead to a disk renamed
   (0700), is looked for by its name in the folder the hub keeps its histories in now (on a phone, in the app's folder,
   at its new path), then at the same place under the Kuraa home that folder is in and under this one
   (`people/<folder>/repositories/<name>.git`, or `repositories/<name>.git` for one kept where everyone's were before
   [0705](0705-every-person-in-a-folder-of-their-own.md)). Found, the pointer is written anew; the folder, at a new
   path too, is a move followed, as any (0700). Not found, it still says its history is not here.

## Tried

- A test: a Kuraa home moved whole, with a workspace's folder and its history, found again and followed; its history
  taken away, still said to be gone (`repositoryHome.test.ts`).
- The iOS Simulator: the app installed again (a new container), its workspaces opening as before.
