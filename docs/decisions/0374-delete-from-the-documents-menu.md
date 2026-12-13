---
status: done
area: interface
---
# 0374 · Delete… in the document's ⋯ menu

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0397](0397-undo-for-files.md).
<!-- /made -->

> Adds to [0192](0192-one-page-tabs-and-beside.md) (each command where it belongs: the
> document as a whole in its ⋯ menu, documents as things in the tree on its menus).

**Status: built.** The owner, asking for a way to delete documents from a document set: *"Is it
possible to delete a file from the ... menu? That might be the best way."*

## What changed

**Delete… at the foot of the ⋯ menu**, apart from the rest under a rule, drawn as a deleting item
is in the file tree's menu. It asks first, as the tree's Delete… does (the same question, by the
document's title), then deletes the file, and the open document closes.

**For every document, not only a set's.** A document in a set had no row in the tree (0149), so
the set's list (its row's right-click menu) was the only way to delete it; the open document's menu
is the plainer place. Deleting is about the document as a whole, which 0192 puts in the ⋯ menu; it
stays in the tree's menu too.

**Not for someone who may not change it** (0066, 0136), as nothing else there that changes it is.
