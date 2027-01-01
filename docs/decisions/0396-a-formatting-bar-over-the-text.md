---
status: done
area: interface
changes: [0008, 0315]
---
# 0396 · A formatting bar over the text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0525](0525-a-quiet-formatting-bar.md), [0549](0549-no-indent-buttons.md), [0653](0653-typed-in-as-it-opens.md), [0791](0791-the-texts-right-click-menu.md), [0891](0891-a-testers-fifth-round-typing.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

Changes [0008](0008-markdown-cues.md) on a computer, extends [0315](0315-a-formatting-bar-on-touch-screens.md). 0008 has
no toolbar: formatting comes from typing markdown, and from the keys (⌘B, ⌘I, …). That asks a person to learn both
before they can make a heading. 0315 gave a touch screen a bar of what the keys do; a computer now has the same bar,
over the text, so that nobody needs to know Markdown to write in Kuraa. Typing markdown and the keys work as before.

**Status: built.** The owner (2026-12-04) asked for a bar that can be shown or hidden, with bold, the text's size and
more.

## The bar

- **Where:** in the pane's top band, over the editor, between Back and Forward (left) and ⋯ (right), its buttons
  centred. Where the document's crumbs are in that band (a set's document, 0167), below them. Where the pane is too
  narrow for one row, a second. In *page alone*, faded until the pointer is over it, like the band's other controls.
- **When:** while it is shown (below), for a document that may be changed, in the rich view (not in Source), for a
  format that gives buttons (a source file gives none). Not on a touch screen, which has 0315's bar at its foot while
  typing. Not in a part of a page of several (a composition's), yet.
- **What:** the same buttons as the touch screen's, from the format (`FormatEditor.bar`): undo and redo; Bold, Italic,
  Struck through, Code, Superscript, Subscript, Link; the text's style; Bullet list, Numbered list, Block quote, Out a
  level, In a level (those two taken off, [0549](0549-no-indent-buttons.md)); Footnote, a Line across the page, Table. No keyboard to put away. What features offer with a
  selection (Comment, Code) stays beside the selection, as before 0315.
- **The text's style, by name:** in place of the touch bar's Heading button (a level smaller at each tap), a list:
  Normal text, Heading 1 to 6, Code block. What size text is in Markdown is what kind of text it is: a heading is
  larger by its level, and there is no other size to choose. The list shows what the cursor is in.
- **Each button's keys in its tooltip** (*Bold (⌘B)*), so the bar teaches what the keys do.
- **A click keeps the text's focus**, as a tap does; choosing from the list gives it back.
- **A line across the page** goes after the paragraph the cursor is in, never splitting it, the cursor in the text
  after it. Superscript, Subscript and the line are new on the touch bar too.

## Shown or hidden

**Shown at first**, since the bar is for whoever does not know the markup. **Formatting bar** in the document's ⋯
menu (ticked while shown, beside Source), *Show/Hide the formatting bar* in the commands (the palette, and the View
menu of the desktop app's menu bar). It is the person's: kept in this browser and among their settings (0205:
`formatBar`), so it is the same on all their devices.

## The format says it (format contract 3.2)

`FormatBarItem.keys`: the button's keys, for its tooltip. `FormatBarItem.choices` (`FormatBarChoice`: an id, a label,
a command, whether it is on here, its keys): what a bar with room for a list shows in the item's place; a bar without
room (a touch screen's) taps the item's `run`. Pandoc's (and R Markdown's) heading item gives the styles. A format
without them has buttons without keys in their tooltips, and no list.

## Not done

- A part of a page of several (a composition's) has no bar, here as on a touch screen.
  *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) on a computer. On a touch screen each has had one since [0342](0342-a-long-press-is-one-things.md).*
- Images, tasks, math and citations have no buttons: pasted, dropped or typed, as before.
- No key to show or hide the bar.
  *Done in [0526](0526-your-shortcuts.md): the bar's show and hide is a slot you may give keys to.*

## Tested

`format-bar.spec.ts`: shown at first, Bold's tooltip with its keys, no keyboard button; a word selected and Bold
clicked, bold, the button pressed, the text focused; Heading 2 chosen, a heading, the list saying so, the file
`## **Tidewater** rising.`; Normal text again; none in Source; hidden from the menu, still hidden once the page is
opened again, shown again. `cues.spec.ts` no longer asks that there be no toolbar.
