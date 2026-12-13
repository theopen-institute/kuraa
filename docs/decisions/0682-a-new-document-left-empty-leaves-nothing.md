---
status: done
area: editor
---
# 0682 · A new document left empty leaves nothing

> Holds to [0097](0097-starting-to-write.md) (a new document is a draft, its file made when there is first something in
> it; left untouched, nothing behind) where it did not hold, and takes it a step further: a document New file made and
> emptied again goes when it is left.

**Status: built.** A tester's report: *"If you create a new document, but then literally do nothing to it (no title, no
text), once you exit it it should automatically delete."*

0097 meant this already, and did not do it. A draft begins with its id in its header ([0182](0182-links-between-documents.md)), so
that nothing changes under the cursor as its title is typed; the first change to reach the host (the editor's own, or a
title typed and taken away) found text that was no longer empty, the header, and made the file. The tester's workspace
had six such files in a week, each a header alone (its id, sometimes `title: ""`), each deleted by hand after.

## What changed

- **Nothing written is no file.** A draft's file is made once something is written in it: a title, text, or a field
  set (an icon). Its id is not, nor a title typed and taken away again, nor its folder's template
  ([0211](0211-templates.md)) left as it began. No file, no commit, no row in the file tree, as 0097 said.
- **Emptied again, it goes when it is left.** A document still under the name New file gave it (`untitled-…`), left
  with nothing written in it (a letter typed and deleted, a title typed and erased), is deleted when it is left: the
  moment one with a title would be named after it. The host decides, from what the document holds then, its live text
  too: where something is written in it, it is kept (and named after its title, as before). One named by hand, or
  still shown in another pane, is not touched. The deletion is committed (*Delete … (nothing written in it)*) and kept
  in the hold, as any is ([0397](0397-undo-for-files.md)).
- No notice and no setting: there is nothing in it to lose.

`DELETE /api/files?path=…&unwritten=1` deletes only where nothing is written (`kept: true` where something is; no
commit where there is no file).

## Not done

- A document with a name of its own (given by its title, or by hand) is left alone, even emptied: emptying a document
  is not deleting it. *Decided against: emptying a document is not deleting it.*
