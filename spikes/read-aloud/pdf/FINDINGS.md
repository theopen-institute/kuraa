# Read-aloud spike: a PDF as speakable text, mapped back to the page

The offsets are `pdfTextOf`'s (0202), the space the viewer already highlights in (`PdfMark`) and scrolls to (`reveal`).

**Samples** (downloaded to the session scratchpad; not kept in the repo):

| file | what | tagged |
|---|---|---|
| bert | arXiv 1810.04805, ACL two-column | no |
| attention | arXiv 1706.03762, single column, math-heavy | no |
| plos | PLOS ONE 2020, sidebars, big tables | no |
| rickert-fr | HAL philosophy article, 165 footnote lines | no |
| dickens-fr | HAL literature article, footnotes, English abstract in small type | no |
| frontiers | two-column, InDesign | yes, shallow (all `P`; tables are artifacts) |
| ltnews | LaTeX News 41, LaTeX tagging project | yes, rich (H1, Code, LI/Lbl) |
| scan-unity | 1899 newspaper, Internet Archive OCR layer | no |

No scan without any text layer was found. Detecting one is trivial: no items on a page that has an image.

**Scripts** (`npx tsx …`):
- `load.ts`: mirrors the app's pdf.js options, imports the real `pdfTextOf`, and gives each item's geometry and offset. Optionally reads marked-content ids and the structure tree.
- `probe.ts` / `tagged.ts`: tags, ligatures, private-use characters.
- `layout.ts`: lines, two-column test, XY-cut order, structure-tree order.
- `order.ts [--show]`: compares the orders.
- `speech.ts`: the pass (`classify`, `speak`) and the map (`toSource`, `toSpeech`, `hit`, `wordAt`).
- `report.ts [--kinds|--hyphens|--text=N|--examples]`: what was dropped, map self-check, examples.
- `audit.ts file n`: seeded random lines, for judging by hand.
- `sentences.ts [--show]`: sentence segmentation.
- `captions.ts`, `roles.ts`, `dump.ts`: debugging views.

## 1. Reading order

Lines that step backwards when pdf.js order is compared with geometric order:

| sample | two-column pages | backward steps | where |
|---|---|---|---|
| bert | 16 | 52 | all inside figures; 0 in body text |
| attention | 0 | 22 | author block, formulas, table cells |
| plos | 2 | 43 | header drawn last; floats mid-paragraph |
| rickert / dickens | 0 | 24 / 17 | page number only |
| frontiers | 13 | 20 | — |
| ltnews | 8 | 1 | — |
| scan (OCR) | 13 | 54 | genuinely broken |

Against the tags, pdf.js order has 1 and 3 backward steps; geometric order has 19 and 8. Mean Kendall distance is 0.012 against 0.048 (frontiers) and 0.008 against 0.027 (ltnews).

- No body text had interleaved columns. Reordering by geometry makes things worse.
- Where pdf.js order is wrong, it is material we skip anyway.
- The XY-cut comparison is a cheap detector for PDFs that do interleave (OCR, some converters).
- pdf.js already gives ligatures as separate letters.
- Broken text layers set a ceiling no heuristic can fix:
  - plos has 158 replacement or private-use characters.
  - In dickens, "elle-même" comes out as "ellem ême", and en dashes are lost.

## 2. What to skip, how to speak it (`classify` in speech.ts)

Each line gets a kind; only `body` and `heading` are read by default.

- **rotated**: the item is drawn rotated (arXiv stamp, sideways words in figures).
- **header-footer**: in the top or bottom 10% of the page, and repeated (digits normalised) on ≥25% of pages, or a lone page number. On a tagged PDF: content outside the structure tree.
- **references**: from a References / Bibliographie / Literatur heading until an Appendix heading in larger type.
- **caption**: starts "Figure/Table N[.:|]" and doesn't continue a prose line; runs on until a gap.
- **footnote**: smaller than body type, in the lower half of the page, with no body line below it in its column.
- **figure-text**: smaller than 0.8 × body type.
- **table**: ≥60% numeric tokens.
- **equation**: ends in an equation number, or is mostly math symbols and indented from its column.
- **heading**: larger than body type, or "2.1 Title" with no final punctuation.

Then:
- Superscript markers and numeric citations `[12]`, `[3, 4]` are dropped.
- Paragraph ends become `\n`; other line ends become a space.
- A word hyphenated at a line end is joined or kept by these rules, in order:
  1. The right part continues as a compound ("left-" + "to-right"): keep the hyphen.
  2. The hyphenated form appears elsewhere in the document: keep it.
  3. The joined word appears elsewhere: join.
  4. Both parts are known words, or the left part is a known word of 4+ letters and the right part is not a mere ending: keep the hyphen.
  5. Otherwise, join.

  Hand-judged: 2 errors in 338 (about 12 before tuning on these samples). The document is its own dictionary, so this works in any language.

**Hand audit** (25 lines read and 25 left out per PDF, judged by eye):

| sample | read, shouldn't be | left out, shouldn't be |
|---|---|---|
| bert | 1/25 | 0/25 |
| attention | 6/25 (formula pieces, figure labels, table header) | 0/25 |
| plos | 0/25 | 0/25 |
| rickert | 0/25 | 0/25 |
| dickens | 2/25 (HAL cover page) | 4/25 (abstract in small type) |
| frontiers | 0/25 | 0/25 |
| **total** | **9/150 ≈ 6%** | **4/150 ≈ 3%** |

These rules were tuned on the same samples, so expect worse on unseen papers.

