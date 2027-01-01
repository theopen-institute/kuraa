---
status: done
area: interface
changes: [0026, 0274, 0388, 0532, 0558, 0813]
---
# 0902 · A tester's fifth round: the third quick batch

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1002](1002-a-testers-reports-of-21-december.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from the round's reports left after 0890 to 0900; built.** Eight
reports with a clear cause or a small remedy. One more, *"Why is that off-centered"* (a caret beside a line's first
letter), is not settled: the picture alone does not say what was off-centre, and the tester is asked.

## Decided

1. **Quotation marks in the title, as in the text.** *"Why is this inverted commas not formatted right? (Just the
   second one) It just happens in the document title."* The title is a field of its own, not the editor's text, and
   took none of its smart punctuation (0274): the system curled the opening mark, nothing the closing one. A header
   block may now say what a character typed in the title becomes (`DocumentHeaderBlock.typed`, optional);
   format-pandoc's says it as its text does, by the document's language, where the person has smart punctuation on.
   The rules moved to a module of their own (`quotes.ts`) that the header and the editor share. *Built*
   (docHeader.ts, header.ts).
2. **History credits the person.** *"In history, why is this 'mateo'? My name is Mateo Graif."* Files made, moved,
   deleted and put back were committed with nobody named (0026's `Co-authored-by`), so git's author for the device
   showed; and History named the author beside the co-authors. Now the page names its person with each, and History
   names a version's co-authors, else its author, as Sets and Words do. Versions from before stay as they were.
   *Built* (hostApi.ts, http.ts, history.ts).
3. **Cancel takes an empty new comment away.** *"Pushing cancel on an empty inline comment doesn't delete it."* In
   WebKit (the desktop app) the click on Cancel or Comment did not reach the button, as the field lost its focus to it
   first; Escape did. The buttons keep the focus in the box now. *Built* (commentbox.ts).
4. **No Claim ownership for the owner.** *"There shouldn't be a claim ownership button if you, in fact, are already
   the owner."* It was hidden from the owner only where this device was still in the workspace; on one taken out, or
   before the policy was read, the owner saw it. Now hidden from the owner always, and from a workspace waiting to
   begin again, where People offers it with its reason. *Built* (peopleView.ts).
5. **Room between pictures.** *"There should be a small default gap between images."* Pictures in one paragraph (one
   per line) touched; such a paragraph's pictures are a paragraph's space apart now, in the editor and when read.
   *Built* (images.ts, styles.css).
6. **Longer lines for whoever wants them.** *"This is the maximum line length, but there is still huge margins on
   either side."* A theme's line length (0558) went to 80 characters; now to 120, the default 66 as before (the theme
   point 1.13, as an older app refuses more than 80). A window narrower than that has lines as wide as it already.
   *Built* (theme-kit).
7. **Return twice: added, then opened.** *"When I create a document in a document set, I want … push enter once to
   create it, then enter a second time to open it … I don't really want the selected process to have a visual
   artifact."* A set's New document field adds on Return and stays for the next title (0388); Return on it empty now
   opens the document just added (⌘ in a new tab, ⌥ beside), the field keeping the focus, nothing highlighted.
   *Built* (SetView.vue).
8. **Workspace keys over Go to file.** *"You cannot do command-something to open a workspace with this bar open."* A
   component's dialog (Go to file, ⌘P) held the page's keys back; a workspace's key (0532) now opens that workspace
   from one alone over the page and closes it, as a click outside does, unless it is held open or took the key itself.
   *Built* (FeaturePanel.vue).

## Not decided

- What was off-centre in the tester's picture of a caret beside "Surf". *Settled by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md): not seen since; opened again if it is.*
