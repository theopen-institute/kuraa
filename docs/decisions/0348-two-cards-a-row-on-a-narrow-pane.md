---
status: done
area: interface
---
# 0348 · Two cards a row on a narrow pane

More of [0221](0221-a-host-on-phones.md)'s step 6, after [0347](0347-held-then-moved-a-drag.md): for every small
screen, as the owner asked (2026-12-04: *"keep going with improvements"*).

**Status: built.**

A corkboard's cards (0096) are laid out as many to a row as are at least 210px wide, each at least 150px tall. On a
phone that is one card a row, as wide as the screen and mostly empty: three cards a screen.

Now, in a pane narrower than 480px (a phone's, or a narrow pane anywhere), the board has two cards a row, as a board of
index cards has, each at least 110px tall, with a little less padding and gap. A title too long for its card wraps,
breaking a long word if it must. On a phone that is five or six cards a screen, and a card still shows its title, its
synopsis and its words. Dropped cards still land before or after the card they are dropped beside.

The outline beside it had five columns 41em wide at least, wider than a phone, so the page scrolled sideways. In a
pane narrower than 480px a row's title now has a line of its own, its label, status, words and target four columns
under it, and its synopsis under those. On a touch screen, which has no hover to show them, the outline's fields are
drawn with a faint border.
