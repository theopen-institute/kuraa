---
status: done
area: interface
---
# 0538 · Search shows a property by its name

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"The "Importance to Mateo" (or any multi word parameter) should be displayed
> correctly in the search"*, and whether the key should be hidden behind something searchable and translatable.

**Status: built.** It interprets [0203](0203-search-by-properties.md) and [0217](0217-search-suggests-properties.md),
which showed a property by the key typed for it. This is step 1; step 2, conditions as tokens in the field itself, is
below under *Not yet*.

## Why

A set's property has a key, the header field it is kept in (`importance-to-mateo`), and a name, its column's
(*Importance to Mateo*). Search showed the key everywhere: in its suggestions, in the list of what a search can be
narrowed by, in the conditions read from the query, beside each file found, and as a saved search's column headings.
The key has to stay what is typed and kept, as it is what the documents hold, what saved searches keep, and what does not
change when a column is renamed. But nobody should have to read it.

## What changes

- **What the workspace can be narrowed by (GET properties) says each property's name** (`name`, absent where no set
  has it). Where sets give one key different names, the name of the sets with the most documents is shown.
- **Search shows a property by its name, wherever it shows one**: the suggestions (*Importance to Mateo:*, its key as
  the tooltip), the list shown while nothing is typed, the conditions as read (*Importance to Mateo: high*), each file's
  values, a saved search's column headings, and `has:`'s values. A header field no set names is shown by its key as
  written. The name is not guessed from the key, as *Importance to mateo* would be wrong.
- **A built-in is shown by Search's word for it** (`S.builtInName`, so it can be translated): *created by* for
  `created-by:`, *modified by* for `modified-by:`, the others as typed. Another component's property (0218) is shown by
  its key, as `SearchProperty` gives no name.
- **A property is suggested by its key, its name, or any word of its name**: `mat` and `impo` both offer
  *Importance to Mateo:*. Taking it puts the key in the field (`importance-to-mateo:`), as before.
- Keys in the suggestions are no longer drawn as code: they show names now.

## Not yet

- **Step 2: conditions as tokens in the field** (would reverse 0217's *no chips in the field*): a finished condition drawn as
   one token (*Importance to Mateo: high*), Backspace making it text again, copied and saved as `key:value`. The field
   is the core's (0156), so it needs an addition to `FeatureSearchContext`; a one-line ProseMirror editor with an atom
   node per condition would be the established way. Left until step 1 has been seen. *Decided against in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md): it would reverse 0217.*
- A built-in typed by its translated word, once Search's words are translated.
