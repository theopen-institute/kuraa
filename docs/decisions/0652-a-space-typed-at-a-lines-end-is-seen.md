---
status: done
area: editor
---
# 0652 · A space typed at a line's end is seen

> Interprets [0274](0274-typography-for-writing.md)'s hanging spaces (step 2) for the space just typed.

**Status: accepted; built.** Reported by the owner (2026-12-11): *"If you are right at the end of a line, and you push
space, it bugs out and the cursor doesn't move even though spaces are there and then I have to delete them."*

## What it was

0274 hangs a space where a line breaks past the line's end (`white-space: pre-wrap` on a document's text), so that no
line begins with a space, as ProseMirror's own `break-spaces` made them wherever a line filled the column. But a space
typed at a full line's end hung there too, past the column, and browsers keep the cursor inside the column: it stayed
where it was, as if the space had not been typed. Each space typed after it did the same, so one typed several, and
found them only at the next word.

## What is decided

**The spaces directly before the cursor are drawn as ProseMirror draws them** (`break-spaces`), with a break allowed
before them (a `<wbr>`): where the line is full, they go to the next line's start, the cursor after them, and the word
before them stays on its line. At the next letter, or wherever the cursor goes, they hang again as 0274 has them, and
the letter begins the next line. Elsewhere in a line nothing changes, as a space that fits is drawn the same either way.

- **Only the view's.** A decoration (`typedSpaces.ts`): nothing is added to the document or its file.
- **In text, not code.** A code block's spaces are left as they are.
- **Not while composing.** While an input method composes a word, the marks only follow the text, so the text being
  composed is not redrawn under it.

## Not decided

- A line may show a space at its start while the cursor is just after it: the one place 0274's column holds one, and
  the cursor beside it. *Known limit.*
