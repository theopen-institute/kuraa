---
status: done
area: editor
changes: [0490]
---
# 0596 · A link's one Peek, shown as the last peek was

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1016](1016-the-ways-of-opening-one-list.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-10); built.** It revises what [0490](0490-peeks-over-the-page.md) gave a link's
bubble; the rest of 0490 stands.

The owner: *"For links, don't show both side peek and center peek. Show just one, and let users toggle from the header
(and remember which one they used)."*

## What is decided

- **The bubble beside a link to a document** (0250) has one **Peek** after *Open*, in place of *Side peek* and *Centre
  peek*. It opens the document in a peek shown as the person last had one: at the page's right or in its middle; at
  first, at the side.
- **Which way is the last peek's**: the way it was turned in its bar (0490's *Show in the middle* / *Show at the side*),
  or the way it was opened, where something said which (a file's menu, a set's *Open in*). It is kept in the browser
  (`kuraa:peek-how`), as the formatting bar's choice is: this person's, on this device, nobody else's.
- **Components ask for it the same way**: page-kit's `OpenIn` has one more value, `peek`. A core from before this opens
  it in place, as 0490 said of the two before it; page-kit is not yet published, so no point's version goes up (0434 §4).
- **The file tree's menu and a set's *Open in* keep both**: there the shape is said once, on purpose, for a document or a
  set; the owner asked this of links.

## Why this way

- **One item, turned where it is seen**: which shape suits is seen once the peek is open, and its bar already turns it;
  two items asked for the choice before it could be seen, on a bubble kept small.
- **Remembered from every peek, not the bar alone**: what the person last chose, wherever they chose it, is what they
  will most likely want next.
