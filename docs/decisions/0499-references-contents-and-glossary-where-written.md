---
status: done
area: editor
---
# 0499 · References, contents, lists and a glossary where they are written

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

Adds to [0040](0040-writing-in-the-editor.md) (citations), [0501](0501-numbered-figures-tables-and-equations.md)
(lists of figures and tables) and [0498](0498-callouts-theorems-proofs-and-epigraphs.md) (divs of a kind of their
own). What a document makes from itself (its bibliography, its contents, its lists, its glossary) placed where the
writer puts it, shown there in the editor as it will be rendered.

**Status: built.** The owner asked (2026-12-08) which block types would serve research and long-form writing, and then
for three of them: *"implement 1, 2, and 6"*, 6 being where the bibliography goes, and table of contents and glossary
blocks.

## 1. In the file

| Made | Written |
|---|---|
| the references | `::: {#refs}` … `:::`: Pandoc's (and Quarto's) place for the bibliography; else it goes at the end, as before |
| the contents | `::: toc` … `:::`: the headings, levels 1 to 3 |
| a list of figures, of tables | `::: lof`, `::: lot`: 0501's lists, here rather than at the start (the header's `lof`/`lot` still put them there) |
| a glossary | `::: glossary` holding a definition list (`Term` / `: Its meaning`); a term referred to as `@gls-mean-free-path` |

What the div holds is its title (`## Contents`, or words); with nothing in it and no heading straight before it, it is
given one: *Contents*, *References*, *List of Figures*, *List of Tables*. The contents leave out a heading marked
`{.unlisted}`, one in a callout (its title) or naming a theorem (its name), as 0498 reads those, and the made blocks'
own. `toc`, `lof`, `lot` and `glossary` are Kuraa's: Quarto keeps them as plain divs, their titles kept, and puts its own
contents where its header says. A glossary's label is `gls-` and its term's words (`Mean free path`:
`gls-mean-free-path`), so a reference is written as the term reads; its kind is 0501's, so `@` offers the terms with the
document's numbered things.

## 2. In the editor

- **Shown where written.** Its title (the placeholder title where it has none), then the list, not edited: the
  contents indented by level, the figures or tables as *Figure 1: …*, the works cited in the order a bibliography
  gives them (by author, then year), a key not in the bibliography after them in the warning colour. A click on an
  entry goes to the heading, figure or table. Each is drawn again as what it lists changes, and the references as the
  bibliography is read again.
- **Made as typed.** `::: references` (or `::: bibliography`), `::: contents`, `::: figures`, `::: tables`,
  `::: glossary` and Enter, as 0498's words; `::: toc`, `::: lof`, `::: lot` make the same.
- **Definition lists typed.** A term on its line, then `: ` at the start of the next, makes the term and its meaning,
  joining a list just before it. Enter at a term's end goes to its meaning; Enter on an empty last line of a meaning
  starts the next term; Enter on an empty term leaves the list. For a glossary, and anywhere.
- **A glossary's references** read as the term (`@gls-entropy`: *Entropy*), its tooltip *Glossary: Entropy*.

## 3. In renders

On Pandoc's tree, as 0501's and 0498's passes:

- **The references**: citeproc fills `#refs` where it is; what the div held, its title, is put before it (citeproc
  replaces what it holds).
- **The contents**: in HTML, EPUB and Word a list of links to the headings, each level within its parent's; in a PDF,
  Typst's outline (with page numbers), three levels deep. Its own title unlisted.
- **The lists**: 0501's, where `::: lof` and `::: lot` are.
- **The glossary**: its terms sorted alphabetically (by letter, case and accents aside), each with its label; a
  reference is the term's words, a link to it (words alone in a PDF, as 0501's references).

## 4. Not done

- **No index** of terms with pages: a glossary lists meanings, not where words are used. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- **No glossary built from terms marked in the text**: the glossary is written, and referred to. *Known limit.*
- **Word's contents is a list of links, not Word's TOC field**: a field asks to be updated on opening, and its page
  numbers are Word's to make; the list reads the same everywhere but a PDF. *Decided against: a TOC field asks to be updated and its page numbers are Word's.*
