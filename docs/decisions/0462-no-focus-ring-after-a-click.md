---
status: done
area: interface
---
# 0462 · No focus ring after a click

**Status: asked for by the owner (2026-12-07); built.** It interprets the page's focus ring (`:focus-visible`) for
the dialogs of [0160](0160-dialogs-menus-and-find-from-libraries.md) and every other place where the page moves
focus for the person.

The owner, of the icon and header-art dialogs: *"This green box sometimes appears (is it a selection thing?) but in
these instances cannot be removed."* The box is the focus ring, drawn so that someone at the keyboard sees where they
are. Two things in WebKit, the desktop app's engine, put it where no keyboard was used and kept it there:

1. **Focus moved by the page shows the ring when the element it left showed one.** A dialog opening puts focus on its
   first control (the Emoji tab, the header art's file field), and the text being edited, which it leaves, always
   shows one: a dialog opened by a click from a document showed a ring.
2. **A clicked button takes no focus in WebKit** (as in Safari). Clicking Icons or Upload changed the tab, while focus,
   and its ring, stayed on the first control; only Tab or closing the dialog moved it.

Chromium decides both by the last input instead, so the ring came and went with the engine.

## Decided

The page says which came last, the pointer or the keys: `data-last-input` on `<html>`, `pointer` on a `pointerdown`,
`keys` on a `keydown` that is not a shortcut (⌘, Ctrl or Alt held) nor a modifier alone (`focusRing.ts`, installed by
`mountApp`). After the pointer, no ring on a button, a tab, a link, a check box or a file field (style.css). A field
being typed in (a text input, a textarea, a select, the document's text) keeps its ring either way, as the browsers
do. Keys bring the ring back at once, on what has focus, so a dialog opened from the keyboard shows it on its first
control as before.

Where focus goes as a dialog opens is unchanged: its first control, so Tab and Enter work from there.

The header-art dialog's body, which scrolls, keeps 3px inside its edge for a ring, so a field's is not cut.
