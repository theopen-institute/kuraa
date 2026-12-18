---
status: done
area: formats
changes: [0878, 0601]
---
# 0888 · A notes workspace's .txt notes read as Markdown

**Status: done.** Changes [0878](0878-workspace-parameters.md), whose kinds hold types by id, and
[0601](0601-a-notes-app-on-kuraas-sync.md) §2's "Markdown alone", which read only `.md` and `.markdown`.

> The owner (2026-12-18): *"a lot of my files from past versions are in .txt formats. These don't render but instead just
> show an 'open' button. The underlying content is really either plaintext or markdown, which are fully compatible."*
> Offered renaming them to `.md` once, they asked for Kuraa to read them: *"They work fine in notes itself … it's just in
> kuraa that it's a problem."*

## What is decided

- **A kind may have a type it holds read more files than its own** (`WorkspaceKind.reads`, by the type's id: the
  extensions). The type is the same one, so it opens, titles, searches and merges those files as its own. A new file is
  still made with the type's own extension.
- **A notes workspace has Markdown read `.txt`** (`reads: { 'pandoc-markdown': ['.txt'] }`), as the notes app has always
  shown them (`Notes.kinds`: `md`, `txt`, `markdown`). Notes kept by other notes apps before are plain text, and plain
  text is Markdown. Elsewhere a `.txt` file stays the text type's.
- **Both hosts hold the types alike** (`typesOfKind`, workspaceFormat.ts): Kuraa's host in a workspace of the kind, and
  the notes app's host (notes-host.ts, which is only ever one). Each says `reads` in its merge signature
  (`mergeSignature(types, reads)`: `pandoc-markdown@…+.txt`), since a `.txt` note is now merged as Markdown, not by lines.
  Until the notes app has a host with it, the two say different signatures, and between them only one makes merges
  (0038), as between any two versions that merge differently.
- **What is written stays as it was where it is not edited**: Kuraa writes back the blocks of a note not changed byte for
  byte (format-pandoc's `preserve`), so plain text gains no escapes until the paragraph holding them is edited.
