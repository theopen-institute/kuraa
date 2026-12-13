---
status: done
area: research
---
# 0612 · A link said once for a list, and a quieter mark

> Asked by the owner (2026-12-10), of a concept map's Observations marked with a red bar at each bullet (*"what's with
> this red line? it seems strange"*). Their maps say an observation once and comment on it in bullets under it:
>
> ```markdown
> [Surekha and her silence](doc:7in4zwnd)
>
> - Surekha was in 40s when her husband passed away. …
> - Surekha saw her deceased mother in her dream …
> ```
>
> Each bullet was marked, *This item does not start with a link to an Observation or a Field memo or a Literature memo*.
> Offered a linked heading counting for the items under it and a quieter mark, the owner said *"yes, do both"*.

**Status: built.** It interprets 0586's `item: { starts: doclink(…) }` and changes how Shapes marks a block in the text
(0586 §7).

## A link said once

An item part that `starts` with a link to a document (Khaani's *location*) is satisfied, where the item starts with no
link of its own, by a link said once for its list:

- **the nearest paragraph before the list that starts with a link** (or is only one), in the same section: the
  paragraphs and lists between them are its comments, as in the owner's maps (`[Spiritual bookseller](doc:…) :`, a
  sentence, then bullets); else
- **the heading of the section holding the list**, where it starts with one (`### [At dawn](doc:fm1)` over a category's
  bullets).

The link is followed as an item's own is: to a document not found, or of another kind, each item is said to be under a
link that does not fit. An item's own link still comes first, and a match's `links` carry the link given, so what reads
an item's link (Khaani's locations) reads the same either way. A paragraph of words that is no link, or a section whose
heading is no link, gives nothing: where no paragraph before the list in its section starts with a link, its items are
marked as before, now *… nor is its list under one*. Checked against the owner's aging project: none of its concept
maps has an item marked this way now.

This is the shape language's, not Khaani's: any shape with `starts` gets it. A section ends the search: a link above
a category's heading is not that category's.

## A quieter mark

A block out of its shape's place (`part-unexpected`, `item-start`, a link not found or of another kind) was a 3 px bar
in the warning colour at its side, loud for what is a nudge (Khaani guards headings
only, 0586). It is now a faint 2 px dotted line a little off the block's side, plain while the pointer is over it, where
its title still says why.
