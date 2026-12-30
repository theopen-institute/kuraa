---
status: done
area: interface
---
# 0315 · A formatting bar on touch screens

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0396](0396-a-formatting-bar-over-the-text.md), [0549](0549-no-indent-buttons.md) and [0994](0994-the-drawers-button-at-the-pages-top.md).
<!-- /made -->

The next part of [0221](0221-a-host-on-phones.md)'s step 6, after [0314](0314-the-keyboard-and-the-notch.md), and what
0221 left undecided: *a formatting bar on touch screens, against 0008*. [0008](0008-markdown-cues.md) has no toolbar:
formatting comes from typing markdown, and from the keys (⌘B, ⌘I, …). On a phone there are no keys to press with ⌘, and
typing `**`, `#` or `|` means changing the keyboard's page twice. So a touch screen has a bar of what the keys do, on
the keyboard's top, while the text is edited. On a computer nothing changes: 0008 stands there.

**Status: built.** The owner (2026-12-03) asked for it after 0314.

## The bar

- **Where:** at the foot of the editor, which while the keyboard is up is on its top (0314). **Only on a touch screen**
  (`pointer: coarse`), **only while the text has the focus and was touched** (the keyboard up: focus the page gives, as a new document opens, raises no keyboard on a phone, and then the bar is not shown), and not where the document may not be
  changed, nor in the Source view.
- **What:** undo and redo first; then the format's buttons; at the end, the keyboard put away (the text no longer
  edited). Its buttons a finger's size (44px); where they do not fit, the row scrolls sideways.
- **A tap keeps the text's focus:** the bar takes none, so the keyboard stays up and the selection stays.
- **A button shows what is on where the cursor is** (bold text, a heading, a list: pressed), and is dimmed where it can
  do nothing (Link with nothing selected, In a level outside a list).
- **The drawer's button is hidden while it shows**, not left over the text being written; the keyboard put away, it is
  back.

## The format says its buttons (format contract 2.4)

The bar's buttons are the format's, as its keys are: `FormatEditor.bar(ctx)`, a list of `FormatBarItem`s (an id, a
label, a glyph of a few characters or an icon, a command, whether it is on here, a line before it). A format without it
has a bar of undo, redo and the keyboard alone. A component's format may give its own (`FORMAT_API_MINOR` 4).

**Pandoc's (and R Markdown's) buttons do what its keys do**, made from the same table (`pandocKeys`), so the two never
differ: Bold, Italic, Struck through, Code, Link; a Heading, a level smaller at each tap (1, 2, 3, then a paragraph
again); Bullet list and Numbered list (and off again, in one); Block quote (and out of it); Out a level and In a level (taken off, [0549](0549-no-indent-buttons.md));
Footnote; Table, and in one its rows and columns (the menu Shift+F10 or a right-click opens there).

## The iOS app

The system's own bar above the keyboard (‹ › Done, for moving between a form's fields) is taken away, so the page's is
on the keyboard's top: the web view's content view is made one of a subclass with no `inputAccessoryView`, as
Capacitor's keyboard plugin does (the Objective-C runtime's public calls, no private API called). In a phone's browser
that bar stays, and the page's is above it.

## Not done

- In a page of several documents (a composition's parts, `embedded`), whose foot is not the window's, no bar yet.
  *Done in [0342](0342-a-long-press-is-one-things.md): a part's bar at its pane's foot.*
- Subscript and superscript, tasks, images, math and citations have no buttons: typed as before, or added later.
  *Settled: subscript and superscript are in [0396](0396-a-formatting-bar-over-the-text.md), which keeps the rest.*

## Tested

In the `phone` project (`touch.spec.ts`): no bar until the text is tapped; then the bar, its buttons 44px, the drawer's
button hidden; Link dimmed with nothing selected; a word selected and Bold tapped makes it bold, the button pressed, the
text still focused; Heading through 1, 2, 3 and back to none; a bullet list and off again; undo; a table, and in it its
menu; the keyboard put away, the bar gone and the drawer's button back. With 0314's keyboard, the bar on the keyboard's
top and the caret above the bar. Removing the system's accessory bar is tried on the phone.
