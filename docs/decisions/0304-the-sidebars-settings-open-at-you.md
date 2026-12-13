---
status: done
area: interface
changes: [0186, 0190]
---
# 0304 · The sidebar's ⚙ opens Settings at You

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0483](0483-settings-open-at-you.md).
<!-- /made -->

Revises [0190](0190-the-sidebar-without-its-strip.md) (after [0186](0186-settings-in-the-strip-and-the-sidebars-width.md)),
whose ⚙ at the sidebar's foot opened Settings at the workspace (at yours with none open).

**Status: built.** The owner (2026-12-03): "When opening settings from the sidebar widget, start in 'You', not
'Workspace'."

## What is decided

**⚙ at the sidebar's foot opens Settings at You**, whether a workspace is open or not; so does Settings in the menu
shown in the sidebar's place where its navigation cannot be drawn (the fallback menu). The other sections are a click
away, and a section asked for elsewhere is opened as before: ⌘, at what is in front of you (the open document, else
the workspace, else you, 0064), a document's ⋯ menu at the document, a component's link at its own settings (0183).

The browser tests' `openSettings` helper opens Settings by ⚙ and then goes to the workspace, which most of them are
about.
