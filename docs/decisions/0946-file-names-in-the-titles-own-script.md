---
status: done
area: formats
changes: [0022, 0158, 0910]
---
# 0946 · File names in the title's own script

> Changes [0022](0022-titles-and-filenames.md) (file names in ASCII) and the file names half of
> [0158](0158-merges-and-filenames-in-any-script.md) (other scripts written in Latin letters by any-ascii); settles
> [0910](0910-the-first-screen-loads-less.md)'s any-ascii tables, read at the start.

**Status: asked for by the owner (2026-12-19), on asking whether writing other scripts in Latin letters was a
principled choice; built.**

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

1. **A file name keeps the letters of the title's own script**: lowercase, put together as the host compares names
   (NFC), its letters, their marks and digits, anything else a hyphen between words (*Война и мир* →
   `война-и-мир.md`, *東京の潮* → `東京の潮.md`, *हिन्दी भाषा* → `हिन्दी-भाषा.md`; half-width kana made whole). Emoji
   are left out, as before.
2. **A Latin title is named as before.** Accents come off Latin letters (é → e, ß → ss), and the Latin letters that
   are no letter with an accent (ə, ħ, ɛ, ʃ: 470 of them) are written as any-ascii wrote them, from a table taken from
   it once (`kernel/src/latin-ascii.ts`). Checked against the old `slugify` on 200,000 random titles of Latin
   letters, ASCII and punctuation: the same name every time. A symbol in a title separates words rather than being
   spelled (€ no longer `eur`), where it was not Latin either.
3. **At most 60 characters and 120 bytes in UTF-8**, cut at a word, so a title in a script of three bytes a letter
   (Chinese, Japanese, Korean, the Indic scripts) keeps inside eCryptfs' 143 bytes with a number and an extension: 40
   Chinese characters. A Latin name, a byte a letter, is cut where it was.
4. **any-ascii leaves the kernel**, and with it the page's first screen and `/workspace`: `slugify` stays synchronous,
   as the published kit says, and needs no tables.
5. **Citation keys stay in ASCII.** The Library's keys (`makeKey`, on the host) go on writing a family name in Latin
   letters through any-ascii, its own dependency now: Pandoc reads no combining mark as part of a key, so a Hindi name
   in its own script would not be one.
6. **A Notion property's header field keeps its script** too (`Срок сдачи` → `срок-сдачи`), as its name does in the
   set, where it was cut to the ASCII it had (`srok-sdachi` through any-ascii, and `property` without it).

Only new names change. A file named before in Latin letters keeps its name, and no longer follows its title until
**Match the title** is chosen, as 0158 had it for `untitled`. Two devices on different versions name a new file
differently; each keeps the name it was given.

## Not decided

- Whether a Latin title should keep its accents too (`été.md`), now that the host folds NFC and NFD: it would change
  the names Latin titles make, and so was left as it was.

## Later

- `core.quotepath=false` in the repositories Kuraa makes, so that `git status` in a terminal shows such names as they
  are, not as octal escapes.
