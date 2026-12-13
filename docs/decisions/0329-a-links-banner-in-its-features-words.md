---
status: done
area: editor
---
# 0329 · A link's banner in its feature's words

> Follows the second review of the core (3 December 2026, kept outside the repository): a row of its section 4 ("the
> contract kits: implementation, not contract"). Interprets [0191](0191-outside-data-viewed-copied-or-linked.md)'s banner.

**Status: built.** The owner: *"merge and move to section 4"*.

## Why

A document linked to something outside the workspace (0191) shows a banner above it, made by the core from what the
feature that keeps the link says (`OutsideLinkView`). One of its fields, `what: 'note' | 'notebook'`, was the
Library's and the Devices' words written into the feature contract, and the core turned each into a sentence of its
own ("Linked to Zotero", "Linked to your reMarkable", "A note in Zotero (My Library)"). A third feature's link (a
calendar's event, a web clipper's page) had no word to give, and each new one would have been a change to the
contract and to the core's strings.

## What is built

- **`OutsideLinkView.label` and `about`** (feature 4.3, unreleased), in place of `what`: what it is linked to, in the
  feature's own words, the banner's few and in full on hovering. The core says after `about` how it is kept in step
  (both ways, or read only here), from `both` and `source`, as before.
- **`name`** is now only what is shown beside the banner's words where the link has no page of its feature's
  (`shownAt`): a notebook's name. The Library gives none (its note's library is in `about`, and its item is a page).
- **The Library and the Devices feature** word their links as the core did; the banner reads as it did.
- From a feature written before 4.3 (none outside Kuraa gives links), with no `label` or `about`, the banner says
  "Linked to" its source.

## Contracts

- **Feature 4.3** (unreleased): `OutsideLinkView.label` and `about`; `what` gone. Strictly a change, not an addition,
  but to a field only Kuraa's own features gave, in a minor not yet released.
