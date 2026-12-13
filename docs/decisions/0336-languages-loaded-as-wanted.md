---
status: done
area: editor
---
# 0336 · Highlighting languages loaded as they are wanted

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 5 row on the
> highlighting table, and its section 8 note on [0249](0249-what-the-audit-leaves-open.md)'s `editor.language@1` ("use
> @codemirror/language-data, with formats adding what it lacks").

**Status: built.** The owner, section 4 done: *"okay, keep going"*.

## Why

The client highlighted 29 languages from a table of its own (`languages.ts`): CodeMirror's Python, YAML and
Markdown and 20 of its legacy modes, all imported up front, so every page carried every one of them before it had
shown a line of code. CodeMirror's own `@codemirror/language-data` is the same list done properly: some 140 languages
by name and alias, each loaded (a module of its own) the first time something asks for it, and kept up by CodeMirror's
author. It knows all of Kuraa's but BibTeX, which a format already gives (FormatEditor.languages, 0298), and a few short
names, kept as aliases.

## What is built

- **`languages.ts` takes its table from language-data.** A language loaded already, or one a format gives, comes from
  `languageSupport` at once, as before; one known but not loaded yet is null there, and `loadLanguage` loads it.
  Kuraa's own short names it does not know (`py`, `md`, `jl`, `console`, `cfg`, `svg`, `htm`, `matlab`, and `stan` as
  C++) stay aliases. Languages that came from legacy modes in Kuraa's table and have a modern parser in CodeMirror's
  (JavaScript, TypeScript, JSON, CSS, HTML, XML, SQL, C, C++, Java, Go, Rust) are highlighted with it now.
- **What highlights asks, and highlights again once it comes**: a code block or chunk (its CodeMirror's language in a
  compartment, put in as it loads) and a whole source file (the lines plugin, highlighted afresh, and asked again where
  a `#!` line changes the language).
- **The first bundle 185 KB smaller** (minified: the main chunk 2,955 KB → 2,770 KB); the languages are 111 modules of
  their own, fetched as wanted, from the app's own files (so offline in the desktop app too).
- The client no longer depends on `@codemirror/legacy-modes`, `lang-python`, `lang-yaml` or `lang-markdown` (language-data
  brings what it loads); format-pandoc's Source view keeps its own Markdown and YAML.

## Left

A code block shows unhighlighted for the moment its language takes to load the first time, then highlighted. Nothing
waits on it. *Decided against: a cost accepted, nothing waits on the language loading.*
