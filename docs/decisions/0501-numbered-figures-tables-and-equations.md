---
status: done
area: editor
---
# 0501 · Numbered figures, tables and equations, and references to them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

Adds to [0040](0040-writing-in-the-editor.md) (citations), [0130](0130-images-sized-and-placed-and-columns.md)
(figures) and [0106](0106-compile.md) (Compile); builds on [0495](0495-math-typeset-in-the-editor.md). Quarto's
cross-references, written as Quarto writes them, numbered by the editor as they are written and by Kuraa's renders.

**Status: built.** The owner asked (2026-12-08) which block types would serve research and long-form writing, and then
for the first of them: *"implement 1, 2, and 6"*, 1 being numbered figures, tables and equations, references to them,
figure panels, and lists of figures and tables in a compiled book.

## 1. Quarto's syntax, unchanged in the file

A label on what is numbered, a citation of it where it is referred to:

| Numbered | Written |
|---|---|
| a figure | `![The harbour](harbour.png){#fig-harbour}` |
| a figure of figures (a panel) | `::: {#fig-views layout-ncol=2}` holding labelled images, its last paragraph its caption |
| a table | its caption `: Counts by year {#tbl-counts}` (or a `::: {#tbl-…}` div) |
| an equation | `$$` … `$$ {#eq-energy}` |
| a section | `# Arrival {#sec-arrival}` |
| a theorem and its kin | `::: {#thm-line}` (also `lem`, `cor`, `prp`, `cnj`, `def`, `exm`, `exr`); a heading at its start is its name |

A reference is `@fig-harbour`, `[@fig-harbour]`, `[-@fig-harbour]` (the number alone), or several, `[@fig-a; @fig-b]`.
Quarto renders the same file the same way; Pandoc alone reads the references as citations, so Kuraa's renders number
them themselves (§3).

## 2. In the editor

- **Numbered as they are written.** A labelled figure has a caption line under it, **Figure 1:** and its description;
  a labelled table **Table 1:** and its caption (a captioned table without a label shows its caption too, which it did
  not before); a labelled equation its number, (1), at its right; a panel's last paragraph is its caption, numbered;
  its figures are lettered. Each kind is counted through the document; a section by its place among the headings
  (1.2). The numbers are the page's: nothing is written for them.
- **References read as words.** `@fig-harbour` shows as *Figure 1* in the accent's colour, its tooltip the caption;
  `-@` the number alone; a label nothing has, *?@fig-harbour* in the warning colour.
- **Typing `@`** offers what the document numbers first, by label, kind or caption (`@fig` lists the figures), then
  the bibliography and the libraries as before.
- **Labelling**: an image's bar has **Label…** (offering `fig-` and its file's name); a table's right-click menu has
  **Caption…**, the label at its end; a block of math has a field after *math* for its label.

The file's form for a labelled equation, `$$` on a line, its TeX, `$$ {#eq-…}`, is now read as the block of math it
looks like, its label kept (`math_display`'s `attrs`), not as a paragraph of display math: written back the same, and
the same to Pandoc. Pandoc's type is version 10 for it. Written otherwise (on one line, with more after it), it stays
math within its paragraph.

## 3. In renders

Renders number on Pandoc's tree before it is written (`render-pandoc`'s `crossrefs.ts`), with words, the same way in
every format, so a PDF says what the page and a Word file say:

- a figure's or table's caption begins **Figure 1:**, **Table 1:**; a panel's figures **(a)**, **(b)**;
- an equation is two columns, the math and its number at the right, laid out as columns are (0130: a flex row in HTML
  and EPUB, a Typst grid, a Word table without borders);
- a theorem's text begins **Theorem 1 (its name).**;
- a reference is the words, *Figure 1*, a link to what it refers to; in a PDF the words alone (Typst refuses a link to
  a label it lacks, and Pandoc gives it only some);
- a reference to a label the document lacks is **?@label**, and the render says which.

This happens before citeproc, which no longer sees them. In a PDF that numbers anything, Typst's own numbers for figures
are switched off (`#set figure(numbering: none)`), so its figures are numbered as the rest are, labelled ones alone.

Kuraa numbers them itself rather than through [pandoc-crossref](https://github.com/lierdakil/pandoc-crossref), the
established filter: it reads its own syntax (`@fig:x`), not Quarto's; it is a native program built for one version of
Pandoc, where Kuraa runs pandoc.wasm on every device; and it numbers through each format's own counters, where Kuraa
wants the same words everywhere. The pass is small (one walk of the tree) and tested against Pandoc's own reading.

## 4. Lists of figures and tables

A header's `lof: true` and `lot: true` (Pandoc's and Quarto's names) put a list of the labelled figures, and of the
tables, at the document's start, each line its number and caption, linked. Compile has **List of figures** and **List
of tables** beside **Table of contents**, kept in the folder's `.kuraa-compile.yml` as `lof` and `lot` and written into
the book's header.

## 5. The kit: `kuraa.prosemirror` 1.4

A code block's header field may say what it is for while empty (`header.placeholder`): the math block's *{#eq-…} to
number it*.

## Not done

- Numbers per chapter in a book (*Figure 2.3*): a book is numbered through, as one document.
  *Done in [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).*
- R Markdown rendered by R (`engine-r`) numbers as rmarkdown does (bookdown's `\@ref(fig:x)`), not by this.
  *Known limit.*
- Quarto's prefixes for other kinds (`lst-` listings, `sol-`, `rem-`), and its options (`crossref:` titles, `fig-prefix`). *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
