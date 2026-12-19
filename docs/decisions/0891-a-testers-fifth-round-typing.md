---
status: done
area: editor
changes: [0008, 0396, 0653]
---
# 0891 · A tester's fifth round: what is typed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0920](0920-a-testers-sixth-round.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from a tester's fifth round (0890 has its quick ones); built.** The
round's reports of the editor changing or losing what was typed, and two cues that did not do what a writer expects.

## Decided

1. **Backspace at the start of the text takes nothing.** *"If I press delete now, even though the cursor is to the
   left of the image, it will disappear. I think it's trying to become the title, but the title cannot obviously contain
   images."* ProseMirror's Backspace at the start of the first block joined it into the header's block, which holds text
   alone, so the picture was dropped; the header itself unchanged, its guard let that through. At the very start of the
   text, under the title, Backspace now does nothing, as at the start of any document; an empty first block is still
   taken away. *Built* (docHeader.ts).
2. **A word the system corrects is put in its place by the editor.** *"Somehow the autocorrect led my cursor to be
   within 2 es?"* (*drainagee*, the cursor between the e's). macOS's autocorrection, like a spelling chosen from the
   system's menu or a phone's suggestion, asks for a range to be replaced (`insertReplacementText`); left to the
   webview, it was done in the page a moment after the word was typed, by when the page could have been drawn again
   (the spaces just typed, 0653), and fell one letter short. It is now made as a change to the document: the range read
   where the page is now, widened to whole words (a correction only ever puts words in a word's place), the cursor where
   the person is typing. Unverified on the Mac, where only the system corrects: the cause is inferred from the code.
   *Built* (replacedWords.ts).
3. **A style list left open gives what is typed to the text.** *"If you try typing with this menu open it acts very
   strange, glitching and changing the size repeatedly."* The formatting bar's style list (0396), opened with the
   pointer and closed with nothing chosen, kept the focus, and each letter typed chose a style by its first letter
   (*H*: Heading 1, *N*: Normal text), the text changing size at each key. A list come to with the pointer now gives a
   typed character to the text, the cursor where it was; one come to with Tab is the keyboard's, as ever. That this is
   the menu the tester meant is a guess, to be asked of them. *Built* (FormatBar.vue).
4. **A list's cue after a line break.** *"It's not letting me create a bullet point here (it's not a new section, I
   pressed shift return)."* The cues (0008) work at a paragraph's start, as Pandoc reads them, so `- ` after a line
   break stayed a dash. Typed straight after a line break, `- `, `* `, `+ ` or `1. ` now splits the paragraph there,
   the line after the break the list's first item. *Built* (format-pandoc's editor).
5. **A superscript as a word processor types it.** *"If I do ^ then a letter or number it should automatically
   superscript."* Pandoc's `x^2^` (0008) is typed as ever; now `x^2` or `10^th`, then a space or a stop, raises what
   follows ^ too, the file writing `x^2^`. Not ^ at a word's start, nor a note's `^[`. *Built* (format-pandoc's editor).
