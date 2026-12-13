---
status: done
area: interface
---
# 0409 · A theme made and reverted, forgotten

> Settles what [0405](0405-a-theme-saved-as-it-changes.md) left ("a theme made only to try things stays").
> Adds to the feature contract: 4.18, `ThemeEditorContext.forget`.

**Status: built.** The owner, after 0405: *"fix the New theme + Revert leftover too"*.

## What changed

**Back where it started, a theme the editor made is forgotten.** Since 0405 the theme editor saves at the
first change, so New theme… or Edit a copy… makes a theme of yours at once. Now, when the editor comes
back to exactly what it started from (by Revert, or by Undo all the way), that theme is forgotten, with its
fonts, and the theme chosen as the editor opened is chosen again: as if it had been opened and nothing
changed. The line above the buttons says so again: *Your changes are saved as you make them…*. A change
after that makes a theme of yours anew, so Undo brings it back.

**Only a theme the editor made.** A theme of yours edited with Edit… stays, whatever it is changed back to:
Revert there saves it as it was opened, as 0405 had it. A theme that brings fonts is back where it started
only with the same fonts.

**The contract: `ThemeEditorContext.forget()`** (feature 4.18). The core forgets the theme its `save` made
while this editor was open (`start.own` null), and chooses again what was chosen as it opened; nothing
where `save` made none. The editor calls it where it would otherwise save, at the same moment and in the
same queue, so a save and a forget never cross; as the editor is left, it is called from its dispose like a
save. The theme editor's manifest requires `kuraa.feature 4.18`.

**The chooser follows.** The core now tells the theme chooser whenever a theme is chosen or one of yours
removed (`onThemesChanged`, in place of 0405's `onOwnThemeSaved`), so a theme made or forgotten while it is
drawn (hidden behind the editor, or drawn again as the editor is left) is shown as it is.

## Where

`packages/feature-kit/src/client.ts` (`forget`), `points.ts` (4.18); the core's `ThemeEditorMount.vue` (the
choice as it opened, `forget`), `theme.ts` (`onThemesChanged`, told by `chooseTheme` and `removeOwnTheme`),
`ThemeChooser.vue`; `packages/theme-editor/src/ThemeEditor.vue` (`wanted`: save, forget or nothing);
`tests/e2e/themes.spec.ts` (a copy reverted, a new theme undone back, a host's style's test leaving no theme).
