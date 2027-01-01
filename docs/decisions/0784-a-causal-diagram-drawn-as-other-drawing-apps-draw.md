---
status: done
area: editor
changes: [0475]
---
# 0784 · A causal diagram drawn as other drawing apps draw

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0840](0840-a-causal-diagrams-variables-as-circles-its-editor-kept-in-webkit.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14); built.** The owner: *"the interface for dagitty isn't very good. Look at
how other diagram drawing apps work, and propose a better interface. It should be easy to build new diagrams in an
intuitive and clear way."* The proposal (a design canvas of four screens) was accepted as it stood: *"yes, write it up
and build it"*.

## Why

0475 put DAGitty's own editor in the block unchanged. On dagitty.net that editor sits between panels of checkboxes, a
legend and an analysis; in Kuraa it stood alone, and so:

- almost everything was a key pressed with the pointer over a variable (E, O, A, U, R, D), told only in a paragraph
  under the drawing;
- a click on empty space, which in every other app lets go of what is selected, put a grey box over the whole drawing
  asking for a new variable's name;
- two variables were joined by clicking one and then the other, a mode nothing showed, and the same two clicks again
  silently took the arrow away;
- Delete and Backspace marked a variable adjusted (in DAGitty's key handler they fall through to A's case);
- a both-ways (`<->`) or undirected (`--`) link could not be made from the drawing, and nothing said what the colours
  meant;
- what DAGitty is for, what to adjust for, was not shown at all.

What the other drawing apps (draw.io, Excalidraw, tldraw, FigJam, Miro, Whimsical, Obsidian's canvas, yEd, the mind-map
apps) have settled on: double-click to add, named in place; dots on a shape's edges, dragged to another to join them or
to empty space for a new one, already joined; a small toolbar beside what is selected, saying what it is with buttons
that stay pressed; Delete, Enter and Esc as everywhere; a legend; Fit and a tidy layout.

## The decision

1. **Kuraa draws the diagram, in the document and in its editor alike.** DAGitty's library still reads the block's
   text, writes it again, lays it out and works out what it implies; its editor (`DAGittyController`) is no longer used,
   and with it go the three habits 0475 §4 had to work around (a window listener per drawing, the pointer placed by
   `offsetLeft`, keys read without their modifiers). The drawing is the same as it is shown and as it is changed:
   variables as rounded labels (the exposure green with a triangle, the outcome blue with a bar: DAGitty's colours, with
   a mark so that they are not told apart by colour alone; adjusted outlined heavily, unobserved dashed, selected on
   outlined twice), and arrows on a causal path green, on a biasing path left open red, as DAGitty colours them. A
   small model is drawn at its size, not stretched across the page. *Built.*
2. **Adding and joining.** Double-click empty space (or **＋ Variable**, or N) for a new variable, its name typed in
   place: Enter keeps it, Esc gives it up, Tab keeps it and goes on to another it points to. Dots on the variable under
   the pointer (and on the one selected, for a finger) are dragged onto another variable to join them, or to empty space
   for a new variable there, already joined and being named. Tab on a selected variable makes a new one it points to,
   Shift-Tab one pointing to it. A new, empty diagram offers **Start with an exposure and an outcome**, the two named in
   turn. *Built.*
3. **A toolbar beside what is selected.** A variable's: Exposure, Outcome, Adjusted, Unobserved, Selection (one at a
   time, as DAGitty has them; pressed for what it is), Rename, Delete. An arrow's: one way, both ways, no direction
   (pressed for what it is), Flip, Delete. It goes where it covers least of the diagram. A link that would make a cycle
   in a DAG, or that is there already, is refused, saying so (*"That would make a cycle (a → b → a)"*). Keys: Delete and
   Backspace remove, Enter or F2 (or a double-click) renames, the arrow keys nudge, E, O, A, U and S mark as before;
   Esc lets go of the selection, and with none leaves the editor as before. *Built.*
4. **A legend and a line of hints** under the drawing, in place of 0475's paragraph. *Built.*
5. **The analysis, beside the drawing** (below it where the block is narrower than 720 pixels; **Analysis** hides it):
   the effect asked about, the minimal sets to adjust for (each with **Mark as adjusted**, which marks that set and no
   other), or that none is needed or none will do; what is adjusted for now and whether a biasing path is still open;
   and what the diagram says should hold in data (`x ⊥ y | z`). DAGitty's library works it out
   (`listMsasTotalEffect`, `causalFlowGraph`, `activeBiasGraph`, `listBasisImplications`) as the diagram changes, for up
   to 60 variables. *Built.*
6. **Moving about.** Drag empty space to move the whole drawing, pinch (or ⌘/Ctrl and the wheel) to zoom about the
   pointer; a plain wheel still scrolls the page. **Fit** shows it all; **Tidy layout** lays it out anew with DAGitty's
   spring layout, seeded so that the same model is laid out the same. *Built.*

Each change is still one change of the block's text, written as DAGitty writes a model, one step for Undo (0475 §3); a
move is written once, when the drag ends. Where the text keeps DAGitty's bounds (`bb`), they are made to hold every
variable again, so that dagitty.net shows the whole of a model pasted into it.

## Not decided

- Code and drawing side by side (**Both**, in the proposal): the block's header switches between them (0475 §3); showing
  both at once is the core's to do, for every renderer that edits.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*

## Later

- An arrow's bend dragged: a bend the text gives (`a -> b [pos="…"]`) is drawn, but cannot yet be changed in the drawing.
  *Done in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- Several variables selected at once (a box dragged round them, Shift-click), to move or mark together.
  *Done in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).*
- The analysis for direct effects and instruments, which DAGitty's library also works out. *Done: once an exposure and an
  outcome are marked, the panel also says what to adjust for to estimate the direct effect (or that it is the total
  effect, where nothing lies between), and, for one exposure and one outcome, the instruments and what each is given
  (`listMsasDirectEffect`, `conditionalInstruments`; `analyse` in `components/blocks-dagitty/src/model.ts`).*

## Untried

Tried in the browser (Chromium) against `pnpm dev`, light and dark: adding, joining, naming, the toolbars, a cycle
refused, Delete, Undo, Esc, the empty diagram's start. Not tried in the desktop app (WebKit), nor on a phone or tablet
by touch (its pointer events are the mouse's, and a double tap is told by time and place, not by the browser's
`dblclick`).
