---
status: done
area: interface
changes: [0142]
---
# 0149 · A document set is one row in the file tree

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md).
<!-- /made -->

> Revises [0142](0142-document-sets.md) (document sets): a set's folder was a folder in the tree,
> opening to list its documents, with a list's icon after its name.

**Status: built.** The owner: *"move the document set icon from the right side of the name to
replace the folder icon. Document sets should not open like folders."*

## What changed

**A set is one row.** In the file tree a set's folder is drawn by the list's icon, where a folder's
icon is, and is never opened: its documents are not listed under it (they are in its list, which
clicking the row shows, as before). There is nothing to open or close, so its icon is not a button,
→ does nothing, and Enter (or Space) shows the list as a click does. While one of its documents is
open, the set's row is marked as the open document is. New document stays among the row's buttons;
New folder does not (a folder made there could not be seen).

Everything else a folder's row does it still does: dragged and dropped onto (a document dropped onto
it goes into the set), renamed, its menu (Stop being a document set… among it). A set that has its
own text (0147) is still one row, by the folder's name: clicking it shows the list, not the text.

**Through the contract, not the tree knowing of sets.** A feature's mark gains `whole`
(`FileMark.whole`, `@kuraa/feature-kit/client`): on a folder, the folder is one thing, not a
container to open. Navigation draws that mark's icon in place of the folder's and does not open the
folder; the file tree is the only navigation view today. `@kuraa/sets` sets it on its mark. An
addition: `FEATURE_API_VERSION` stays 2, and a core from before it shows the mark after the name, as
before.

## Not yet

- A set's documents reached in the tree some other way (searching finds them; the list opens them).
- Folders inside a set (not in its list, 0142) are now out of sight in the tree too: reached by
  moving them out, or Stop being a document set…. *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md): shown above its documents.*
