---
status: done
area: interface
---
# 0203 · Search by properties

**Status: built, all five steps** (conditions on header fields, words, title, tags, folder and type; a set's types and
defaults; the conditions shown as read, and each file's values; then the history, and dates as periods). Steps 3 to 5
were built in [0217](0217-search-suggests-properties.md), [0218](0218-search-properties-from-other-components.md) and
[0220](0220-saved-searches.md).

The owner: *"I would like to extend our current search interface to be able to target specific metadata properties
like word count, date, tags, etc."* Offered conditions typed in the search field, sharing what a set's filters mean
([0142](0142-document-sets.md)), in steps: *"yes, start working."*

## What is decided

**Conditions are typed in the search field, beside the words** ([0154](0154-search-by-words.md)):

```
tide words:>2000 tag:harbour status:"first draft" due:<2026-12 -label:red
```

A condition is `key:value`, at the start of the query or after a space. The value can be in quotes, straight or
typographic, as a phrase is. Between the colon and the value can come `>`, `>=`, `<` or `<=`. A range is
`words:1000..5000`. A `-` in front turns the condition round: files without a red label, including those with no label
at all. Every condition must hold, and words still rank what is left (BM25+, as before). With conditions alone and no
words, every file they hold for is listed, the one changed last first (by the history, below; those it has no history
for last, by path).

**Only a property's key makes a condition.** `key:` is read as a condition when the key is a built-in, or a header
field some file in the workspace has, or a property of a set. Anything else stays words, searched for as typed:
`10:30`, `note: x`, a web address, or `colour:red` where no document has a `colour` field. The keys of header fields
are matched whatever their case.

**What `:` means depends on the value.**

| A value that is | `key:x` | `>`, `<`, a range |
| --- | --- | --- |
| text | holds `x`, whatever its case and accents (`status:draft` finds *First draft*) | numbers in it compared as numbers |
| a list (tags, keywords) | has `x` as one of its items, whole | — |
| a number | is `x` | by size |
| a date | is in the period typed (`due:2026-11`, `modified:7d`) | the period taken whole: after November is after its last day |
| a checkbox | is checked for `yes`, `true`, `on`, `x`; unchecked for `no`, `false`, `off` | — |

A file without the field matches no condition, except one turned round with `-`. A condition still waiting for its
value (`status:` as it is typed) keeps every file. Conditions alone, none of them with a value yet, find nothing, and the
panel says to type what comes after the colon.

**Built-ins**, which every file has:

- `words`: its words, counted as everywhere else (the kernel's `proseWords`, [0094](0094-word-counts-and-document-details.md)).
  A file whose type has no prose has none.
- `title`: a document's title, else the file's name.
- `tag`: its `keywords` (pandoc's field, written by Document details and Scrivener's import) and its `tags` (written by
  Notion's import, among others), together. Each field can still be named on its own: `keywords:harbour`.
- `in`: a folder it is in. Matched as the path from the top (`in:draft/chapters`) or as any folder's name on the way
  (`in:chapters`).
- `type`: its extension (`type:md`, `type:.R`), its type's id, or a word of its type's id or name from its start
  (`type:markdown`).
- `has`: whether a field has a value (`has:synopsis`, `-has:due`).

- `created`, `modified`: when it was made and when last changed, from the history (below).
- `created-by`, `modified-by`: who made it, and who changed it last; `by`: anyone who has changed it.

A header field named like a built-in is reached as `header.<key>`: `header.words:many`.

**A typed date is a period**, its first and last days here (not in UTC): a day (`2026-11-20`), a month (`2026-11`), a
year (`2026`); `today`, `yesterday`; `this-week` and `last-week` (from Monday), `this-month`, `last-month`,
`this-year`, `last-year`; or up to today from some days, weeks, months or years ago: `7d`, `2w`, `3m`, `1y`. So
`modified:7d` is changed in the last seven days, `created:<1y` made more than a year ago, and `due:>=this-month` due
this month or later. The words for periods are English, like the keys; the dates themselves are written as ISO 8601
writes them, in every language.

**The history** is read as a set's columns from it are ([0166](0166-a-sets-columns-from-history.md)): through
`historiesFrom` and `withEdited`, now in `@kuraa/sets/contract`. Merges are left out and renames followed, and a commit
credits its co-authors (an automatic save names whoever changed its documents) before its author. What is open and not
committed yet counts as changed now, by those changing it. `historiesFrom` gains `people`: everyone credited with any
change, newest first, for `by:`; a set's list does not ask for it. A set's names for these, `file.created`,
`file.modified`, `file.created-by` and `file.modified-by`, are taken as Search's.

The history is read only for a search that needs it: one with a condition on it, or conditions alone (to put the
newest first). What each commit changed is kept in memory, since a commit never changes. The list of commits is asked
again at most every five seconds, as a search is asked at each pause in typing, and at once after a merge, a branch
switched or git run outside the app. A file never committed has no history: it matches no condition on it but one
turned round. If the history cannot be read, the search goes on without it, and conditions on it find nothing.

**A document in a set is searched as its list shows it.** It gets its set's property types (a set's number is compared
as a number however the header writes it) and its defaults, which are taken, never written (0142): `priority:2` finds
the set's documents without a `priority` field when the default is 2. Search reads sets' files through
`@kuraa/sets/contract`, a new contract entry ([0146](0146-components-own-extension-points.md)) holding `readSet`,
`setFolder`, `coerce` and `valueOf`. Sets are read at each search, as they are few and small. A set's columns taken
from history (0166) are not properties here yet (step 2).

**The facts are indexed with the words.** As each file is indexed, Search keeps:

- its header's fields, as plain data: a date as its day, lists of plain values as they are, and nested maps left out,
  since no condition is on them;
- its words, title, and type's id and name.

They are kept on this device between starts with the index (format 2: an index from before is built again, once) and
kept up to date the same way as its words. Checking conditions is a pass over what is in memory, with no file read.
Only the files listed are read, for their lines, as before.

**The panel.** Below the summary, the conditions as they were read, each a chip (*words > 2000*, *tag: harbour*,
*not label: red*). This shows at once whether `key:` was taken as a condition or as words. Each file found has its
values for the conditions under its name (*words 2,340 · status First draft*). There are none for a condition turned
round, or for its place or type, which are shown already. The hint while the field is empty shows a few conditions.

**Match case is unchanged:** the text exactly as typed, `status:` included.

## Not yet

(Step 2, the history and dates as periods, is built: above.)

3. ~~**Suggestions in the field**~~, built in [0217](0217-search-suggests-properties.md) (a list while nothing is
   typed in place of a Filter button; no chips in the field): keys as one is typed, with how many documents have each, and after `tag:` or
   `status:` the values in use. Chips in the field itself, and a **Filter** button that writes conditions as a set's
   does. The field is the core's (0156), so this needs an addition to `FeatureSearchContext`.
4. ~~**An extension point of Search's**~~, built in [0218](0218-search-properties-from-other-components.md)
   (`search.properties`, 0146), so that other components add properties: annotation codes (`code:`) and comment counts
   (`comments:`) first; links to a document and citations still to come.
5. ~~**Saved searches**~~, built in [0220](0220-saved-searches.md): a set across the whole workspace, from the same
   conditions (saved under a name in the workspace's `.kuraa-searches.yml`, shown as a list in the main area).
