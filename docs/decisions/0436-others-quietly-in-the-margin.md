---
status: done
area: editor
---
# 0436 · Others in a document, quietly: a monogram in the margin, a caret only while they type

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0920](0920-a-testers-sixth-round.md).
<!-- /made -->

> Asked by the owner (2026-12-06): *"I'd like less intrusive collaboration indicators. Right now, the constant display
> of a cursor with a name flag is distracting. In Notion, when another user is in the room, their cursor position is
> indicated by a subtle monograph/avatar icon in the left margin, on the line they occupy. Their cursor only appears
> while they are actively typing."*

**Status: decided by the owner's request; built.**

## What was there

Each other person in a document's room was drawn by y-prosemirror's cursor plugin: a caret in their colour at their
cursor, always, with their name on a coloured flag above it, and their selection tinted.

## What it is now

- **A monogram in the left margin**, on the line their cursor is on: the first letter of their name, white, in a
  circle of their colour (18 px; 14 px in a source file, between its line numbers and its text). Their name on hover.
  Several people on one line stand side by side, overlapping, leftwards. It moves with them, line to line. In a
  narrow pane it stays inside the pane, at its edge. Where their cursor is inside a block drawn by its own view (a
  code block), it is at that block.
- **Their caret only while they type**: from their first change to the text until 2.5 s after their last, fading in
  and out. No name flag on it: the margin says who.
- **Their selection** is tinted as before: a selection is chosen, not a cursor resting somewhere.
- Someone whose editor has lost the focus has no cursor in the room (as before), so no monogram either.

## How

- **Typing is said by the typist**, in their presence (the room's awareness): `typing: true` at their first change to
  the document's text made in their editor (typed, pasted, undone or redone: Yjs transactions whose origin is
  y-prosemirror's sync or an undo manager, that touch the text's fragment), `false` 2.5 s after their last. Two
  messages a burst, beside the cursor's own each keystroke. Inferring it on the receiving side was weighed and put
  aside: a deletion carries no mark of who made it, and the cursor moves without typing too.
- y-prosemirror's cursor plugin still sends this person's cursor and draws others' carets and selections; its caret
  builder (`caretBuilder`, `packages/session/src/presence.ts`) gives a caret no name and its client's id, and a plugin
  of the session's own (`presencePlugin`) keeps each caret's `ProseMirror-yjs-cursor-typing` class in step (the
  cursor plugin keeps a caret's element while its person is there, so a builder alone would not see typing stop), and
  draws the monograms in an element beside the editor's (`.editor-presence`), placed from `coordsAtPos` at each
  person's head after each update and resize. Where the text column begins is the editor element's left padding edge,
  or, where the editor's look says so, `--presence-inset` (a source file's lines).
- The look is the editor's (`styles.css`, under its classes): the caret transparent unless typing, the monograms'
  size, ring and motion (none where motion is reduced).
- Nothing changes in a component's contracts: the room's plugins are what they were, one more among them. An older
  page in the same room says nothing of typing, so its person's caret is never shown, and their monogram is; an
  older page draws everyone as it did.
