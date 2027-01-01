---
status: done
area: editor
changes: [0082, 0343, 0791]
---
# 0987 · Codes on a phone as comments are, and a selection that leaves the margin alone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1121](1121-nothing-moves-as-it-opens.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

Changes [0791](0791-the-texts-right-click-menu.md)'s ＋ in the margin (none on a touch screen),
[0343](0343-small-screens-and-touch.md)'s marks in a narrow pane, and [0082](0082-annotations.md)'s codes as tags in
the margin (on a narrow pane, marks and a card).

From the owner's use on an iPhone (2026-12-21): *"When selecting text on ios, the appearance of the comment bubble in
the right margin sometimes causes the text to re-wrap. It never should. Additionally, the ergonomics for interacting
with margin comments and codes is poor. Not much is visible, and there's no way to see what code has been entered.
Perhaps codes should work more like comments?"* Shown two ways for each, they chose the two below.

## Why the text wrapped again

In a pane 480px wide or less, the right margin is 18px, and 40px while anything is drawn in it (0343), so a mark has
room. 0791's ＋ bubble, drawn while text is selected, is such a mark: in a document with no comment or code yet,
selecting text widened the margin and every line wrapped again, and it narrowed again as the selection went.

## What is decided

1. **No ＋ bubble on a touch screen.** There, Comment and Code are in the bar at the foot (0343, 0791), and the bubble
   only repeated it. Nothing else in the margin comes and goes with the selection, so selecting never changes the
   text's width. (The first comment or code in a document still makes the margin's room, once.)
2. **The margin told whether its pane is narrow** (`MarginRoom.narrow`, `editor.plugins` 1.3; passed on by the
   annotations base, `annotations.kinds` 1.1): 480px or less, as the editor's own narrow rules have it.
3. **Codes as comments are, in a narrow pane.** A code's tag there had a mark's width, its name cut to an ellipsis, and
   its passage was shown only while pointed at, which a touch screen never does. Now, in a narrow pane:
   - every coded passage is tinted faintly in its code's colour, underlined, as a commented one is;
   - a mark at each coded passage, as a comment's bubble: **#** in its (first) code's colour, **#2**, **#3** where
     several codes are on it, its title naming them;
   - the mark opens a card below the passage (a sheet at the window's foot on a phone, the window's popover, as a
     comment's thread): the passage quoted, then each code by name, in its colour, who coded it, and *Remove* (yours),
     *Everything coded “…”*, and for a code not in the codebook *Add … to this codebook* or *Name this code…*; then
     *Add a code* (the code box, for the same passage) and *The codebook…*. Its passage is shown as pointed at while
     it is open; the mark again closes it; it follows its passage as the text changes, and closes when nothing there is
     coded.

   On a wider pane codes stay named tags, shown as pointed at (0082).

Built. `touch.spec.ts` (the `phone` project): a selection leaves the margin's padding and the lines' height as they
were, no ＋; a passage coded is tinted and has a #, its card names the code and who coded it, Remove takes it away.

## Not decided

- The same on a wide touch screen (an iPad): tags have their names there, but a passage is still shown only while
  pointed at. Whether a touch screen of any width tints coded passages.
  *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).*
- Codes and comments together in one card at a passage that has both. *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).*