- Captions: 30/30 found, and 7 prose lines beginning "Table 6. …" correctly not taken for captions.
- Running heads: the heuristic agrees with the tags' artifacts on 38 lines, with 0 found by the heuristic alone.
- Not handled: front matter (cover pages, sidebars, author blocks), table headers in body type, inline math, URLs read out.
- 56–80% of a paper's text is spoken.

**Recommended defaults for v1:**
- Skip running heads and feet, footnotes, figure text, tables, captions, equations, references and numeric citations.
- Optionally say "equation" mapped to the equation's span, so the whole formula lights up while it is said.
- A click on something skipped starts at the next text that is read.

## 3. The map

```ts
interface Run { s: number; n: number; o: number; on: number } // speech [s, s+n) ↔ pdfTextOf [o, o+on)
```

- Copied text has `on === n` and maps character for character.
- Inserted spaces and line ends have `on = 0`.
- A said word standing for a span has `on > n`.
- Runs are kept in speech order and in source order, so any reading order works.

Functions:
- `toSource(s, e)`: returns passages, merging gaps of ≤3 characters, so "objective" maps to `"ob-\njective"` as one mark.
- `toSpeech(o)`: the speech offset, or the next character read after a dropped one.
- `hit(page, x, y)`: the nearest item and the character in it. In the app, `caretPositionFromPoint` on spans with `data-o` gives this directly.
- `wordAt`: the word at or after a speech offset, via `Intl.Segmenter`.

Self-check on all 8 PDFs: 0 bad runs, and 61,862/61,862 source→speech round trips exact.

Examples:

```
speech word "model" @4885 → page 2 [4984, 4989) "model"
speech word "objective" @3971 (broken over lines) → page 2 [4057, 4068) "ob-\njective"
speech word "to-right" @3925 → page 2 [4010, 4019) "to-\nright"
speech word "pleinement-achevée" (rickert) → page 8 [19607, 19626) "pleinement-\nachevée"
click p2 (149, 505) → item 25 char 13 → offset 4878 → speech 4781 word "many"
click p2 (179, 101) → item 81 char 24 → offset 6097 → speech 5985 word "incorrect"
```

This relies on pdf.js's item order being the same in the host and the client, as 0202 already does.

## 4. Libraries and tags

**pdf.js.** `getStructTree()` combined with `getTextContent({includeMarkedContent:true})` links the structure tree to exactly the items `pdfTextOf` counts (checked: identical str items with and without marked content). But only 2 of 8 samples were tagged, and none of the arXiv, pdfTeX, HAL or PLOS PDFs. Publisher tags can be shallow. Use tags when present; don't depend on them. pdf.js has no layout analysis of its own.

**JS libraries** (from memory, not tried):
- `unpdf`, `pdf-parse`, `pdf.js-extract`, `pdf2json`: no reading order beyond pdf.js's.
- `pdf-to-markdown`, `@opendocsg/pdf2md`: similar heuristics, but no map back to items.
- mupdf.js: AGPL, and offsets that aren't pdf.js's.

None beats our own ~200 lines, because none keeps the map to pdf.js items.

**Heavier tools:**
- **GROBID**: Podman component; the CRF image is about 500 MB, the deep-learning image about 8 GB and GPU-preferred.
- **Docling**: MIT; its heron layout model (RT-DETRv2, about 43M parameters, permissive licence) has community ONNX exports, so it might run in WASM in the client (not tried). Otherwise a Podman component of several GB.
- **Marker** (GPL-3), **MinerU** and **PyMuPDF** (AGPL): licences hard for a shipped app.
- **pdfplumber** / **pdfminer** (MIT): geometry heuristics, roughly what `layout.ts` already does.
- **Nougat**: rewrites the text, so the map is lost.

Any heavy tool fits as a box classifier and orderer matched to pdf.js items; only `classify` would change.

## 5. Sentence segmentation

ICU already handles decimals, "Fig. 3", and "et al. (2020)". `\n` is a hard break. Suppression locale extensions like `-u-ss-` are dropped by V8.

| sample | false breaks, Segmenter alone | with fix-up |
|---|---|---|
| bert | 3 | 0 |
| attention | 1 | 0 |
| plos | 2 | 0 |
| rickert | 0 | 0 |
| dickens | ~16 ("Mr." ×13) | 1 |
| frontiers | 2 | 0 |
| ltnews | 5 ("[2, p." / "93]") | 0 |
| **total (~1,900 sentences)** | **~29** | **1** |

The fix-up merges:
- after abbreviations that are never sentence-final;
- after "et al." only before a lowercase word, digit or bracket;
- after an initial only when it follows a capitalised word or another initial. "heads as A." and "matrix Q." stay separate sentences.

German "z. B." still breaks; the abbreviation list needs entries per language.

Long sentences: rickert has 34 over 400 characters (median 262). The TTS engine's chunking may need to split them at clauses.

## Recommendation and later

**v1:**
1. pdf.js plus these heuristics, in the host next to `pdfFileText`, in a shared module so the client can map clicks and highlights too.
2. Tags first for artifacts and order, where a PDF has them.
3. Geometric order as a safety net on pages that disagree.
4. Skip toggles: footnotes, captions, references, citations.
5. `Intl.Segmenter` plus the fix-up.

**Later:**
- OCR for scans: Vision on macOS, tesseract.js elsewhere, producing items in pdf.js's shape so the map is unchanged.
- A quality check that offers re-OCR for bad OCR layers.
- Docling or GROBID for hard pages.
- Footnotes read inline at their marker, and spoken math.
- Front-matter detection.

Sources: [Docling layout models](https://arxiv.org/abs/2509.11720) · [heron ONNX](https://huggingface.co/ningpp/docling-layout-heron-ONNX) · [GROBID Docker](https://grobid.readthedocs.io/en/latest/Grobid-docker/)
