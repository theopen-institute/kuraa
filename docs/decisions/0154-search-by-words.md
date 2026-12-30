---
status: done
area: interface
---
# 0154 · Search by words, in any language

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).
<!-- /made -->

*Since [0203](0203-search-by-properties.md):* a search is narrowed by properties typed beside its words (`words:>2000`, `tag:harbour`, `in:chapters`, `type:md`, `-label:red`), each file's header fields and words indexed with it.

**Status: built.** Search ([0042](0042-search.md), [0124](0124-search-searches-for-itself.md)) finds files
with every word searched for, in any of its forms, best first, from an index Search keeps of the
workspace's words (MiniSearch). The text exactly as typed is still found with **Match case**.

The owner asked for search past the clunkiness of plain string matching, its mechanics and its UI,
and said that workspaces may be written in any language: *"I'd like to have multi-language options,
but features shouldn't be held back just because they're not available for all languages."* And on
how it is made: *"my strong preference is to use established, battle-tested libraries with strong
development histories."* So the parts are libraries wherever one does the work: MiniSearch for the
index, the system's word breaker (ICU) for words, Snowball's stemmers, franc for languages. Search's
own code is what only Search can know: what a query means, keeping the index in step with the
workspace, and which lines to show.

## What is decided

**CSV files are not searched**, by words or by Match case: they are tables of figures, not words to
find, and can be large. (The owner: *"Don't search csv files."*) Other files are searched as before
([0124](0124-search-searches-for-itself.md)).

**What a query means.** Each word must be in a file, in any order, in any of its forms: *tides*
finds *tide*, *Häuser* finds *Haus* (stemmed), *cafe* finds *café* (accents off), *survay* finds
*survey* (one letter off, in words of five letters or more; two, from nine). The last word, while it
is typed, is found as the start of words too (*meas* finds *measured*). A phrase in quotes (straight,
“typographic”, „German“ or «French», closed or still being typed) must be in the file as written,
whatever its case. A query of no words at all (`->`, `.*`) is a phrase. **Match case** is the search
of 0042 and 0124 unchanged: the text exactly as typed, its case too, even inside words, every file
read, its lines in order.

**Ranked.** Files are ordered by BM25+ (a word counts for more the fewer files have it, and in a short
text more than in a long one). A file's title and name count three times its text, so the document
named for a word comes first. Each file shows its best lines, those with the most of the query's
words first: three, and up to twenty when asked for (*4 more lines*). Every word found is marked, as
written. Files come thirty at a time (**Show more files**). The summary says how many there are in
all, except with a phrase, which is known only once a file is read.

**Any language, in layers.** What works for some languages is not held back for want of the others:

