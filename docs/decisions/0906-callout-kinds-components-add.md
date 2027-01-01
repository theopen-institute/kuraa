---
status: done
area: components
changes: [0498, 0146, 0428]
---
# 0906 · Callout kinds components add

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

**Status: built.** A tester writing an assistant component asked to add a callout kind of their own: a "Claude" box
beside Quarto's note, tip, warning, caution and important. The owner approved it (2026-12-18).

Until now the callout kinds were fixed (0498): format-pandoc's `divs.ts` read only `callout-(note|tip|warning|caution|
important)`, and render-pandoc's `blocks.ts` kept its own copy of the table, held equal by a test. Any other
`callout-<name>` was a plain div.

## Decided

1. **A point, `format-pandoc.callouts` 1.0, a contribution point of format-pandoc's.** A component adds kinds with
   `contribute(CALLOUT_KINDS, { kinds: [{ name, label, colour, icon? }] })`, from its page part (for the editor) and
   its host part (for Kuraa's renders). It names the point in `uses`. A kind is data, checked and never run:
   - `name`: its class (`callout-<name>`) and the word that makes one (`::: claude` and Enter). Lowercase letters,
     digits and hyphens, beginning and ending with a letter or digit, at most 40 characters. It may not be one of
     Quarto's five, which cannot be overridden, nor a word `:::` already makes (theorem, proof, epigraph, references…),
     or `::: proof` would mean two things.
   - `label`: the box's head where it has no title, and its name in the formatting bar's **Box**.
   - `colour`: one of the theme's nine (gray … red, as `--text-<name>` and `--bg-<name>`; it follows a light or dark
     theme), or a hex colour, whose tint is mixed from it. Nothing else: no other CSS reaches the page or a style
     attribute, and a hex colour can be drawn in Typst too.
   - `icon`, optional: Lucide's form (`IconNode`), the form the built-in icons take. Only shapes (path, circle, rect,
     line, polyline, polygon, ellipse) and their geometry are taken. Without one, or with one that is not that, the
     kind gets a speech bubble.

   A kind that will not do is left out, and the reason is said to its author: in the console in the editor, in the
   render's log. A name two components give belongs to the first, in the order the components are listed.
   *Built* (`components/format-pandoc/src/callouts.ts`).
2. **One table, one reading.** Quarto's five, the check of a contributed kind, and how a div's classes name its kind
   (`calloutClass`: Quarto's first, then any other valid name) are format-pandoc's, published in its contract
   (`readCallouts`, `calloutClass`, `CALLOUTS`). The editor reads them there, and so does render-pandoc, which now
   imports `@kuraa-writer/format-pandoc/contract` (shared with host halves) instead of keeping a copy. The test that
   held the two tables equal is gone with the copy. *Built.*
3. **Shown where callouts are.**
   - In the editor, contributed kinds are drawn as Quarto's are: the label in the head, its colour, its icon. They are
     offered in **Box** after Quarto's five, and `::: <name>` and Enter makes one. Past versions and embedded editors
     (`editor.embed`) read them too.
   - In Kuraa's renders (HTML, EPUB, Word, PDF; and published pages), a kind is drawn in its colours. A hex colour's
     title is coloured in HTML and EPUB only, since the renders' looks (0439) colour the theme's nine alone. Its box
     is drawn in its colour in every format that draws boxes.
4. **A kind no component here adds still opens.** Any `callout-<name>` is a callout now, whether or not a component
   here adds it. It is drawn as a box of its own, in grey, with a speech bubble, named by its class (`callout-to-do`:
   "To do"), and marked `data-unknown` (its head's tooltip says so). Its text is edited as any callout's, and its
   Markdown is kept as written. A component turned on later names it properly the next time it is drawn.
5. **Outside Kuraa.** Quarto and Pandoc know only Quarto's five. A document exported or rendered by them shows any
   other kind as a plain div: its text without a box. Kuraa's own renders draw them.
6. **A format's own points are gathered by the core.** A format runs no part of its own (defineFormat), so it cannot
   read contributions as a feature does (0146). The core gathers them for it, from the parts in use whose manifests
   name the point, for a point the format's manifest `provides` in the token's major. It hands them on to what
   edits or renders the format's documents. Three kits gain a member each (minor versions, `@since`):
   - `kuraa.prosemirror` 1.8: `EditorContext.contributions(point)`, which the editor fills.
   - `kuraa.formats` 2.1: the formats' service's `contributions(point)`, the page's gathering, which the editor asks.
   - `kuraa.run.renderers` 1.1: `RendererContext.contributions(point)`, the host's gathering (`toFormat`), given to
     renderers.

   The page is now passed the formats' manifests (it had only the features'), and Settings › Components counts a
   format's own points as offered, not as points nobody here provides (a component adding kinds "adds to Pandoc
   Markdown"). *Built* (core/client featureHost.ts, formats.ts;
   core/host features.ts, renders.ts, publications.ts; text-editor).

Tests: format-pandoc's `callouts.test.ts` (the checks) and `blockdivs.test.ts` (any kind read, made, offered and kept
round the Markdown unchanged); core/client's `features.test.ts` (a format's point counted as offered); core/host's `hostFeatures.test.ts` (a format's
point's contributions gathered for renders); render-pandoc's
`blocks.test.ts` (a component's kind and an unknown one in HTML, PDF and
Word); and `component-client.spec.ts` (a component from a package, `core/host/test/fixtures/acme-callouts`, whose kind
the editor draws and makes, beside one no component adds).

## Later

- A kind's label in other languages: a component gives one label, in its own words, for now. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- What the editor and the bar show is read when a box is drawn and when the editor is opened. A component turned on
  while a document is open names its boxes there once they are drawn again; the bar's **Box** offers its kinds the
  next time the document is opened. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- The page reads formats' own points from the manifests it is passed: Kuraa's own formats. A format from elsewhere
  that provides a point of its own has its contributions gathered on the host but not yet on the page.
- The importers (Obsidian, Notion) still map their callouts to Quarto's five.
  *Answered: neither does. Obsidian's callouts keep their own names ([0197](0197-importing-from-obsidian.md)), and
  Notion's name no kind.*
