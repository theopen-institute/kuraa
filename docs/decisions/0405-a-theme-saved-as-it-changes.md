---
status: done
area: interface
changes: [0212, 0398]
---
# 0405 · A theme saved as it changes

> Revises [0212](0212-theming.md) (the theme editor kept a theme only by its Save; left any other way, the
> changes were lost). Adds to [0398](0398-edit-undo-in-the-menu-bar.md) (Edit › Undo reaches what keeps a
> history of its own, not only text).

**Status: built.** The owner: *"when editing fonts, it's too easy to click the whole settings 'done' page
and have the current changes lost. Is it necessary to have a separate 'save' button? Can't saves just be
made when changes happen, especially if there's undo functionality?"*

## What changed

**The theme editor saves as the theme changes.** A moment (0.4 s) after the last change, the theme is kept
as one of yours and chosen, as Save did; and at once as the editor is left, however it is left: its
way back to You (‹ You), Settings closed (its Done, Escape, a click outside), or the page going away.
The line above the buttons says which: *Your changes are saved as you make them…*, *Saving…*, *Saved as
one of your themes.* **Save** and **Cancel** are gone, and no Done of its own (Settings has one beside it); **Save as file…** stays. What it starts from is not said to be wrong until something is changed (a new theme gives nothing yet).

**Nothing is kept until something changes.** Opened and left untouched, the editor keeps nothing. So Kuraa's
own theme, a host's (Edit a copy…) or New theme… becomes a theme of yours at the first change, and every
change after replaces that one, never a second. A theme that brings fonts starts once its fonts are had (or
known not to be had here), so a theme shown without them is not saved without them unasked.

**What cannot be kept is not saved, and says so.** A pair too hard to read, or a font named for the app's own
words: *Not saved yet: …*, and, if a version was saved, *The version saved last is kept.* Saving goes on as
soon as the theme passes again.

**Undo, Redo and Revert, in the editor.** It keeps the theme as it was after each step since it was opened:
changes made close together (a name typed, a slider dragged, a colour dragged in its picker, within 0.8 s
of each other) are one step; a button's change (a colour back to Kuraa's, a face chosen, a font added or
removed, the Markdown marks ticked) is a step of its own. **Undo** and **Redo** step through them, with ⌘Z and
⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y elsewhere) anywhere in the editor, its text fields included, and with
nothing focused while it is shown; its fields are parts of one theme, so one history, not each field's
own. **Revert** puts back the theme as it was opened, as a step, so Undo brings the changes back. Each is
saved as any change is. The history is the editor's while it is open; left, it is gone, as a document's
is not, but a theme is small and its last state is what was kept.

**Edit › Undo reaches it too.** The menu's Undo (0398) now asks what has the focus first, by the system's
`beforeinput` *historyUndo*, whatever it is, not only where text is typed: the theme editor takes it on its
sliders, pickers and buttons as in its fields. What takes no such request goes on as before (text, its own
undo; elsewhere, the files').

**Fonts are written only when they change.** Saving as it goes would rewrite a theme's font files (up to
`FONT_FILE_LIMITS.total`) in this browser's IndexedDB at each colour; the core writes them only when the
editor gives other bytes than those kept (`saveOwnTheme`'s `fontsKept`).

## What it costs

- **A theme made only to try things stays** (settled by [0409](0409-a-theme-made-and-reverted-forgotten.md): forgotten now). New theme…, changed, then Revert: the theme of yours made at
  the first change is kept, as Kuraa's own again, and chosen. The theme chooser's Remove takes it away. The
  editor could forget a theme it made itself when reverted to where it started, but that needs a way to
  forget one in `ThemeEditorContext` (a minor of the feature contract); left until it is missed.
- **Each change is chosen as it is saved**, so a person's settings kept in step across their hosts (0201)
  change as they edit, at most every 0.4 s, not once at Save.
- **The contract says so.** `ThemeEditorContext.save` is said to be called as often as the theme changes,
  and from the editor's dispose as it is left; the core keeps it still. No new point or version: the
  shape is the same.

## Where

`packages/theme-editor/src/ThemeEditor.vue` (saving as it goes, the buttons, the keys), `steps.ts` (the
history, and the keys it takes; `test/steps.test.ts`); the core's `ThemeEditorMount.vue` (fonts not written
again), `theme.ts` (`saveOwnTheme`'s `fontsKept`; `onOwnThemeSaved`, so the chooser, drawn again as the editor is left, shows a save that ends after), `ThemeChooser.vue`, `menuUndo.ts` (Edit › Undo asking what has the focus);
`tests/e2e/themes.spec.ts` (saved once readable, reverted, ⌘Z and ⇧⌘Z, Settings closed at once after a
change, Edit a copy… kept only once changed).
