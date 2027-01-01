---
status: done
area: editor
changes: [0274]
---
# 0904 · A tester's fifth round: the editor group

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from the round's reports about the editor left after 0890 to 0902;
built where a cause was found.** Two reports with a cause in how the desktop app's engine (WebKit) draws the text are
fixed. Four others are not, each for a reason given below: two could not be reproduced, one works as designed (a
remedy is offered), and one asks for the reverse of a decision.

## Decided

1. **A heading starts at the column's edge.** *"This seems oddly margined, the [4] is too left."* Hanging punctuation
   (0274, step 5) hung an opening bracket before a paragraph's first line, headings included. At a heading's size the
   bracket stood well left of the text below it, so the heading looked set too far left. Headings and the title now
   hang only at their end (`allow-end last`); the text's paragraphs keep the whole of it. *Built* (styles.css,
   typography.spec.ts).
2. **A list's items selected alike, their bullets never.** *"I don't like how this bottom bullet point is oddly
   selected"*; *"You can't select that first bullet point even though it's selected and it bothers me."* WebKit tinted
   each bullet with a box of its own over the tinted gap beside it, so the bullet looked twice as dark. The first
   item's bullet was not tinted at all, because the selection began at its text, and the gap left of the text was
   filled for some items and not others. Lists and their items now take no tint themselves (their text does), and
   lists are positioned, so WebKit no longer fills the gap left of their text. Selected items read as even bands
   starting at the text, with every bullet left untinted, as in most word processors. Checked with screenshots in
   WebKit and Chromium (Chromium was already even and is unchanged). *Built* (styles.css).
   The room above a list was then filled in the system's blue (*"Why does this highlight oddly"*, 2026-12-23): WebKit
   fills it in the page's own selection colour, which had none of ours. The page now takes the same tint. *Built*
   (styles.css). Left: the Mac's WebKit, unlike Playwright's, still tints the gap between a bullet and its item's first
   line.

## Not built

- **A section renamed moves to the top** (*"When you rename a section for some reason it moves to the top"*). A
  section in a folder arranged by hand keeps its place when renamed: the order follows the new name (0093), and the
  tree shows no step in between (`sections.spec.ts` now checks this). A folder not arranged lists its folders by
  name, so a renamed section goes where its new name sorts, which can be the top. That is by design. The remedy, if
  the owner wants it: a rename in a folder kept by name arranges that folder as it was shown, so what was renamed
  stays where it was.
- **Lag holding Shift+Return, or Backspace over the breaks.** *"It becomes laggy if you hold shift when pressing
  enter (or backspace to delete that enter)."* Not reproduced. In WebKit, Return, Shift+Return, Backspace and typing
  each took about 10 ms a key, alike, in a document of 5 paragraphs and one of 300, 50 to 100 keys at a time. The
  tester is asked which document it was, and whether it was in the desktop app.
- **Backspace that sometimes does nothing.** *"There are still moments when I can't backspace — I can't recreate it
  though."* Nothing to go on yet; the tester is asked to say what was just done when it next happens.

## Not decided

- **Where the cursor is when a document opens.** *"Keep the cursor at the end of the document, but start scrolled to
  the very top."* A document opens at the start of its text (0641); this asks for the cursor at the end with the view
  at the top. That is the owner's to decide.
  *Done in [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md).*
- Whether a rename in a folder kept by name should arrange the folder (above).
  *Decided against in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md): it moves because its name changed.*