1. **Every script.** Words are as the system's word breaker cuts them (`Intl.Segmenter`: ICU, by
   Unicode's rules, with dictionaries for Thai, Lao, Khmer and Burmese). What it keeps whole across
   punctuation is cut there: *l'eau*, *don't*, *13.45*, *U.S.* (so *eau* is found in *l'eau*, and a
   table of figures does not make each of its numbers a word). Case and the width of characters are
   made one (NFKC, so ＫＥＬＰ is kelp). Accents come off letters of the scripts where they are
   accents (Latin, Greek, Cyrillic, and the vowel marks of Arabic and Hebrew), never where marks are
   letters (Devanagari's vowel signs). Chinese and Japanese, which do not put spaces between words,
   are indexed by pairs of characters, as Lucene's CJK bigram filter does, so a word is found inside
   a longer one whatever words the breaker cut it into.
2. **Languages with a Snowball stemmer** (28: Arabic, Armenian, Bulgarian, Danish, Dutch, English,
   Finnish, French, German, Greek, Hindi, Hungarian, Indonesian, Irish, Italian, Lithuanian, Nepali,
   Norwegian, Portuguese, Romanian, Russian, Sanskrit, Serbian, Spanish, Swedish, Tamil, Turkish,
   Ukrainian; `@orama/stemmers`, Apache-2.0): words are indexed by their stem.

A document's language is its header's (`lang: de`, `en-GB`). Otherwise it is detected from its
words, once (`franc`, MIT, 187 languages; Scots left out, which short English was taken for). A file
that is not prose (code, data) has no language: its words are indexed as they are. A query is short,
so its language is not guessed. Each word is searched for as it is and by its stem in each language
the workspace's documents are in, so a document is matched however its language was told.

**The index** is MiniSearch's (MIT, no dependencies), given the terms Search makes, in Search's host
half, using only the feature contract. It is in memory while the workspace is open, and kept on this
device between starts (the feature's `store`, under `.git/kuraa/`: never synced or committed), with
each file's hash and language. Two seconds after the workspace opens, in the background, it is taken
back and checked against the files (each read, and those whose hash differs indexed again), or built
where none was kept; a search before then waits for it. It is kept 30 seconds after it last changed,
and as the workspace closes. It is kept up to date in these ways:

- What a room writes (`save`) is indexed at once.
- What a merge brings (`merge`) and what changes on the disk (`disk`, below) are read again before
  the next search.
- Before each search, the list of files is asked for again, so files added or gone are taken in
  even where nothing said so.
- Open documents are indexed as their rooms have them now, so a word typed a moment ago is found.

The analysis (analyze.ts) is kept apart from the index (words.ts, a thin layer over MiniSearch), so
another engine could take its place.

An index of Search's own was written first, and set aside: it filled about nine times faster
(0.25 s against 2.3 s for the 30 MB below), but MiniSearch searches as fast (faster with typos,
through its prefix tree), is kept and taken back as it is, and its edge cases are worked out by its
users. Keeping it between starts means its filling is paid once, not at each start.

**One addition to the feature contract**, general, not Search's alone: the event `disk`
(`{ paths, all }`). The host now tells features what its file watching sees: a file written by
another program, or by git run outside the app (`paths`). After a branch switch, or a git operation
ending, it tells them that any file may differ (`all`). Where the system cannot watch the folder,
nothing is said. `FEATURE_API_VERSION` stays 2.

**Measured.** A workspace like 0124's: 500 documents made of these decision records' paragraphs,
and 200 CSV files, 30 MB in all (measured before CSV files were left out: with them, the figures
below are the most it costs).

| What | Measured |
| --- | --- |
| Building the index, the first time | 5.4 s, in the background |
| Taking it back at a start, every file checked | 0.26 s |
| Keeping it (at most every 30 s, and as the workspace closes) | 0.1 s; 6 MB |
| Memory | about 36 MB |
| A search matching most files | 53–127 ms (first page) |
| A search matching nothing | 11 ms |
| Match case, which reads every file | 33–77 ms, as before |

MiniSearch, the stemmers and franc add about 900 KB of JavaScript to the host's bundle (a code-only update,
[0145](0145-code-only-updates.md), is about 2 MB). A stemmer is loaded only once a document in its
language is met.

Most of building, and of a search, is cutting text into words: about 2 ms for 40 KB. A search goes
through the files it lists to find their lines, a page at a time, and through a file no further than
its first twenty lines holding every word (those are the best, and all that is listed). Each word's
term is remembered for the next time the word is met. Telling a document's language takes about
1 ms.

**The panel.** A hint on how to search, while the field is empty. The summary: *Found in 12 files,
the best first.*, or for exact text *3 matches in 2 files.* ↓ from the field goes into the results,
↑ and ↓ go through them, and ↑ from the first returns to the field. Choosing a line opens the file
with the word found there selected. A file found by its title or name alone opens at its start.

## Where there is no word breaker

The desktop app's own Node has ICU's English data alone ([0135](0135-a-smaller-desktop-download.md)),
without the word breaker's rules, and making an `Intl.Segmenter` there crashes the process. Search does
not make one where Node says it is built so (`process.config.variables.icu_small`); words are then cut
by Unicode's letters and digits, Chinese and Japanese apart for their pairs (`fallbackSegments` in
`analyze.ts`): the same words wherever words have spaces between them, but Thai, Lao, Khmer and Burmese
cut at spaces and punctuation alone. A page has the system's own ICU, always.

## Not yet

- **Meaning, not words**: semantic search by local embeddings (a small multilingual model). This
  would be a component of its own, its results merged with these through an extension point of
  Search's ([0146](0146-components-own-extension-points.md)), and the same vectors would give
  *related documents*. *Decided against in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md): it needs a language model on each device.*
- ~~Jumping to a document by its title~~: Quick open, ⌘P ([0157](0157-quick-open.md)).
- **A language for each paragraph**: a document in two languages is stemmed in one.
- **Narrowing a search**: by folder, by type, leaving out a word (`-word`), ~~regular expressions~~ ([0593](0593-search-by-regular-expressions-kept-live.md)),
  whole words; replacing across files; other branches and past versions.
