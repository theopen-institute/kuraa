---
status: done
area: sync
changes: [0809, 0823, 0832, 1125]
---
# 1136 · A device that stops keeps only what was edited on it, and edits kept go with a file renamed

> Found by the people sim ([1119](1119-people-simulated.md)). Someone closed their laptop while another typed in the
> same document. The document was renamed while the laptop was closed. The second time the laptop was opened, everyone
> in the workspace had a second document, *Harbour 385*, beside the renamed one: the old text, ending in the middle of
> a word the other person had been typing.

**Status: built.**

A device that leads a document's session keeps each edit on its disk until the file holds it
([0809](0809-edits-kept-on-the-disk-as-they-come.md)), so a host that stops loses none. As it stops it writes and commits the document,
hands the lead to another device, and lets its connections go over the next seconds. What others typed in that time still
came in, and was kept as edits this device had not written. The devices they were typed on had them all along.

Kept, they were put into the document again as it was next opened there. Merged with the finished sentence, the half of
it stood as a paragraph of its own. And where the file had been renamed since, no room of its old name opens again, so
they were written beside it as a second document ([0823](0823-what-is-kept-found-again.md)).

## What is decided

1. **Once a device that stops has handed the lead on, what other devices type is not its to keep.** What was edited on
   it and is in no file is kept, as before. So is everything where there is no other device to hand the lead to.
2. **Edits kept for a file that was renamed are kept for it under its new name**, whether a commit renamed it or the
   app here did, and are taken up as it is next opened, merged with what it says by then. They would be had it kept its
   name. They are written beside, as a file of their own, only where the file was deleted, is of another kind now, has
   other readers, or has edits of its own kept.

## Not decided

- A device cut off without stopping (its power gone, the app killed) while it leads still keeps what others typed since
  the file was last written, and merges it in as the document is next opened there. A sentence half typed at that moment
  may then stand twice.
