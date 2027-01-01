---
status: in progress
area: components
changes: [0182]
---
# 0983 · What Links read of each document kept between starts, and a header's YAML read once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> Changes [0182](0182-links-between-documents.md), whose host half read every document anew as it started. Goes on
> from [0917](0917-the-other-workspaces-ready-as-they-open.md)'s *Later*: the shown workspace's first page requests,
> 5–7.5 s on the phone.

**Status: asked for by the owner (2026-12-20), going on from 0981 with no device at hand; steps 1–2 built, measured on
a Mac, not on an iPhone.**

## Where it stood

A host on a copy of the owner's App Testing workspace's documents (354 of them, 187 KB), on a Mac, started cold and
asked the first screen's readings all at once: the links' ids at 0.30 s, the documents' details at 0.30 s, the outside
links at 0.34 s, the file list at 0.06 s. Its CPU profile: Links read every document whole and parsed it, for the
headings a link may name, about 140 ms of 250 ms; and each of the file list, Links, Details and the outside links read
every document's header, whose YAML was parsed again each time, about 65 ms. A phone's host runs the same code without
a compiler (0358), many times slower, beside the other workspaces opening: what 0917 saw take 5–7.5 s.

## What is decided

1. **Links keep what each document was read as, on the device** (`kept('readings')`: its id and title, its headings,
   where it was imported from), by its text's hash and its type. As the host starts, a document whose text is the same
   is not parsed again; one changed, or new, or of another type, is read as before, and what was kept of one gone is
   let go of. Written a moment after a round of readings, and as the workspace closes. What is known of the workspace
   (which id is where, the headings' book) is made from the readings at every start, as before. `READS`, in the code,
   is raised when a text would be read otherwise, and what was kept before is then read anew. *Built.*
2. **A header's YAML is read once for each text** (format-pandoc: its fields, its title), while the host or the page
   runs: the next asking for the same header gets what the first read, the fields as a copy. *Built.*

## What it gave

The same measure, a second start: the links' ids at 0.13 s (from 0.30), the details at 0.16 s (from 0.30), the outside
links at 0.19 s (from 0.34). No document is parsed whole in the profile; what is left is one reading of each header's
YAML and the outside links' own.

## Not decided

- Whether a reading kept is ever checked against its text again. A change to how a document is parsed that leaves
  `READS` and its type's version as they were would leave a heading's name as it was read before, until its document
  changes. *Known limit.*

## Later

- The headers' readings kept between starts too (the file list's titles, the details): each header is still read once
  at every start. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- The workspace's index (0196 §7) parses every document on its first asking, kept in memory alone.
- Measured on an iPhone, by 0981's lines and the host's `slow:` lines.
  *Done: the owner's iPhone, five starts (2026-12-20/21): the links' ids no longer slow (from 5–7.5 s), the details, shapes and outside links 1–2.4 s, the editor ready 2.4–2.8 s after the app began; once 6.9 s, with the other workspaces opening beside it (0981's Later).*
