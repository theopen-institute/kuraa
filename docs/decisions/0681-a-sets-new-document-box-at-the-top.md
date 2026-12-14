---
status: done
area: interface
changes: [0142, 0388]
---
# 0681 · A set's New document box at the top

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0787](0787-a-sets-new-document-field-reads-as-an-action.md).
<!-- /made -->

> Changes [0388](0388-new-documents-at-a-sets-foot.md) (new documents kept at the foot, above the field) and the place
> [0142](0142-document-sets.md) gave the field: the field and what is added there move to the top. What 0388 keeps
> (shown at once, marked, kept out of the list's order until it is sorted, filtered or arranged again, the field kept
> for the next) stays.

**Status: built.** A tester's report: *"You should move the new document box in a document set to the top, not bottom,
of all the documents."*

At the foot, the field was out of sight in any set longer than the window: to add a document you scrolled to the end
first. The broader convention agrees with the report: lists that grow long and where what is new is worked on next
(to-do lists, inboxes, feeds) put the place to add at the top; and a folder arranged by hand already takes new items at
the top ([0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md)),
so the list shown and the folder now agree.

## What changed

- **The field is the first row**, right under the column headings (under the toolbar where the set is a list,
  [0546](0546-a-set-that-does-not-fit-is-a-list.md)): in reach on opening the set, however long it is.
- **A document added there is shown just under the field**, newest first, as the folder will have it; still faint while
  the host makes it, still tinted once made, now with the dashed line under the last of them, where the list's own order
  starts. They take their places as before: when the sort or the filters change, a row is arranged, or the set is left.
- **↓ in the empty field** goes to the row under it, the one just added, to fill in its title (0388's ↑, turned round).
- The empty set says *add one above*.
- No setting: one place for the field, the one in reach.

## Not done

- A field at both ends, or one that follows the scroll: the top is where a set opens, and two fields would split
  where new rows show. *Decided against: the top is where a set opens, and two fields would split where new rows show.*
