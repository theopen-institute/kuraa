---
status: done
area: research
changes: [0609]
---
# 0843 · A Khaani project's codes arranged safely, a merge asked first and undone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-16); built.** It changes the Codes page of
[0609](0609-a-khaani-projects-codes-managed.md), and Coding's contract (`coding.codebook` 1.3).

> *"Take another pass on the codes interface in khaani. The primary goal here is to make it as easy and as intuitive as
> possible to organize codes: combining them, sorting them, moving them into hierarchies, etc. People will often want to
> bundle different codes together, and codes may have child or parent relationships. Concept maps may be built to any
> level of that hierarchy. Be especially concerned with anything that destroys data. If "women" becomes a sub-code
> under "gender", nothing is lost, so it should be easy. Merging "women" into "gender", however, makes a change and
> should be allowed only after an explicit warning."*

## How the others do it

- **MAXQDA's Code System**: a code dragged onto another becomes its subcode; dropped on the word *Merge* shown beside
  the target, it is merged (its segments moved, the code deleted). Several codes are chosen with ⌥-click, then merged
  from the target's menu.
- **NVivo**: codes chosen in the list and dragged onto a parent are nested; a merge is *Cut*, then *Merge Into Selected
  Code*, the original removed.
- **ATLAS.ti**: codes dragged onto another open a menu (merge, or make subcodes); *code groups* bundle codes without a
  hierarchy, a code in several.
- **Dedoose 10**: codes ticked, then *Merge*, one of them chosen to keep; re-parenting is its own action.
- **Delve**: a merge is permanent, and cannot be undone; ATLAS.ti undoes one only within the session.

What they share, and Kuraa takes: dragging onto a code nests it; a merge is a separate, deliberate act; several codes
chosen and acted on at once. Where Kuraa goes further: a merge here rewrites no coding (0082: the merged code is kept,
saying what replaces it), so it can be undone at any time, not only in the session.

## The decision

Two kinds of change, told apart everywhere on the page:

- **Where codes sit: done at once, undone at once.** A code dragged onto another goes under it; dragged to the top or
  foot edge of a row, beside it (a line drawn at that row's level; just below a code whose codes are shown, under it);
  onto the column heads, at the project's top. While dragging, a bar says what the drop will do (*Drop to put “Women”
  under “Gender”*, *beside “Men”, under “Gender”*), or why not here (*a code cannot go under itself, or under a code
  inside it*; *Already there*). The same from the ⋯ menu (*Put under…*, *Put under the code above*, *Move out a level*,
  *New code under it…*) and the keyboard, as an outline's: ↑↓ move, ←→ fold and unfold, Space or ⌘-click chooses,
  ⇧ chooses a range, ⌘] puts under the code above, ⌘[ moves out a level, Enter renames, ⌘A chooses all.
- **Several codes chosen** (their boxes, ⌘-click, ⇧-click, Space) are dragged together, put under one, merged into one,
  or **grouped under a new code** (the bundle: named, made where they all were, else at the project's top, they under
  it). Those under another chosen go with it.
- **Each change said, with Undo.** A bar at the foot of the table says the last change and offers Undo; ⌘Z undoes the
  changes made on the page one after another, the latest first: a move, a group (the new code taken away), a rename (its
  map renamed back with it), a new code, a delete (brought back where it was, with the codes once under it).
- **What changes the coding: asked first, in full.** A merge, from the ⋯ menu, from the codes chosen, dragged with ⌥,
  or dropped on a row's *Merge…* (shown on the row under the pointer while dragging, as MAXQDA's), never merges at the
  drop: it opens a question saying, counted, what changes: the passages and documents (everyone's) that will be coded as
  the code kept; that its name, as a #tag or typed, will find the code kept; the codes under it that move; each concept
  map folded in and deleted (in the warning's colour) or made the kept code's; and what can be undone and what cannot.
  Beside it, the way that changes nothing: **Put under “Gender” instead**, or, where it is under it already, *leave it
  there*. Cancel has the focus; Merge is pressed only once the counts are in.
- **A merge undone: Separate again.** Its synonym on the kept code's row (*= Women*) opens *Separate “Women” again*: the
  code is its own again, back where it was, its passages, everyone's, its own again, as nothing was rewritten. The codes
  that moved under the kept code stay there, and a concept map folded in stays folded: said before the merge and before
  separating. The undo bar after a merge offers the same (*Separate again*).
- **A delete**: a code that codes nothing, has nothing under it and no concept map is deleted at once, with Undo; any
  other is asked first (its passages keep their coding but show as a code no longer in the codebook; the codes under it
  move up; its map stays, naming no code), suggesting a merge instead.
- **Concept maps at any level**: each code, a parent's as much as a leaf's, keeps its concept map in its row; moving a
  code moves nothing of its map.

## How

- **Coding, `coding.codebook` 1.3**: `CodebookCode.merged` (the codes merged into it, by id and name); `separate(id,
  { broader })` and `restore(id, { broader })`, a merged code made its own again and a deleted one brought back (new
  `CHANGE_CODEBOOK` ops `separate` and `restore`: placed under `broader` where given, else under what it was under,
  where that is still a code, else beside the code it was merged into); `remove(id)`, a code deleted as Coding's Codes
  deletes it.
- **Khaani**: `codes.ts` (pure, tested) for where a drop puts codes (`zoneAt`, `dropParent`), whether they may go
  there (`mayGoUnder`, `highest`), in and out a level (`codeBefore`, `codeOut`), a group's place (`sharedParent`), a
  range (`rangeOf`), and what may be merged into what (`mergeable`); the project view's `moveCodes`, `moveBack`,
  `groupCodes`, `mergeFacts`, `mergeCodes` (several merged one after another, the maps folded into the one kept),
  `separateCode`, `deleteCode`, `restoreCode`; `MergeDialog.vue`, the question; the page's own undo list.

## Not decided

- **Code groups** (ATLAS.ti's, MAXQDA's code sets): codes bundled without a hierarchy, one code in several. Here a
  bundle is a parent code, which a concept map can explain; groups beside the tree would need a place in the codebook
  (SKOS's `Collection`). *Decided against in
  [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- **An order of one's own** among codes under the same parent: they are in order of their names, as NVivo keeps them;
  a drop beside a code puts it under the same parent, not at that place. *Decided against in [1149](1149-ten-more-open-questions-bibliographies-and-back.md).*

## Later

- **The undo list kept** past the page: it goes when the page is closed (the codebook's history keeps every change).
  *Known limit.*
- **Dragging on a touch screen**: the boxes, the selection's buttons and the ⋯ menu do all of it there. *Known limit.*
