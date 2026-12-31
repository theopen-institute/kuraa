---
status: done
area: interface
---
# 0593 · Search by regular expressions, and what it finds kept live

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1131](1131-ten-more-open-questions-built-or-closed.md).
<!-- /made -->

Adds to [0154](0154-search-by-words.md) and [0042](0042-search.md), each of which listed regular expressions under *Not
yet*, and to [0203](0203-search-by-properties.md), whose conditions a pattern is typed beside.

**Status: built.**

> Asked for by the owner (2026-12-10): *"search should be able to handle regex expressions"*, and *"It should also
> update its findings live as documents change"*.

## Decided

**A regular expression is typed between slashes**, in the search field, beside words, phrases and conditions:
`/sea(s|side)\b/`, `tide /^#+ / type:md`. Typed, not a switch beside **Match case**: so a pattern goes with words and
conditions in one query, and a saved search ([0220](0220-saved-searches.md)), which is its query as typed, keeps it.

- **What opens and closes one.** A slash at the query's start or after a space opens a pattern; the first slash after
  it that is not escaped (`\/`) and not in a class (`[/]`) closes it, as JavaScript's own literals close. A slash inside
  a word (`and/or`, `notes/today`) is the word's. A pattern not closed yet is being typed and runs to the end, as a
  phrase in quotes does. A phrase in quotes is read whole, slashes and all; a pattern whole, quotes and spaces and all,
  and nothing in it is a condition (`/status:\w+/`). Nothing comes after the closing slash: no flags.
- **What it means.** Like a phrase: a file is found only where the pattern is found in it, with every word and condition
  holding too; what it matches is marked on each line, and a line chosen opens at it. Whatever its case, as a phrase is
  (`(?-i)` inside it makes it the case typed). `^` and `$` are a line's start and end. What matches only empty text
  (`x*`, `^$`) finds nothing. A query of patterns alone (or with conditions) lists the files found in order of their
  paths, read until a page is full, as a phrase's are; the summary then says how many are listed, not how many in all.
- **With Match case**, the query is still the text exactly as typed, except a query that is one closed pattern and
  nothing else: that pattern, found in its case. (A writer wanting the text `/kelp/` exactly can type it in quotes
  without Match case.)
- **One that is not a regular expression** is said in the summary, in the warning colour: `/sea(s/ is not a regular
  expression this search reads: missing closing )` (as RE2 says what is wrong), and nothing is searched for, rather
  than showing what was found before as if it were for this. A route answer, `problem`, says it, not an error.
- No suggestions of keys or values while the cursor is in a pattern ([0217](0217-search-suggests-properties.md)).

**RE2, not JavaScript's own engine** (`re2js`, MIT, a port of Google's RE2 by way of RE2/J; pure JavaScript, so on Node
and Bare alike). The host is one thread serving every page and the sync, and a search is asked at each pause in typing,
by anyone in the workspace (a saved search is everyone's): a backtracking engine can take minutes over a few
characters (`(a+)+$` on a long line), and Node has no way to stop a regular expression once it runs. RE2's time is in
step with the text, always: `(a+)+$` over 28 MB took 0.16 s. What it gives up is what only backtracking can do:
look-behind and look-ahead, back-references (`\1`). Its syntax is otherwise Perl's and JavaScript's, `\p{L}` and
Unicode's case folding included, and its positions are JavaScript's, so marks fall where the text is. It is slower than
V8's engine on ordinary patterns (a pattern with alternation found nowhere in 28 MB took 1.5 s), which is fine for files
of at most 2 MB, read 32 at a time, the host free between them.

**What is found is kept live.** Search's host part tells every page of the workspace `{ found: true }` half a second
after a document is written from its room (a room writes every 2 s as it is typed in), a merge, a change on the disk, a
rename or a deletion: once for any number of changes within that half second. The panel then asks again for the search
it shows, every page of files listed so far, what it shows staying until the answer comes (so nothing flickers, and
lines unfolded stay unfolded). A saved search shown as a list ([0220](0220-saved-searches.md)) does the same, beside
asking again as the list of files changes. Open documents are searched as their rooms have them at that moment (0154),
so what was typed since the room last wrote is found too. Nothing is asked while no search is shown.

## Not decided

- Flags after the closing slash (`/x/s`, so `.` takes a line's end): not asked for. *Known limit.*
- Replacing across files by a pattern. *Decided against in [1131](1131-ten-more-open-questions-built-or-closed.md): one wrong pattern changes many documents.*
- Telling a page only where what it shows could change (the files it lists, the words it searched for): each page
  searches again now at each change, which costs the host one search per open panel per half second while typing.
  *Known limit.*
