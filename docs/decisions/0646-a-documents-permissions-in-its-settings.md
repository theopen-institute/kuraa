---
status: done
area: people
changes: [0067]
---
# 0646 · A document's permissions in its settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md) and [0763](0763-fields-and-settings-for-every-file.md).
<!-- /made -->

> Changes [0067](0067-permissions-from-the-document.md) (a document's permissions, from its ⋯ menu): its
> **Permissions…** moves from the ⋯ menu ([0074](0074-the-document-menu-is-a-menu.md)) to Settings › Document
> ([0064](0064-four-kinds-of-settings.md)). What the dialog does, and who may change what
> ([0066](0066-permissions-without-a-centre.md)), are as there.

**Status: asked for by the owner (2026-12-11); built; its place in Settings › Document changed by [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md) (in the body, not the heading).** The owner: *"Move "Permissions..." out of the document ...
menu and into the document settings panel."*

## What was there

The open document's ⋯ menu offered **Permissions…** in a workspace shared with other people's devices, beside
**Document settings…**, **Open in…** and **Markdown and shortcuts**: who can read the document and who can change it,
in the Permissions dialog. The file tree's right-click menu offers it too, for any file or folder.

## What is decided

**A document's Permissions… is in Settings › Document**, beside its name in the section's heading, as the workspace's
**Rename…** is beside its name in Settings › Workspace: what the document is and who it is for, together. Offered as it
was, in a workspace shared with others and with a document open. Choosing it closes Settings (the header written, as
closing does) and opens the same Permissions dialog.

The ⋯ menu no longer offers it. The file tree's right-click menu still does, for files and folders alike, and
Settings › Workspace's list of permissions (0069) is unchanged.

## How

`DocumentMenu.vue` loses its `shared` prop, its `permissions` event and the item. `SettingsWindow.vue` takes `shared`
and shows `document-permissions` in the heading at the Document section, emitting `permissions` with the open
document's path (the event Settings › Workspace already sends for its rules). The browser specs that went through the
⋯ menu (`rules`, `signin`, `spaces`) open Document settings… and choose it there.
