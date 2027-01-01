---
status: done
area: interface
---
# 0166 · A set's columns from each document's history

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md), [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

*Since [0203](0203-search-by-properties.md):* `historiesFrom` and `withEdited` are in `@kuraa/sets/contract`, for Search's `created:`, `modified:` and `by:`; `historiesFrom` also lists everyone credited with any change (`people`) where asked, which a set's list does not ask.

> Adds to [0142](0142-document-sets.md) (document sets) and [0144](0144-a-sets-title-among-its-columns.md)
> (the title among the columns): columns that are no header field, but each document's own, as its
> title is.

**Status: built.** The owner: *"is it possible to show in the document set when the document was
created and/or when it was last modified (and by whom)? These should be 'innate' columns, like
title, that can be turned on, moved order, etc."*

## What is decided

**Four innate columns: Created, Created by, Modified, Modified by.** Each document's own, from the
workspace's history: when it was made and last changed, and who was credited with each. In
**Columns** they are offered under *From each document's history*, one click each, and once shown
are arranged among the other columns (and the title) as any is, and taken away. Unlike the title
they can be taken away; unlike a property they have no name, kind or default to change: they are
Kuraa's. Their values are never edited in the list and never written into a document. A heading
sorts by one as by any column, and Filter offers them as a date's (by the day, as it is here) or a
text's.

**Kept by a key no header field can have.** In the set's file they are among the properties, by key
alone:

```yaml
properties:
  - key: done
    type: checkbox
  - key: file.modified
  - key: file.modified-by
```

`file.created`, `file.created-by`, `file.modified`, `file.modified-by`: a header field's key has no
`.` (0142), so a document's own `created:` or `modified:` field is still a column of its own, beside
them. What else the file says of such an entry (a name, a kind) is passed over; a key with a `.`
Kuraa does not know is passed over as a property that makes no sense is.

**From the history, as words count it.** The set's host half reads the commits on the branch checked
out (`FeatureContext.history`, 0125), merges left out, so that each change is in the commit that made
it, and follows each document back through its renames to the commit that added it: that commit is
when it was made; the newest that touched it, when it was last changed. A move counted as a change until [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
Who: those a commit names as co-authors (an automatic save names whoever changed its documents),
else its author, by name. What is open in a room here and not committed yet (`edited`) is changed
*now*, by those changing it; one not committed at all is made now too. A document in no commit and
open nowhere shows nothing.

**Read only where shown.** The history is read for a set that shows one of these columns, and for no
other. What each commit changed is kept while the workspace is open (a commit never changes), so
each time after the first only new commits are asked about; the log itself is read again each time
the list is.

Moments are kept in UTC, so that they sort as written, and shown as this place writes a date and a
time.

## What the core gives for it

Nothing new: the history and `edited` were every component's already (0125).

## Not yet

- A file's own times (on disk) for a document never committed. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- A move not counted as a change (git says how alike the two are; the history's `changes` does not
  pass it on yet). *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
- Renaming an innate column. *Done in [1106](1106-small-open-items-the-easy-ones.md).*
