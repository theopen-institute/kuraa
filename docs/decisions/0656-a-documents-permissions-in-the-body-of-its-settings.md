---
status: done
area: people
changes: [0646]
---
# 0656 · A document's permissions in the body of its settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0691](0691-a-documents-permissions-said-in-its-settings.md).
<!-- /made -->

> Changes [0646](0646-a-documents-permissions-in-its-settings.md) (a document's permissions in its settings): its
> **Permissions…** moves from Settings › Document's heading, beside the document's name, into the section's body. What
> it opens, and when it is offered, are as there.

**Status: asked for by the owner (2026-12-12); built.** The owner, with a screenshot of the heading: *"Move permissions
to the body of the document settings."*

## What was there

0646 put **Permissions…** beside the document's name in the heading, as Workspace's **Rename…** is beside its name.
But a document's name is often long, and the heading is narrow beside the window's own controls: the button was
crowded there, and read as a thing done to the name rather than a setting of the document.

## What is decided

**A document's Permissions… is a tile of its own in the body of Settings › Document**, after its settings (the
header's form, or the note that its kind has none): a heading, **Permissions**, a line saying what they are (who can
read this document, and who can change it) and the button, as Settings › Workspace's tiles are. Offered as before, in a
workspace shared with others and with a document open, whatever its kind; choosing it closes Settings (the header
written, as closing does) and opens the same Permissions dialog. The heading holds the document's name alone.

Workspace's **Rename…** stays beside its name: it acts on the name.

## How

`SettingsDocument.vue` takes `shared` and emits `permissions` with its path, drawing the tile
(`settings-document-permissions`) with the button (`document-permissions`, as before, so the browser specs that choose
it are unchanged). `SettingsWindow.vue` no longer draws it in the heading, and passes `shared` on.
