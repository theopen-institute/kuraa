---
status: done
area: components
---
# 0325 · What the core still read as Markdown, or as git's words

> Follows [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md) step 4, which built most of the second
> review of the core's section 3 (3 December 2026, kept outside the repository: *format knowledge in code that should
> know no format*). This does the rows that step left. Interprets [0242](0242-what-leaves-the-core-for-components.md).

**Status: built.**

## Why

Three places in the core still treated every document as Pandoc's Markdown, or read git's text as the page:

- **The documents linked to something outside** (0191, `linked-documents.ts`) were looked for only in `.md` and
  `.markdown` files beginning with `---`: an R Markdown note, or a document of any other type with a header, was never
  found.
- **A render's drawn blocks** (0196, step 12) were found by a Markdown fence parser of the host's own
  (`fencedBlocks`), where the page finds the same blocks by the type's own nodes.
- **The page's plain words for errors** (`errors.ts`) came from regular expressions over git's, libgit2's and Node's
  text, which the page never sees run.

## What changes

- **Linked documents**: every file whose type has a `header` is read by it (`header.read`), whatever its name; a type
  without one is passed over. Each file is still read again only when it changes.
- **Drawn blocks**: the document is parsed by its type (a folder's book by its `book.md`'s), and its blocks are the
  nodes whose node view is a code block that names its language (`languageAttr`), as the page draws them: the
  language from that attribute (`blockLanguage`, as the page reads it) and the text the node's. A type with no such
  blocks has none drawn. `fencedBlocks` is gone.
- **Error kinds**: the host says what kind an error is in its answer (`{ error, kind }`, `error-kinds.ts`): by Node's
  code where there is one (`ENOSPC`, `EACCES` …), else by what git, libgit2 and the host's own refusals say. The kinds
  are the ones the page had words for (`git-busy`, `git-operation`, `remote-auth`, `remote-unreachable`,
  `remote-missing`, `remote-ahead`, `disk-full`, `permission`, `encoding`, `link`, `exists`, `not-found`,
  `timeout`). The page says a kind in plain words and keeps the message for Details. It still knows for itself only
  that it could not reach the host at all, and an access code turned down (status 0 and 401). An error with no kind is
  shown as it was: as it is where it reads as a sentence, else as something gone wrong, with the message under Details.
  The host's and the hub's catch-alls send kinds, and so does a folder that cannot be opened as a workspace.

## Left for the next run contract major (done: [0326](0326-run-4-a-version-for-each-kind.md))

**The Pandoc Lua filters** (`linksLuaFilter`, `drawingsLuaFilter`) are run-kit's, which released them in run 3.0, and
only engine-r uses them. Taking them out of run-kit breaks the contract, so they move to engine-r with the next run
major, together with the review's section 4. `RenderLinks` and `RenderDrawing`, what a render request gives a
renderer, stay.

## Kept, as 0298 said

`readable(source)`, Markdown's, for the reMarkable's search of a PDF for a passage and a render's Word comments:
what is read there is Markdown whatever the type.
