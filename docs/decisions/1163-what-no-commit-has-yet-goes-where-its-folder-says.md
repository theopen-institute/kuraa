---
status: done
area: people
changes: [0069]
---
# 1163 · What no commit has yet goes where its folder says, whoever saves it

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: someone made a document in a folder three of
> them read, and gave it a title at once. Its words were then in the history of everyone in the workspace.

**Status: built.** `core/host/src/committer.ts`.

## What happened

A document made in a folder fewer read goes into that folder's space with its first commit
([0069](0069-permissions-on-files-and-folders.md)), some seconds after its first words. A title given before then is a commit of its
own, made by another way in, which asked only which space the file *is* in. It was in none yet, so it went onto the
workspace's own branch, whole, and from there to every device. The document's first save put it in its space as well;
and when it was next deleted or moved, it was found to be read by others now, and kept beside itself as a second document.

So it was since folders could be read by fewer, for the title and for whatever else commits a file that was made a moment
before: a field of its header, a change from outside Kuraa.

## What it decides

1. **A file in no commit yet is committed where its folder says, in the one place every commit of the workspace's files
   passes** (`commitPaths`), not by each that asks for one. *Built.*
2. **A file moved before any commit had it goes as the folder it came from says**, then as the one it went to; one a
   commit had stays with who read it, as ever. Only giving a file to everyone says otherwise. *Built.*
3. **What a feature keeps beside a document goes where the document is**, a document everyone reads in a folder fewer
   read too: its comments are for whoever reads it. *Built.*

What went out so before stays in the history of those who have it: nothing can call it back.
