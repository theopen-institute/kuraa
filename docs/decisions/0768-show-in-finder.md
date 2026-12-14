---
status: done
area: interface
---
# 0768 · Show in Finder, from the file list's menu

> Asked by the owner (2026-12-14): whether a *Show in Finder* item in the sidebar's right-click menu is valid and safe;
> then to build it.

**Status: built; to be tried by hand: no test opens the Finder.**

## What was there

A workspace is a folder of plain files on each device that has it, which people may change from outside the app
(0373). Kuraa already showed a file in its folder in one case: one that would run when opened (0301), and the desktop
app's menu shows its log file so. But the list offered no way to find where a file, a folder or the workspace is.

## What was decided

- **Show in Finder** (File Explorer on Windows, *Show in folder* elsewhere) on the file list's menu: a file's, a
  folder's, and the top level's (the workspace's folder itself, in the folder that holds it). Not in **＋**, which is
  for making, and not on a new document that has no file yet (0097).
- **Only where the host opens files** (`opensFiles`, 0301): a hub listening on this computer alone, not a server's,
  on a device that starts programs (not a phone, 0366). Anywhere else, the item is not offered and the host refuses
  it (404): a person reaching a server through a browser would otherwise open a window on the server's screen, and
  be told nothing of where the server keeps things (0047's owner).
- **The host does it, from the workspace path**: `POST /api/reveal?path=`, resolved as every path is (0037: never
  outside the workspace, in `.git` or through a link), then the system's own way of showing a file chosen in its
  folder (`open -R`, `explorer /select,`, `xdg-open` on its folder), the same as 0301's. The page never says an
  absolute path, and is not told one.
- **Nothing is opened or run**: the file is only chosen in its folder. What is open here is written to its file first,
  as for a file dragged out (0469), so another app finds it as it is now.

## What it leaves to the person

A file renamed, moved or deleted in the Finder is taken in as any change made outside (0373), but without what
Kuraa's own **Rename…** and **Move to…** do with it: links to it are not changed to follow, an arranged folder's
order does not keep its place, and it is undone in the Finder, not by ⌘Z here.
