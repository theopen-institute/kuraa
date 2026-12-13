---
status: done
area: interface
---
# 0563 · The theme editor opens in the page's scheme

> Adds to [0212](0212-theming.md) and [0302](0302-light-or-dark-chosen-fonts-the-themes.md): the theme editor edits
> first the scheme the page is in, light or dark, and the page stays in it until the person picks the other.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"When opening the theme edit, keep the current
light/dark config and change the view only if the user toggles the other one for configuration. Right now, a light
mode window will switch to dark as soon as the theme config opens up."*

## What was there

The editor chose the scheme to edit by itself, as it opened: a theme's only one, where it gives light or dark alone,
else the system's. It never learnt the scheme chosen in Settings › You (0302), so the page, shown in the scheme
being edited, could change scheme the moment the editor opened. A window kept light on a computer set to dark
turned dark. One kept dark, opened on a theme giving light alone (Sepia), turned light.

## What it is now

- **The core says which.** A theme editor's context gives `start.scheme`, the scheme the page is in as it opens: the
  one chosen in Settings, else the system's (`shell.theme-editor` 1.2, optional, as an older core gives none).
- **The editor starts there.** Kuraa's editor edits that scheme first, whatever the theme gives; the page looks as it
  did. Light or Dark picked in the editor switches the page to it, as before, for as long as the editor is open; left,
  the page is in its chosen scheme again. From a core that does not say, the system's.
