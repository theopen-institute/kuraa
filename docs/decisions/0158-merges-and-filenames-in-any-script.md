---
status: done
area: sync
---
# 0158 · Merges and filenames in any script

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0946](0946-file-names-in-the-titles-own-script.md).
<!-- /made -->

> Follows [0025](0025-merging.md) (prose merged word by word), [0022](0022-titles-and-filenames.md)
> (filenames made from titles), [0094](0094-word-counts-and-document-details.md) (words counted one
> way everywhere) and [0154](0154-search-by-words.md) (search's words, by ICU).

**Status: built.** The owner asked for Kuraa to work in every script, with a baseline for each,
and for established libraries where one does the work. Two places fell short: merging and
filenames. Word counts were looked at too, and left as they are, for the reason below.

## What changed

**Merging, in scripts without spaces.** Prose is merged word by word (0025), and a word was a run of
letters. Chinese, Japanese, Thai, Lao, Khmer and Burmese put no spaces between words, so a whole
clause was one "word". Two people changing one clause made the whole paragraph a conflict. Thai and
the Indic scripts were cut wrongly too: their vowel signs are marks, not letters, so a word broke
apart at each one.

Now (`wordTokens` in the kernel):

- In scripts written without spaces, each character is one token, with its marks (vowel signs,
  tone marks, a consonant stacked under it). The scripts are Han, Hiragana, Katakana, Bopomofo, Yi,
  Thai, Lao, Khmer, Myanmar, Tai Le, New Tai Lue, Tai Tham, Tai Viet, Balinese and Javanese, and
  Japanese's long-vowel mark. Korean, Tibetan and Ethiopic mark their words, so they keep words.
- A word of a script with spaces keeps its marks in it: *हिन्दी* is one word, not five pieces.
- Two changes to one clause now merge. Where both change the same characters, or insert at the
  same place, it is a conflict, as before.

The system's word breaker (`Intl.Segmenter`) is not used for this. It cuts Thai and Chinese by
dictionaries that come with each device's ICU, and these differ by version. Every device must
make the same merge of the same two commits (0025), so the rule is one regular expression, the
same everywhere.

What this gives up: a character is a smaller unit than a word. In Thai and the other scripts of
South-East Asia a character is a letter, so two people correcting the same word in different
letters can merge into a third spelling, without a conflict. In Chinese and Japanese a character
is closer to a word, and the risk is about that of English words. Merges were whole-paragraph
conflicts before; this was judged the better trade.

Comparing versions (the history's word-by-word view) uses the same tokens, so it marks single
characters changed in these scripts.

A device on an older release merges such paragraphs as before, so two devices on different
releases can make different merges of the same commits. Each then merges the other's merge, as
with any two merges.

**Filenames from titles in any script.** A filename is made from the title once (0022), in ASCII.
A title in Cyrillic, Greek, Arabic, Chinese or any script but Latin gave `untitled`. Now what is
not Latin is written in Latin letters first by **any-ascii** (ISC, no dependencies): *Война и мир*
gives `voyna-i-mir.md`, *Ελληνική ιστορία* `elliniki-istoria.md`, *中文标题* `zhongwenbiaoti.md`,
*ภาษาไทย* `phasaaithy.md`. Latin titles give the names they gave before. Emoji are left out. A title
with no letters or digits still gives `untitled`.

Only new names change. A file is never renamed by this: an existing `untitled.md` with a Russian
title stays so, and **Rename…** no longer has it follow its title (its name is no longer the one
its title makes) until **Match the title** is chosen.

any-ascii was chosen over `@sindresorhus/transliterate`, which is more used but leaves Chinese,
Japanese, Korean, Thai, Hebrew and the Indic scripts as they are, so they would still be
`untitled`. any-ascii covers every script. Its cost is size: its tables add about 550 kB to the
page (215 kB compressed), in the main bundle, since filenames are made as a title is typed. Japanese
Han is read as Mandarin (*東京* gives `dongjing`, not `tokyo`), as any-ascii has one reading per
character.

## What did not change: word counts

Counts were to use the word breaker for Thai, Lao, Khmer and Burmese, where a run is now one word.
They do not, because counts must agree in the hub and the page (0094), and the hub cannot break
words. The desktop app's hub runs a Node with English-only ICU (small-icu, 0135), which has no
break data at all. In it, `Intl.Segmenter`'s `segment()` **crashes the process** (a segfault, for
words and graphemes alike, even of English; checked with `node-v24.20.0-kuraa` for macOS arm64).

The page has the system's ICU, with dictionaries. Breaking words only there would make the
document's own count disagree with Compile's and the day's. So counts stay as they were: a run of
these scripts is one word, everywhere. Chinese and Japanese stay a word a character.

**This matters for Search too.** Search's host half (0154) cuts words with `Intl.Segmenter`, in the
hub. On the desktop app's Node it would crash the hub. It is not yet in a release (0.14.1 does
not have it). It needs the Node built with ICU's break data (the `brkitr`, `brkfiles` and `brkdict` trees
that `icu_small.json` leaves out: some megabytes, most of it the Chinese and Japanese dictionary), or
full ICU, before it ships. With that, counts could break these scripts' words too, differing
between the hub and the page only where their ICU versions differ.
