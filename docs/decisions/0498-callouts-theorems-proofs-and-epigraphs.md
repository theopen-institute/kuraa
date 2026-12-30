---
status: done
area: editor
---
# 0498 · Callouts, theorems, proofs and epigraphs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0906](0906-callout-kinds-components-add.md).
<!-- /made -->

Adds to [0439](0439-text-colour-and-alignment-by-named-classes.md) (divs by their classes) and
[0501](0501-numbered-figures-tables-and-equations.md) (theorems numbered). Blocks of a kind of their own for research
and long-form writing, written as Quarto writes them, drawn as what they are in the editor and in every render.

**Status: built.** The owner asked (2026-12-08) which block types would serve research and long-form writing, and then
for three of them: *"implement 1, 2, and 6"*, 2 being callouts, theorem-like blocks with proofs, and epigraphs.

## 1. Quarto's divs, unchanged in the file

| Block | Written |
|---|---|
| a callout | `::: {.callout-note}`, and `-tip`, `-warning`, `-caution`, `-important`; a `title="…"` of its own, or a heading at its start as its title |
| a theorem and its kin | `::: {#thm-line}`, and `lem`, `cor`, `prp`, `cnj`, `def`, `exm`, `exr` (numbered: 0501); a `name="…"`, or a heading at its start as its name |
| a proof | `::: proof` (or `{.proof name="…"}`) |
| an epigraph | `::: epigraph`, its last paragraph whose it is |

Callouts, theorems and proofs are Quarto's, so Quarto renders the same file its own way. The epigraph is Kuraa's: Quarto
and Pandoc keep it as a plain div, its words kept. Quarto's `collapse` and `appearance` for callouts are kept in the
file and not drawn.

## 2. In the editor

- **Drawn as what they are.** A callout is a box in its colour (the theme's: blue, green, orange, red, purple) under a
  line with its icon and title. A theorem's number and name run into its first line, **Theorem 2 (Line).**, its text
  in italic for a theorem, lemma, corollary, proposition or conjecture (LaTeX's plain style) and upright for a
  definition, example or exercise. A proof begins *Proof.* and ends with ∎. An epigraph is set to the right in
  italic, its last paragraph aligned right.
- **Numbered as they change.** A theorem's number is the document's (0501's numbering), drawn again when one before
  it is added or taken away; `@thm-line` reads *Theorem 2*.
- **Named by a click.** A click on a callout's title line gives it a title of its own (nothing: its kind's); on a
  theorem's line, its name; its label, shown at its right while the pointer is over it, is changed the same way and
  keeps its kind's prefix.
- **Made as typed.** `::: note` (or `tip`, `warning`, `caution`, `important`, `theorem`, `lemma`, `corollary`,
  `proposition`, `conjecture`, `definition`, `example`, `exercise`, `proof`, `epigraph`) and Enter makes the block, the
  cursor in it; a theorem gets a label no other has (`thm-3`). Any other word or `{…}` makes a div of it, as Pandoc
  reads one, so `::: text-center` and Enter now centres as it is typed. Columns stay columns' ([0130](0130-images-sized-and-placed-and-columns.md)).
- **From the formatting bar.** **Box**, beside the text's style: where the bar has room, a list (No box, each kind),
  the kind the cursor is in shown chosen. Choosing one puts the selected paragraphs in a box of it (a theorem labelled
  from its first words, `thm-every-line-is`), makes the box they are in that kind, or (No box) takes them out of it,
  other classes, such as an alignment, kept. On a touch screen's bar, a tap makes a note, or takes the cursor's box
  away.

## 3. In renders

pandoc keeps each as a div and gives it no look, so Kuraa's renders shape them on Pandoc's tree, after numbering and
before the looks (render-pandoc's `blocks.ts`, `shapeBlocks`):

| | HTML, EPUB | PDF (Typst) | Word |
|---|---|---|---|
| callout | a box: a coloured rule at its left, its background, by inline styles; its title bold in its colour | a Typst `#block` so | its title bold in its colour, its text as a quote |
| theorem | **Theorem 1 (Line).** before its text, italic as in the editor (0501's numbering) | the same | the same |
| proof | *Proof.* before it, ∎ at the right of its last line | ∎ pushed to the right (`#h(1fr)`) | ∎ after its text |
| epigraph | set in from the left by a third, italic, its last paragraph right | `#pad(left: 35%)` | as a quote |

The title's colour is a colour class (`.orange`), given its look by 0439's pass, so each format colours it as it
colours `[words]{.orange}`. A title or name, once said in words, is taken out of the attributes: HTML would show a
`title` again as the box's tooltip. Exports take Kuraa's light colours, as 0439's do.

## 4. Not done

- **Not pandoc's or Quarto's own Lua filters.** As in 0501: Kuraa renders with pandoc.wasm and no Lua, and a pass on
  the tree in TypeScript is what its renders already do for columns, looks and numbers. *Decided against: renders use pandoc.wasm and no Lua, as 0501 says.*
- **No collapsing callouts**, no `appearance="minimal"`: the file keeps them for Quarto. *Known limit.*
- **No remark, solution or exercise-answer blocks**, Quarto's other proof-like kinds; `::: {.remark}` and the like stay
  plain divs. Added when asked. *Known limit.*
- **A theorem named by a heading** shows the heading on its own line in the editor; the renders run it into the
  number as Quarto does. *Known limit.*
