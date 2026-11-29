# 0152 · Search by words, in any language

**Status: built.** Search ([0042](0042-search.md), [0124](0124-search-searches-for-itself.md)) finds files
with every word searched for, in any of its forms, best first, from an index Search keeps of the
workspace's words. The text exactly as typed is still found with **Match case**.

The owner asked for search past the clunkiness of plain string matching, its mechanics and its UI,
and said that workspaces may be written in any language: *"I'd like to have multi-language options,
but features shouldn't be held back just because they're not available for all languages."*

## What is decided

**What a query means.** Each word must be in a file, in any order, in any of its forms: *tides*
finds *tide*, *Häuser* finds *Haus* (stemmed), *cafe* finds *café* (accents off), *survay* finds
*survey* (one letter off, in words of five letters or more; two, from nine). The last word, while it
is typed, is found as the start of words too (*meas* finds *measured*). A phrase in quotes (straight,
“typographic”, „German“ or «French», closed or still being typed) must be in the file as written,
whatever its case. A query of no words at all (`->`, `.*`) is a phrase. **Match case** is the search
of 0042 and 0124 unchanged: the text exactly as typed, its case too, even inside words, every file
read, its lines in order.

**Ranked.** Files are ordered by BM25 (a word counts for more the fewer files have it, and in a short
text more than in a long one). A file's title and name count three times its text, so the document
named for a word comes first. Each file shows its best lines, those with the most of the query's
words first: three, and up to twenty when asked for (*4 more lines*). Every word found is marked, as
written. Files come thirty at a time (**Show more files**). The summary says how many there are in
all, except with a phrase, which is known only once a file is read.

**Any language, in layers.** What works for some languages is not held back for want of the others:

1. **Every script.** Words are cut at what is not a letter, mark or digit. Case and the width of
   characters are made one (NFKC, so ＫＥＬＰ is kelp). Accents come off letters of the scripts
   where they are accents (Latin, Greek, Cyrillic, and the vowel marks of Arabic and Hebrew), never
   where marks are letters (Devanagari's vowel signs). Chinese and Japanese, which do not put spaces
   between words, are indexed by pairs of characters, so a word is found inside a longer one. Thai,
   Lao, Khmer and Burmese are cut into words by the system's own word breaker (`Intl.Segmenter`).
2. **Languages with a Snowball stemmer** (28: Arabic, Armenian, Bulgarian, Danish, Dutch, English,
   Finnish, French, German, Greek, Hindi, Hungarian, Indonesian, Irish, Italian, Lithuanian, Nepali,
   Norwegian, Portuguese, Romanian, Russian, Sanskrit, Serbian, Spanish, Swedish, Tamil, Turkish,
   Ukrainian; `@orama/stemmers`, Apache-2.0): words are indexed by their stem.

A document's language is its header's (`lang: de`, `en-GB`). Otherwise it is detected from its
words, once (`franc`, MIT, 187 languages; Scots left out, which short English was taken for). A file
that is not prose (code, data) has no language: its words are indexed as they are. A query is short,
so its language is not guessed. Each word is searched for as it is and by its stem in each language
the workspace's documents are in, so a document is matched however its language was told.

**The index is Search's own**, in its host half, using only the feature contract: in memory, for as
long as the workspace is open, never synced or committed. It is built in the background two seconds
after the workspace opens, and a search before then waits for it. It is kept up to date in these ways:

- What a room writes (`save`) is indexed at once.
- What a merge brings (`merge`) and what changes on the disk (`disk`, below) are read again before
  the next search.
- Before each search, the list of files is asked for again, so files added or gone are taken in
  even where nothing said so.
- Open documents are indexed as their rooms have them now, so a word typed a moment ago is found.

The analysis (analyze.ts) is kept apart from the counting (words.ts), so another engine could take
the counting's place.

MiniSearch was the first choice. It took 4.3 s to index 31 MB of text, against 0.5 s for a plain
index of the same terms: it adds each occurrence of a word one by one, while Search has already cut
the words itself. So the index is a small one of Search's own: per term, which files have it and how
often, in its text and in its title and name. Prefixes come from a sorted list of terms, and typos
from a bounded edit distance over that list.

**One addition to the feature contract**, general, not Search's alone: the event `disk`
(`{ paths, all }`). The host now tells features what its file watching sees: a file written by
another program, or by git run outside the app (`paths`). After a branch switch, or a git operation
ending, it tells them that any file may differ (`all`). Where the system cannot watch the folder,
nothing is said. `FEATURE_API_VERSION` stays 2.

**Measured.** A workspace like 0124's: 500 documents made of these decision records' paragraphs,
and 200 CSV files, 30 MB in all.

| What | Measured |
| --- | --- |
| Building the index | 1.9 s, in the background |
| Memory | about 35 MB |
| A search matching most files | 32–52 ms (first page) |
| A search matching nothing | 9 ms |
| Match case, which reads every file | 33–77 ms, as before |

The stemmers and franc add about 850 KB of JavaScript to the host's bundle (a code-only update,
[0145](0145-code-only-updates.md), is about 2 MB). A stemmer is loaded only once a document in its
language is met.

Most of the building is cutting text into words. That is done by a scanner of its own, not a
regular expression, with each word's term remembered for the next time the word is met. Telling a
document's language takes about 1 ms of it.

**The panel.** A hint on how to search, while the field is empty. The summary: *Found in 12 files,
the best first.*, or for exact text *3 matches in 2 files.* ↓ from the field goes into the results,
↑ and ↓ go through them, and ↑ from the first returns to the field. Choosing a line opens the file
with the word found there selected. A file found by its title or name alone opens at its start.

## Not yet

- **Meaning, not words**: semantic search by local embeddings (a small multilingual model). This
  would be a component of its own, its results merged with these through an extension point of
  Search's ([0146](0146-components-own-extension-points.md)), and the same vectors would give
  *related documents*.
- **Jumping to a document by its title** with fuzzy matching (a quick-open), apart from Search.
- **A language for each paragraph**: a document in two languages is stemmed in one.
- **Keeping the index between starts** (the feature's `store`), should building it ever take too long.
- **Narrowing a search**: by folder, by type, leaving out a word (`-word`), regular expressions,
  whole words; replacing across files; other branches and past versions.
