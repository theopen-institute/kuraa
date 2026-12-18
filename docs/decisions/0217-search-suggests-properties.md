---
status: done
area: interface
---
# 0217 · Search suggests properties

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0899](0899-a-testers-fifth-round-second-quick-batch.md).
<!-- /made -->

**Status: built.** Step 3 of [0203](0203-search-by-properties.md): conditions are suggested in the search field as they
are typed, and while nothing is typed, the panel lists what a search can be narrowed by.

The owner, after steps 1 and 2: *"Merge then go ahead with 3."*

## What is decided

**While nothing is typed**, Search's panel lists what a search can be narrowed by, under **Narrow by**. The built-ins
come first, each saying what it is (*words: its words*, *modified: when it last changed*, *by: anyone who changed
it*); `created`, `created-by` and `modified-by` are left out to keep the list short. Then come the workspace's
fields, the most used first, each with how many files have it. Choosing one puts `key:` in the field, the cursor
after its colon, so its values are offered next.

**As a key is typed** (two letters, or one after `-`), the keys it may be are offered: built-ins first, then fields.
A field named like a built-in is offered as `header.<key>`. Taking one puts it in place of what was typed, with its
colon, keeping its `-` and the rest of the query.

**After a key's colon**, its values are offered:

- for a field of text or tags, the values in use, the most used first, each with in how many files;
- for `tag`, those of `keywords` and `tags` together;
- for `in`, the workspace's folders; for `type`, its files' types; for `has`, the keys;
- for a date (`created`, `modified`, or a field whose values are dates), periods: `today`, `yesterday`, `7d`,
  `this-week`, `last-week`, `this-month`, `last-month`, `3m`, `this-year`, `last-year`, each saying what it means;
- for a checkbox, `yes` and `no`.

Those starting with what is typed come first, then those holding it. Taking one puts `key:value` in place, in quotes
where the value has a space, keeping a comparison typed before it (`due:<`), then a space and the cursor after it,
ready for the next word. Nothing is offered for what is typed rather than chosen: `words`, `title`, who (`by` and
the others), a number, or a field whose every value is its own (a synopsis, an id). Nothing is offered once what is
typed is the only value that fits, nor with **Match case**, which has no conditions.

**Where they are.** Suggestions are a short list above what is found, at most eight. ↓ from the field reaches them
first, then the files found; Enter or a click takes one. The cursor's place decides which part of the query is
suggested for, so a condition in the middle of a query can be finished too.

**What the workspace has comes from the host**: Search's route `GET properties` gives its header fields and sets'
properties, each with its kind, how many files have it and its values in use (at most fifty, none longer than sixty
characters), and its folders and types. It is worked out from the facts Search already keeps (0203), so no file is
read. A set's property has the kind its set says, its default counted for the set's documents without the field, and
a choice's options offered though no document uses them yet. The page asks for it as the panel opens, and again once
the list is fifteen seconds old.

**No Filter button.** 0203 proposed one, writing conditions as a set's Filter does. The list shown while nothing is
typed does what it was for (showing what can be narrowed by, without knowing the syntax), and suggestions finish the
condition. **No chips in the field itself** either: the field is the layout's plain input, and the conditions as read
are already shown as chips below it (0203).

## The feature contract, 2.9

Additions (0196), each marked `@since 2.9`:

- **`SearchField.set(query, caret?)`**: the field's text replaced, the cursor at `caret` (its end if unsaid) and back
  in the field. Until the field is drawn with it, `caret()` says where `set` put it, so a search told of the new query
  at once knows the cursor's place.
- **`SearchField.caret()`**: where the cursor is in what is typed.
- **`FeatureSearch.empty`**: drawn while nothing is typed too, not only once something is. Passed on to layouts in
  what `LayoutContext.search()` describes.

The field is a layout's (0156, the sidebar's today), so `set` and `caret` are optional: a layout written for 2.1 does
not give them. Search then offers no suggestions, and searches as before. A layout written for 2.1 also never draws
the panel while nothing is typed.

Search's names for conditions (built-ins, the history's, periods) moved to `keys.ts`, plain data shared by its host
half, which reads conditions, and its page, which suggests them, so the page does not load the host's word analysis.
