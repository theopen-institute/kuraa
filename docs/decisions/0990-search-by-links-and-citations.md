---
status: done
area: components
changes: [0218]
---
# 0990 · Search by links and citations

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: built.** Settles 0218's *Other contributors*, for links and citations: `links-to:` and `linked-from:` from
Links, `cites:` from the Library, on Search's point (`search.properties`). A document's own files are left for later.

## What is decided

### Links: `links-to` and `linked-from`

- **`links-to`** (tags): the files a document links to, by their paths. A link by a document's id counts as the path
  of the document carrying it, as the link goes (the workspace's own before an import, 0415).
- **`linked-from`** (tags): the documents that link to a file, by their paths. A file that is not a document (a picture,
  a PDF) has it too.
- A link to the web, to an id no document carries, or to the document itself counts for neither.
- Both are read from the workspace's index (0196, step 14), which Links already uses for *Linked from*. Nothing is
  parsed for them, and nothing kept. A core without the index gives neither.

Values are paths, a list matched by a whole item as tags are: `linked-from:chapters/storm.md`. The field suggests the
paths in use after the colon, so nobody types a path from memory.

### The Library: `cites`

- **`cites`** (tags): the citation keys a document cites, each once: `cites:hall2017`, `-has:cites`.
- Read from its citations as its type parses them (Pandoc's, `[see @hall2017, p. 3]` or `@hall2017`), so an address's
  `@` or one in code does not count. Each document is read when asked, as it is now; one with no `@` is not parsed.

**The Library's, not References'.** 0218 named references. References is a person's broker of libraries, with no part
in a workspace, and reads no document. The Library is the workspace's side of citing: it puts citations in documents
and keeps the workspace's bibliography. So `cites:` is the Library's, on while it is on.

Its keys are read by the Library, not with format-pandoc's `readCitation`: format-pandoc depends on the Library's
contract, and the Library depending on it in turn would make the two depend on each other.

## Later

- **A document's own files.** The pictures and files a document shows. Not in the workspace's index yet, so not as
  small as links. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
- **Citations in the index.** `cites:` parses each document with an `@` at each search that asks. Where that is slow,
  the workspace's index could keep each document's keys, as it keeps its links (a reader of citations in a type's
  semantics, 0428). *Done in [1106](1106-small-open-items-the-easy-ones.md).*
