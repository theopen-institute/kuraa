---
status: done
area: interface
changes: [0157, 0192]
---
# 0955 · Recent files first in Go to file

> Builds the item [0157](0157-quick-open.md) and [0192](0192-one-page-tabs-and-beside.md) left for later: *recent files
> first in Go to file before anything is typed*, as editors list them.

**Status: asked for by the owner (2026-12-20), from a list of what is worth most for least; built.**

## Decision

1. **What counts as opened lately**: each file shown in the active pane, however it came there (the file list, Go to
   file, a link, Back, a tab chosen), noted as it is shown. Kept by workspace, on this device, in the page's own storage
   (a browser's, the desktop app's webview's): it is this device's habit, so it is never synced and never written into
   the workspace. At most twenty.
2. **Given to components** as `ctx.files.recent()` (`kuraa.page.files` 1.5): the paths, most recent first, **the one
   shown now left out** (it is where you are), and only those the workspace still has. A file renamed while it is
   shown is shown again by its new name, so noted so; one renamed elsewhere, or deleted, drops out.
3. **Go to file**, before anything is typed, lists them first, a line between them and the rest, which follow by name
   as before. So **⌘P then Enter** goes back to the file before, as in editors. Once letters are typed, the list is by
   how well they match alone, as before: being recent does not lift a weaker match.

## Considered

- **Kept by Go to file itself**, from the files it opened: it would miss every file opened another way, most of them.
- **Recent first among matches too**, as some editors weigh them: a weaker match lifted above a better one by the
  recency of a visit is harder to predict; left out until it is missed.
- **Synced as a setting of yours**: what you opened on your laptop is not what you want first on your phone.

## Later

- Going to a heading inside a document (`#` then the heading), as 0157 leaves it. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
