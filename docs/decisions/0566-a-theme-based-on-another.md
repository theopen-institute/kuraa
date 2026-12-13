---
status: done
area: interface
changes: [0212]
---
# 0566 · A theme based on another

> Revises [0212](0212-theming.md)'s New theme… and Edit a copy…, and adds to [0405](0405-a-theme-saved-as-it-changes.md)
> and [0409](0409-a-theme-made-and-reverted-forgotten.md): one Edit… for every theme. On a theme not one's own it makes
> a theme of one's own based on it. The editor shows what a theme changes from its base and puts values back to it. The
> base is kept beside the theme, never in it.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"The New Theme, Edit a copy distinction isn't
clear. Perhaps the new theme button should always use the existing theme as its base, and we can indicate that
somehow? Inside each theme, there's a selector that says 'Based on' […] The theme file itself shouldn't reference the
base in any way, but we can use the base to show the interface, indicating which have been changed and giving an easy
way to revert to the original."* And then: *"Or maybe 'New theme' isn't even needed, just the Edit button? When
somebody tries to edit a base/contributed theme, they are instead asked to create a new theme based on the existing
one."*

## What was there

Settings › You › Theme had **New theme…**, **Edit…** or **Edit a copy…**, and Appearance. New theme… asked for a name
in a dialog (or a theme file) and began from Kuraa's own, whatever theme was chosen. Edit a copy… (on Kuraa's others or
a host's) began from a copy of the chosen theme. Both made a theme of one's own, so the difference between them was only
the starting point, and nothing said so. In the editor, each value's **Kuraa's** button put it back to Kuraa Default's,
even in a copy of Sepia, where Sepia's was meant.

## What it is now

- **One Edit….** On one of your own themes it edits that theme. On any other (Kuraa Default, Kuraa Sans, a host's), it
  opens the editor on a copy, named "*… (copy)*", based on that theme. Its tooltip says so (*"Sepia can't be changed:
  edit a theme of your own, based on it"*), and so does the editor, at its top, until something is changed. Nothing is
  asked first. Nothing is kept until a change (0405), and a theme changed back is forgotten (0409), so a question
  would add a step with no choice in it.
- **Open a theme file…** sits beside Edit…, in place of the New theme dialog's file. With no theme editor on, it is the
  only button there but Appearance.
- **Based on**, in the editor's first card, under the name. It lists every theme the chooser lists: Kuraa's own first,
  Kuraa's others, a host's, then your own, but not the one being edited. Under it, *"3 changes from Sepia."* and **Reset
  all**.
- **What changed is marked against the base.** A colour, font, size or axis that differs from the base's is drawn as
  given (`theme-editor-given`), and its **Reset** (formerly *Kuraa's*) puts it back to the base's value: the base's own,
  or none where the base gives none. A font's Reset takes its axes back too. **Reset all** gives every value the base's
  again, its fonts too, the name and description staying. Each is one step for Undo.
- **Another base keeps your changes.** Choosing another base keeps each value the theme changes from the old base and
  takes every other value from the new one. Fonts follow: the new base's are taken, and of the old ones only those the
  person added, or that a kept font list names. This is one step for Undo, which brings the old base back too.
- **The base is kept beside the theme.** Your themes' store keeps it as `base.json` beside `theme.json` (as the draft of
  0559 is), and this browser keeps it beside each theme where there is no store: `{ from, id, label }` (theme-kit's
  `ThemeBase`, checked by `themeBaseProblem`). A theme saved as a file says nothing of it. A theme from a file, or one
  made before this, has none: Kuraa's own, as before. A base no longer to be had (a host's theme removed, another
  computer without it) is shown as *"Sepia (not here)"*, the theme compared with Kuraa's own meanwhile and saying so.
  The base is kept as it was unless another is chosen.
- **The editor's contract**, `shell.theme-editor` 1.3, all optional so an older core or editor goes on as before:
  - `start.base`: the base's key and name;
  - `bases`: the themes offered, Kuraa's own first under the key `''`, each with its chooser group;
  - `base(key)`: a base's theme and fonts;
  - `save(theme, fonts, base)`: the key of the base it is on now.

## Why

- **Every theme is a start.** Kuraa's own is a theme like the others, so making a theme is always "this one, changed".
  One button covers both of the old ones, and the editor's Based on says which theme it started from, and lets the
  person change that afterwards.
- **The base is how the person sees the theme, not what the theme is.** A theme file is complete in itself (0212), to
  be given to others and opened anywhere. A base named in it would point to a theme the receiver may not have. So the
  base lives in the person's store, as the draft does.
- **Reset to the base, not to Kuraa's.** In a copy of Sepia, "back" means back to Sepia. Kuraa's own is still what an
  empty colour field shows (its placeholder), as clearing a value leaves the theme without it.
