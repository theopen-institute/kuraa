---
status: done
area: interface
changes: [0571]
---
# 0608 · A folder of a kind is offered only its way back

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

Narrows [0571](0571-import-adds-any-file-and-create-in-plus.md)'s grouping of components' items in a folder's menu.

**Status: decided; built.**

> The owner (2026-12-10), of a Khaani project's menu offering *Make a document set* and *Use as templates folder*
> beside *No longer a Khaani project*: *"We have three special status for directories right now: template folders,
> khaani projects, and document sets. We don't need to display all three in this right-click menu. If one is already
> one of the three, the only option should be to return it to a folder. If it's a folder, then all three options are
> available, in their own section below delete and above import/export."*

## What a folder's menu offers

- **An ordinary folder**: every kind it can be made (*Make a document set*, *Use as templates folder*, *Make a Khaani
  project*, where each component is on), in a group of their own under a divider after **Delete…**, before the
  components' other items (Import…, Export…).
- **A folder of a kind already**: only its way back to an ordinary folder (*No longer a document set*, *Stop using as
  templates folder*, *No longer a Khaani project*), in the same place; no other kind's item. A folder that two kinds
  took (made so before this) is offered each way back.

## By what the item says, not by its component

Each kind is a component's, and none knows another's, so the shell sorts them as it sorts Import… (0571): a component's
menu item may say it makes the folder one of a kind or an ordinary one again (`FeatureMenuItem.folderKind`, `'make'` or
`'unmake'`, `shell.menus` 2.2). Where a folder's items hold an `'unmake'`, its `'make'` items are left out. An outside
component's kind of folder joins them by saying so; one that does not, or a shell before 2.2, lists its item with the
rest, as before.

## Not decided

- A folder inside a templates folder is a templates folder too (its documents templates): Templates offers it nothing,
  but Sets and Khaani still offer theirs there. *Done in [1149](1149-ten-more-open-questions-bibliographies-and-back.md): none is offered there.*
