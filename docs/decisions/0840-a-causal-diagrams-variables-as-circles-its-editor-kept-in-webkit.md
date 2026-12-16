---
status: done
area: editor
changes: [0784]
---
# 0840 · A causal diagram's variables as circles, and its editor kept open in WebKit

**Status: asked for by the owner (2026-12-16); built.** The owner, of the dagitty block: *"I don't like the ovals. Use
real circles"*, and *"the interface is useless because clicking on anything makes it lose focus and stop working"*.

## The decision

1. **Each variable is a circle** (0784 §1 drew them as rounded labels, a stadium as wide as the name), in the document
   and in the editor alike: as small as holds its name and its role's mark, never smaller than 40 pixels across. A name
   of several words is broken at its spaces onto up to three lines where that makes the circle smaller, so that a long
   name makes a taller circle, not a very wide one. The roles keep their colours and marks (the exposure's triangle,
   the outcome's bar, adjusted outlined heavily, unobserved dashed, selection outlined twice); the ring round what is
   selected is a circle too, and a press is on a variable where it is within its circle. The field a name is typed in
   stays a rounded field, as wide as the name. *Built.*
2. **A press in the editor keeps it open in WebKit** (the desktop app on macOS, and Safari). The editor drew its
   drawing anew as a press began (to show what it selected), and so took the element pressed out of the page before
   the press's mousedown reached it; WebKit sends that mousedown to the element all the same, outside the page, and
   moves the focus to the page's body, which the block takes as the person leaving it, and closes the editor. Chromium
   sends it on to what is still in the page, which is why 0784 found nothing (it was tried in Chromium only). Now the
   drawing is drawn anew only once the press's mouse events have gone by (as the pointer moves or lifts, or the next
   moment). *Built.*

## Untried

Tried in Chromium and WebKit (Playwright's) in a page holding the editor in an editable text, closed as the block
closes it when the focus leaves: a click on a variable, on it again (renaming), a drag, a toolbar button, a click on an
arrow and on empty space, a double-click on empty space and a name typed, Fit and Tidy layout, each leaving the editor
open with the focus in it. Not tried in the desktop app itself, nor by touch.
