---
status: done
area: editor
---
# 0495 · Math typeset in the editor

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0523](0523-katex-scoped-as-the-page-is-built.md) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).
<!-- /made -->

Adds to [0040](0040-writing-in-the-editor.md) (display math typed with `$$`) and the looks of
[0428](0428-format-editors-and-their-looks.md) §1: math is typeset where it is written, as Quarto's visual editor
shows it, not only in Preview and the renders.

**Status: built.** The owner asked (2026-12-08) what it would take to render formulas as Quarto does with `$$…$$`, and
then: *"Yes, do all that."*

## 1. What the file keeps does not change

The file keeps the TeX, `$x$` and `$$ … $$`, as Pandoc and Quarto read it. Preview and every render typeset it through
Pandoc as before (MathML in HTML and EPUB, LaTeX or Typst in a PDF, Word's own equations). Only the page shows more.

## 2. KaTeX, in the editor

Formulas are typeset by [KaTeX](https://katex.org) (MIT), carried with the app: established, quick enough to typeset as
each key is typed, and offline. MathJax reads a little more of TeX but is several times larger and slower; Temml's
MathML alone is drawn unevenly by the engines. KaTeX's code loads the first time a document shows math; its stylesheet
comes with the editor's, and its fonts load as a formula first uses them.

It is the editor's, not a block renderer's ([0196](0196-components-from-elsewhere.md) step 12): math is part of the
format, as tables are; a renderer draws a block of code by its language, draws SVG that is checked and kept for renders,
and none of that is needed where Pandoc typesets the math in every render.

KaTeX runs untrusted (`trust: false`): `\href`, `\url`, `\includegraphics` and `\html…` are not drawn as links,
pictures or HTML, so what a document's math draws is text and lines alone. Its MathML is drawn with it, for screen
readers.

## 3. How it looks and is changed

- **Display math** (`$$` alone on a line): the formula where the block is. A click on it, or the cursor moved into it
  with the arrow keys, shows its TeX above it to be changed, the formula typeset again under it a moment after each
  key; leaving the block shows the formula alone. A block with nothing in it yet is shown as its TeX.
- **Math in a line** (`$x$`, and `$$x$$` within a line): the formula in the line, in the text's colour. Double-click
  changes its TeX, as the chip did.
- **TeX that cannot be typeset** stays shown as its TeX: a block says why under it; a formula in the line is the chip
  it was, in the deleted colour, saying why in its tooltip.
- A read-only document, and a past version, are typeset the same.

## 4. What a document defines

A formula may use what the document defines, as it would in its render:

- `\newcommand`, `\renewcommand`, `\def` and their kin in any of its math (Quarto's way: a `$$` block of definitions),
  in the document's order;
- its header's `header-includes` (a string, a list, a `{=latex}` block), as Pandoc puts it in a LaTeX document;
- `\DeclareMathOperator`, which KaTeX lacks, read as the `\newcommand` with `\operatorname` it means.

A formula's own definitions stay its own. When what the document defines changes, all its math is typeset again. A
change to the header alone is seen as its math is next typeset.

## 5. The kit: `kuraa.prosemirror` 1.3

A look may say it is typeset: `typeset: 'tex'` on a block of code or a chip, a chip's `displayAttr` naming the
attribute that makes it display math. An editor module may give the TeX a document defines outside its math,
`texDefinitions(doc)` (Pandoc's: `header-includes`). An editor that knows neither shows the TeX as before.

## Not done

- Numbered equations and references to them (`$$ … $$ {#eq-x}`, `@eq-x`): with figures' and tables', in
  [0501](0501-numbered-figures-tables-and-equations.md). *Done in [0501](0501-numbered-figures-tables-and-equations.md).*
- A formula in the line is changed in a dialog, not in place with its formula shown as it is typed.
  *Done in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- TeX that KaTeX does not read (some of `amsmath`'s environments, packages) is shown as TeX in the editor, though the
  render, through LaTeX, may typeset it. *Known limit.*
