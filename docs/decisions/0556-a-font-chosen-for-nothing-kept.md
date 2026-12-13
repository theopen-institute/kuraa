---
status: done
area: interface
changes: [0212, 0407]
---
# 0556 · A font a theme brings, chosen for nothing, kept

> Revises [0212](0212-theming.md)'s rule that a document's fonts must name each family a theme brings, and
> [0407](0407-fonts-added-as-they-say.md)'s *not chosen above*, which said so as a refusal.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"If I make multiple changes to a theme at once and
save, often only the first one is remembered."* They were choosing faces from the theme editor's font menus, then
pressing Settings' Done, and found only the first change on opening Edit… again.

## What was there

0212 let a theme bring font files for a document's text, title and code, and required one of `serif`, `title` and
`mono` to name each family it brought; the theme check refused one that none named. 0407 marked such a family *not
chosen above* in the editor, "as the theme check refuses it".

In the editor that rule is a trap. A theme bringing a family for the text, its text then set to another face from the
menu, is a theme the check refuses: the editor, saving as it changes (0405), saves nothing from then on, saying only
*Not saved yet: it brings "…" but its fonts do not name it* at its foot. Every change after it waits behind it, and
leaving (Done, the way back) keeps the version saved last: the change before. The owner's settings store showed it:
the title's face saved alone, then the text's, the code's and the app's faces saved one by one a minute later, done
again.

The rule was never one of safety. 0212's safety is that a font a theme brings never draws the app's own words
(`font`), and that its files are loaded under a name of the app's own, which no other list of fonts reaches. A family
no list names reaches nothing.

## What it is now

- **A family no document's list names is taken.** The theme check (theme contract 1.9) refuses only a family the
  app's own font names, as before. One none of `serif`, `title` and `mono` names is kept with the theme, with its
  files, and saved like any change.
- **Not loaded while unchosen.** A theme shown loads the files of the families its lists name, not the others. While
  a theme is edited, every family it brings is loaded, so one chosen again is drawn at once.
- **Still said in the editor:** *not chosen above*, beside the family, as 0407 has it; it is no longer a reason the
  theme is not saved. *Remove* takes it away, as before.

An older Kuraa (theme contract 1.8 or before) refuses such a theme, as it refuses any theme newer than it reads: on a
computer of yours not updated yet, one of your themes with a family chosen for nothing is not offered until it is.
