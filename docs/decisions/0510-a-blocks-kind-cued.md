---
status: done
area: editor
---
# 0510 · A block's kind cued

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).
<!-- /made -->

> Asked by the owner (2026-12-08), after an R Markdown block written ```` ```r ```` showed no Run and took a while to
> find out why: *"can we add some type of cue system for people creating blocks like ```dagitty, ```mermaid, or
> ```{r}, to make sure they enter in something correctly? Is there any reason to create arbitrary blocks that aren't one
> defined by the system? If there's no use case for that, prevent it."*

**Status: asked for by the owner; built.** It adds to the editor's code blocks (0002's looks, 0428 §1, §3), the block
renderers ([0196](0196-components-from-elsewhere.md) step 12) and the chunks of R Markdown.

## Not prevented

Plain code blocks of any language are kept, and can be made. They have uses the system's kinds do not cover: showing
code that is not run (```` ```python ````, ```` ```bash ````, ```` ```json ````, R in a `.md` note, where ```` ```r ```` is
the right way to show it, and in R Markdown too, a known way to show R without running it); Markdown from elsewhere
(GitHub, Pandoc, other editors) is full of them, and refusing them would mean refusing to open those files, or changing
them as they are saved; and the kinds drawn come from components, so a block of a kind this device lacks is its text
(0196), and must stay so for those who have it.

## Decided

- **A cue in a plain block's header**, beside its language, shown only to someone who may change the document, each
  with one press that changes the block (one step for Undo). Quiet: a note in the header's muted words, its change in
  the accent colour. A chunk, and a block whose info string is in braces (a chunk's header, Pandoc's attributes), has none.
- **Shown, not run.** A block whose info string is just a language (```` ```r ````) that the document's format runs as a
  chunk, where that language runs (here, or on a device that runs it for this one, 0368), says **Shown, not run**, with
  **Make it a chunk**: the block made the format's chunk (```` ```{r} ````), its code kept. With more after the language
  (```` ```r {.numberLines} ````), it was written to be shown: no cue. Which block runs a language is the format's to say:
  an editor module's `chunkFor(language, schema)` (`kuraa.prosemirror` 1.5); R Markdown's, for knitr's engines.
- **Did you mean …?** A block whose language is known to nothing (no renderer draws it, nothing highlights it) and is a
  letter from one known name (two, for a word of six letters or more; a letter swapped with the next counts as one),
  offers **Did you mean mermaid?**, which puts the word right and keeps what follows it. The kinds drawn come first,
  then the languages highlighted; a word of two letters or fewer, near no name, or as near two, has none. Words for
  plain text (`text`, `txt`, `plain`, `output`, `none`, `log`, …) are known. The kinds drawn are the block renderers'
  (`kuraa.blocks` 1.2: `languages()`); a renderer's case already does not matter (```` ```Mermaid ```` is drawn).
- **What a block says inside** is its renderer's, as before: a diagram that cannot be drawn says why, its code shown.

## Not decided

- **Choices as the fence is typed**: after ```` ``` ````, the kinds this document knows offered, each filling in its
  fence. A larger change to the editor's input; left for the owner to ask for. *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).*
