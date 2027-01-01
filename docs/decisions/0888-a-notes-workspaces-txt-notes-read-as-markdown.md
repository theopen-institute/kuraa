---
status: done
area: formats
changes: [0878, 0601]
---
# 0888 · A notes workspace's .txt notes read as Markdown

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: done.** Changes [0878](0878-workspace-parameters.md), adding a parameter, and
[0601](0601-a-notes-app-on-kuraas-sync.md) §2's "Markdown alone", which read only `.md` and `.markdown`.

> The owner (2026-12-18): *"a lot of my files from past versions are in .txt formats. These don't render but instead just
> show an 'open' button. The underlying content is really either plaintext or markdown, which are fully compatible."*
> Offered renaming them to `.md` once, they asked for Kuraa to read them: *"They work fine in notes itself … it's just in
> kuraa that it's a problem."* Asked whether it was general or for notes workspaces alone: *"make it a parameter."*

## What is decided

- **A workspace parameter, `reads`**, beside 0878's `naming` and `search`: extension → the id of the type that reads
  those files, whatever else claims them (`{ ".txt": "pandoc-markdown" }`). The type opens, titles, searches and merges
  them as its own; a new file is still made with the type's own extension. Set by a kind's preset or by the
  workspace's own file (`.kuraa/workspace.json`), the file's replacing the kind's as for every parameter. An extension is
  its last part (`.txt`, not `.tar.gz`), lowercase.
- **A notes workspace presets `{ ".txt": "pandoc-markdown" }`**, as the notes app has always shown them (`Notes.kinds`:
  `md`, `txt`, `markdown`): notes kept by other notes apps before are plain text, and plain text is Markdown. Elsewhere a
  `.txt` file stays the text type's, unless the workspace says otherwise.
- **The registry reads it** (the kernel's `TypeRegistry.readAs`): a file whose extension is read by a type held there
  is that type's, before any type's own claim. One naming a type the device does not have is passed over and logged,
  so a device without a component reads those files as ever.
- **It changes how files merge, so it is taken as the workspace opens**, by Kuraa's host and the notes app's host
  alike, before anything is merged, and said in the merge signature (`mergeSignature(types, reads)`:
  `pandoc-markdown@…+.txt`). A change to the file applies when the workspace is next opened: what a device says of its
  merging is always what it does, and devices that differ meanwhile leave the merges between them to one (0038), as
  between any two versions that merge differently. The page's registry of the host's types reads it too, for drafts.
- **What is written stays as it was where it is not edited**: Kuraa writes back the blocks of a file not changed byte
  for byte (format-pandoc's `preserve`), so plain text read as Markdown gains no escapes until a paragraph holding them
  is edited.

## Later

- Settings › Workspace to set it, with 0878's others (0878 step 2). *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
