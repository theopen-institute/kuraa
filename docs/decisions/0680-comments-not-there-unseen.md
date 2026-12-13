---
status: done
area: research
---
# 0680 · Comments not there unseen

**Status: asked for by the owner (2026-12-12), from a tester's report; built.** It adds to
[0299](0299-comments-and-coding-on-one-base.md)'s base and to Comments.

A tester's report: *"You need some way to notify the person there's a comment there if comments are turned off.
Otherwise, it might get confusing and annoying."* Comments is a component of the workspace's
([0592](0592-components-say-where-they-are-relevant.md)): on for everyone in it or for nobody, switched by whoever may
change its settings. Switched off, everyone's comments are still kept, each person's in their own file beside the
document, but nothing showed that they were there.

The owner asked whether a person should be able to turn comments off for themselves instead. Whether a workspace
takes comments stays the workspace's: it is how its people work together, and one person's switch would make others'
comments to them vanish without either knowing. What a person may want is a quieter page, which is a way of reading,
not a component switched: so a choice of the reader's, as whose are shown is ([0082](0082-annotations.md)). And as the
owner pointed out, a choice like that is easily forgotten; so wherever it hides something, it says so.

## Decided

- **Off for the workspace, said.** A document with comments that no type in use shows says how many under its title:
  *2 comments on this document are not shown: Comments is off in this workspace*, with *Comments settings…*, which
  opens Comments' page in Settings (which says who may switch it). The same for codings with Coding off. The base
  says it, as Comments is not running then: by what the annotations are for (W3C's motivations), for the core's own
  types (`OWN_TYPES` in `client/base.ts`).
- **Hidden for you, from the ⋯ menu.** The document's ⋯ menu has **Hide comments**, and, while they are hidden, **Show
  comments**: the item says what it does. For every document, kept in this browser, as whose are shown is. Hidden, a
  document draws none in its text, its margin or under its title, and says there how many it has: *2 comments,
  hidden · Show*. A document with none says nothing. Writing a comment shows them again. The Comments panel, asked
  for, still lists them.

## Not chosen

- **Hidden for one document at a time.** Remembered for each document, it is one more thing to forget, and a document
  with comments hidden looks like one with none until its line is noticed.
- **A tick in the ⋯ menu** (*✓ Show comments*). The shell's menus have no checked items for a component's entries; a
  label that says what it does needs none.
