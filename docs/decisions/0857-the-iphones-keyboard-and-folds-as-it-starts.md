---
status: in progress
area: interface
changes: [0128, 0205, 0379, 0717]
---
# 0857 · The iPhone's keyboard, and its folders as the app starts

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1090](1090-settings-asked-for-as-they-open.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-16), from a tester's fourth round (0853 has the rest of it); built, not yet
tried on an iPhone.**

## Why

Three of the tester's reports, from the iPhone app:

- *"Why so much space above the keyboard between formatting bar"*: a band of the page's own colour, about 100 points
  high, between the formatting bar and the keyboard, now and then.
- *"When you first click to put the cursor in place on iPhone, it should automatically scroll down so that the space
  you just put the cursor is positioned and ready."*
- *"Whenever you open the app on iPhone all the folders open"*, after two earlier reports of the same (marked done).

**The gap.** Since 0717 the app tells the page how much of the web view the keyboard covers, from the system's frame for
it, as the visual viewport does not always say. That is the screen's measure: the keyboard's top so far above the web
view's foot. The page pins its root to what is seen, its top where the visual viewport's top is (`--viewport-top`) and
its foot so far above the page's foot (`--keyboard`). Where the web view had scrolled the page up under the keyboard to
show the field typed in (the visual viewport's `offsetTop`), the root's foot was put that much above the keyboard: the
gap, as high as the scroll. What the visual viewport says itself (a browser's measure) already took it off.

**The caret.** It was brought into view once, as the keyboard began to come up, before it had come to rest (its row of
suggestions shown after it, the page scrolled under it), and then only to 24 pixels above the bar: on the bar's edge.

**The folders.** The folders closed are kept with your settings, by workspace (0128, 0379), and two things undid them as
the iPhone app starts:

1. A component's settings for you are the hub's, and until it answers (on an iPhone, a second or more after the file
   list: your settings are a host of their own, opened with the rest) a component read them as none. The tree was
   drawn with every folder open, and closed them a moment later.
2. Folds of folders no longer in the tree were let go of as a fold was kept, so that what is kept does not grow. But a
   tree is not always whole: while a workspace opens on a phone, its file list leaves its spaces' files out (0741), and
   a folder opened or closed then let go of the folds of every folder in a space, on every device of yours.

## Decision

1. **The keyboard as the app tells it, less the page's scroll.** The root's foot is the keyboard's top less the visual
   viewport's offset, as the visual viewport's own measure has it; whether the keyboard is up is still the app's word.
   *Built* (keyboard.ts).
2. **The caret followed as the keyboard comes to rest, with room under it.** Brought into view as the keyboard comes up
   and again each time where it rests changes, for a second; not after, when the text is scrolled by hand. Brought up
   from under the keyboard, it is left a third of what is seen above the bar, room to write on, not on its edge.
   *Built* (keyboard.ts).
3. **Components' settings as the hub last kept them, until it answers.** Kept in the browser's storage (the person's,
   forgotten as they sign out) each time the hub says them, and read in their place until it answers again: a component
   is drawn as you left it from its start, and told only of what changed when the answer comes. A hub that keeps none
   (the page's own then, 0205) lets them go. *Built* (you.ts).
4. **A fold let go of only once its folder has been seen and has gone.** The tree notes each folder it has had on this
   page, for the open workspace; a fold of a folder it has not had (a list not yet whole, a folder not yet synced here)
   is kept. Folds of folders deleted while the page was away are kept too, a few bytes each, under the most the host
   keeps (0379). *Built* (folds.ts).

## Not decided

- Whether a phone's early file list should say it is not whole (`/api/tree`), so that a view can tell. Not needed for
  the folds, since (4); a restored tab of a file in a space may be closed by such a list, unverified.

## Later

- Tried on an iPhone: the gap gone, the caret where it is left, the folders closed from the start. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
