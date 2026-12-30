---
status: done
area: formats
changes: [0022, 0158, 0910]
---
# 0946 · File names in the title's own script

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1072](1072-one-place-for-each-answer.md) and [1104](1104-small-open-items-the-host.md).
<!-- /made -->

> Changes [0022](0022-titles-and-filenames.md) (file names in ASCII) and the file names half of
> [0158](0158-merges-and-filenames-in-any-script.md) (other scripts written in Latin letters by any-ascii); settles
> [0910](0910-the-first-screen-loads-less.md)'s any-ascii tables, read at the start.

**Status: asked for by the owner (2026-12-19), on asking whether writing other scripts in Latin letters was a
principled choice; accents kept too, by the owner (2026-12-20); built.**

## Why it changes

0022 made file names ASCII for reasons that are about Latin text and safety: two names differing only in case, an
accented letter stored one way on macOS and another on Linux (NFD and NFC), quoting in shells and URLs, Windows'
reserved names and path lengths. None argues against a Cyrillic or Chinese letter. 0158 found that every title in
another script was named `untitled`, kept the ASCII rule, and wrote other scripts in Latin letters with any-ascii. It
did not ask whether the rule should stand, and it named the costs: 550 kB in the page, and Japanese read as Mandarin
(*東京* gave `dongjing`). Arabic and Hebrew lose their vowels in it, and Thai gives `phasaaithy`: names the writer of
the title cannot read.

Since then Kuraa has come to keep names in any script elsewhere: a folder's name is its title as people read it
(`folderName`), a notes workspace names each note's file by its title as typed (0877), and the host folds NFC and NFD
and case wherever it compares paths (`base/files.ts`, `merging.ts`, the gate's `foldPath`), since files from elsewhere
come with any names. What 0022 feared of accents is dealt with there, for every name.

Others are split along the same line. Apps whose files are the writer's (Obsidian, iA Writer, Typora, Notion's export,
Bear's and Ulysses' exports) name a file by its title as typed, in any script. Web slugs differ: Ghost writes Latin
letters (unidecode), and its forum has years of complaints of Japanese tags given Chinese-looking slugs, Cyrillic read
as Russian whatever the site's language, and Bengali turned to nonsense; Zola does by default, and a Japanese writer
there turned to its `safe` setting, which keeps the characters; Discourse does by default, by the site language's
rules, with its own letters (`encoded`) or no slug offered; WordPress takes accents off Latin letters and keeps other
scripts, as Hugo keeps them. The case for Latin letters there is a URL shared with its letters percent-encoded, which
hardly applies to Kuraa, whose links reach a document by its id (0502).

## What is decided

1. **A file name keeps the letters of the title's own script, accents and all**: lowercase, put together as the host
   compares names (NFC), its compatibility forms made plain (ﬁ → fi, half-width kana whole), its letters, their marks
   and digits, anything else a hyphen between words. *Tidal notes: Café* → `tidal-notes-café.md`, *Straße* →
   `straße.md`, *Tiếng Việt* → `tiếng-việt.md`, *Война и мир* → `война-и-мир.md`, *東京の潮* → `東京の潮.md`, *हिन्दी
   भाषा* → `हिन्दी-भाषा.md`. Emoji are left out and `&` is *and*, as before; Turkish *İ* is lowercased without the dot
   it would leave on its *i* (*İstanbul* → `istanbul`).
2. **Accents are kept on Latin letters too**, by the owner's choice (2026-12-20): one rule for every script, where
   0158 had kept Latin apart, and taking them off is wrong in some languages, not plainer: Vietnamese tells words apart
   by them (*Việt*, *viết* and *viét* are all `viet` without), German writes ü as `ue` where it must (`muller` misspells
   Müller), and ß → ss, æ → ae, ł → l were guesses at each. 0022's reason for taking them off, a name stored as NFD on
   one system and NFC on another, is the host's to fold now, as it does for every name. The apps whose files are the
   writer's keep them; taking them off is web slugs' convention, which Kuraa's links, by a document's id, do not need.
3. **At most 60 characters and 120 bytes in UTF-8**, cut at a word, so a title in a script of three bytes a letter
   (Chinese, Japanese, Korean, the Indic scripts) keeps inside eCryptfs' 143 bytes with a number and an extension: 40
   Chinese characters.
4. **any-ascii leaves the kernel**, and with it the page's first screen and `/workspace`: `slugify` stays synchronous,
   as the published kit says, and needs no tables.
5. **A file named for its title before this still follows it.** Only new names change, but a Latin title's old name
   is known without any-ascii: `pathForTitle`, given the document's own path, keeps a name its title made by the old
   rule (accents off, ß, æ, ł… and the 470 Latin letters that are no letter with an accent, ə, ħ, ɛ, in ASCII from a
   table taken from any-ascii once: `kernel/src/latin-ascii.ts`), so `ete.md` titled *Été* is named for its title, and
   takes the new form (`étés.md`) when the title changes. Devices' notebooks and Khaani's codes ask it the same way. A
   title in another script was named by any-ascii, which only it could say again: such a file keeps its name and no
   longer follows its title until **Match the title** is chosen, as 0158 had it for `untitled`. Marked
   `TRANSITION(0946, until 0.38)`.
6. **Citation keys keep their script too, where Pandoc can read them** (the owner, 2026-12-30; in ASCII until then):
   `müller2020`, `толстой1869`, `王2021`. Pandoc reads no combining mark as part of a key, so a name written with some,
   a Hindi one say, is in Latin letters, through any-ascii, the Library's own dependency. A key once written never
   changes.
7. **A Notion property's header field keeps its script** too (`Срок сдачи` → `срок-сдачи`), as its name does in the
   set, where it was cut to the ASCII it had (`srok-sdachi` through any-ascii, and `property` without it).

Two devices on different versions name a new file differently; each keeps the name it was given.

## Not decided

- Whether citation keys should keep their script too where Pandoc can read them (`müller2020`, `толстой1869`), any-ascii
  then only for names with marks, or a key with none (`ref1936`) where it would go.
  *Settled by the owner (2026-12-30): yes, where Pandoc can read them; built (§6).*

## Later

- `core.quotepath=false` in the repositories Kuraa makes, so that `git status` in a terminal shows such names as they
  are, not as octal escapes. *Done in [1104](1104-small-open-items-the-host.md).*
