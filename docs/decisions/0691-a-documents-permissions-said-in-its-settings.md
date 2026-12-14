---
status: done
area: people
changes: [0656]
---
# 0691 · A document's permissions said in its settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0773](0773-who-can-change-it-of-those-who-read-it.md).
<!-- /made -->

> Changes [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md) (a document's permissions in the body of
> its settings): the tile says the permissions, rather than only opening them.

**Status: asked for by the owner (2026-12-12); built.** The owner, with a screenshot of the tile (*Permissions · Who can
read this document, and who can change it · Permissions…*): *"Why is there a button to show permissions? Can't we just
show the info directly?"*

## What was there

0646 and 0656 gave Settings › Document a way into the Permissions dialog that a file's right-click menu already
opened: a heading, a line saying what permissions are, and **Permissions…**, which closed Settings and opened the
dialog. The tile itself said nothing about the document: to see who could read it, even someone who could change
nothing had to open a dialog and cancel it.

## What is decided

- **The tile says them**: *Who can read it* (everyone in the workspace, or those it is read by, by name, you said so)
  and *Who can change it* (those its own permission names; else those of the rule above it, *by the rule for …*; else
  anyone in the workspace). Where fewer than everyone read it, the line the dialog has: the workspace's owner reads
  everything (0110).
- **Change…** opens the same dialog as before, and only where you may change something there (who reads it, where you
  may change the document and its readers are not someone else's to say; who changes it, as an admin), in a workspace
  founded, not on a computer whose key a server holds (0174). Anyone else sees the tile and no button.
- The names are said as the dialog says them (`permissionNames.ts`, shared): groups by name, the workspace's admins,
  the people chosen to change the workspace in words (0508).

## How

`SettingsDocument.vue` takes the host's `api` and reads `peers()` and `permissions(path)` for the open document, again
for another; the button keeps its test id (`document-permissions`); the lines are `document-readers` and
`document-writers`.
