---
status: done
area: interface
changes: [0274]
---
# 0302 · Light or dark chosen in Settings › You; a document's fonts are its theme's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0558](0558-a-page-for-writing.md) and [1028](1028-a-choice-looks-like-a-choice.md).
<!-- /made -->

**Status: built.** Changes [0274](0274-typography-for-writing.md) (Document font and Title font in Settings › You) and
adds to [0196](0196-components-from-elsewhere.md) (step 4, the theme chosen) and [0212](0212-theming.md). No
contract changes: a theme is as it was (1.6), with its light and dark colours and its fonts.

The owner: *"In the You settings menu, remove the fonts panel. That can be accessed from the theme. It doesn't need to
be editable directly."* And: *"There should be a way to choose between light mode, dark mode, or system default."*

## What is decided

**No font of one's own over the theme's.** Settings › You no longer has Document font and Title font (0274, steps 1
and 8). A document's text, its title and headings and its code are in the fonts the theme shown gives, Kuraa's own
(IBM Plex Mono) where it gives none. A theme's fonts are chosen in the theme editor, which offers every face Kuraa
bundles beside each font, and the fonts a theme brings as files (0212, step 3; 0274, step 8): a theme of one's own, or
Edit a copy… of a host's. A choice kept in a browser under 0274 (`kuraa:face`, `kuraa:title-face`) is no longer read.
The fonts of one's own themes are no longer offered for use under another theme: a font a theme brings is drawn while
that theme is shown.

**Light, dark, or as the system has it**, in Settings › You under Theme, beside the theme chosen and whatever it is
(each theme has both, the app's own colours where it gives none for a scheme). Kept in this browser for this person
alone, as the theme is (0173, `kuraa:scheme`); as the system has it, the default, follows the system's as it changes.
Light or dark chosen, every colour token is set on the page with the scheme itself (`color-scheme`), so nothing of the
system's shows through: the page's own controls and scroll bars are drawn in it too, and what is drawn from the theme
(0196, step 12: blocks' drawings) is drawn in it.

## Left as they are

- The desktop app's own windows outside the page (the launcher, starting, closing and updates pages, and the window's
  title bar) follow the system's scheme.
- A theme editor's first scheme is still the system's own (the editor is a component; nothing in its contract says the
  page's scheme).
