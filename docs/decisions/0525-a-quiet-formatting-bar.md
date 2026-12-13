---
status: done
area: interface
changes: [0396]
---
# 0525 · A quiet formatting bar

Amends [0396](0396-a-formatting-bar-over-the-text.md)'s look, after [0514](0514-the-windows-row.md).

> Asked by the owner (2026-12-08), of the desktop app on a Mac, dark: *"I like the new header, but now the format bar
> looks a little bit weird. Is it the dark color? How could it be made to appear less disjointed and less
> distracting?"* Shown the three changes below: *"do all that, including 3 (but make it a setting in the formatting
> component)"*.

**Status: built.**

## Where it stood

The bar over the text had the window's background (`--bg`, the darkest of the theme's colours in dark themes) and a line
under it. Under a title bar that was a band among bands. Since 0514 the window's row over the panes has the page's
colour, so the bar was a dark strip between two lighter ones, its line a second rule just under the row's, and a
little above the sidebar heading's, so neither lined up. Its two lists (the text's style, the box) were drawn as boxes
in the text's own colour, louder than the muted buttons around them.

## What is decided

1. **The bar is the page's.** It has the page's colour (`--surface`) and no line under it: the window's row is the
   one line between the window and the page, and the bar reads as the top of the page. Where the document's crumbs are
   over it, the line between them and the bar stays, as before.
2. **Its lists as quiet as its buttons.** No box: the muted colour, a chevron of their own, as wide as what they show
   where the browser can size them so; the text's colour and a background under the pointer, as a button has.
3. **Faded while you type.** A key that writes or rubs out in the text (not one with ⌘ or Ctrl, a command) fades the
   bar out. It comes back once the pointer is moved by more than a few pixels (a page scrolled under a still pointer
   does not bring it), once text is selected (with the keys too), once the text is left, and while the pointer is over
   it or it holds the focus. It keeps its place while faded, so the text does not move. With reduced motion, no fade,
   only shown or not.

### Faded: the editor's setting, on unless turned off

Fading is the person's choice, kept among the editor's settings for them (`ctx.you`, as smart punctuation is, 0423
step 5): **Fade the formatting bar while you type**, under Settings › Components, yours, Editor (its *Typing* panel),
beside Smart punctuation. The bar is the editor's (0396), so the setting is the editor component's, not the shell's
`formatBar`, which still says whether the bar is shown at all.

It is **on** unless turned off: the bar is there whenever you are not typing, which is when it is used, so it is no
harder to find than before (0396's newcomer), and the person who wants it steady while typing turns it off.

## Not done

- Touch screens' bar at the editor's foot (0315) is unchanged: it is there while typing, for typing. *Decided against: it is there while typing, for typing.*
- The window's row (0514) and the sidebar's heading are unchanged. *Decided against: left as they were, outside this record's bar.*
