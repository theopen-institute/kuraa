---
status: done
area: research
---
# 0530 · Comment and Code above the title

> Asked by the owner (2026-12-08), of a new document showing Add icon and Add cover above its title and Comment under
> it: *"The "comment" button here seems too cluttered. Is there a better place to do this or a better way to suggest
> this interaction (for "code" too)"*. Offered: the row above the title, beside Add icon and Add cover, with nothing
> under the title until there is something to show; *"Yes, do that"*.

**Status: built.** It moves where [0082](0082-annotations.md)'s revision (*On the document as a whole*) begins a
comment or a coding of the document as a whole, into the row of [0413](0413-a-documents-icon.md) and
[0414](0414-header-art.md), and makes `editor.overTitle` 1.1.

## Why

0082 put **💬 Comment** and **# Code** under the title, in the space between it and the text, shown while the title is
pointed at. With 0413's **Add icon** and 0414's **Add cover** above the title, pointing at a title then showed two rows
of faint buttons around it, one above and one below; and the one below sits where the eye goes from the title to the
text, in a new document most of what was on the page.

## What changes

- **One row of actions, above the title.** Comment and Code are offered in the row above the title, after Add icon and
  Add cover: *Add icon · Add cover · Comment · Code*. Shown as that row is (while the pointer is over the title's area or
  the row has the focus; on a touch screen always, faintly), each saying in full what it does (*Comment on the
  document*, *Code the document as a whole*) as its tooltip and to a screen reader. Words alone, as the row's others
  are: no icon.
- **Where the document may not be changed too.** The row offered nothing there (Add icon and Add cover change the
  document). Comment and Code do not: what they make is the person's own, in their file beside it (0082), so they are
  offered there as before.
- **Under the title, only what is there.** The band under the title holds the document's comments and its codes' chips,
  and the comment or code being begun; nothing takes room or shows there while it has none.
- **Where a document has no such row** (its type draws no title, or an editor inside a component's view), the actions
  stay where 0082 put them, in the band, as before.

A comment on the document is still begun from the Comments panel's **Comment on the document** too.

## How

- **`editor.overTitle` 1.1** (minor; the text editor provides it, the annotations base uses it, optionally). A part may
  offer several buttons (`offers(buttons)`, in place of what it offered before, as `offer` is), each with an `id` (its
  test id `offer:<component>:<part>:<id>`) and a `title` said in full; `changes: false` marks one that does not change
  the document: offered where it may not be changed too, and after those that change it. The row's offers are in the
  order components are listed, those that change the document first.
- **The annotations base** contributes a part to it (`document`) that draws nothing in the band over the title and
  offers each type's action (a type's `top.make().action`, as before: its words, its tooltip, clicked as it is) while it
  can be begun, by the type's component (`offer:annotations:document:comments`, `…:coding`). It finds the document's
  base by the editor's view, again as the document is drawn anew; while it is mounted, the band leaves out the actions.
  `annotations.kinds` is unchanged: a type of a component of its own gets the row as Comment and Code do.

## Not done

- No icons in the row, nor a different word (*Add comment*): *Comment* and *Code* are what they do, and *Add code*
  reads as programming. *Decided against: Comment and Code say what they do; Add code reads as programming.*
- Not in the right margin, at the title's line, where a passage's comments are: nothing there would say the comment is
  on the whole document, and a code has no tag to show there before it is given. *Decided against: nothing there would say the comment is on the whole document.*
