---
status: done
area: editor
---
# 0662 · Formatting as you type set otherwise on its format's page

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1009](1009-components-settings-by-topic.md) and [1019](1019-documents-open-as-formatted-text-or-source.md).
<!-- /made -->

> Extends [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) (a person's feature set otherwise on its page) to
> Document formats' formatting as you type. Ends [0486](0486-component-choices-default-or-this-device.md)'s *Default or
> This device* menu, its last use gone.

**Status: asked for by the owner (2026-12-12); built.** After 0657, asked what was next, the owner chose this: *"yes,
do the format pages"*, so that each component in You takes its exceptions on its page alike.

## What was there

0657 gave a person's features a default in the list and exceptions on their pages, but Document formats, in the same
You tab, kept 0486's menu beside their heading: *Default* or *This device*, for the whole list of formats at once. There
was no way to have formatting as you type off for Markdown in one workspace alone, and the list had a control of a
kind no other card had.

## What is decided

As for a person's feature (0657):

- **The list's checkbox is your default** for the format, as before (`editorsOff`, yours).
- **Its page has the same switch, *Formatting as you type*, and under it *Except***: *On this device*, then *In “…”*
  for each workspace this device holds, each **Default (on/off)**, **On** or **Off**. A format with no editing of its
  own to turn off has none, as it has no switch.
- **This device's choice comes first, then the open workspace's, then your default.**
- **Mixed where any is set; switching it in the list sets it the same everywhere**, its exceptions given up.
- **Kept**: a workspace's exceptions with your settings (`editingIn`, by workspace as `personFeaturesIn` names them,
  each format's id on or off); this device's in this browser (`kuraa:editing-here`), never sent.
- **0486's menu goes.** A list of formats set differently on this device becomes this device's exceptions, format by
  format, where it differs from your default, and the list is yours again. `DeviceChoice.vue` is removed.

## How

- `editor-choices.ts` keeps `editingIn` and `editingHere` in this browser; `formats.ts` reads each format as
  `here`, then the open workspace's (`workspaceKey`), then `editorsOff` (`editorsOffNow`), so `editorFor`,
  `editorsOn` and the editors' `onChange` take the exceptions.
- `App.vue`: `setEditorsOff` gives up the exceptions of the formats it changes; `setEditingInWorkspace`,
  `setEditingOnDevice`; `editingIn` sent and applied with your settings; the one-time carrying over of 0486's
  override; `openWorkspaceKey()` shared with 0657's features.
- Host: `YouSettings.editingIn`, checked as `personFeaturesIn` is (format ids up to 100 characters).
- `SettingsComponents.vue` builds both kinds of *Except* rows with `exceptionRows`; the formats' checkbox is
  `indeterminate` where `formatExcepted`.
- Spec: scope.spec's *formatting as you type set otherwise…*, typing `**…**` in a Markdown document.
