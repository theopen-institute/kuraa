---
status: done
area: components
changes: [0586]
---
# 0594 · A document's kind under its title, changed there; no count of what to put right

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).
<!-- /made -->

Revises the line under a document's title of [0586](0586-shapes.md) §6, as Kuraa Khaani's documents
([0570](0570-kuraa-khaani.md)) show it.

**Status: decided; built.**

> The owner (2026-12-10): *"For documents inside a Kuraa Khaani, a clear but unobtrusive line right under the title
> should indicate what kind of document this is. It should be possible to change the kind by clicking on it. Get rid of
> the "1 to put right" text. That's weird."*

## 1. The kind, named first on the line

The line under the title begins with the name of the shape that applies to the document (*Field memo*, *Concept map*),
quiet: muted, small, before the fields the shape puts there. A document of two shapes names both, one after the other.
It is Shapes that draws it, not Khaani, so a workspace's own shapes are named the same way; Khaani's kinds are shapes
(0586 §9), and a document of no shape still shows no line.

## 2. Clicked, the kinds it may be instead

A press on the name lists the kinds the document may be: the other values of the header field its shape applies by
(`khaani:`), each named by the shape in effect for it (a workspace's concept map in place of Khaani's, where it extends
it), its own ticked. One chosen sets that field in the header, as the fields on the line are set; the line and the text are checked against the new shape at once (a concept map's missing sections show
as faint lines with **Add**, as for any document). A shape applying by a folder or a type has no others to offer, so its
name is not a button unless the document lacks something (§3). A document only read cannot be changed.

## 3. What it lacks: in the same list, no count

*"N to put right"* is gone. What the document lacks of its shape, or has out of place, is listed under the kinds in the
same menu, below a rule, each with what puts it right where that is plain (*Arguments is missing — Add Arguments*),
chosen to do it; one with no plain remedy is listed, not chosen. A small dot after the kind's name says the list has
something in it, and its tooltip how many. Most of it is shown where it belongs anyway: a needed field marked on the
line, a missing section as a faint line in the text, a block out of place marked at its side.

## Not decided

- Giving a kind to a document of a Khaani project that has none, from under its title (its dashboard lists those, with
  a choice of kind): Shapes does not know projects, so it would be Khaani's own line.
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).*
- Whether changing the kind should move the document into the new kind's folder (*Field memos*, …): it stays where it is. *Settled by [0599](0599-khaani-keeps-each-kind-in-its-folder.md).*
