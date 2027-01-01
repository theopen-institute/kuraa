---
status: done
area: research
changes: [0570]
---
# 0597 · A document's Khaani kind in `khaani-type:`, so Khaani's fields can be `khaani-…`

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

Revises the header field of [0570](0570-kuraa-khaani.md) step 1 (`khaani: field-memo`), as the shapes of
[0586](0586-shapes.md) apply by it and the graph of [0572](0572-the-graph.md) §1b finds by it.

**Status: decided; built.**

> The owner (2026-12-10): *"I'd like to add more header fields under the "khaani" name space. To do that, the current
> "khaani" field should probably be renamed to something like "khaani-type"."* Then, with `khaani-kind` and
> `khaani-genre` weighed: *"go with khaani-type"*.

## 1. The field

A document's kind is said in `khaani-type:` (`khaani-type: field-memo`), not `khaani:`. Khaani's six shapes apply by
it (`applies: { field: khaani-type, is: field-memo }`), it is the field the kind under the title changes (0594), and
the graph finds by it (`[khaani-type:observation]`). Everything else about a kind is as 0570 says: what the dashboard
and the pages call it (a *kind*) is unchanged; only the field's name is.

**A flat prefix, not a map.** Khaani's fields to come are named `khaani-…` beside it, each a field of its own, as
the first already is (`khaani-date:`, a new observation's day, 0570).
`khaani: { type: …, … }`, one field holding a map, was not taken: the shapes' `applies:` and `fields:`, a set's
columns, the line under the title and the graph's `[field:value]` all name a field by its name, and none reads inside
a map. Kuraa names its own fields with dashes already (`shape-version`, `kuraa-document-id`).

**Why not `khaani-kind`** (the word Khaani's code and pages use) **or `khaani-genre`**: weighed, and not the owner's
choice. *Type* elsewhere in Kuraa is a document's format (a shape's `applies: { type: … }`) and the field a Notion
import often carries (`type:`, which *Copy their kinds from a field…* reads); `khaani-type` is told apart from both by
its prefix.

## 2. Documents written before: moved at a step

A project's documents that still say their kind in `khaani:` are of no kind to Khaani until moved. The dashboard's
first next step says so (*N documents say their kind in “khaani”, now “khaani-type”*), and **Move to “khaani-type”**
writes `khaani-type:` and takes `khaani:` away in each of them, in one commit (credited, undone as one). Only documents
of no kind are moved, and only where the old field names a kind; `khaani:` is not offered among the fields to copy
kinds from (0570), as the step does it. Reading the old field as the kind instead, for good, was not done: two names
for one field would be read everywhere the field is (the shapes, the graph, a set's columns) for ever.

## Not decided

- Which of Khaani's other fields take the prefix: `from:`, `argument:`, `source:` and `code:` are bare as 0570 named
  them. The owner's new fields will say; a field any document could have (a status, a date) may well stay bare.
  *Decided against in [1149](1149-ten-more-open-questions-bibliographies-and-back.md): they keep their names.*
- When the move step goes: once the owner's workspaces have no `khaani:` left.
  *Done in [0754](0754-transitions-marked-to-go.md): the move step is gone.*
